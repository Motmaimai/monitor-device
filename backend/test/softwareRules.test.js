const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const mongoose = require('mongoose');
const Model = require('../models/appModels/SoftwareCheck');
const matcher = require('../utils/softwareMatcher');

function controller() {
  const state = { scheduled: 0, mutated: 0 };
  const methods = Object.fromEntries(['create', 'update', 'delete', 'deleteList'].map((action) => [action, async (_req, res) => {
    state.mutated++;
    return res.json({ success: true });
  }]));
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../controllers/appControllers/softwareCheckController.js'), 'utf8'), {
    module, require: (id) => {
      if (id === 'mongoose') return mongoose;
      if (id === '@/controllers/middlewaresControllers/createCRUDController') return () => methods;
      if (id === '../../utils/softwareMatcher') return matcher;
      if (id === '../../services/softwareReevaluation') return { scheduleSoftwareReevaluation: () => state.scheduled++ };
      throw Error(id);
    },
  });
  return { state, methods: module.exports };
}
async function invoke(handler, body) {
  const result = { status: 200 };
  const res = { status: (code) => { result.status = code; return res; }, json: (body) => { result.body = body; } };
  await handler({ body, params: {} }, res);
  return result;
}

test('preview uses real schema validation and never saves or queues an update', async () => {
  const { methods, state } = controller();
  const result = await invoke(methods.preview, { program: { DisplayName: 'NVM for Windows 1.2.2', Publisher: 'Author Software Inc.' },
    rule: { identify: 'NVM for Windows', publishers: [{ tag: 'Author Software Inc.' }] } });
  assert.equal(result.status, 200);
  assert.equal(result.body.result.matched, true);
  assert.equal(state.mutated, 0);
  assert.equal(state.scheduled, 0);
});
test('preview rejects malformed rules and reversed version bounds', async () => {
  const { methods } = controller();
  for (const rule of [{}, { identify: 'NVM', productUrls: [{ tag: 'javascript:alert(1)' }] },
    { identify: 'NVM', versionMin: 'beta' }, { identify: 'NVM', versionMin: '2', versionMax: '1' }]) {
    assert.equal((await invoke(methods.preview, { program: { DisplayName: 'NVM' }, rule })).status, 400);
  }
});
test('schema persists all new constraints and continues accepting legacy rules', () => {
  const model = new Model({ identify: 'NVM', identifiers: [{ tag: 'installer-id' }], publishers: [{ tag: 'Vendor' }],
    productUrls: [{ tag: 'https://example.com/product' }], versionMin: '1.0', versionMax: '2.0' });
  assert.equal(model.validateSync(), undefined);
  assert.equal(model.toObject().identifiers[0].tag, 'installer-id');
  assert.equal(new Model({ identify: 'Legacy' }).validateSync(), undefined);
});
test('successful rule mutations schedule re-evaluation and reject Mongo operators', async () => {
  const { methods, state } = controller();
  const ok = await invoke(methods.create, { identify: 'NVM' });
  assert.equal(ok.body.success, true);
  assert.equal(state.scheduled, 1);
  assert.equal((await invoke(methods.create, { $set: { identify: 'NVM' } })).status, 400);
  assert.equal((await invoke(methods.create, { identify: 'NVM', versionMin: '2', versionMax: '1' })).status, 400);
  assert.equal(state.mutated, 1);
  await invoke(methods.delete, {});
  assert.equal(state.scheduled, 2);
});

test('re-evaluation coalesces edits, uses a cursor and guards concurrent updates', async () => {
  const immediate = [], updates = [];
  const modifiedAt = new Date('2026-11-18T00:00:00Z');
  const Device = { find: () => ({ select: () => ({ lean: () => ({ cursor: async function* () {
    yield { _id: 'device', updated: modifiedAt, program: [{ DisplayName: 'NVM' }], licensedSoftware: [] };
  } }) }) }), updateOne: async (filter, update) => { updates.push({ filter, update }); } };
  let loads = 0;
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../services/softwareReevaluation.js'), 'utf8'), {
    module, console, setImmediate: (callback) => immediate.push(callback),
    setTimeout: () => { throw Error('Unexpected retry'); },
    require: (id) => {
      if (id === 'mongoose') return { model: () => Device };
      if (id === '../utils/softwareHelper') return { ...matcher, loadSoftwareChecks: async () => {
        loads++; return [{ identify: 'NVM', levelViolation: 'high_rick' }];
      } };
      throw Error(id);
    },
  });
  module.exports.scheduleSoftwareReevaluation();
  module.exports.scheduleSoftwareReevaluation();
  for (const callback of immediate) callback();
  await new Promise(setImmediate);
  assert.equal(loads, 1);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].filter.updated, modifiedAt);
  assert.equal(updates[0].update.$set.softwareInfringement, true);
});
