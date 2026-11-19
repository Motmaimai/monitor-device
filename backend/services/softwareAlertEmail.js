const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const { randomUUID } = require('node:crypto');
const mail = require('../utils/softwareEmail');
const matcher = require('../utils/softwareHelper');
const model = (name) => mongoose.model(name);
async function configuration() {
  const rows = await model('Setting')
    .find({ settingKey: { $in: mail.KEYS }, removed: false, enabled: true })
    .lean();
  return {
    ...mail.DEFAULTS,
    ...Object.fromEntries(rows.map((row) => [row.settingKey, row.settingValue])),
  };
}
function transport(config) {
  return nodemailer.createTransport({
    host: config.smtp_host,
    port: config.smtp_port,
    secure: config.smtp_security === 'tls',
    requireTLS: config.smtp_security === 'starttls',
    auth: { user: config.smtp_user, pass: config.smtp_pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}
function delta(previous, current) {
  const keys = new Set(previous);
  return current.filter((row) => !keys.has(mail.findingKey(row)));
}
async function observe(device, config, checks) {
  const State = model('SoftwareMailState');
  const findings = mail.eligible(
    config,
    matcher.evaluateSoftware(device.program || [], checks, device.licensedSoftware || []).violations
  );
  const id = String(device._id);
  await State.updateOne(
    { _id: id },
    { $setOnInsert: { revision: 0, activeKeys: [], outbox: [] } },
    { upsert: true }
  ).catch((error) => {
    if (error.code !== 11000) throw error;
  });
  const state = await State.findById(id).lean();
  // Flush first: a crash between state update and queue insertion cannot lose an incident.
  for (const event of state.outbox || []) {
    await model('SoftwareAlertMail').updateOne(
      { key: event.key },
      { $setOnInsert: event },
      { upsert: true }
    );
    await State.updateOne({ _id: id }, { $pull: { outbox: { key: event.key } } });
  }
  const added = delta(state.activeKeys || [], findings);
  const activeKeys = findings.map(mail.findingKey);
  if (!added.length && JSON.stringify(activeKeys) === JSON.stringify(state.activeKeys)) return;
  const update = { $set: { activeKeys, lastDeviceUpdated: device.updated }, $inc: { revision: 1 } };
  if (added.length)
    update.$push = {
      outbox: {
        key: randomUUID(),
        device: device._id,
        payload: mail.payloadFor(device, added),
        recipients: mail.recipients(config.recipient_emails),
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: new Date(),
      },
    };
  const saved = await State.updateOne({ _id: id, revision: state.revision }, update);
  if (saved.modifiedCount && update.$push) {
    const event = update.$push.outbox;
    await model('SoftwareAlertMail').updateOne(
      { key: event.key },
      { $setOnInsert: event },
      { upsert: true }
    );
    await State.updateOne({ _id: id }, { $pull: { outbox: { key: event.key } } });
  }
}
async function deliver(config, checks) {
  const Mail = model('SoftwareAlertMail');
  const owner = randomUUID();
  for (let n = 0; n < 10; n++) {
    const now = new Date();
    const item = await Mail.findOneAndUpdate(
      {
        $or: [
          { status: 'PENDING', nextAttemptAt: { $lte: now } },
          { status: 'SENDING', lockedUntil: { $lte: now } },
        ],
      },
      {
        $set: { status: 'SENDING', lockedBy: owner, lockedUntil: new Date(Date.now() + 120000) },
        $inc: { attempts: 1 },
      },
      { new: true }
    ).lean();
    if (!item) break;
    const filter = { _id: item._id, lockedBy: owner, status: 'SENDING' };
    let smtp;
    try {
      config = await configuration();
      checks = await matcher.loadSoftwareChecks();
      if (item.attempts > 5) {
        await Mail.updateOne(filter, { $set: { status: 'FAILED', errorCode: 'RETRY_LIMIT' } });
        continue;
      }
      const device = await model('Device').findOne({ _id: item.device, removed: false }).lean();
      const keys = new Set(item.payload.findingKeys);
      const findings = device
        ? mail
            .eligible(
              config,
              matcher.evaluateSoftware(device.program || [], checks, device.licensedSoftware || [])
                .violations
            )
            .filter((row) => keys.has(mail.findingKey(row)))
        : [];
      const recipients = (item.recipients || []).filter(
        (address) =>
          mail.recipients(config.recipient_emails).includes(address) &&
          !(item.deliveredTo || []).includes(address)
      );
      if (!findings.length || !recipients.length) {
        await Mail.updateOne(filter, {
          $set: { status: item.deliveredTo?.length ? 'SENT' : 'SKIPPED' },
        });
        continue;
      }
      const payload = mail.payloadFor(device, findings, item.payload.detectedAt);
      for (const [field, name] of [
        ['factory', 'Factory'],
        ['part', 'Part'],
      ]) {
        const ref = device.info?.[field];
        if (ref)
          payload[field + 'Name'] = (
            await model(name)
              .findById(ref._id || ref)
              .select('name')
              .lean()
          )?.name;
      }
      smtp = transport(config);
      const result = await smtp.sendMail({
        from: { name: config.alert_email_brand, address: config.smtp_user },
        to: recipients,
        messageId: `<${item.key}@ittracking.local>`,
        ...mail.render(payload, config),
      });
      const accepted = (result.accepted || []).map(String);
      await Mail.updateOne(filter, { $addToSet: { deliveredTo: { $each: accepted } } });
      if (recipients.some((address) => !accepted.includes(address)))
        throw Object.assign(new Error(), { code: 'RECIPIENT_REJECTED' });
      await Mail.updateOne(filter, {
        $set: { status: 'SENT', sentAt: new Date(), errorCode: null },
      });
    } catch (error) {
      const code = /^[A-Z_]{2,40}$/.test(error.code || '') ? error.code : 'DELIVERY_FAILED';
      await Mail.updateOne(filter, {
        $set: {
          status: item.attempts >= 5 ? 'FAILED' : 'PENDING',
          errorCode: code,
          nextAttemptAt: new Date(Date.now() + Math.min(3600000, 60000 * 2 ** item.attempts)),
        },
      });
    } finally {
      smtp?.close();
    }
  }
}
let timer,
  running = false,
  indexesReady = false;
async function tick() {
  if (running || mongoose.connection.readyState !== 1) return;
  running = true;
  try {
    if (!indexesReady) {
      await model('SoftwareAlertMail').init();
      await model('SoftwareMailState').init();
      indexesReady = true;
    }
    const config = await configuration();
    if (!config.alert_email_enabled) {
      await model('SoftwareMailState').updateMany(
        { 'activeKeys.0': { $exists: true } },
        { $set: { activeKeys: [] }, $inc: { revision: 1 } }
      );
      await model('SoftwareAlertMail').updateMany(
        { status: 'PENDING' },
        { $set: { status: 'SKIPPED', errorCode: 'NOTIFICATIONS_DISABLED' } }
      );
      await model('SoftwareMailState').updateMany(
        { 'outbox.0': { $exists: true } },
        { $set: { outbox: [] }, $inc: { revision: 1 } }
      );
      return;
    }
    const checks = await matcher.loadSoftwareChecks();
    // Cursor bounds memory and also discovers incidents missed during an application restart.
    for await (const device of model('Device')
      .find({ removed: false })
      .select(
        'program licensedSoftware infringingSoftware osInfo info networkInterfaces primaryMac updated'
      )
      .lean()
      .cursor())
      await observe(device, config, checks);
    if (config.alert_email_enabled) await deliver(config, checks);
  } catch (error) {
    console.error('[SOFTWARE MAIL] Worker failed', error.code || 'WORKER_FAILED');
  } finally {
    running = false;
  }
}
function start() {
  if (!timer) {
    timer = setInterval(tick, 60000);
    timer.unref();
    tick();
  }
}
function stop() {
  clearInterval(timer);
  timer = null;
}
const pending = new Set();
let draining = false;
function enqueue(id) {
  if (!id || pending.size >= 5000) return; // Periodic reconciliation covers overflow.
  pending.add(String(id));
  if (draining) return;
  draining = true;
  setImmediate(async () => {
    try {
      if (!indexesReady) {
        await model('SoftwareAlertMail').init();
        await model('SoftwareMailState').init();
        indexesReady = true;
      }
      while (pending.size) {
        const next = pending.values().next().value;
        pending.delete(next);
        const config = await configuration();
        if (!config.alert_email_enabled) continue;
        const device = await model('Device').findOne({ _id: next, removed: false }).lean();
        if (device) await observe(device, config, await matcher.loadSoftwareChecks());
      }
    } catch (error) {
      console.error(
        '[SOFTWARE MAIL] Queue deferred to reconciliation',
        error.code || 'QUEUE_FAILED'
      );
    } finally {
      draining = false;
    }
  });
}
module.exports = { configuration, transport, delta, observe, deliver, start, stop, enqueue };
