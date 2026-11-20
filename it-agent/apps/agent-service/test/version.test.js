const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

test('packaging stamps the installer release version instead of an independent literal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-version-'));
  try {
    fs.mkdirSync(path.join(dir, 'agent-service/scripts'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'agent-service/src'));
    fs.mkdirSync(path.join(dir, 'desktop'));
    fs.writeFileSync(path.join(dir, 'desktop/package.json'), JSON.stringify({ version: '9.8.7-beta.1' }));
    fs.writeFileSync(path.join(dir, 'agent-service/src/version.ts'), "export const AGENT_VERSION = '1.0.0';\nexport const PROTOCOL_VERSION = 2;\n");
    const script = path.join(dir, 'agent-service/scripts/sync-version.mjs');
    fs.copyFileSync(path.join(__dirname, '../scripts/sync-version.mjs'), script);
    execFileSync(process.execPath, [script]);
    const source = fs.readFileSync(path.join(dir, 'agent-service/src/version.ts'), 'utf8');
    assert.match(source, /AGENT_VERSION = '9.8.7-beta.1'/);
    assert.match(source, /PROTOCOL_VERSION = 2/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('heartbeat and registration report running build even when persisted config is null or stale', async () => {
  let config = { device: 'device1', version: null };
  const calls = [];
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../build-test/services/backgroundService.js'), 'utf8');
  const dependencies = {
    'node-cron': { schedule: () => ({ stop() {} }) },
    systeminformation: { get: async () => ({}), services: async () => [] },
    'get-installed-apps': { getInstalledApps: async () => [] },
    '../utils/systemHelper': { SYSTEM_OBJECT: {}, getOfficeProducts: async () => [], getWindowsLicense: async () => ({}) },
    '../utils/apiHelper': { apiPost: async (url, body) => { calls.push({ url, body }); return { data: { success: true, result: { _id: 'device1' } } }; } },
    '../config/agentConfig': { readConfig: () => config, writeConfig: value => { config = { ...config, ...value }; } },
    './usbService': { syncUsbPolicies: async () => {} },
    '../utils/logger': { log: { warn() {}, error() {}, info() {} }, errorMessage: String },
    '../version': { AGENT_VERSION: '9.8.7' },
  };
  vm.runInNewContext(source, { module, exports: module.exports, require: name => dependencies[name] || require(name) });
  module.exports.initCronJobs();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls[0].body.version, '9.8.7');
  config = { version: '1.0.0' };
  await module.exports.registerDeviceIfNeeded();
  assert.equal(calls[1].body.info.version, '9.8.7');
});
