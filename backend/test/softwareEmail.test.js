const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const mail = require('../utils/softwareEmail');
const config = {
  ...mail.DEFAULTS,
  smtp_host: 'smtp.example.com',
  smtp_user: 'it@example.com',
  smtp_pass: 'test-only',
  recipient_emails: 'it@example.com',
  alert_email_enabled: true,
};
const finding = {
  softwareCheckId: 'rule1',
  identify: 'Blocked software',
  appName: 'example',
  detectedName: '<script>alert(1)</script>',
  levelViolation: 'critical',
  isLicensed: false,
};
function harness() {
  const states = new Map(),
    queue = new Map(),
    sent = [];
  let current = [finding],
    sendError,
    queueError,
    rejected = [];
  const query = (value) => ({
    lean: async () => structuredClone(value),
    select() {
      return this;
    },
  });
  const models = {
    Setting: {
      find: () =>
        query(
          Object.entries(config).map(([settingKey, settingValue]) => ({ settingKey, settingValue }))
        ),
    },
    SoftwareMailState: {
      findById: (id) => query(states.get(id)),
      async updateOne(filter, update) {
        let row = states.get(filter._id);
        if (!row && update.$setOnInsert) {
          row = { _id: filter._id, ...structuredClone(update.$setOnInsert) };
          states.set(filter._id, row);
        }
        if (!row || (filter.revision !== undefined && row.revision !== filter.revision)) return;
        if (update.$set) Object.assign(row, structuredClone(update.$set));
        if (update.$inc) row.revision += update.$inc.revision;
        if (update.$push) row.outbox.push(structuredClone(update.$push.outbox));
        if (update.$pull) row.outbox = row.outbox.filter((e) => e.key !== update.$pull.outbox.key);
        return { modifiedCount: 1 };
      },
    },
    SoftwareAlertMail: {
      async updateOne(filter, update) {
        if (update.$setOnInsert) {
          if (queueError) {
            queueError = false;
            throw new Error('simulated crash');
          }
          if (!queue.has(filter.key))
            queue.set(filter.key, {
              _id: filter.key,
              deliveredTo: [],
              ...structuredClone(update.$setOnInsert),
            });
          return;
        }
        const row = [...queue.values()].find(
          (e) =>
            e._id === filter._id && e.lockedBy === filter.lockedBy && e.status === filter.status
        );
        if (!row) return;
        if (update.$set) Object.assign(row, structuredClone(update.$set));
        if (update.$addToSet)
          row.deliveredTo = [
            ...new Set([...row.deliveredTo, ...update.$addToSet.deliveredTo.$each]),
          ];
      },
      findOneAndUpdate(filter, update) {
        const row = [...queue.values()].find(
          (e) =>
            (e.status === 'PENDING' && e.nextAttemptAt <= new Date()) ||
            (e.status === 'SENDING' && e.lockedUntil <= new Date())
        );
        if (row) {
          Object.assign(row, update.$set);
          row.attempts++;
        }
        return query(row);
      },
    },
    Device: {
      findOne: () => query({ _id: 'device1', program: [], info: {}, osInfo: { hostname: 'PC1' } }),
    },
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../services/softwareAlertEmail.js'), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    console,
    setInterval,
    clearInterval,
    setImmediate,
    require(name) {
      if (name === 'mongoose')
        return { model: (key) => models[key], connection: { readyState: 0 } };
      if (name === 'nodemailer')
        return {
          createTransport: () => ({
            close() {},
            async sendMail(message) {
              sent.push(message);
              if (sendError) throw sendError;
              return { accepted: message.to.filter((address) => !rejected.includes(address)) };
            },
          }),
        };
      if (name.endsWith('softwareHelper'))
        return {
          evaluateSoftware: () => ({ violations: current }),
          loadSoftwareChecks: async () => [],
        };
      if (name.endsWith('softwareEmail')) return mail;
      return require(name);
    },
  });
  return {
    service: module.exports,
    states,
    queue,
    sent,
    crashQueue() {
      queueError = true;
    },
    findings(value) {
      current = value;
    },
    fail(error) {
      sendError = error;
    },
    reject(addresses) {
      rejected = addresses;
    },
  };
}
test('validates recipients, TLS policy, saved password and missing required configuration', () => {
  assert.equal(
    mail.validate(
      { ...config, smtp_pass: '', recipient_emails: 'IT@example.com;it@example.com' },
      config
    ).smtp_pass,
    'test-only'
  );
  assert.equal(mail.validate(config).recipient_emails, 'it@example.com');
  assert.throws(() => mail.validate({ ...config, smtp_port: 0 }));
  assert.throws(() => mail.validate({ ...config, smtp_pass: '' }));
  assert.throws(() =>
    mail.validate({ ...config, alert_email_dashboard_url: 'https://user:secret@example.com' })
  );
});
test('license exceptions, disabled policy and severity filters suppress alerts', () => {
  assert.equal(mail.eligible(config, [{ ...finding, isLicensed: true }]).length, 0);
  assert.equal(mail.eligible({ ...config, alert_email_enabled: false }, [finding]).length, 0);
  assert.equal(mail.eligible({ ...config, alert_email_severities: ['INFO'] }, [finding]).length, 0);
});
test('HTML escapes untrusted inventory and bounds rendered items without losing detection keys', () => {
  const payload = mail.payloadFor(
    { _id: 'device1', osInfo: { hostname: 'PC\r\nInjected' } },
    Array.from({ length: 45 }, (_, i) => ({ ...finding, appName: 'item' + i }))
  );
  assert.equal(payload.findings.length, 30);
  assert.equal(payload.findingKeys.length, 45);
  const rendered = mail.render(payload, config);
  assert.ok(!rendered.html.includes('<script>'));
  assert.ok(rendered.html.includes('&lt;script&gt;'));
  assert.ok(!/[\r\n]/.test(rendered.subject));
});
test('durable outbox survives restart, suppresses snapshots and alerts again after reappearance', async () => {
  const h = harness(),
    device = { _id: 'device1', program: [] };
  h.crashQueue();
  await assert.rejects(h.service.observe(device, config, []), /simulated crash/);
  assert.equal(h.states.get('device1').outbox.length, 1);
  await h.service.observe(device, config, []);
  await h.service.observe(device, config, []);
  assert.equal(h.queue.size, 1);
  assert.equal(h.states.get('device1').outbox.length, 0);
  h.findings([]);
  await h.service.observe(device, config, []);
  h.findings([finding]);
  await h.service.observe(device, config, []);
  await h.service.observe(device, config, []);
  assert.equal(h.queue.size, 2);
});
test('approved finding is rechecked before SMTP and skipped', async () => {
  const h = harness();
  await h.service.observe({ _id: 'device1' }, config, []);
  await h.service.observe({ _id: 'device1' }, config, []);
  h.findings([{ ...finding, isLicensed: true }]);
  await h.service.deliver(config, []);
  assert.equal(h.sent.length, 0);
  assert.equal([...h.queue.values()][0].status, 'SKIPPED');
});
test('SMTP errors persist a retry and never store raw server messages', async () => {
  const h = harness();
  await h.service.observe({ _id: 'device1' }, config, []);
  await h.service.observe({ _id: 'device1' }, config, []);
  h.fail(Object.assign(new Error('secret-server-message'), { code: 'EAUTH' }));
  await h.service.deliver(config, []);
  const item = [...h.queue.values()][0];
  assert.equal(item.status, 'PENDING');
  assert.equal(item.errorCode, 'EAUTH');
  assert.ok(item.nextAttemptAt > new Date());
  assert.ok(!JSON.stringify(item).includes('secret-server-message'));
});
test('successful SMTP delivery is not repeated', async () => {
  const h = harness();
  await h.service.observe({ _id: 'device1' }, config, []);
  await h.service.observe({ _id: 'device1' }, config, []);
  await h.service.deliver(config, []);
  await h.service.deliver(config, []);
  assert.equal(h.sent.length, 1);
  assert.equal([...h.queue.values()][0].status, 'SENT');
});
test('partial acceptance retries only recipients that have not received the message', async () => {
  const h = harness();
  const saved = config.recipient_emails;
  config.recipient_emails = 'it@example.com, manager@example.com';
  try {
    await h.service.observe({ _id: 'device1' }, config, []);
    await h.service.observe({ _id: 'device1' }, config, []);
    h.reject(['manager@example.com']);
    await h.service.deliver(config, []);
    const item = [...h.queue.values()][0];
    assert.deepEqual([...item.deliveredTo], ['it@example.com']);
    assert.equal(item.status, 'PENDING');
    item.nextAttemptAt = new Date(0);
    h.reject([]);
    await h.service.deliver(config, []);
    assert.deepEqual([...h.sent[1].to], ['manager@example.com']);
    assert.equal(item.status, 'SENT');
  } finally {
    config.recipient_emails = saved;
  }
});
test('expired sending leases are recovered and exhausted retries become failed', async () => {
  const h = harness();
  await h.service.observe({ _id: 'device1' }, config, []);
  await h.service.observe({ _id: 'device1' }, config, []);
  const item = [...h.queue.values()][0];
  Object.assign(item, { status: 'SENDING', lockedUntil: new Date(0), attempts: 5 });
  await h.service.deliver(config, []);
  assert.equal(item.status, 'FAILED');
  assert.equal(h.sent.length, 0);
});
test('generic settings responses redact SMTP secrets recursively and block nested writes', async () => {
  const middleware = require('../middlewares/softwareEmailSettings');
  const safe = middleware.sanitize({
    result: [{ settingKey: 'smtp_pass', settingValue: 'test-secret' }],
    smtp_pass: 'test-secret',
  });
  assert.ok(!JSON.stringify(safe).includes('test-secret'));
  const Setting = require('../models/coreModels/Setting');
  const document = new Setting({ settingCategory: 'email_settings', settingKey: 'smtp_pass', settingValue: 'test-secret' });
  const sanitized = middleware.sanitize({ result: document }).result;
  assert.equal(sanitized.settingKey, 'smtp_pass');
  assert.equal(sanitized.settingValue, '');
  assert.equal(String(sanitized._id), String(document._id));
  assert.ok(!JSON.stringify(sanitized).includes('test-secret'));
  let status,
    response,
    next = false;
  const res = {
    status(value) {
      status = value;
      return this;
    },
    json(value) {
      response = value;
    },
  };
  await middleware(
    {
      method: 'PATCH',
      path: '/updateManySetting',
      body: { settings: [{ settingKey: 'SMTP_HOST', settingValue: 'attacker.example.com' }] },
    },
    res,
    () => {
      next = true;
    }
  );
  assert.equal(status, 403);
  assert.equal(response.success, false);
  assert.equal(next, false);
});
test('device hooks enqueue inventory and license changes, but not heartbeats or rejected writes', () => {
  const source = fs.readFileSync(path.join(__dirname, '../models/appModels/Device.js'), 'utf8');
  const hooks = { pre: {}, post: {} },
    queued = [];
  const deviceSchema = {
    pre: (name, handler) => {
      hooks.pre[name] = handler;
    },
    post: (name, handler) => {
      hooks.post[name] = handler;
    },
    plugin() {},
  };
  vm.runInNewContext(source.slice(source.indexOf('const softwareMailFields')), {
    deviceSchema,
    module: { exports: {} },
    mongoose: { model() {} },
    require(name) {
      return name.includes('softwareAlertEmail') ? { enqueue: (id) => queued.push(id) } : () => {};
    },
  });
  const document = {
    _id: 'device1',
    $locals: {},
    isNew: false,
    isModified: (field) => field === 'licensedSoftware',
  };
  hooks.pre.save.call(document, () => {});
  hooks.post.save(document);
  assert.equal(queued.length, 1);
  const query = (update) => ({ getUpdate: () => update, getFilter: () => ({ _id: 'device1' }) });
  hooks.post.updateOne.call(query({ $set: { lastSeen: new Date(), isOnline: true } }), {
    matchedCount: 1,
  });
  assert.equal(queued.length, 1);
  hooks.post.updateOne.call(query({ $set: { program: [] } }), { matchedCount: 0 });
  assert.equal(queued.length, 1);
  hooks.post.findOneAndUpdate.call(query({ $set: { infringingSoftware: [] } }), { _id: 'device1' });
  assert.equal(queued.length, 2);
});
