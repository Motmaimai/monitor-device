const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const syncFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { ObjectId, Long, Decimal128, Binary } = require('mongoose').mongo.BSON;
const codec = require('../services/backupArchive');
const { createBackupService, deletionFilter } = require('../services/backupManager');
const {
  parseMonthly,
  monthStart,
  occurrence,
  validateSettingEntries,
} = require('../utils/backupSchedule');
const NOW = new Date('2026-11-18T08:00:00.000Z');
const old = (extra = {}) => ({
  _id: new ObjectId(),
  created: new Date('2026-10-31T16:59:59Z'),
  device: new ObjectId(),
  value: 7,
  ...extra,
});
const get = (doc, key) => key.split('.').reduce((v, k) => v?.[k], doc);
function equal(a, b) {
  return codec.encode({ value: a }) === codec.encode({ value: b });
}
function match(doc, query) {
  return Object.entries(query).every(([key, value]) => {
    if (key === '$expr') return equal(doc, value.$eq[1].$literal);
    const current = get(doc, key);
    if (value && typeof value === 'object' && !(value instanceof Date) && !value._bsontype) {
      return Object.entries(value).every(([op, operand]) =>
        op === '$lt'
          ? current < operand
          : op === '$lte'
          ? current <= operand
          : op === '$gt'
          ? current > operand
          : op === '$ne'
          ? !equal(current, operand)
          : op === '$exists'
          ? (current !== undefined) === operand
          : op === '$in'
          ? operand.some((v) => equal(current, v))
          : equal(current, value)
      );
    }
    return equal(current, value);
  });
}
function set(doc, values) {
  for (const [key, value] of Object.entries(values)) {
    const parts = key.split('.');
    let target = doc;
    for (const part of parts.slice(0, -1)) target = target[part] ||= {};
    target[parts.at(-1)] = value;
  }
}
function memory(initial = []) {
  const docs = initial.slice();
  const api = {
    docs,
    calls: [],
    createIndex: async () => {},
    findOne: async (filter) => docs.find((doc) => match(doc, filter)) || null,
    insertOne: async (doc) => {
      docs.push({ ...doc });
      return { insertedId: doc._id };
    },
    updateOne: async (filter, update, options = {}) => {
      let doc = docs.find((d) => match(d, filter));
      if (!doc && options.upsert) {
        doc = { ...filter, ...update.$setOnInsert };
        docs.push(doc);
      }
      if (doc && update.$set) set(doc, update.$set);
      return { matchedCount: doc ? 1 : 0 };
    },
    updateMany: async (filter, update) => {
      for (const doc of docs.filter((d) => match(d, filter))) set(doc, update.$set);
      return {};
    },
    findOneAndUpdate: async (filter, update) => {
      let doc = docs.find((d) => match(d, filter));
      if (!doc && docs.some((d) => equal(d._id, filter._id))) {
        const e = Error('busy');
        e.code = 11000;
        throw e;
      }
      if (!doc) {
        doc = { _id: filter._id };
        docs.push(doc);
      }
      set(doc, update.$set);
      return doc;
    },
    countDocuments: async (filter) => docs.filter((d) => match(d, filter)).length,
    find: (filter) => {
      let values = docs.filter((d) => match(d, filter));
      const cursor = {
        sort() {
          return this;
        },
        batchSize() {
          return this;
        },
        skip(n) {
          values = values.slice(n);
          return this;
        },
        limit(n) {
          values = values.slice(0, n);
          return this;
        },
        toArray: async () => values,
        close: async () => {},
        async *[Symbol.asyncIterator]() {
          yield* values;
        },
      };
      return cursor;
    },
    bulkWrite: async (operations) => {
      api.calls.push(operations);
      let deletedCount = 0,
        upsertedCount = 0;
      for (const operation of operations) {
        if (operation.deleteOne) {
          const pos = docs.findIndex((d) => match(d, operation.deleteOne.filter));
          if (pos >= 0) {
            docs.splice(pos, 1);
            deletedCount++;
          }
        }
        if (operation.updateOne) {
          const { filter, update } = operation.updateOne;
          if (!docs.some((d) => match(d, filter))) {
            docs.push({ ...update.$setOnInsert });
            upsertedCount++;
          }
        }
      }
      return { deletedCount, upsertedCount };
    },
  };
  return api;
}
async function harness(t, documents = [old()], options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'monitor-backups-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const records = memory(),
    leases = memory(),
    DeviceHistory = memory(documents),
    AuditLog = memory([old({ action: 'factory.update' })]);
  const events = [],
    collections = { DeviceHistory, AuditLog };
  const manager = createBackupService({
    root,
    records,
    leases,
    collection: (kind) => collections[kind],
    now: () => new Date(NOW),
    audit: async (event) => events.push(event),
    ...options,
  });
  return { root, records, leases, DeviceHistory, AuditLog, events, manager };
}

test('monthly schedules reject frequent cron, invalid days, timezone and unauthorized changes', () => {
  assert.equal(parseMonthly('5 2 28 * *').day, 28);
  for (const v of ['* * * * *', '0 0 31 * *', '0 24 1 * *', '60 1 1 * *', {}, '0 0 1 * 1'])
    assert.throws(() => parseMonthly(v));
  assert.throws(
    () =>
      validateSettingEntries({ admin: { role: 'staff' } }, [
        { settingKey: 'backup_audit_log', settingValue: '0 0 1 * *' },
      ]),
    (e) => e.status === 403
  );
  assert.throws(() =>
    validateSettingEntries({ admin: { role: 'admin' } }, [
      { settingKey: 'backup_timezone', settingValue: 'invalid' },
    ])
  );
});
test('month boundary and next run are timezone-aware across year and February', () => {
  assert.equal(monthStart(NOW, 'Asia/Bangkok').toISOString(), '2026-10-31T17:00:00.000Z');
  assert.equal(
    monthStart(new Date('2026-12-31T18:00Z'), 'Asia/Bangkok').toISOString(),
    '2026-12-31T17:00:00.000Z'
  );
  assert.equal(
    occurrence(
      parseMonthly('30 1 28 * *'),
      'Asia/Bangkok',
      new Date('2026-02-28T20:00Z')
    ).toISOString(),
    '2026-03-27T18:30:00.000Z'
  );
});
test('canonical EJSON preserves ObjectId, Date, Int64, Decimal128 and binary', () => {
  const doc = old({
    big: Long.fromString('9223372036854775807'),
    decimal: Decimal128.fromString('123.456'),
    bytes: new Binary(Buffer.from([1, 2, 3])),
  });
  const decoded = codec.decode(codec.encode(doc));
  assert.equal(decoded._id.toHexString(), doc._id.toHexString());
  assert.equal(decoded.created.getTime(), doc.created.getTime());
  assert.equal(decoded.big.toString(), doc.big.toString());
  assert.equal(decoded.decimal.toString(), '123.456');
  assert.equal(decoded.bytes._bsontype, 'Binary');
});
test('backup verifies a durable archive before exact-match purge and keeps current-month data', async (t) => {
  const historical = old(),
    current = old({ created: new Date('2026-10-31T17:00:00Z') });
  const h = await harness(t, [historical, current]);
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  const saved = h.records.docs[0];
  assert.equal(saved.status, 'completed');
  assert.equal(saved.count, 1);
  assert.equal(saved.purged, 1);
  assert.equal(saved.verified, true);
  assert.equal(h.DeviceHistory.docs.length, 1);
  assert.equal(h.DeviceHistory.docs[0]._id.toString(), current._id.toString());
  assert.equal(h.AuditLog.docs.length, 1);
  assert.equal(h.events[0].action, 'backup.completed');
  const loaded = await h.manager.load(saved._id);
  await codec.verify(loaded.file, loaded.manifest);
  assert.ok(h.DeviceHistory.calls[0][0].deleteOne.filter.$expr);
  assert.deepEqual(deletionFilter(historical).$expr.$eq[0], '$$ROOT');
});
test('restore preserves BSON and dates, never overwrites existing data and is repeatable', async (t) => {
  const original = old({ big: Long.fromString('9007199254740993') }),
    h = await harness(t, [original]);
  const backup = await h.manager.start('DeviceHistory');
  await backup.completion;
  const restoration = await h.manager.restore(backup.record._id, { username: 'admin' });
  await restoration.completion;
  assert.equal(h.DeviceHistory.docs.length, 1);
  assert.equal(h.DeviceHistory.docs[0].created.getTime(), original.created.getTime());
  assert.equal(h.DeviceHistory.docs[0].big.toString(), original.big.toString());
  h.DeviceHistory.docs[0].value = 999;
  const repeat = await h.manager.restore(backup.record._id);
  await repeat.completion;
  assert.equal(h.DeviceHistory.docs[0].value, 999);
  assert.equal(h.DeviceHistory.docs.length, 1);
  assert.equal(h.records.docs[0].restore.skipped, 1);
  assert.equal(h.records.docs[0].restore.inserted, 0);
});
test('failed archive verification never deletes source documents', async (t) => {
  const h = await harness(t, [old()], {
    io: {
      ...codec,
      verify: async () => {
        throw Error('checksum mismatch');
      },
    },
  });
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.DeviceHistory.docs.length, 1);
  assert.equal(h.DeviceHistory.calls.length, 0);
  assert.equal(h.records.docs[0].status, 'failed');
  assert.equal(h.records.docs[0].verified, false);
});
test('write failure retains the source database and reports failure', async (t) => {
  const h = await harness(t, [old()], {
    io: {
      ...codec,
      writeArchive: async () => {
        const e = Error('disk full');
        e.code = 'ENOSPC';
        throw e;
      },
    },
  });
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.DeviceHistory.calls.length, 0);
  assert.equal(h.records.docs[0].status, 'failed');
  assert.equal(h.events[0].outcome, 'failure');
});
test('concurrent changes after copying prevent deletion of the changed document', async (t) => {
  const document = old();
  const h = await harness(t, [document], {
    io: {
      ...codec,
      verify: async (...args) => {
        await codec.verify(...args);
        document.value = 999;
      },
    },
  });
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.DeviceHistory.docs.length, 1);
  assert.equal(h.records.docs[0].purged, 0);
  assert.equal(h.records.docs[0].retained, 1);
});
test('corrupt restore file fails before any database writes', async (t) => {
  const h = await harness(t);
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  const loaded = await h.manager.load(job.record._id);
  await fs.appendFile(loaded.file, 'CORRUPTION');
  const before = h.DeviceHistory.calls.length;
  const restore = await h.manager.restore(job.record._id);
  await restore.completion;
  assert.equal(h.DeviceHistory.calls.length, before);
  assert.equal(h.records.docs[0].restore.status, 'failed');
});
test('global lease prevents concurrent backup/restore and monthly completion prevents duplicate scheduled runs', async (t) => {
  const h = await harness(t);
  const first = await h.manager.start('DeviceHistory', { scheduledPeriod: '2026-11' });
  await assert.rejects(
    () => h.manager.start('AuditLog'),
    (e) => e.status === 409
  );
  await first.completion;
  const second = await h.manager.start('DeviceHistory', { scheduledPeriod: '2026-11' });
  assert.equal(second.skipped, true);
  assert.equal(h.records.docs.length, 1);
});
test('partial purge failure leaves verified archive available to restore', async (t) => {
  const h = await harness(t, [old(), old()]);
  const real = h.DeviceHistory.bulkWrite;
  h.DeviceHistory.bulkWrite = async (operations) => {
    await real(operations.slice(0, 1));
    throw Error('connection lost');
  };
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.records.docs[0].status, 'failed');
  assert.equal(h.records.docs[0].verified, true);
  h.DeviceHistory.bulkWrite = real;
  const restore = await h.manager.restore(job.record._id);
  await restore.completion;
  assert.equal(h.DeviceHistory.docs.length, 2);
  assert.equal(h.records.docs[0].restore.status, 'completed');
});
test('legacy JSON parser handles nested objects, escaped quotes and empty arrays; rejects incomplete files', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'monitor-legacy-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const docs = [{ _id: 'x', value: 'a"}b[\\', nested: [{ a: [1, 2] }] }];
  const file = path.join(directory, 'old.gz');
  await fs.writeFile(file, zlib.gzipSync(JSON.stringify(docs)));
  const result = [];
  for await (const doc of codec.legacyDocuments(file, 'array')) result.push(doc);
  assert.deepEqual(result, docs);
  await fs.writeFile(file, zlib.gzipSync('[]'));
  const empty = [];
  for await (const doc of codec.legacyDocuments(file, 'array')) empty.push(doc);
  assert.equal(empty.length, 0);
  await fs.writeFile(file, zlib.gzipSync('[{"_id":"a"}'));
  await assert.rejects(async () => {
    for await (const doc of codec.legacyDocuments(file, 'array')) void doc;
  });
});
test('legacy archives are discovered, streamed into managed format and restored without deleting the source', async (t) => {
  const legacy = await fs.mkdtemp(path.join(os.tmpdir(), 'monitor-old-backup-'));
  t.after(() => fs.rm(legacy, { recursive: true, force: true }));
  const file = path.join(legacy, 'logs-2025-11.json.gz');
  await fs.writeFile(file, zlib.gzipSync('[{"_id":"old-id","name":"old"}]'));
  const h = await harness(t, [], { legacyDirectories: [legacy] });
  const list = await h.manager.list();
  assert.equal(list.result.length, 1);
  assert.equal(list.result[0].format, 'legacy-array');
  assert.equal(list.result[0].legacySource, undefined);
  const job = await h.manager.importLegacy(list.result[0]._id);
  await job.completion;
  assert.equal(h.records.docs[0].verified, true);
  assert.equal(h.DeviceHistory.calls.length, 0);
  assert.equal(syncFs.existsSync(file), true);
  const restore = await h.manager.restore(list.result[0]._id);
  await restore.completion;
  assert.equal(h.DeviceHistory.docs[0]._id, 'old-id');
});
test('invalid collections and path traversal IDs are rejected before any database operation', async (t) => {
  const h = await harness(t);
  await assert.rejects(() => h.manager.start('Admin'));
  await assert.rejects(() => h.manager.restore('../outside'));
  await assert.rejects(() => h.manager.importLegacy('bad'));
  assert.equal(h.DeviceHistory.calls.length, 0);
});
const vm = require('node:vm');
test('cron rescheduling supports installed node-cron API and serializes simultaneous saves', async () => {
  const module = { exports: {} },
    scheduled = [];
  let reads = 0,
    stops = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const manager = { init: async () => {}, recover: async () => {} };
  const config = {
    timezone: 'Asia/Bangkok',
    DeviceHistory: { ...parseMonthly('0 0 1 * *') },
    AuditLog: { ...parseMonthly('0 1 1 * *') },
  };
  vm.runInNewContext(syncFs.readFileSync(path.join(__dirname, '../cron.js'), 'utf8'), {
    module,
    console: { log() {}, error() {} },
    Date,
    Promise,
    require: (id) => {
      if (id === './utils/softwareHelper') return {};
      if (id === 'node-cron')
        return {
          schedule: (expression) => {
            scheduled.push(expression);
            return { stop: () => stops++ };
          },
        };
      if (id === 'axios') return {};
      if (id === 'mongoose') return { model: () => ({}) };
      if (id === './utils/deviceStatus') return { ONLINE_WINDOW_MS: 600000 };
      if (id === './services/backupSchedules')
        return {
          readSchedules: async () => {
            reads++;
            if (reads === 1) await gate;
            return config;
          },
        };
      if (id === './services/backupManager') return { service: () => manager };
      throw Error(id);
    },
  });
  const cron = module.exports;
  cron.runMonthlyBackup = async () => {};
  const first = cron.startBackupJobs();
  const second = cron.startBackupJobs();
  release();
  await Promise.all([first, second]);
  assert.equal(reads, 2);
  assert.equal(scheduled.length, 6);
  assert.equal(stops, 3);
});
test('backup controller rejects non-administrator roles', () => {
  const module = { exports: {} };
  vm.runInNewContext(
    syncFs.readFileSync(
      path.join(__dirname, '../controllers/appControllers/backupController.js'),
      'utf8'
    ),
    {
      module,
      exports: module.exports,
      require: (id) => {
        if (id === '../../services/backupManager') return { TYPES: ['DeviceHistory', 'AuditLog'] };
        if (id === '../../services/backupSchedules') return {};
        if (id === '../../utils/catalogQuery') return require('../utils/catalogQuery');
        throw Error(id);
      },
    }
  );
  for (const role of ['staff', 'readOnly', 'tracker', undefined]) {
    const res = {
      status(code) {
        this.code = code;
        return this;
      },
      json() {},
    };
    module.exports.guard({ admin: { role } }, res, () => assert.fail('Unauthorized access'));
    assert.equal(res.code, 403);
  }
  let allowed = 0;
  for (const role of ['admin', 'staffAdmin'])
    module.exports.guard({ admin: { role } }, {}, () => allowed++);
  assert.equal(allowed, 2);
});
test('lease loss interrupts work before purge; catalog recovery preserves archives', async (t) => {
  const h = await harness(t, [old()], {
    io: {
      ...codec,
      verify: async (...args) => {
        await codec.verify(...args);
        h.leases.docs[0].expiresAt = new Date(0);
      },
    },
  });
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.DeviceHistory.calls.length, 0);
  assert.equal(h.records.docs[0].status, 'failed');
});
test('schedule settings are stored atomically and reject invalid values before writes', async () => {
  const module = { exports: {} },
    docs = [],
    calls = [];
  let restarted = 0;
  const settings = {
    find: () => ({ lean: async () => docs }),
    updateOne: async (filter, update) => {
      calls.push({ filter, update });
      docs.splice(0, docs.length, {
        settingKey: 'backup_configuration',
        settingValue: update.$set.settingValue,
      });
    },
  };
  vm.runInNewContext(
    syncFs.readFileSync(path.join(__dirname, '../services/backupSchedules.js'), 'utf8'),
    {
      module,
      process: { env: {} },
      Date,
      require: (id) => {
        if (id === 'mongoose') return { model: () => settings };
        if (id === '../utils/backupSchedule') return require('../utils/backupSchedule');
        if (id === '../cron') return { jobs: {}, startBackupJobs: async () => restarted++ };
        throw Error(id);
      },
    }
  );
  const api = module.exports;
  await assert.rejects(() =>
    api.saveSchedules({ timezone: 'UTC', DeviceHistory: { day: 31, hour: 0, minute: 0 } })
  );
  assert.equal(calls.length, 0);
  const result = await api.saveSchedules({
    timezone: 'Asia/Bangkok',
    DeviceHistory: { day: 2, hour: 3, minute: 4 },
    AuditLog: { day: 3, hour: 4, minute: 5 },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].filter.settingKey, 'backup_configuration');
  assert.equal(restarted, 1);
  assert.equal(result.DeviceHistory.cron, '4 3 2 * *');
  assert.equal(result.AuditLog.cron, '5 4 3 * *');
  assert.equal(result.timezone, 'Asia/Bangkok');
});
test('purge and restore use bounded batches for a larger snapshot set', async (t) => {
  const h = await harness(
    t,
    Array.from({ length: 80 }, () => old())
  );
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.DeviceHistory.docs.length, 0);
  assert.equal(h.records.docs[0].count, 80);
  assert.equal(h.DeviceHistory.calls.length, 4);
  assert.ok(h.DeviceHistory.calls.every((ops) => ops.length <= 25));
  const restore = await h.manager.restore(job.record._id);
  await restore.completion;
  assert.equal(h.DeviceHistory.docs.length, 80);
});
test('BSON-incompatible document content fails before a destructive purge', async (t) => {
  const h = await harness(t, [old({ value: { $numberLong: '7' } })]);
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  assert.equal(h.records.docs[0].status, 'failed');
  assert.equal(h.DeviceHistory.calls.length, 0);
  assert.equal(h.DeviceHistory.docs.length, 1);
});
test('archive manifests rebuild a missing catalog and still allow restore', async (t) => {
  const h = await harness(t);
  const job = await h.manager.start('DeviceHistory');
  await job.completion;
  h.records.docs.length = 0;
  const recovered = createBackupService({
    root: h.root,
    records: h.records,
    leases: h.leases,
    collection: (kind) => h[kind],
    now: () => new Date(NOW),
  });
  const list = await recovered.list();
  assert.equal(list.result.length, 1);
  assert.equal(list.result[0].verified, true);
  assert.equal(list.result[0].status, 'interrupted');
  const restore = await recovered.restore(job.record._id);
  await restore.completion;
  assert.equal(h.DeviceHistory.docs.length, 1);
});
