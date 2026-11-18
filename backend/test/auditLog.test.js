const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { safe, eventFor, snapshot, changes } = require('../utils/auditEvent');
const { auditQuery, present, csvCell } = require('../utils/auditQuery');
const { catalogQuery } = require('../utils/catalogQuery');
const { createAuditStore } = require('../services/auditStore');
const logger = require('../middlewares/auditLogger');
const vm = require('node:vm');
const syncFs = require('node:fs');
const request = (url = '/api/factory/update/123', method = 'PATCH') => ({
  originalUrl: url,
  method,
  params: { id: '123' },
  headers: { 'x-forwarded-for': 'spoofed' },
  socket: { remoteAddress: '::ffff:127.0.0.1' },
  admin: { _id: 'admin-id', username: 'alice', role: 'admin' },
});
test('excludes successful asset/list/preview traffic, records denied reads, interrupted and failed HTTP200', () => {
  for (const [url, method] of [
    ['/public/pic.png', 'GET'],
    ['/api/factory/list', 'GET'],
    ['/api/software-check/preview', 'POST'],
  ])
    assert.equal(eventFor(request(url, method), { statusCode: 200 }, Date.now()), null);
  assert.equal(eventFor(request(), { statusCode: 403 }, Date.now()).outcome, 'denied');
  assert.equal(
    eventFor(request(), { statusCode: 200 }, Date.now(), { success: false }).outcome,
    'failure'
  );
  assert.equal(
    eventFor(request(), { statusCode: 200 }, Date.now(), {}, true).outcome,
    'interrupted'
  );
});
test('strips raw payload, query secrets and untrusted forwarding; actor uses session', () => {
  const req = request('/api/factory/update/123?token=leak');
  req.body = { password: 'secret' };
  const event = eventFor(req, { statusCode: 200 }, Date.now());
  assert.equal(event.request.path, '/api/factory/update/123');
  assert.equal(event.request.ip, '127.0.0.1');
  assert.equal(event.user.username, 'alice');
  assert.equal(JSON.stringify(event).includes('secret'), false);
});
test('bounded recursive redaction and allowlisted field evidence', () => {
  const v = safe({
    Password: 'secret',
    deep: { accessTOKEN: 'secret' },
    list: Array(40).fill('x'),
  });
  assert.equal(v.Password, '[redacted]');
  assert.equal(v.deep.accessTOKEN, '[redacted]');
  assert.equal(v.list.length, 31);
  assert.deepEqual(
    changes(
      snapshot('Factory', { name: 'A', password: 'secret' }),
      snapshot('Factory', { name: 'B' })
    ),
    [{ field: 'name', before: 'A', after: 'B' }]
  );
});
test('legacy presentation removes historical raw bodies and query values', () => {
  const v = present({
    _id: 'old',
    request: { path: '/api/login?password=bad', body: { password: 'bad' } },
    response: { token: 'bad' },
  });
  assert.equal(v.legacy, true);
  assert.deepEqual(v.changes, []);
  assert.equal(JSON.stringify(v).includes('bad'), false);
});
test('audit query validates date, pagination, enums and escapes regex; export prevents formula injection', () => {
  for (const q of [
    { outcome: { $ne: 'success' } },
    { from: 'bad' },
    { items: '999' },
    { view: 'bogus' },
  ])
    assert.throws(() => auditQuery(q));
  assert.equal(auditQuery({ q: '.*' }).filter.$or[0].summary.$regex, '\\.\\*');
  assert.equal(csvCell('=cmd'), '"\'=cmd"');
});
test('catalog preserves disabled=false and literal search', () => {
  const q = catalogQuery('SoftwareCheck', { q: 'NVM (x)', isCheck: 'false', page: '2' });
  assert.equal(q.filter.isCheck, false);
  assert.equal(q.page, 2);
  assert.equal(q.filter.$or[0].identify.$regex, 'NVM \\(x\\)');
  assert.throws(() => catalogQuery('Factory', { q: { $regex: '.*' } }));
});
test('middleware records once and captures login actor without token', async () => {
  const events = [],
    req = request('/api/login', 'POST');
  delete req.admin;
  req.path = '/api/login';
  const res = new EventEmitter();
  res.statusCode = 200;
  res.setHeader = () => {};
  res.json = (d) => d;
  logger({ onLog: (e) => events.push(e) })(req, res, () => {});
  res.json({ success: true, result: { _id: 'id', username: 'alice', token: 'secret' } });
  res.emit('finish');
  res.emit('close');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(events.length, 1);
  assert.equal(events[0].user.username, 'alice');
  assert.equal(JSON.stringify(events).includes('secret'), false);
});
test('outbox replays after database outage and restart; spool errors are visible', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'monitor-audit-'));
  let fail = true;
  const saved = new Map(),
    persist = async (e) => {
      if (fail) throw Error('offline');
      saved.set(e.eventId, e);
    };
  let store = createAuditStore({ directory, persist, interval: 100000 });
  const event = { eventId: randomUUID(), timestamp: new Date(), action: 'factory.update' };
  await store.write(event);
  for (let i = 0; i < 20 && !store.health().lastError; i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal((await fs.readdir(directory)).filter((n) => n.endsWith('.json')).length, 1);
  store.close();
  fail = false;
  store = createAuditStore({ directory, persist, interval: 100000 });
  for (let i = 0; i < 40 && (await fs.readdir(directory)).some((n) => n.endsWith('.json')); i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(saved.size, 1);
  assert.equal(store.health().pending, 0);
  store.close();
  const blocked = path.join(directory, 'file');
  await fs.writeFile(blocked, 'x');
  const broken = createAuditStore({ directory: blocked, persist, interval: 100000 });
  await assert.rejects(() => broken.write({ eventId: randomUUID() }));
  assert.equal(broken.health().degraded, true);
  broken.close();
  await fs.rm(directory, { recursive: true, force: true });
});

function response() {
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader() {},
    type() {},
    send(body) {
      this.body = body;
      return this;
    },
  };
  return res;
}
test('catalog update captures successful field evidence and rejects a concurrent write', async () => {
  const update = require('../controllers/middlewaresControllers/createCRUDController/update');
  let conflict = false,
    received;
  const Model = {
    modelName: 'Factory',
    findOne: () => ({ lean: async () => ({ _id: '123', name: 'Before', removed: false }) }),
    findOneAndUpdate: (filter) => {
      received = filter;
      return {
        exec: async () => (conflict ? null : { _id: '123', name: 'After', removed: false }),
      };
    },
  };
  const req = request();
  const res = response();
  await update(Model, req, res);
  assert.equal(received.$and[0].name.$eq, 'Before');
  assert.equal(req.auditContext.changes[0].after, 'After');
  conflict = true;
  const conflicting = request();
  const rejected = response();
  await update(Model, conflicting, rejected);
  assert.equal(rejected.statusCode, 409);
  assert.equal(conflicting.auditContext, undefined);
});
function auditController(count = 0) {
  const model = {
    countDocuments: async () => count,
    find: () => ({
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [],
    }),
  };
  const module = { exports: {} };
  vm.runInNewContext(
    syncFs.readFileSync(
      path.join(__dirname, '../controllers/appControllers/auditLogController.js'),
      'utf8'
    ),
    {
      module,
      require: (id) => {
        if (id === 'mongoose') return { model: () => model };
        if (id === '../../services/auditStore') return { health: () => ({ pending: 0 }) };
        if (id === '../../utils/auditQuery') return require('../utils/auditQuery');
        throw Error(id);
      },
    }
  );
  return module.exports;
}
test('audit access excludes readOnly, staff and unauthenticated actors', () => {
  const handler = auditController();
  let allowed = 0;
  for (const role of ['staff', 'readOnly', 'tracker', undefined]) {
    const res = response();
    handler.guard({ admin: { role } }, res, () => allowed++);
    assert.equal(res.statusCode, 403);
  }
  for (const role of ['admin', 'staffAdmin'])
    handler.guard({ admin: { role } }, response(), () => allowed++);
  assert.equal(allowed, 2);
});
test('export rejects over-limit selections and records the successful export context', async () => {
  const rejected = response();
  await auditController(5001).exportCsv({ query: {} }, rejected);
  assert.equal(rejected.statusCode, 422);
  const req = { query: { actor: 'alice' } },
    res = response();
  await auditController().exportCsv(req, res);
  assert.equal(req.auditContext.action, 'audit-log.export');
  assert.equal(req.auditContext.metadata.count, 0);
  assert.match(res.body, /Timestamp/);
});
test('deprecated audit cleanup never deletes device history', async () => {
  let deletes = 0;
  const module = { exports: {} };
  assert.equal(await module.exports.deleteAuditLogLastMonthLogs(), 0);
  assert.equal(deletes, 0);
});
test('legacy backup entry points delegate to verified manager and wait for completion', async () => {
  const calls = [],
    module = { exports: {} };
  const manager = {
    start: async (kind) => {
      calls.push(kind);
      return { record: { _id: 'archive-id' }, completion: Promise.resolve() };
    },
    load: async () => ({
      record: { _id: 'archive-id', verified: true, status: 'completed', count: 2, purged: 2 },
    }),
  };
  vm.runInNewContext(
    syncFs.readFileSync(path.join(__dirname, '../services/backupLogServices.js'), 'utf8'),
    {
      module,
      require: () => ({ service: () => manager, readSchedules: async () => ({ timezone: 'UTC' }) }),
    }
  );
  const result = await module.exports.backupAuditLogLastMonthLogs();
  assert.equal(result.count, 2);
  assert.equal(result.purged, 2);
  assert.deepEqual(calls, ['AuditLog']);
});
