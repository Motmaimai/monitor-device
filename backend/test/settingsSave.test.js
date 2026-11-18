const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const validator = require('../utils/backupSchedule');
function handler(result) {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../controllers/coreControllers/settingController/updateManySetting.js'), 'utf8'), { module, require: name => {
    if (name === 'mongoose') return { model: () => ({ bulkWrite: async () => result }) };
    if (name === '@/cron') return {};
    if (name === '../../../utils/backupSchedule') return validator;
    throw Error(name);
  } });
  return module.exports;
}
test('settings saves support modern matchedCount including unchanged values; zero matches fail', async () => {
  for (const [matchedCount, expected] of [[1, 200], [0, 404]]) {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await handler({ matchedCount, modifiedCount: 0 })({ admin: { role: 'admin' }, body: { settings: [{ settingKey: 'company_name', settingValue: 'Company' }] } }, res);
    assert.equal(res.code, expected); assert.equal(res.body.success, expected === 200);
  }
});
