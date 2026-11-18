const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { validateZones, mergePlacements, rasterInfo } = require('../utils/factoryMapValidation');
const FactoryMap = require('../models/appModels/FactoryMap');
const FACTORY = 'aaaaaaaaaaaaaaaaaaaaaaaa', PART = 'bbbbbbbbbbbbbbbbbbbbbbbb', DEVICE = 'cccccccccccccccccccccccc';
const area = { id: 'area-1', part: PART, name: 'IT', x: .1, y: .1, width: .5, height: .5, color: '#1677ff' };
const device = { _id: DEVICE, info: { factory: FACTORY, part: PART } };
const position = { device: DEVICE, zoneId: area.id, x: .25, y: .25 };

test('areas are normalized and bounded; duplicate areas, bad colors and missing departments are rejected', () => {
  assert.equal(validateZones([area])[0].part, PART);
  for (const zones of [[area, area], [{ ...area, x: .9 }], [{ ...area, width: 0 }],
    [{ ...area, color: 'url(javascript:bad)' }], [{ ...area, part: '' }], [{ ...area, x: NaN }]]) {
    assert.throws(() => validateZones(zones));
  }
});
test('placement uses factory and department together and rejects invalid/outside coordinates', () => {
  assert.deepEqual(mergePlacements([], [position], [area], [device], FACTORY), [position]);
  for (const changed of [{ ...position, x: -.1 }, { ...position, x: .7 }, { ...position, y: Infinity }, { ...position, zoneId: 'missing' }]) {
    assert.throws(() => mergePlacements([], [changed], [area], [device], FACTORY));
  }
  assert.throws(() => mergePlacements([], [position], [area], [{ ...device, info: { factory: 'other', part: PART } }], FACTORY));
  assert.throws(() => mergePlacements([], [position], [area], [{ ...device, info: { factory: FACTORY, part: 'other' } }], FACTORY));
});
test('one placement per device and explicit unplacing never deletes the device', () => {
  const next = mergePlacements([position], [{ ...position, x: .3 }], [area], [device], FACTORY);
  assert.equal(next.length, 1);
  assert.equal(next[0].x, .3);
  assert.deepEqual(mergePlacements([position], [{ device: DEVICE, remove: true }], [area], [], FACTORY), []);
  assert.throws(() => mergePlacements([], [position, position], [area], [device], FACTORY));
});
test('deleting or shrinking an occupied area cannot leave orphan positions', () => {
  assert.throws(() => mergePlacements([position], [], [], [], FACTORY));
  assert.throws(() => mergePlacements([position], [], [{ ...area, width: .05 }], [], FACTORY));
  assert.deepEqual(mergePlacements([position], [{ device: DEVICE, remove: true }], [], [], FACTORY), []);
});
test('1500 placements remain bounded and resolve without dropping entries', () => {
  const devices = Array.from({ length: 1500 }, (_, i) => ({ _id: i.toString(16).padStart(24, '0'), info: device.info }));
  const changes = devices.map((d) => ({ ...position, device: d._id }));
  assert.equal(mergePlacements([], changes, [area], devices, FACTORY).length, 1500);
});
test('raster validation accepts supplied plan and rejects SVG, fake PNG and excessive dimensions', () => {
  const bytes = fs.readFileSync(path.join(__dirname, '../assets/factory-maps/reference.png'));
  const image = rasterInfo('data:image/png;base64,' + bytes.toString('base64'));
  assert.ok(image.width > 500 && image.height > 400);
  assert.throws(() => rasterInfo('data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64')));
  assert.throws(() => rasterInfo('data:image/png;base64,' + Buffer.from('x'.repeat(100)).toString('base64')));
  const oversized = Buffer.from(bytes); oversized.writeUInt32BE(100000, 16);
  assert.throws(() => rasterInfo('data:image/png;base64,' + oversized.toString('base64')));
});
test('schema reserves a unique cross-map device location index and omits raster by default', () => {
  const index = FactoryMap.schema.indexes().find(([, options]) => options.name === 'unique_device_map_location');
  assert.equal(index[1].unique, true);
  assert.deepEqual(index[1].partialFilterExpression, { 'placements.device': { $exists: true } });
  assert.equal(FactoryMap.schema.path('background.dataUrl').options.select, false);
  const document = new FactoryMap({ factory: FACTORY, name: 'Ground floor', background: { kind: 'reference', width: 1000, height: 619 } });
  assert.equal(document.validateSync(), undefined);
  assert.equal(document.placements.length, 0);
});

function controller(options = {}) {
  const calls = [];
  const current = { _id: FACTORY, factory: FACTORY, revision: 2, zones: [area], placements: [], background: { kind: 'reference' } };
  const query = (result) => ({ select() { return this; }, lean: async () => result });
  const models = {
    FactoryMap: { findOne: () => query(current), find: () => query([current]), createIndexes: async () => {},
      create: async (body) => { calls.push({ create: body }); return { _id: FACTORY, name: body.name }; }, findOneAndUpdate: (filter, update) => {
      calls.push({ filter, update });
      if (options.duplicate) { const e = new Error('duplicate'); e.code = 11000; throw e; }
      return query(options.concurrent ? null : { revision: 3, updated: new Date() });
    } },
    Part: { find: () => query((options.parts || [PART]).map((_id) => ({ _id }))) },
    Device: { find: () => query(options.devices || [device]) },
    Factory: { exists: async () => true },
  };
  const exports = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../controllers/appControllers/factoryMapController.js'), 'utf8'), {
    exports, __dirname: path.join(__dirname, '../controllers/appControllers'), Buffer,
    require: (name) => {
      if (name === 'mongoose') return { model: (name) => models[name] };
      if (name === 'node:fs') return fs;
      if (name === 'node:path') return path;
      if (name === '../../utils/factoryMapValidation') return require('../utils/factoryMapValidation');
      if (name === '../../utils/deviceStatus') return require('../utils/deviceStatus');
      throw new Error(name);
    },
  });
  return { handlers: exports, calls, current };
}
async function save(harness, body) {
  const result = { status: 200 };
  const response = { status: (code) => { result.status = code; return response; }, json: (value) => { result.body = value; return value; } };
  await harness.handlers.save({ params: { id: FACTORY }, body, admin: { _id: FACTORY } }, response);
  return result;
}
test('save uses compare-and-swap revision and leaves image/factory fields untouched', async () => {
  const h = controller();
  const result = await save(h, { revision: 2, changes: [position] });
  assert.equal(result.status, 200);
  assert.equal(h.calls[0].filter.revision, 2);
  assert.equal(h.calls[0].update.$inc.revision, 1);
  assert.equal(h.calls[0].update.$set.placements.length, 1);
  assert.equal(Object.hasOwn(h.calls[0].update.$set, 'background'), false);
  assert.equal(Object.hasOwn(h.calls[0].update.$set, 'factory'), false);
});
test('stale revision, concurrent edit and cross-map duplicate return 409 without claiming success', async () => {
  const stale = controller();
  assert.equal((await save(stale, { revision: 1, changes: [position] })).status, 409);
  assert.equal(stale.calls.length, 0);
  assert.equal((await save(controller({ concurrent: true }), { revision: 2, changes: [position] })).status, 409);
  assert.equal((await save(controller({ duplicate: true }), { revision: 2, changes: [position] })).status, 409);
});
test('mass-assignment and coordinate errors never reach an update', async () => {
  for (const body of [{ revision: 2, factory: DEVICE }, { revision: 2, changes: [{ ...position, x: 1 }] }, { revision: 2, $set: {} }]) {
    const h = controller();
    assert.ok((await save(h, body)).status >= 400);
    assert.equal(h.calls.length, 0);
  }
});
test('occupied area cannot be silently reassigned to another department', async () => {
  const otherPart = 'dddddddddddddddddddddddd';
  const h = controller({ parts: [PART, otherPart] });
  h.current.placements = [position];
  const response = await save(h, { revision: 2, zones: [{ ...area, part: otherPart }], changes: [] });
  assert.equal(response.status, 422);
  assert.equal(h.calls.length, 0);
});
test('read identifies stale locations after device reassignment and uses private image responses', async () => {
  const h = controller({ devices: [{ ...device, info: { factory: FACTORY, part: 'dddddddddddddddddddddddd' } }] });
  h.current.placements = [position];
  let result;
  const headers = {};
  const res = { set: (k, v) => { headers[k] = v; }, status() { return this; }, json: (body) => { result = body; } };
  await h.handlers.read({ params: { id: FACTORY } }, res);
  assert.equal(result.success, true);
  assert.equal(result.result.devices[0].location.valid, false);
  assert.equal(headers['Cache-Control'], 'private, no-store');
  assert.ok(result.result.map.background.dataUrl.startsWith('data:image/png;base64,'));
});
test('create stores only confirmed factory metadata and excludes raster bytes from generic audit bodies', async () => {
  const h = controller();
  const bytes = fs.readFileSync(path.join(__dirname, '../assets/factory-maps/reference.png'));
  const body = { factory: FACTORY, name: 'Ground floor', background: { kind: 'upload', dataUrl: 'data:image/png;base64,' + bytes.toString('base64') }, placements: [position] };
  let response;
  const res = { status() { return this; }, json: (value) => { response = value; } };
  await h.handlers.create({ body, admin: { _id: FACTORY } }, res);
  assert.equal(response.success, true);
  assert.equal(h.calls[0].create.placements.length, 0);
  assert.ok(h.calls[0].create.background.width > 500);
  assert.equal(body.background.dataUrl, '[raster omitted from audit]');
});
test('map routes enforce read/create/update roles with the existing permission middleware', () => {
  const router = require('../routes/appRoutes/factoryMapApi');
  for (const [path, role, allowed] of [['/save/:id', 'readOnly', false], ['/save/:id', 'tracker', false],
    ['/save/:id', 'staff', true], ['/create', 'readOnly', false], ['/create', 'createOnly', true], ['/reference', 'tracker', true]]) {
    const layer = router.stack.find((layer) => layer.route?.path === path);
    let next = false, status;
    const res = { status: (code) => { status = code; return res; }, json() {} };
    layer.route.stack[0].handle({ admin: { role } }, res, () => { next = true; });
    assert.equal(next, allowed, path + ':' + role);
    if (!allowed) assert.equal(status, 403);
  }
});
