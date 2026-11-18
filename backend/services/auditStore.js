const fs = require('node:fs/promises');
const path = require('node:path');
const { safe } = require('../utils/auditEvent');

function createAuditStore({ directory, persist, interval = 10000, capacity = 10000 }) {
  let chain = Promise.resolve(),
    draining = false,
    queued = 0;
  const state = { pending: 0, lastStoredAt: null, lastError: null, spoolError: null, rejected: 0 };
  async function files() {
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    return (await fs.readdir(directory)).filter((name) => /^[a-f0-9-]{36}\.json$/.test(name));
  }
  async function drain() {
    if (draining) return;
    draining = true;
    try {
      const pending = await files();
      state.pending = pending.length;
      for (const name of pending.slice(0, 100)) {
        const event = JSON.parse(await fs.readFile(path.join(directory, name), 'utf8'));
        await persist(event);
        await fs.unlink(path.join(directory, name));
        state.pending--;
        state.lastStoredAt = new Date().toISOString();
      }
      state.lastError = null;
    } catch (error) {
      state.lastError = error.code || error.message;
      console.error('[AUDIT] Outbox delivery failed:', state.lastError);
    } finally {
      draining = false;
    }
  }
  async function write(event) {
    if (!/^[a-f0-9-]{36}$/.test(event.eventId || '')) throw new Error('Invalid audit event ID');
    if (queued >= 500) {
      state.rejected++;
      state.spoolError = 'Audit spool writer is overloaded';
      throw new Error(state.spoolError);
    }
    queued++;
    const work = chain.then(async () => {
      const names = await files();
      if (names.length >= capacity) throw new Error('Audit outbox capacity reached');
      const target = path.join(directory, event.eventId + '.json');
      const temp = target + '.tmp';
      const handle = await fs.open(temp, 'w', 0o600);
      try {
        await handle.writeFile(JSON.stringify(safe(event)));
        await handle.sync();
      } finally {
        await handle.close();
      }
      await fs.rename(temp, target);
      state.pending = names.length + 1;
      state.spoolError = null;
    });
    chain = work.catch((error) => {
      state.rejected++;
      state.spoolError = error.code || error.message;
    });
    try {
      await work;
    } finally {
      queued--;
    }
    void drain();
  }
  const timer = setInterval(() => {
    void drain();
  }, interval);
  timer.unref();
  void drain();
  return {
    write,
    drain,
    health: () => ({
      ...state,
      degraded: !!state.lastError || !!state.spoolError || state.pending > 100,
    }),
    close: () => clearInterval(timer),
  };
}
let singleton;
let indexesReady;
function store() {
  if (!singleton)
    singleton = createAuditStore({
      directory: process.env.AUDIT_OUTBOX_DIR || path.resolve(__dirname, '../private/audit-outbox'),
      persist: async (event) => {
        const Model = require('mongoose').model('AuditLog');
        if (!indexesReady)
          indexesReady = Model.createIndexes().catch((error) => {
            indexesReady = null;
            throw error;
          });
        await indexesReady;
        return Model.updateOne(
          { eventId: event.eventId },
          { $setOnInsert: event },
          { upsert: true }
        ).exec();
      },
    });
  return singleton;
}
module.exports = {
  createAuditStore,
  write: (event) => store().write(event),
  health: () => store().health(),
};
