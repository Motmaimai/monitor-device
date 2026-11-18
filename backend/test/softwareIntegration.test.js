const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const matcher = require('../utils/softwareMatcher');
const app = { DisplayName: 'NVM for Windows 1.2.2', DisplayVersion: '1.2.2', Publisher: 'Author Software Inc.',
  appIdentifier: '40078385-F676-4C61-9A9C-F9028599D6D3_is1', URLInfoAbout: 'https://github.com/coreybutler/nvm-windows' };
const check = { _id: '111111111111111111111111', identify: 'NVM for Windows', levelViolation: 'high_rick',
  identifiers: [{ tag: app.appIdentifier }], publishers: [{ tag: app.Publisher }] };

function harness(licensed = false) {
  const state = { updates: [], notifications: [], history: [],
    device: { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', program: [app], infringingSoftware: [],
      networkInterfaces: [{ default: true, ip4: '127.0.0.1', mac: 'test' }],
      licensedSoftware: licensed ? [{ identify: check.identify }] : [] } };
  const Device = {
    findOne: () => state.device,
    find: () => ({ select: () => ({ lean: () => ({ cursor: async function* () { yield state.device; } }) }) }),
    updateOne: async (filter, update) => { state.updates.push(update); },
    findOneAndUpdate: (_filter, update) => ({ exec: async () => {
      state.updates.push(update);
      const updated = { ...state.device, ...update.$set };
      return { ...updated, toObject: () => updated };
    } }),
  };
  const models = { Device, DeviceHistory: class { constructor(value) { state.history.push(value); } async save() {} } };
  state.device.save = async () => {};
  models.SoftwareCheck = { findOne: () => ({ select: () => ({ lean: async () => check }) }) };
  const helper = { ...matcher, loadSoftwareChecks: async () => [check] };
  const axios = { get: async () => ({ data: { success: true, result: [app] } }),
    post: async (_url, body) => { state.notifications.push(body); } };
  function load(relative, tail = '') {
    const module = { exports: {} };
    const mocks = { mongoose: { model: (name) => models[name] || {} }, axios,
      mongodb: { ObjectId: { isValid: () => true } }, '@/utils/softwareHelper': helper,
      './utils/softwareHelper': helper, './deviceIdentity': {},
      './softwareViolationService': { getAnnotatedViolations: async (device) => matcher.evaluateSoftware(device.program, [check], device.licensedSoftware) },
      './utils/deviceStatus': { ONLINE_WINDOW_MS: 600000 }, 'node-cron': {},
      './services/backupLogServices': {}};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', relative), 'utf8') + tail, {
      module, exports: module.exports, process: { env: {} }, console,
      require: (id) => {
        if (Object.hasOwn(mocks, id)) return mocks[id];
        if (id === 'fs') return fs;
        throw new Error('Unexpected dependency: ' + id);
      },
    });
    return module.exports;
  }
  return { state, load };
}
async function invoke(handler, body = {}, params = {}) {
  const response = { statusCode: 200, body: null };
  const res = { status: (status) => { response.statusCode = status; return res; },
    json: (body) => { response.body = body; return body; } };
  await handler({ params: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', ...params }, body }, res);
  return response;
}

for (const licensed of [false, true]) {
  test(`inventory/manual/cron/create/report agree; per-device license=${licensed}`, async () => {
    const h = harness(licensed);
    const root = 'controllers/appControllers/deviceController/';
    const inventory = await invoke(h.load(root + 'inventoryDevice.js'), { program: [app] });
    assert.equal(inventory.statusCode, 200);
    assert.equal(inventory.body.isViolated, !licensed);
    assert.equal(inventory.body.violatedList[0].match.engineVersion, 2);
    const manual = await invoke(h.load(root + 'installedApps.js'));
    assert.equal(manual.statusCode, 200);
    assert.equal(h.state.updates.at(-1).$set.softwareInfringement, !licensed);
    const cron = h.load('cron.js');
    assert.equal(cron.getViolationApps('', [app], [check], h.state.device.licensedSoftware).softwareInfringement, !licensed);
    const create = h.load(root + 'create.js', '\nmodule.exports = getViolationApps;');
    assert.equal((await create('', [app], [check], h.state.device.licensedSoftware)).softwareInfringement, !licensed);
    const summary = await invoke(h.load(root + 'summarySoftwareViolation.js'));
    assert.equal(summary.statusCode, 200);
    assert.equal(summary.body.result.length, licensed ? 0 : 1);
    const installed = await invoke(h.load(root + 'checkInstalledSoftware.js'));
    assert.equal(installed.statusCode, 200);
    assert.equal(installed.body.result.length, licensed ? 0 : 1);
    assert.equal(h.state.notifications.length, licensed ? 0 : 1);
  });
}

test('inventory cannot grant its own exception or overwrite a server decision', async () => {
  const { state, load } = harness();
  const response = await invoke(load('controllers/appControllers/deviceController/inventoryDevice.js'), {
    program: [app], licensedSoftware: [{ identify: check.identify }], softwareInfringement: false,
    'licensedSoftware.0.identify': check.identify,
  });
  assert.equal(response.body.isViolated, true);
  const update = state.updates[0].$set;
  assert.equal(Object.hasOwn(update, 'licensedSoftware'), false);
  assert.equal(Object.hasOwn(update, 'licensedSoftware.0.identify'), false);
  assert.equal(update.softwareInfringement, true);
});
test('invalid inventory never replaces the last good program list', async () => {
  const { state, load } = harness();
  const response = await invoke(load('controllers/appControllers/deviceController/inventoryDevice.js'), { program: {} });
  assert.equal(response.statusCode, 400);
  assert.equal(state.updates.length, 0);
});
test('repeated inventory does not request another user notification', async () => {
  const { state, load } = harness();
  state.device.infringingSoftware = matcher.evaluateSoftware([app], [check]).violations;
  const response = await invoke(load('controllers/appControllers/deviceController/inventoryDevice.js'), { program: [app] });
  assert.equal(response.body.isViolated, true);
  assert.equal(response.body.hasNewViolations, false);
});
test('software grouping preserves publisher, identifier and version evidence and explicit rules override display filters', async () => {
  // A second isolated context to exercise the actual aggregation consumer.
  const Model = { aggregate: () => ({ exec: async () => [{ deviceId: 'd1', rawName: app.DisplayName,
    appPublisher: app.Publisher, appVersion: app.DisplayVersion, appIdentifier: app.appIdentifier, program: app }] }) };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../controllers/appControllers/deviceController/softwareDevice.js'), 'utf8'), {
    module, require: (id) => {
      if (id === 'mongoose') return { model: () => Model };
      if (id === 'crypto') return require('node:crypto');
      if (id === '@/utils/softwareHelper') return { ...matcher, loadSoftwareChecks: async () => [check] };
      if (id === './inventoryPipeline') return { baseStages: () => [] };
      throw Error(id);
    },
  });
  const response = await invoke(module.exports);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.result[0].softwareCheck.match.evidence.identifier, app.appIdentifier);
  assert.equal(response.body.result[0].publisher, app.Publisher);
});
test('approve and revoke endpoints persist stable rule ids and refresh cached findings', async () => {
  const { state, load } = harness();
  const params = { deviceId: state.device._id };
  const root = 'controllers/appControllers/deviceController/';
  const approved = await invoke(load(root + 'licenseSoftware.js'), { identify: check.identify,
    softwareCheckId: check._id, appName: app.DisplayName }, params);
  assert.equal(approved.statusCode, 200);
  assert.equal(state.device.licensedSoftware[0].softwareCheckId, check._id);
  assert.equal(state.device.softwareInfringement, false);
  assert.equal(state.device.infringingSoftware[0].isLicensed, true);
  const revoked = await invoke(load(root + 'unlicenseSoftware.js'), { identify: check.identify, softwareCheckId: check._id }, params);
  assert.equal(revoked.statusCode, 200);
  assert.equal(state.device.licensedSoftware.length, 0);
  assert.equal(state.device.softwareInfringement, true);
});
