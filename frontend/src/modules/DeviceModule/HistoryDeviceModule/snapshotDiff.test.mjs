import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareSnapshots, snapshotSoftware, snapshotTime } from './snapshotDiff.mjs';

const app = (version = '1.2.2', id = 'nvm') => ({
  appIdentifier: id,
  DisplayName: `NVM for Windows ${version}`,
  DisplayVersion: version,
  Publisher: 'Author Software Inc.',
});
const snapshot = (id, fields = {}) => ({
  _id: id,
  created: '2026-11-18T06:00:00Z',
  cpu: { brand: 'Core i3', model: '10105', cores: 8 },
  mem: { total: 8 * 1024 ** 3, used: 123 },
  memLayout: [],
  diskLayout: [],
  program: [],
  ...fields,
});
const softwareRows = (a, b) => compareSnapshots(a, b).rows.filter((r) => r.group === 'software');

test('runtime memory/load/network statistics do not become hardware changes', () => {
  const a = snapshot('a', { currentLoad: { currentLoad: 20 } });
  const b = snapshot('b', {
    mem: { total: 8 * 1024 ** 3, used: 999 },
    currentLoad: { currentLoad: 90 },
  });
  assert.deepEqual(compareSnapshots(a, b).rows, []);
});
test('software install and uninstall are distinct and directed before to after', () => {
  assert.equal(softwareRows(snapshot('a'), snapshot('b', { program: [app()] }))[0].status, 'added');
  const removed = softwareRows(snapshot('a', { program: [app()] }), snapshot('b'))[0];
  assert.equal(removed.status, 'removed');
  assert.equal(removed.after, '');
});
test('software upgrades with stable or changed installer keys are one change', () => {
  for (const id of ['nvm', 'new-installer-key']) {
    const rows = softwareRows(
      snapshot('a', { program: [app()] }),
      snapshot('b', { program: [app('1.3.0', id)] })
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, 'changed');
    assert.match(rows[0].before, /1\.2\.2/);
    assert.match(rows[0].after, /1\.3\.0/);
  }
});
test('same names with different publishers never get merged into one upgrade', () => {
  const rows = softwareRows(
    snapshot('a', { program: [app()] }),
    snapshot('b', {
      program: [{ ...app('1.3.0', 'other-id'), Publisher: 'Other vendor' }],
    })
  );
  assert.deepEqual(
    rows.map((r) => r.status),
    ['removed', 'added']
  );
});
test('reordering software or physical disks and duplicate app entries is not a change', () => {
  const one = { name: 'Disk A', serialNum: 'SER-A', size: 100 },
    two = { name: 'Disk B', serialNum: 'SER-B', size: 200 };
  assert.deepEqual(
    compareSnapshots(
      snapshot('a', { diskLayout: [one, two], program: [app(), app('2.0', 'other')] }),
      snapshot('b', { diskLayout: [two, one], program: [app('2.0', 'other'), app(), app()] })
    ).rows,
    []
  );
});
test('side-by-side versions sharing an identifier match unchanged entries before pairing upgrades', () => {
  const rows = softwareRows(
    snapshot('a', { program: [app('1.0'), app('2.0')] }),
    snapshot('b', { program: [app('2.0'), app('3.0')] })
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'changed');
  assert.match(rows[0].before, /1\.0/);
  assert.match(rows[0].after, /3\.0/);
});
test('missing snapshots or identical IDs do not claim a successful comparison', () => {
  assert.equal(compareSnapshots(null, snapshot('b')).comparable, false);
  assert.equal(compareSnapshots(snapshot('a'), snapshot('a')).comparable, false);
});
test('missing sections are flagged as unavailable rather than removals', () => {
  const a = snapshot('a', { program: undefined, diskLayout: undefined });
  const result = compareSnapshots(
    a,
    snapshot('b', { program: [app()], diskLayout: [{ name: 'Disk', size: 100 }] })
  );
  assert.deepEqual(result.rows, []);
  assert.ok(result.unavailable.includes('history_software'));
  assert.ok(result.unavailable.includes('history_disk'));
});
test('adding metadata to a partial CPU does not claim a physical CPU replacement', () => {
  const result = compareSnapshots(snapshot('a', { cpu: { brand: 'Core i3' } }), snapshot('b'));
  assert.deepEqual(result.rows, []);
});
test('installed memory capacity and module replacement are detected without using RAM usage', () => {
  const oldModule = { bank: 'BANK 0', size: 8 * 1024 ** 3, serialNum: 'RAM-A', type: 'DDR4' };
  const newModule = { ...oldModule, size: 16 * 1024 ** 3, serialNum: 'RAM-B' };
  const result = compareSnapshots(
    snapshot('a', { memLayout: [oldModule] }),
    snapshot('b', {
      mem: { total: 16 * 1024 ** 3 },
      memLayout: [newModule],
    })
  );
  assert.equal(result.rows.length, 2);
  assert.ok(result.rows.every((r) => r.group === 'hardware' && r.status === 'changed'));
});
test('GPU driver changes are ignored, physical GPU changes are detected', () => {
  const gpu = {
    vendor: 'Intel',
    model: 'UHD 630',
    vram: 1024,
    busAddress: '00:02.0',
    driverVersion: '1',
  };
  const a = snapshot('a', { graphics: { controllers: [gpu] } });
  assert.deepEqual(
    compareSnapshots(
      a,
      snapshot('b', { graphics: { controllers: [{ ...gpu, driverVersion: '2' }] } })
    ).rows,
    []
  );
  assert.equal(
    compareSnapshots(
      a,
      snapshot('b', { graphics: { controllers: [{ ...gpu, model: 'Other GPU' }] } })
    ).rows[0].status,
    'changed'
  );
});
test('network and OS changes stay separate from hardware/software', () => {
  const a = snapshot('a', {
    osInfo: { build: '1' },
    networkInterfaces: [{ default: true, ip4: '10.0.0.1', mac: 'a' }],
  });
  const b = snapshot('b', {
    osInfo: { build: '2' },
    networkInterfaces: [{ default: true, ip4: '10.0.0.2', mac: 'a' }],
  });
  assert.equal(compareSnapshots(a, b).rows.length, 2);
  assert.ok(compareSnapshots(a, b).rows.every((r) => r.group === 'system'));
});
test('legacy app aliases are rendered and source snapshots are never mutated', () => {
  const before = snapshot('a', {
    program: [{ appName: 'Legacy App', appVersion: '1.0', appPublisher: 'Vendor' }],
  });
  const original = JSON.stringify(before);
  assert.equal(snapshotSoftware(before)[0].publisher, 'Vendor');
  compareSnapshots(before, snapshot('b'));
  assert.equal(JSON.stringify(before), original);
  assert.equal(snapshotTime({ updated: 'old' }), 'old');
});
test('peripheral connections are compared without noisy status changes', () => {
  const printer = {
    name: 'Office Printer',
    model: 'Laser',
    status: 'Idle',
    shared: false,
    local: true,
  };
  const a = snapshot('a', { printer: [printer], usb: [] });
  const same = snapshot('b', { printer: [{ ...printer, status: 'Printing' }], usb: [] });
  assert.deepEqual(compareSnapshots(a, same).rows, []);
  const result = compareSnapshots(
    a,
    snapshot('b', {
      printer: [{ ...printer, shared: true }],
      usb: [{ deviceId: 'USB\\VID_1234', name: 'Storage', manufacturer: 'Vendor' }],
    })
  );
  assert.equal(result.rows.length, 2);
  assert.ok(result.rows.some((v) => v.label === 'history_usb' && v.status === 'added'));
  assert.ok(
    result.rows.some(
      (v) =>
        v.label === 'history_printer' &&
        v.before.includes('shared: false') &&
        v.after.includes('shared: true')
    )
  );
});
