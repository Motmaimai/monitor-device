const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidId,
  classifyIdentity,
  buildDeviceQuery,
} = require('../controllers/appControllers/deviceController/deviceIdentity');

test('placeholder / junk identifiers are rejected (T12)', () => {
  for (const bad of ['', '0', 'Default string', 'To be filled by O.E.M.', 'System Serial Number',
    '00000000-0000-0000-0000-000000000000', 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF', 'unknown', 'none']) {
    assert.equal(isValidId(bad), false, `${bad} should be invalid`);
  }
  assert.equal(isValidId('4C4C4544-0037-5110-8048-B4C04F503633'), true);
});

test('identity confidence: trustworthy uuid → VERIFIED, placeholder-only → AMBIGUOUS', () => {
  assert.equal(classifyIdentity({ uuid: { hardware: '4C4C4544-0037-5110-8048-B4C04F503633' } }).confidence, 'VERIFIED');
  assert.equal(classifyIdentity({ uuid: { os: '', hardware: 'Default string' }, osInfo: { serial: '0' } }).confidence, 'AMBIGUOUS');
});

test('T13: missing MAC does not change identity; dedup still uses uuid', () => {
  const id = classifyIdentity({ uuid: { hardware: '4C4C4544-0037-5110-8048-B4C04F503633' }, networkInterfaces: [] });
  assert.equal(id.mac, null);
  assert.deepEqual(buildDeviceQuery({ identity: id }).query, {
    removed: false,
    $or: [{ 'uuid.hardware': '4C4C4544-0037-5110-8048-B4C04F503633' }],
  });
});

test('ambiguous identity → null query (never wildcard-upsert / merge unrelated machines)', () => {
  const id = classifyIdentity({ uuid: { os: 'none', hardware: '' }, osInfo: { serial: 'Default string', hostname: 'PC' },
    networkInterfaces: [{ default: true, mac: 'AA:BB' }] });
  assert.equal(buildDeviceQuery({ identity: id }).query, null);
});

test('T10/T11: distinct uuids are never grouped even with same hostname/MAC', () => {
  const a = classifyIdentity({ uuid: { hardware: 'AAAA4544-0037-5110-8048-B4C04F503633' }, osInfo: { hostname: 'DESKTOP-X' }, networkInterfaces: [{ default: true, mac: 'M1' }] });
  const b = classifyIdentity({ uuid: { hardware: 'BBBB4544-0037-5110-8048-B4C04F503633' }, osInfo: { hostname: 'DESKTOP-X' }, networkInterfaces: [{ default: true, mac: 'M1' }] });
  const qa = buildDeviceQuery({ identity: a }).query;
  const qb = buildDeviceQuery({ identity: b }).query;
  assert.notDeepEqual(qa, qb);
});

test('a known, live device _id is authoritative (idempotent re-register, T02/T04)', () => {
  const id = classifyIdentity({ uuid: { hardware: '4C4C4544-0037-5110-8048-B4C04F503633' } });
  const r = buildDeviceQuery({ deviceId: 'abc', deviceIdExists: true, identity: id });
  assert.equal(r.byId, true);
  assert.deepEqual(r.query, { _id: 'abc', removed: false });
});
