// Agent local API tests: node --test (see package.json "test"). Runs the compiled build in
// build-test/ against a throwaway data directory; Windows-only collectors are stubbed.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const BUILD = path.join(__dirname, '..', 'build-test');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'it-agent-test-'));
process.env.IT_AGENT_DATA_DIR = path.join(tmp, 'data');
process.env.APPDATA = path.join(tmp, 'systemprofile');
process.env.IT_AGENT_USERS_DIR = path.join(tmp, 'Users');

// Stub collectors that only work on Windows (or are slow); keep everything else real.
const stub = (name, exports) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports };
};
stub('get-installed-apps', { getInstalledApps: async () => [{ DisplayName: 'Test App' }] });
stub('systeminformation', {
  get: async () => ({ osInfo: { hostname: 'test-pc' } }),
  networkInterfaces: async () => [],
  services: async () => [],
});

const { createLocalServer } = require(path.join(BUILD, 'api/localServer'));
const { matchesSource, isLoopback, normalizeAddress } = require(path.join(BUILD, 'api/access'));
const { parseTasklistCsv } = require(path.join(BUILD, 'services/systemService'));
const config = require(path.join(BUILD, 'config/agentConfig'));
const { executeCmd, CommandRejectedError } = require(path.join(BUILD, 'utils/cmdExecutor'));

let agent;
let agentUrl;
let backend;
let backendUrl;
let backendHandler;

const listen = (srv) =>
  new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${srv.address().port}`)));

const request = (url, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers: { 'content-type': 'application/json', ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch {}
        resolve({ status: res.statusCode, json, text: data });
      });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });

const writeConfigFile = (data) => {
  fs.mkdirSync(process.env.IT_AGENT_DATA_DIR, { recursive: true });
  fs.writeFileSync(config.getConfigPath(), JSON.stringify(data));
};
const readConfigFile = () => JSON.parse(fs.readFileSync(config.getConfigPath(), 'utf8'));

before(async () => {
  backend = http.createServer((req, res) => backendHandler(req, res));
  backendUrl = await listen(backend);
  agent = createLocalServer().listen(0, '127.0.0.1');
  await new Promise((r) => agent.once('listening', r));
  agentUrl = `http://127.0.0.1:${agent.address().port}`;
});

after(() => {
  agent.close();
  backend.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

beforeEach(() => {
  fs.rmSync(process.env.IT_AGENT_DATA_DIR, { recursive: true, force: true });
  backendHandler = (_req, res) => {
    res.writeHead(500);
    res.end();
  };
});

/* ---------------- access rules ---------------- */

test('address helpers', () => {
  assert.equal(normalizeAddress('::ffff:10.1.2.3'), '10.1.2.3');
  assert.ok(isLoopback('127.0.0.1') && isLoopback('::1'));
  assert.ok(!isLoopback('10.0.0.1'));
  assert.ok(matchesSource('10.1.2.3', '10.0.0.0/8'));
  assert.ok(!matchesSource('11.1.2.3', '10.0.0.0/8'));
  assert.ok(matchesSource('100.100.155.248', '100.100.155.248'));
  assert.ok(!matchesSource('10.1.2.3', '10.0.0.0/99'));
});

test('browser requests are refused on every route', async () => {
  for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' }]) {
    const res = await request(`${agentUrl}/ping`, { headers });
    assert.equal(res.status, 403, JSON.stringify(headers));
  }
});

test('hooks are refused when the caller is not the configured server', async () => {
  writeConfigFile({ server: 'http://203.0.113.10:8000' });
  for (const path of ['/hook/exec-cmd', '/hook/block-setting', '/hook/violation']) {
    const res = await request(`${agentUrl}${path}`, { method: 'POST', body: { cmd: 'whoami', message: 'x' } });
    assert.equal(res.status, 403, path);
  }
  for (const path of ['/tracking', '/systeminformation', '/installed-apps']) {
    assert.equal((await request(`${agentUrl}${path}`)).status, 403, path);
  }
  // Health check stays open.
  assert.equal((await request(`${agentUrl}/ping`)).status, 200);
});

test('hookAllowedSources admits an extra address', async () => {
  writeConfigFile({ server: 'http://203.0.113.10:8000', hookAllowedSources: ['127.0.0.0/8'] });
  const res = await request(`${agentUrl}/hook/violation`, { method: 'POST', body: { message: 'hello' } });
  assert.equal(res.status, 200);
});

/* ---------------- desktop routes ---------------- */

test('status reports registration and backend state', async () => {
  writeConfigFile({ server: backendUrl, device: 'a'.repeat(24), username: 'u1' });
  const res = await request(`${agentUrl}/status`);
  assert.equal(res.status, 200);
  assert.equal(res.json.result.protocolVersion, 2);
  assert.equal(res.json.result.device.registered, true);
  assert.equal(res.json.result.registration.username, 'u1');
  assert.equal(res.json.result.backend.server, backendUrl);
});

test('registration validates input and persists only after the server accepts it', async () => {
  writeConfigFile({ server: backendUrl });

  let res = await request(`${agentUrl}/information`, { method: 'POST', body: { factory: 'x' } });
  assert.equal(res.status, 400);
  res = await request(`${agentUrl}/information`, { method: 'POST', body: { username: 'u', factory: 'not-an-id' } });
  assert.equal(res.status, 400);

  // Server error → 502, config untouched.
  res = await request(`${agentUrl}/information`, { method: 'POST', body: { username: 'alice' } });
  assert.equal(res.status, 502);
  assert.equal(readConfigFile().username, undefined);

  // Server accepts → device id saved; extra fields such as server are ignored.
  let received;
  backendHandler = (req, res2) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      received = { url: req.url, body: JSON.parse(data) };
      res2.writeHead(200, { 'content-type': 'application/json' });
      res2.end(JSON.stringify({ success: true, result: { _id: 'b'.repeat(24) } }));
    });
  };
  const factory = 'c'.repeat(24);
  res = await request(`${agentUrl}/information`, {
    method: 'POST',
    body: { username: 'alice', factory, server: 'http://attacker.example', device: 'd'.repeat(24), lockSetting: false },
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(received.url, '/api-public/device/create');
  assert.equal(received.body.info.username, 'alice');
  const saved = readConfigFile();
  assert.equal(saved.server, backendUrl);
  assert.equal(saved.device, 'b'.repeat(24));
  assert.equal(saved.factory, factory);
});

test('factory/part lists return an array even when the server sends none', async () => {
  writeConfigFile({ server: backendUrl });
  backendHandler = (_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
  };
  const res = await request(`${agentUrl}/factory`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.result, []);
});

test('malformed, oversized and unknown requests', async () => {
  assert.equal((await request(`${agentUrl}/information`, { method: 'POST', body: '{bad json' })).status, 400);
  const big = JSON.stringify({ username: 'x'.repeat(300 * 1024) });
  assert.equal((await request(`${agentUrl}/information`, { method: 'POST', body: big })).status, 413);
  assert.equal((await request(`${agentUrl}/nope`)).status, 404);
});

/* ---------------- hooks with the server on loopback ---------------- */

test('unsupported policies fail explicitly instead of reporting success', async () => {
  writeConfigFile({ server: backendUrl });
  for (const path of ['/hook/block-usbstor', '/hook/unblock-usbstor', '/hook/block-network', '/hook/unblock-network']) {
    const res = await request(`${agentUrl}${path}`, { method: 'POST' });
    assert.equal(res.status, 501, path);
    assert.equal(res.json.success, false);
  }
  assert.equal((await request(`${agentUrl}/hook/stop-remote`, { method: 'POST' })).status, 200);
});

test('remote: start-remote validates input and needs a desktop session', async () => {
  writeConfigFile({ server: backendUrl });
  // Missing sessionId / nonce / backendUrl → 400, never a silent success.
  let res = await request(`${agentUrl}/hook/start-remote`, { method: 'POST', body: {} });
  assert.equal(res.status, 400);
  assert.equal(res.json.success, false);
  // Valid params but no desktop connected → 409 (cannot host), still not a fake success.
  res = await request(`${agentUrl}/hook/start-remote`, {
    method: 'POST',
    body: { sessionId: 's1', mode: 'view', nonce: 'n1', backendUrl: 'http://127.0.0.1:1', deviceId: 'd1' },
  });
  assert.equal(res.status, 409);
  assert.equal(res.json.success, false);
});

test('exec-cmd validates input before running anything', async () => {
  writeConfigFile({ server: backendUrl });
  assert.equal((await request(`${agentUrl}/hook/exec-cmd`, { method: 'POST', body: {} })).status, 400);
  assert.equal((await request(`${agentUrl}/hook/exec-cmd`, { method: 'POST', body: { cmd: 'shutdown /s' } })).status, 400);
  await assert.rejects(executeCmd({ cmd: 'dir', cwd: 'relative\\path' }), CommandRejectedError);
  await assert.rejects(executeCmd({ cmd: 'x'.repeat(5000) }), CommandRejectedError);
});

test('events: notifications and lock-screen reach a subscribed desktop', async () => {
  writeConfigFile({ server: backendUrl });

  // No desktop connected → lock-screen refuses, violation succeeds with delivered 0.
  let res = await request(`${agentUrl}/hook/lock-screen`, { method: 'POST' });
  assert.equal(res.status, 409);
  res = await request(`${agentUrl}/hook/violation`, { method: 'POST', body: { message: 'm1' } });
  assert.equal(res.status, 200);
  assert.equal(res.json.delivered, 0);

  const received = [];
  const stream = await new Promise((resolve) => {
    http.get(`${agentUrl}/events`, (r) => {
      r.setEncoding('utf8');
      r.on('data', (chunk) => received.push(chunk));
      resolve(r);
    });
  });
  await new Promise((r) => setTimeout(r, 50));

  res = await request(`${agentUrl}/hook/violation`, { method: 'POST', body: { message: 'Phần mềm X' } });
  assert.equal(res.json.delivered, 1);
  res = await request(`${agentUrl}/hook/lock-screen`, { method: 'POST' });
  assert.equal(res.status, 200);
  await new Promise((r) => setTimeout(r, 50));
  const text = received.join('');
  assert.match(text, /event: notification\ndata: .*Phần mềm X/);
  assert.match(text, /event: lock-screen/);
  stream.destroy();
});

/* ---------------- helpers ---------------- */

test('tasklist CSV parsing keeps session numbers', () => {
  const rows = parseTasklistCsv(
    '"System Idle Process","0","Services","0","8 K"\r\n' +
      '"cmd.exe","4321","Services","0","4,000 K"\r\n' +
      '"Taskmgr.exe","9876","Console","1","20,000 K"\r\n' +
      'garbage line\r\n'
  );
  assert.deepEqual(
    rows.map((r) => [r.name, r.pid, r.session]),
    [
      ['cmd.exe', 4321, 0],
      ['taskmgr.exe', 9876, 1],
    ]
  );
});

test('config migration takes the device identity but not a server from user profiles', () => {
  const userDir = path.join(process.env.IT_AGENT_USERS_DIR, 'bob', 'AppData', 'Roaming', 'it-agent-service');
  fs.mkdirSync(userDir, { recursive: true });
  fs.writeFileSync(
    path.join(userDir, 'config.json'),
    JSON.stringify({ server: 'http://attacker.example', device: 'e'.repeat(24), username: 'bob', factory: 'bad' })
  );
  config.init();
  const saved = readConfigFile();
  assert.equal(saved.device, 'e'.repeat(24));
  assert.equal(saved.username, 'bob');
  assert.equal(saved.factory, undefined);
  assert.equal(saved.server, config.DEFAULT_SERVER);
  assert.equal(saved.version, '1.3.1');

  // The SYSTEM-profile copy (written by the service itself) is trusted for the server.
  fs.rmSync(process.env.IT_AGENT_DATA_DIR, { recursive: true, force: true });
  const sysDir = path.join(process.env.APPDATA, 'it-agent-service');
  fs.mkdirSync(sysDir, { recursive: true });
  fs.writeFileSync(path.join(sysDir, 'config.json'), JSON.stringify({ server: 'http://10.0.0.5:8000', device: 'f'.repeat(24) }));
  config.init();
  assert.equal(readConfigFile().server, 'http://10.0.0.5:8000');
  assert.equal(readConfigFile().device, 'f'.repeat(24));
});

test('invalid config recovers valid defaults and preserves corrupt evidence', () => {
  fs.mkdirSync(process.env.IT_AGENT_DATA_DIR, { recursive: true });
  fs.writeFileSync(config.getConfigPath(), '{not json');
  assert.equal(config.readConfig().server, config.DEFAULT_SERVER);
  assert.equal(config.writeConfig({ username: 'x' }), true);
  assert.equal(readConfigFile().username, 'x');
  assert.ok(fs.readdirSync(process.env.IT_AGENT_DATA_DIR).some(name => name.includes('.corrupt-')));
});

test('missing, empty, whitespace and BOM configs recover without losing a valid backup', () => {
  fs.mkdirSync(process.env.IT_AGENT_DATA_DIR, { recursive: true });
  const backup = { server: 'http://127.0.0.1:8888', device: 'f'.repeat(24) };
  fs.writeFileSync(config.getConfigPath() + '.bak', JSON.stringify(backup));
  for (const content of ['', '  ', '{}', '{broken']) {
    fs.writeFileSync(config.getConfigPath(), content);
    assert.equal(config.readConfig().server, backup.server);
    assert.equal(config.readConfig().device, backup.device);
    assert.equal(config.readConfig().usbManagementEnabled, false);
  }
  fs.writeFileSync(config.getConfigPath(), '\uFEFF' + JSON.stringify(backup));
  assert.equal(config.readConfig().server, backup.server);
  fs.unlinkSync(config.getConfigPath());
  assert.equal(config.readConfig().server, backup.server);
});

test('USB toggle refuses bad authorization and only persists after server verifies password', async () => {
  writeConfigFile({ server: backendUrl, device: 'f'.repeat(24) });
  backendHandler = (_req, res) => { res.writeHead(403, { 'content-type': 'application/json' }); res.end(JSON.stringify({ success: false })); };
  let response = await request(agentUrl + '/security/authorize', { method: 'POST', body: { operation: 'usb-disable', password: 'invalid' } });
  assert.equal(response.status, 403);
  assert.notEqual(readConfigFile().usbManagementEnabled, true);
  writeConfigFile({ server: backendUrl, device: 'f'.repeat(24), usbManagementEnabled: true });
  backendHandler = (req) => req.socket.destroy();
  response = await request(agentUrl + '/security/authorize', { method: 'POST', body: { operation: 'usb-disable', password: 'test-only' } });
  assert.equal(response.status, 403);
  assert.equal(readConfigFile().usbManagementEnabled, true);
  backendHandler = (_req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ success: true, result: { allowed: true } })); };
  response = await request(agentUrl + '/security/authorize', { method: 'POST', body: { operation: 'usb-disable', password: 'test-only' } });
  assert.equal(response.status, 200);
  assert.equal(readConfigFile().usbManagementEnabled, false);
  assert.ok(!fs.readFileSync(config.getConfigPath(), 'utf8').includes('test-only'));
});

test('failed atomic rename never truncates a valid primary config', () => {
  writeConfigFile({ server: backendUrl, device: 'f'.repeat(24), username: 'original' });
  const rename = fs.renameSync;
  fs.renameSync = () => { const error = new Error('test permission failure'); error.code = 'EACCES'; throw error; };
  try {
    assert.equal(config.writeConfig({ username: 'replacement' }), false);
    assert.equal(readConfigFile().username, 'original');
    assert.equal(readConfigFile().server, backendUrl);
  } finally { fs.renameSync = rename; }
});

/* ======================== USB control (pure enforcement logic) ======================== */
const usb = require(path.join(BUILD, 'services/usbService'));

// Exercise the compiled service with fake Windows PnP and network I/O. Never
// invoke Enable/Disable-PnpDevice on the host running the test suite.
function usbHarness() {
  const state = {
    config: { device: 'test-device', usbPolicies: [], usbManagementEnabled: true },
    policies: [], actions: [], events: [], reports: [],
    allowed: false, failPnp: false, offline: false,
  };
  const api = {
    apiGet: async () => {
      if (state.offline) throw new Error('offline');
      return { data: { success: true, result: { policies: state.policies } } };
    },
    apiPost: async (url, body) => {
      if (url.includes('/enforcement/')) { state.reports.push(body); return {}; }
      if (state.offline) throw new Error('offline');
      return { data: { success: true, allowed: state.allowed } };
    },
  };
  const mocks = {
    child_process: { execFile: (_exe, args, _options, callback) => {
      state.actions.push(Buffer.from(args.at(-1), 'base64').toString('utf16le'));
      callback(state.failPnp ? new Error('denied') : null, state.failPnp ? 'ERR:Access denied' : 'OK', '');
    } },
    '../config/agentConfig': {
      readConfig: () => state.config,
      writeConfig: (patch) => { Object.assign(state.config, patch); return true; },
    },
    '../utils/apiHelper': api,
    '../api/events': { publish: (event) => state.events.push(event) },
    '../utils/logger': { log: { info() {}, warn() {}, error() {} }, errorMessage: (e) => e.message },
  };
  const exports = {};
  require('node:vm').runInNewContext(
    fs.readFileSync(path.join(BUILD, 'services/usbService.js'), 'utf8') +
      '\nexports.testing = { handleDevice, onSnapshot };',
    { exports, require: (id) => mocks[id] || require(id), process: { platform: 'win32' }, Buffer, setTimeout }
  );
  const device = { instanceId: 'USB\\VID_0951&PID_1666\\SER123', vendorId: 0x0951,
    productId: 0x1666, serial: 'SER123', name: 'Test disk', pnpClass: 'USBSTOR' };
  const handle = () => exports.testing.handleDevice('test-device', device, { computerName: 'PC' });
  return { state, service: exports, device, handle };
}

test('USB runtime: first blocked sighting prompts once and remains idempotent', async () => {
  const { state, handle } = usbHarness();
  await handle();
  await handle();
  assert.equal(state.actions.length, 1);
  assert.match(state.actions[0], /Disable-PnpDevice/);
  assert.equal(state.events.length, 1);
  assert.equal(state.reports[0].state, 'APPLIED');
});

test('USB management is opt-in; disabling restores only instances disabled by this agent', async () => {
  const { state, service, handle } = usbHarness();
  state.config.usbManagementEnabled = false;
  await handle();
  assert.equal(state.actions.length, 0);
  state.config.usbManagementEnabled = true;
  await handle();
  assert.equal(state.actions.length, 1);
  assert.equal(state.config.usbDisabledInstances.length, 1);
  await service.setUsbManagement(false);
  assert.equal(state.actions.length, 2);
  assert.match(state.actions[1], /Enable-PnpDevice/);
  assert.equal(state.config.usbDisabledInstances.length, 0);
});

test('USB runtime: failed enforcement is reported and retried on the next snapshot', async () => {
  const { state, handle } = usbHarness();
  state.failPnp = true;
  await handle();
  assert.equal(state.reports[0].state, 'ENFORCEMENT_FAILED');
  state.failPnp = false;
  await handle();
  await handle();
  assert.equal(state.actions.length, 2);
  assert.equal(state.reports[1].state, 'APPLIED');
});

test('USB runtime: approval enables, revoke disables, removing policy also disables', async () => {
  const { state, service, device, handle } = usbHarness();
  await handle();
  const usbId = usb.deriveUsbId(device.vendorId, device.productId, device.serial);
  state.policies = [{ usbId, allow: true }];
  await service.syncUsbPolicies();
  await handle();
  assert.match(state.actions.at(-1), /Enable-PnpDevice/);
  state.policies = [{ usbId, allow: false }];
  await service.syncUsbPolicies();
  await handle();
  assert.match(state.actions.at(-1), /Disable-PnpDevice/);
  state.policies = [{ usbId, allow: true }];
  await service.syncUsbPolicies();
  await handle();
  state.policies = [];
  await service.syncUsbPolicies();
  await handle();
  assert.match(state.actions.at(-1), /Disable-PnpDevice/);
  assert.equal(state.actions.length, 5);
});

test('USB runtime: offline defaults to block; verified cached approval survives malformed sync', async () => {
  const { state, service, device, handle } = usbHarness();
  state.offline = true;
  await handle();
  assert.match(state.actions.at(-1), /Disable-PnpDevice/);
  state.offline = false;
  const usbId = usb.deriveUsbId(device.vendorId, device.productId, device.serial);
  state.policies = [{ usbId, allow: true }];
  await service.syncUsbPolicies();
  await handle();
  state.policies = [{ usbId, allow: 'false' }];
  await service.syncUsbPolicies();
  state.offline = true;
  await service.syncUsbPolicies();
  await handle();
  assert.equal(state.actions.length, 2);
  assert.equal(state.config.usbPolicies[0].allow, true);
});

test('USB runtime: serial-less device stays blocked even when server approves', async () => {
  const { state, device, handle } = usbHarness();
  device.serial = null;
  state.allowed = true;
  await handle();
  assert.match(state.actions.at(-1), /Disable-PnpDevice/);
});

test('USB runtime: non-storage device never invokes PnP', async () => {
  const { state, device, handle } = usbHarness();
  device.pnpClass = 'Keyboard';
  await handle();
  assert.equal(state.actions.length, 0);
});

test('USB runtime: two serial-less units sharing a usbId must both be disabled', async () => {
  const { state, service, device } = usbHarness();
  device.serial = null;
  const other = { ...device, instanceId: device.instanceId + '-other-port' };
  await Promise.all([device, other].map((d) =>
    service.testing.handleDevice('test-device', d, { computerName: 'PC' })));
  assert.equal(state.actions.length, 2);
  assert.ok(state.actions.every((command) => command.includes('Disable-PnpDevice')));
  assert.ok(state.actions.some((command) => command.includes(other.instanceId)));
});

test('USB runtime: unplug/replug clears decisions and prompts again', async () => {
  const { state, service, handle } = usbHarness();
  await handle();
  service.testing.onSnapshot('{"devices":[]}', 'test-device', { computerName: 'PC' });
  await handle();
  assert.equal(state.actions.length, 2);
  assert.equal(state.events.length, 2);
});

test('USB: parse VID/PID from a USB enumerator id', () => {
  assert.deepEqual(usb.parseVidPid('USB\\VID_0951&PID_1666\\0019E06B1234'), { vid: 0x0951, pid: 0x1666 });
  assert.deepEqual(usb.parseVidPid(undefined), { vid: null, pid: null });
  assert.deepEqual(usb.parseVidPid('USBSTOR\\DISK&VEN_KINGSTON'), { vid: null, pid: null });
});

test('USB: a real serial is parsed, a Windows-generated id is treated as no serial (fail-closed)', () => {
  // Real unique serial (no & in the last node).
  assert.equal(usb.parseSerial('USB\\VID_0951&PID_1666\\0019E06B1234ABCD'), '0019E06B1234ABCD');
  // Trailing &0 marks a non-unique, OS-generated id → not a usable serial.
  assert.equal(usb.parseSerial('USBSTOR\\DISK&VEN_X&PROD_Y\\7&1c2d3e4f&0'), null);
});

test('USB: identity id is stable and mirrors the backend scheme', () => {
  assert.equal(usb.deriveUsbId(0x0951, 0x1666, 'SER123'), `${0x0951}_${0x1666}_SER123`);
  assert.equal(usb.deriveUsbId(null, null, null), 'UNKNOWN_UNKNOWN_UNKNOWN');
});

test('USB: only identifiable mass-storage devices are enforceable', () => {
  assert.equal(usb.isEnforceableStorage({ instanceId: 'X', pnpClass: 'DiskDrive' }), true);
  assert.equal(usb.isEnforceableStorage({ instanceId: 'X', pnpClass: 'USBSTOR' }), true);
  // Never act on input / other classes.
  assert.equal(usb.isEnforceableStorage({ instanceId: 'X', pnpClass: 'Keyboard' }), false);
  assert.equal(usb.isEnforceableStorage({ instanceId: 'X', pnpClass: 'Mouse' }), false);
  assert.equal(usb.isEnforceableStorage({ instanceId: 'X', pnpClass: 'Net' }), false);
  // No instance id → cannot enforce.
  assert.equal(usb.isEnforceableStorage({ instanceId: '', pnpClass: 'DiskDrive' }), false);
});

test('USB: decision is default-deny; allow only on an explicit approved policy', () => {
  const policies = [
    { usbId: 'a', allow: true },
    { usbId: 'b', allow: false },
  ];
  assert.equal(usb.decide(policies, 'a'), 'allow');
  assert.equal(usb.decide(policies, 'b'), 'block'); // present but not allowed (e.g. revoked)
  assert.equal(usb.decide(policies, 'c'), 'block'); // unknown device
  assert.equal(usb.decide([], 'a'), 'block'); // no policy at all (offline first boot)
});

test('USB: identity confidence classification (VERIFIED / AMBIGUOUS / UNSUPPORTED)', () => {
  // VERIFIED: VID+PID+genuine serial → a unique physical unit.
  assert.equal(
    usb.classifyConfidence({ instanceId: 'X', vendorId: 0x0951, productId: 0x1666, serial: 'SER123' }),
    'VERIFIED'
  );
  // AMBIGUOUS: VID+PID but no genuine serial → one id shared by every unit of the model.
  assert.equal(
    usb.classifyConfidence({ instanceId: 'X', vendorId: 0x0951, productId: 0x1666, serial: null }),
    'AMBIGUOUS'
  );
  // UNSUPPORTED: cannot be identified at all, or nothing to enforce on.
  assert.equal(
    usb.classifyConfidence({ instanceId: 'X', vendorId: null, productId: 0x1666, serial: 'S' }),
    'UNSUPPORTED'
  );
  assert.equal(
    usb.classifyConfidence({ instanceId: '', vendorId: 0x0951, productId: 0x1666, serial: 'S' }),
    'UNSUPPORTED'
  );
});

test('USB T14: two units of the same model with distinct serials get independent identities', () => {
  const a = usb.deriveUsbId(0x0951, 0x1666, 'AAAA1111');
  const b = usb.deriveUsbId(0x0951, 0x1666, 'BBBB2222');
  assert.notEqual(a, b);
  // Approving A must not allow B.
  const policies = [{ usbId: a, allow: true }];
  assert.equal(usb.decide(policies, a), 'allow');
  assert.equal(usb.decide(policies, b), 'block');
});

test('USB T15/T16: serial-less (or spoofed) units collapse to one id and are never VERIFIED', () => {
  // No genuine serial → AMBIGUOUS, and every such unit shares one derived id. This is exactly
  // why the strict policy blocks them at runtime (classifyConfidence !== VERIFIED) so an approval
  // of one unit can never be inherited by another or by a spoofed duplicate.
  const u1 = usb.deriveUsbId(0x0951, 0x1666, null);
  const u2 = usb.deriveUsbId(0x0951, 0x1666, null);
  assert.equal(u1, u2); // indistinguishable
  assert.equal(
    usb.classifyConfidence({ instanceId: 'X', vendorId: 0x0951, productId: 0x1666, serial: null }),
    'AMBIGUOUS'
  );
});
