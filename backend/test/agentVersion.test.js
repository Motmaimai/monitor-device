const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function harness() {
  const updates = [];
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../controllers/appControllers/deviceController/heartbeatDevice'), 'utf8'), { module, require: () => ({ model: () => ({ findOne: async () => ({ _id: 'device1' }), findOneAndUpdate: (filter, update) => ({ exec: async () => { updates.push(update.$set); return {}; } }) }) }) });
  return { updates, async run(body) { let status = 200, response; await module.exports({ body, params: { id: 'device1' } }, { status(value) { status = value; return this; }, json(value) { response = value; return this; } }); return { status, response }; } };
}
test('heartbeat repairs stale or missing version without replacing device assignment', async () => {
  const h = harness(); await h.run({ online: true, version: '1.3.0' });
  assert.equal(h.updates[0]['info.version'], '1.3.0');
  assert.equal(h.updates[0].info, undefined);
});
test('legacy heartbeat preserves stored version; malformed version never erases it', async () => {
  const h = harness(); await h.run({ online: true });
  assert.equal(h.updates[0]['info.version'], undefined);
  for (const version of [null, '', {}, 'null', 'latest', '1.2.3\n']) assert.equal((await h.run({ online: true, version })).status, 400);
  assert.equal(h.updates.length, 1);
});
