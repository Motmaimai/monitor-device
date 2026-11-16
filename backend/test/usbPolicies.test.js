const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Test the actual controller with an isolated model; no database or production I/O.
async function getPolicies(rows) {
  const model = { find: (query) => {
    assert.equal(query.device, 'a'.repeat(24));
    assert.equal(query.removed, false);
    return { select: (fields) => {
      assert.ok(fields.split(' ').includes('isCheck'));
      return { lean: async () => rows };
    } };
  } };
  const module = { exports: {} };
  const filename = path.join(__dirname, '../controllers/appControllers/usbWhileListController/policies.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    module, require: (id) => {
      if (id === 'mongoose') return { model: () => model };
      if (id === 'mongodb') return { ObjectId: { isValid: () => true } };
      throw new Error(`Unexpected dependency: ${id}`);
    },
  });
  let response;
  const res = { status: (code) => { assert.equal(code, 200); return res; }, json: (body) => { response = body; } };
  await module.exports({ params: { device: 'a'.repeat(24) } }, res);
  return response.result.policies;
}

test('USB policies: allow requires approved, enabled and verified together', async () => {
  const base = { usbId: 'usb', status: 'approved', isCheck: true, identityConfidence: 'VERIFIED', serialNumber: 'SER' };
  const rows = [base, { ...base, isCheck: false }, { ...base, status: 'revoked' },
    { ...base, status: 'pending' }, { ...base, status: 'rejected' },
    { ...base, identityConfidence: 'AMBIGUOUS' }, { ...base, identityConfidence: 'UNSUPPORTED' }];
  const policies = await getPolicies(rows);
  assert.deepEqual(Array.from(policies, (p) => p.allow), [true, false, false, false, false, false, false]);
});
