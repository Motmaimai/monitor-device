import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function load(relative, symbol, request) {
  const storage = new Map(), actions = [], module = { exports: {} };
  const source = fs.readFileSync(new URL(relative, import.meta.url), 'utf8').replace(/^import[^;]*;\r?\n/gm, '').replace(/export const /g, 'const ');
  vm.runInNewContext(source + `\nmodule.exports = { ${symbol} };`, { module, request, authService: {}, actionTypes: new Proxy({}, { get: (_, key) => String(key) }), window: { localStorage: { setItem: (key, value) => storage.set(key, value) } } });
  return { api: module.exports[symbol], storage, actions, dispatch: action => actions.push(action) };
}
test('profile update preserves session fields and writes the expected auth cache structure', async () => {
  const h = load('../../redux/auth/actions.js', 'updateProfile', { updateAndUpload: async () => ({ success: true, result: { name: 'New name', photo: 'new.png' } }) });
  const result = await h.api({ entity: 'profile', id: '1', jsonData: {} })(h.dispatch, () => ({ auth: { current: { username: 'existing', token: 'test-session', role: 'admin' } } }));
  const cached = JSON.parse(h.storage.get('auth'));
  assert.equal(result.success, true); assert.equal(cached.current.username, 'existing'); assert.equal(cached.current.token, 'test-session'); assert.equal(cached.current.name, 'New name'); assert.equal(cached.isLoggedIn, true);
});
test('failed profile update does not overwrite the cached session and returns failure to keep the editor open', async () => {
  const h = load('../../redux/auth/actions.js', 'updateProfile', { updateAndUpload: async () => ({ success: false }) });
  const result = await h.api({})(h.dispatch, () => assert.fail('Must not rebuild session on failure'));
  assert.equal(result.success, false); assert.equal(h.storage.size, 0); assert.equal(h.actions.at(-1).type, 'REQUEST_FAILED');
});
test('settings updates return success only after refreshed values are available', async () => {
  const h = load('../../redux/settings/actions.js', 'settingsAction', { patch: async () => ({ success: true }), listAll: async () => ({ success: true, result: [{ settingCategory: 'app_settings', settingKey: 'company_name', settingValue: 'Updated' }] }) });
  const result = await h.api.updateMany({ entity: 'setting', jsonData: {} })(h.dispatch);
  assert.equal(result.success, true); assert.equal(JSON.parse(h.storage.get('settings')).app_settings.company_name, 'Updated');
});
test('settings refresh failure stays visible to the editor', async () => {
  const h = load('../../redux/settings/actions.js', 'settingsAction', { patch: async () => ({ success: true }), listAll: async () => ({ success: false }) });
  const result = await h.api.updateMany({ entity: 'setting', jsonData: {} })(h.dispatch);
  assert.equal(result.success, false); assert.equal(h.storage.size, 0); assert.equal(h.actions.at(-1).type, 'REQUEST_FAILED');
});
test('logo upload returns its refreshed outcome', async () => {
  const h = load('../../redux/settings/actions.js', 'settingsAction', { upload: async () => ({ success: true }), listAll: async () => ({ success: true, result: [{ settingCategory: 'app_settings', settingKey: 'company_logo', settingValue: 'new.png' }] }) });
  assert.equal((await h.api.upload({ entity: 'setting', settingKey: 'company_logo', jsonData: {} })(h.dispatch)).success, true);
});
test('unexpected settings request errors clear the loading state and preserve the draft outcome', async () => {
  const h = load('../../redux/settings/actions.js', 'settingsAction', { patch: async () => { throw Error('test network failure'); } });
  const result = await h.api.updateMany({ entity: 'setting', jsonData: {} })(h.dispatch);
  assert.equal(result.success, false); assert.equal(h.actions.at(-1).type, 'REQUEST_FAILED');
});
