const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const archive = require('./backupArchive');
const { monthStart } = require('../utils/backupSchedule');
const TYPES = ['DeviceHistory', 'AuditLog'];
const RUNNING = ['queued', 'archiving', 'verifying', 'purging'];
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const concern = { writeConcern: { w: 'majority' } };
function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function deletionFilter(doc) {
  return { _id: doc._id, $expr: { $eq: ['$$ROOT', { $literal: doc }] } };
}
function createBackupService({
  root,
  records,
  leases,
  collection,
  hydrate = (_, doc) => doc,
  audit = async () => {},
  legacyDirectories = [],
  now = () => new Date(),
  io = archive,
}) {
  const archive = io;
  root = path.resolve(root);
  let initialized;
  const dirFor = (id) => {
    if (!UUID.test(id)) fail('Invalid backup ID');
    return path.join(root, id);
  };
  const publicRecord = (doc) => {
    const { owner, legacySource, ...result } = doc;
    return result;
  };
  async function init() {
    if (!initialized)
      initialized = (async () => {
        await fs.mkdir(root, { recursive: true, mode: 0o700 });
        await records.createIndex({ created: -1, _id: -1 });
        await records.createIndex(
          { legacySource: 1 },
          { unique: true, partialFilterExpression: { legacySource: { $type: 'string' } } }
        );
        // Manifests make the archive catalog recoverable independently of the application DB.
        for (const entry of await fs.readdir(root, { withFileTypes: true })) {
          if (!entry.isDirectory() || !UUID.test(entry.name)) continue;
          try {
            const manifest = JSON.parse(
              await fs.readFile(path.join(dirFor(entry.name), 'manifest.json'), 'utf8')
            );
            if (
              manifest.id !== entry.name ||
              manifest.format !== 'ejsonl-gzip-v1' ||
              !TYPES.includes(manifest.kind)
            )
              continue;
            await records.updateOne(
              { _id: manifest.id },
              {
                $setOnInsert: {
                  ...manifest,
                  _id: manifest.id,
                  status: 'interrupted',
                  verified: true,
                  created: new Date(manifest.created),
                  updated: now(),
                  cutoff: manifest.cutoff ? new Date(manifest.cutoff) : null,
                  error: 'Catalog recovered from archive manifest; purge state unknown',
                },
              },
              { upsert: true, ...concern }
            );
          } catch (error) {
            if (error.code !== 'ENOENT')
              console.error(
                '[BACKUP] Could not recover archive catalog',
                entry.name,
                error.code || 'INVALID_MANIFEST'
              );
          }
        }
        for (const directory of legacyDirectories) {
          const entries = await fs
            .readdir(directory, { withFileTypes: true })
            .catch((e) => (e.code === 'ENOENT' ? [] : Promise.reject(e)));
          for (const entry of entries) {
            if (!entry.isFile()) continue;
            const kind = /^logs-(?:device-history-)?\d{4}-\d{1,2}\.json\.gz$/.test(entry.name)
              ? 'DeviceHistory'
              : /^logs-audit-log-\d{4}-\d{1,2}\.json\.gz$/.test(entry.name) ||
                /^audit-.*\.jsonl\.gz$/.test(entry.name)
              ? 'AuditLog'
              : null;
            if (!kind) continue;
            const source = path.join(directory, entry.name),
              stat = await fs.lstat(source);
            await records.updateOne(
              { legacySource: source },
              {
                $setOnInsert: {
                  _id: randomUUID(),
                  kind,
                  status: 'completed',
                  format: entry.name.endsWith('.jsonl.gz') ? 'legacy-jsonl' : 'legacy-array',
                  legacyName: entry.name,
                  legacySource: source,
                  bytes: stat.size,
                  created: stat.mtime,
                  updated: now(),
                  verified: false,
                  count: null,
                  purged: 0,
                },
              },
              { upsert: true, ...concern }
            );
          }
        }
      })().catch((error) => {
        initialized = null;
        throw error;
      });
    return initialized;
  }
  async function recover() {
    const active = await leases.findOne({ _id: 'backup-global', expiresAt: { $gt: now() } });
    // Age guard prevents a new worker started between the lease read and update
    // from being mistaken for the interrupted owner of the previous lease.
    const stale = { updated: { $lt: new Date(now().getTime() - 120000) } };
    const filter = active ? { owner: { $ne: active.owner } } : {};
    await records.updateMany(
      { status: { $in: RUNNING }, ...stale, ...filter },
      {
        $set: {
          status: 'interrupted',
          updated: now(),
          error: 'Worker interrupted; source data and completed archive are retained',
        },
      },
      concern
    );
    await records.updateMany(
      {
        'restore.status': 'running',
        ...stale,
        ...(active ? { 'restore.owner': { $ne: active.owner } } : {}),
      },
      {
        $set: {
          'restore.status': 'interrupted',
          'restore.error':
            'Worker interrupted; restore can be retried without overwriting existing records',
        },
      },
      concern
    );
  }
  async function lock(id, kind, operation) {
    const owner = randomUUID();
    try {
      const result = await leases.findOneAndUpdate(
        { _id: 'backup-global', expiresAt: { $lte: now() } },
        {
          $set: {
            owner,
            backupId: id,
            kind,
            operation,
            expiresAt: new Date(now().getTime() + 120000),
          },
        },
        { upsert: true, returnDocument: 'after', includeResultMetadata: false, ...concern }
      );
      if (!result) fail('Another backup or restore is running', 409);
    } catch (error) {
      if (error.code === 11000) fail('Another backup or restore is running', 409);
      throw error;
    }
    let lost,
      renewing = false;
    const renew = async () => {
      if (lost) throw lost;
      const result = await leases.updateOne(
        { _id: 'backup-global', owner, expiresAt: { $gt: now() } },
        { $set: { expiresAt: new Date(now().getTime() + 120000) } },
        concern
      );
      if (!result.matchedCount) {
        lost = new Error('Backup worker lease expired');
        throw lost;
      }
    };
    const timer = setInterval(async () => {
      if (renewing) return;
      renewing = true;
      try {
        await renew();
      } catch (error) {
        lost = error;
      } finally {
        renewing = false;
      }
    }, 20000);
    timer.unref();
    return {
      owner,
      check: renew,
      release: async () => {
        clearInterval(timer);
        await leases.updateOne(
          { _id: 'backup-global', owner },
          { $set: { expiresAt: new Date(0) } },
          concern
        );
      },
    };
  }
  async function update(id, values) {
    await records.updateOne({ _id: id }, { $set: { ...values, updated: now() } }, concern);
  }
  async function emit(record, action, outcome, metadata) {
    try {
      await audit({
        schemaVersion: 2,
        eventId: randomUUID(),
        timestamp: now(),
        created: now(),
        source: 'backup-worker',
        category: 'administration',
        action,
        outcome,
        severity: outcome === 'success' ? 'info' : 'warning',
        user: record.actor || {
          id: 'system:backup',
          username: 'system',
          name: 'Backup scheduler',
          role: 'system',
        },
        resource: { type: 'BackupRecord', id: record._id, label: record.kind },
        summary: action,
        metadata,
      });
    } catch (error) {
      console.error('[BACKUP] Audit delivery failed', error.code || 'AUDIT_UNAVAILABLE');
    }
  }
  async function processBatches(documents, callback, check) {
    let batch = [],
      bytes = 0;
    for await (const doc of documents) {
      const size = Buffer.byteLength(archive.encode(doc));
      if (batch.length && (batch.length >= 25 || bytes + size > 8 * 1024 * 1024)) {
        await check();
        await callback(batch);
        batch = [];
        bytes = 0;
      }
      batch.push(doc);
      bytes += size;
    }
    if (batch.length) {
      await check();
      await callback(batch);
    }
  }
  async function load(id) {
    const record = await records.findOne({ _id: id });
    if (!record) fail('Backup not found', 404);
    if (!record.verified || record.format !== 'ejsonl-gzip-v1')
      fail('This archive must be imported and verified first', 409);
    const directory = dirFor(id),
      manifestPath = path.join(directory, 'manifest.json'),
      file = path.join(directory, 'data.ejsonl.gz');
    if (
      (await fs.lstat(directory)).isSymbolicLink() ||
      !(await fs.lstat(file)).isFile() ||
      (await fs.lstat(file)).isSymbolicLink() ||
      (await fs.lstat(manifestPath)).isSymbolicLink()
    )
      fail('Unsafe archive path', 409);
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    if (
      manifest.id !== id ||
      manifest.kind !== record.kind ||
      manifest.format !== record.format ||
      manifest.sha256 !== record.sha256 ||
      manifest.count !== record.count ||
      manifest.bytes !== record.bytes
    )
      fail('Backup manifest does not match the catalog', 409);
    return { record, manifest, file };
  }
  async function work(record, lease, importing) {
    let cursor;
    try {
      await update(record._id, { status: 'archiving' });
      let documents;
      if (importing) {
        if (
          !legacyDirectories.includes(path.dirname(record.legacySource)) ||
          !(await fs.lstat(record.legacySource)).isFile() ||
          (await fs.lstat(record.legacySource)).isSymbolicLink()
        )
          fail('Invalid legacy source');
        async function* converted() {
          for await (const doc of archive.legacyDocuments(
            record.legacySource,
            record.format === 'legacy-jsonl' ? 'jsonl' : 'array'
          ))
            yield hydrate(record.kind, doc);
        }
        documents = converted();
      } else {
        const target = collection(record.kind);
        await target.createIndex({ created: 1, _id: 1 });
        cursor = target
          .find(
            { created: { $lt: record.cutoff } },
            { promoteValues: false, promoteLongs: false, readConcern: { level: 'majority' } }
          )
          .sort({ _id: 1 })
          .batchSize(100);
        documents = cursor;
      }
      let progress = 0,
        lastProgress = 0;
      async function* monitored() {
        for await (const doc of documents) {
          progress++;
          if (Date.now() - lastProgress > 3000) {
            await lease.check();
            await update(record._id, { count: progress });
            lastProgress = Date.now();
          }
          yield doc;
        }
      }
      const directory = dirFor(record._id),
        result = await archive.writeArchive(directory, monitored());
      const manifest = {
        id: record._id,
        kind: record.kind,
        format: 'ejsonl-gzip-v1',
        created: record.created,
        cutoff: record.cutoff || null,
        timezone: record.timezone,
        count: result.count,
        bytes: result.bytes,
        sha256: result.sha256,
        legacyName: record.legacyName || null,
        actor: record.actor || null,
        scheduledPeriod: record.scheduledPeriod || null,
      };
      await update(record._id, { status: 'verifying', count: result.count });
      await archive.verify(result.file, manifest, lease.check);
      await archive.atomicJson(path.join(directory, 'manifest.json'), manifest);
      await update(record._id, {
        verified: true,
        format: manifest.format,
        count: result.count,
        bytes: result.bytes,
        sha256: result.sha256,
        status: importing ? 'verifying' : 'purging',
      });
      let purged = 0;
      if (!importing)
        await processBatches(
          archive.readArchive(result.file),
          async (batch) => {
            const result = await collection(record.kind).bulkWrite(
              batch.map((doc) => ({
                deleteOne: { filter: deletionFilter(doc), collation: { locale: 'simple' } },
              })),
              { ordered: false, ...concern }
            );
            purged += result.deletedCount;
            await update(record._id, { purged });
          },
          lease.check
        );
      await update(record._id, {
        status: 'completed',
        completedAt: now(),
        purged,
        retained: importing ? 0 : manifest.count - purged,
        error: null,
      });
      await emit(record, importing ? 'backup.import-completed' : 'backup.completed', 'success', {
        count: manifest.count,
        purged,
        sha256: manifest.sha256,
      });
    } catch (error) {
      const message = String(error.message).slice(0, 300);
      await update(record._id, { status: 'failed', error: message }).catch(() => {});
      console.error('[BACKUP] Operation failed', record._id, error.code || message);
      await emit(record, importing ? 'backup.import-failed' : 'backup.failed', 'failure', {
        code: error.code || 'BACKUP_FAILED',
      });
    } finally {
      if (cursor) await cursor.close().catch(() => {});
      await lease.release().catch(() => {});
    }
  }
  async function start(kind, { actor = null, timezone = 'Asia/Bangkok', scheduledPeriod } = {}) {
    if (!TYPES.includes(kind)) fail('Invalid backup collection');
    await init();
    const id = randomUUID(),
      lease = await lock(id, kind, 'backup');
    try {
      if (
        scheduledPeriod &&
        (await records.findOne({
          kind,
          scheduledPeriod,
          status: 'completed',
          legacyName: { $exists: false },
        }))
      ) {
        await lease.release();
        return { skipped: true };
      }
      const record = {
        _id: id,
        kind,
        format: 'ejsonl-gzip-v1',
        status: 'queued',
        actor,
        timezone,
        scheduledPeriod,
        cutoff: monthStart(now(), timezone),
        created: now(),
        updated: now(),
        owner: lease.owner,
        count: 0,
        purged: 0,
        verified: false,
      };
      await records.insertOne(record, concern);
      // Keep the HTTP request short; progress and failure are persisted in the catalog.
      const completion = work(record, lease, false);
      completion.catch((error) =>
        console.error('[BACKUP] Worker failed', error.code || error.message)
      );
      return { record: publicRecord(record), completion };
    } catch (error) {
      await lease.release().catch(() => {});
      throw error;
    }
  }
  async function importLegacy(id, actor) {
    await init();
    dirFor(id);
    const record = await records.findOne({ _id: id });
    if (
      !record ||
      !record.legacySource ||
      !['legacy-array', 'legacy-jsonl'].includes(record.format)
    )
      fail('Legacy backup not found', 404);
    const lease = await lock(id, record.kind, 'import');
    try {
      const latest = await records.findOne({ _id: id });
      if (!latest || latest.format !== record.format || latest.verified)
        fail('Archive was already converted; refresh the list', 409);
      await update(id, {
        status: 'queued',
        owner: lease.owner,
        actor,
        error: null,
        verified: false,
        count: 0,
      });
      // An interrupted conversion may have left a partial managed artifact; preserve it under a distinct name.
      const directory = dirFor(id);
      if (await fs.stat(directory).catch(() => null)) {
        const preserved = directory + '.interrupted-' + Date.now();
        if (path.dirname(directory) !== root || path.dirname(preserved) !== root)
          fail('Unsafe conversion directory');
        await fs.rename(directory, preserved);
      }
      const completion = work({ ...record, actor }, lease, true);
      completion.catch(() => {});
      return { record: publicRecord({ ...record, status: 'queued' }), completion };
    } catch (error) {
      await lease.release().catch(() => {});
      throw error;
    }
  }
  async function restore(id, actor) {
    await init();
    dirFor(id);
    const entry = await records.findOne({ _id: id });
    if (!entry || !TYPES.includes(entry.kind)) fail('Backup not found', 404);
    const lease = await lock(id, entry.kind, 'restore');
    let loaded;
    try {
      loaded = await load(id);
      const state = {
        status: 'running',
        owner: lease.owner,
        startedAt: now(),
        inserted: 0,
        skipped: 0,
        processed: 0,
        actor,
      };
      await update(id, { restore: state });
      const completion = (async () => {
        try {
          await archive.verify(loaded.file, loaded.manifest, lease.check);
          if (loaded.record.kind === 'AuditLog')
            await collection('AuditLog').createIndex(
              { eventId: 1 },
              { unique: true, partialFilterExpression: { eventId: { $type: 'string' } } }
            );
          await processBatches(
            archive.readArchive(loaded.file),
            async (batch) => {
              let result;
              try {
                result = await collection(loaded.record.kind).bulkWrite(
                  batch.map((doc) => ({
                    updateOne: {
                      filter: { _id: doc._id },
                      update: { $setOnInsert: doc },
                      upsert: true,
                    },
                  })),
                  { ordered: false, ...concern }
                );
              } catch (error) {
                const failures = error.writeErrors || [];
                if (
                  failures.length &&
                  failures.every((e) => e.code === 11000) &&
                  !error.writeConcernErrors?.length &&
                  !error.writeConcernError &&
                  !error.result?.getWriteConcernError?.()
                )
                  result = error.result;
                else throw error;
              }
              const inserted = result.upsertedCount ?? result.result?.nUpserted ?? 0;
              state.inserted += inserted;
              state.skipped += batch.length - inserted;
              state.processed += batch.length;
              await update(id, { restore: state });
            },
            lease.check
          );
          state.status = 'completed';
          state.completedAt = now();
          await update(id, { restore: state });
          await emit({ ...loaded.record, actor }, 'backup.restore-completed', 'success', {
            inserted: state.inserted,
            skipped: state.skipped,
          });
        } catch (error) {
          state.status = 'failed';
          state.error = String(error.message).slice(0, 300);
          await update(id, { restore: state }).catch(() => {});
          await emit({ ...loaded.record, actor }, 'backup.restore-failed', 'failure', {
            processed: state.processed,
            code: error.code || 'RESTORE_FAILED',
          });
        } finally {
          await lease.release().catch(() => {});
        }
      })();
      completion.catch(() => {});
      return { record: publicRecord({ ...loaded.record, restore: state }), completion };
    } catch (error) {
      await lease.release().catch(() => {});
      throw error;
    }
  }
  async function list({ kind, page = 1, items = 20 } = {}) {
    await init();
    await recover();
    if (kind && !TYPES.includes(kind)) fail('Invalid backup collection');
    const filter = kind ? { kind } : {};
    const [result, count, active] = await Promise.all([
      records
        .find(filter)
        .sort({ created: -1, _id: -1 })
        .skip((page - 1) * items)
        .limit(items)
        .toArray(),
      records.countDocuments(filter),
      leases.findOne({ _id: 'backup-global', expiresAt: { $gt: now() } }),
    ]);
    return {
      result: result.map(publicRecord),
      pagination: { page, items, count },
      active: active
        ? {
            backupId: active.backupId,
            operation: active.operation,
            kind: active.kind,
            expiresAt: active.expiresAt,
          }
        : null,
    };
  }
  return { start, restore, importLegacy, list, init, recover, load };
}
let singleton;
function service() {
  if (!singleton) {
    const mongoose = require('mongoose');
    const base = path.resolve(__dirname, '..');
    singleton = createBackupService({
      root: process.env.BACKUP_DIRECTORY || path.join(base, 'private/backups'),
      records: mongoose.model('BackupRecord').collection,
      leases: mongoose.connection.collection('backup_leases'),
      collection: (kind) => {
        if (!TYPES.includes(kind)) fail('Invalid collection');
        return mongoose.model(kind).collection;
      },
      hydrate: (kind, doc) =>
        mongoose
          .model(kind)
          .hydrate(doc)
          .toObject({ depopulate: true, virtuals: false, getters: false }),
      audit: require('./auditStore').write,
      legacyDirectories: [
        ...new Set([
          path.join(base, 'backup'),
          path.join(base, 'private/audit-backups'),
          path.resolve('backup'),
        ]),
      ],
    });
  }
  return singleton;
}
module.exports = { service, createBackupService, deletionFilter, TYPES };
