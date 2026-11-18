const mongoose = require('mongoose');
const fs = require('node:fs');
const path = require('node:path');
const { id, validId, fail, inside, validateZones, mergePlacements, rasterInfo } = require('../../utils/factoryMapValidation');
const { ONLINE_WINDOW_MS } = require('../../utils/deviceStatus');
const model = () => mongoose.model('FactoryMap');
let indexesReady;
async function ensureIndexes() {
  // Explicit creation is required even when a deployment disables Mongoose autoIndex.
  if (!indexesReady) indexesReady = model().createIndexes().catch((error) => { indexesReady = null; throw error; });
  return indexesReady;
}
let reference;
function referenceImage() {
  if (!reference) {
    const dataUrl = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '../../assets/factory-maps/reference.png')).toString('base64');
    reference = { kind: 'reference', dataUrl, ...rasterInfo(dataUrl) };
  }
  return reference;
}
const respond = (handler) => async (req, res) => {
  try { return await handler(req, res); }
  catch (error) {
    const status = error.code === 11000 ? 409 : error.status || (error.name === 'ValidationError' ? 400 : 500);
    return res.status(status).json({ success: false, message: error.code === 11000
      ? 'A device already has a location on another map. Remove its old location first.' : error.message });
  }
};
const ok = (res, result) => res.status(200).json({ success: true, result });
const mapId = (req) => { if (!validId(req.params.id)) fail('Invalid map id'); return req.params.id; };

exports.catalog = respond(async (_req, res) => {
  const [factories, parts] = await Promise.all([
    mongoose.model('Factory').find({ removed: false }).select('name').sort({ name: 1 }).lean(),
    mongoose.model('Part').find({ removed: false }).select('name').sort({ name: 1 }).lean(),
  ]);
  return ok(res, { factories, parts });
});
exports.reference = respond(async (_req, res) => { res.set('Cache-Control', 'private, no-store'); return ok(res, referenceImage()); });
exports.list = respond(async (req, res) => {
  if (!validId(req.query.factory)) fail('Select a valid factory');
  const maps = await model().find({ removed: false, factory: req.query.factory })
    .select('name floor factory revision zones background.kind background.width background.height updated').sort({ floor: 1, name: 1 }).lean();
  return ok(res, maps);
});
exports.create = respond(async (req, res) => {
  try {
    const body = req.body || {};
    if (!validId(body.factory)) fail('Select a valid factory');
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120) fail('Map name is required (maximum 120 characters)');
    if (body.floor !== undefined && (typeof body.floor !== 'string' || body.floor.length > 80)) fail('Invalid floor name');
    if (!await mongoose.model('Factory').exists({ _id: body.factory, removed: false })) fail('Factory not found', 404);
    let background;
    if (body.background?.kind === 'reference') {
      const { dataUrl, ...meta } = referenceImage(); background = meta;
    } else if (body.background?.kind === 'upload') {
      background = { kind: 'upload', dataUrl: body.background.dataUrl, ...rasterInfo(body.background.dataUrl) };
    } else fail('Select the reference plan or upload a PNG/JPEG plan');
    await ensureIndexes(); // Do not write until the global device-location uniqueness index exists.
    const map = await model().create({ factory: body.factory, name: body.name.trim(), floor: body.floor || '',
      background, zones: [], placements: [], createdBy: req.admin._id, updatedBy: req.admin._id });
    req.auditContext = { action: 'factory-map.create', resource: { type: 'FactoryMap', id: id(map), label: map.name }, summary: 'Created floor plan', metadata: { factory: body.factory, floor: body.floor || '', backgroundKind: background.kind } };
    return ok(res, { _id: map._id, name: map.name });
  } finally {
    // Generic audit middleware records request bodies; never duplicate the raster in logs.
    if (req.body?.background?.dataUrl) req.body.background.dataUrl = '[raster omitted from audit]';
  }
});
exports.read = respond(async (req, res) => {
  const map = await model().findOne({ _id: mapId(req), removed: false }).select('+background.dataUrl').lean();
  if (!map) fail('Map not found', 404);
  const devices = await mongoose.model('Device').find({ removed: false, 'info.factory': map.factory })
    .select('osInfo.hostname info.username info.factory info.part networkInterfaces primaryMac isOnline lastSeen softwareInfringement').lean();
  const locatedMaps = await model().find({ removed: false, 'placements.device': { $in: devices.map((d) => d._id) } })
    .select('name factory zones placements').lean();
  const locations = new Map();
  const activeParts = await mongoose.model('Part').find({ removed: false }).select('_id').lean();
  const activePartIds = new Set(activeParts.map(id));
  const devicesById = new Map(devices.map((d) => [id(d), d]));
  for (const floor of locatedMaps) {
    const zonesById = new Map(floor.zones.map((z) => [z.id, z]));
    for (const placement of floor.placements) {
      const device = devicesById.get(id(placement.device)), zone = zonesById.get(placement.zoneId);
      locations.set(id(placement.device), { mapId: id(floor), mapName: floor.name, factory: id(floor.factory), zoneId: placement.zoneId,
        valid: !!device && !!zone && activePartIds.has(id(zone.part)) && id(device.info?.factory) === id(floor.factory) && id(device.info?.part) === id(zone.part) && inside(placement, zone) });
    }
  }
  const now = Date.now();
  const summary = devices.map((d) => {
    const network = (Array.isArray(d.networkInterfaces) ? d.networkInterfaces : []).find((n) => n.default);
    return { _id: id(d), hostname: d.osInfo?.hostname || '', username: d.info?.username || '',
      part: id(d.info?.part), ip: network?.ip4 || '', mac: d.primaryMac || network?.mac || '',
      online: d.isOnline === true && new Date(d.lastSeen).getTime() >= now - ONLINE_WINDOW_MS,
      lastSeen: d.lastSeen || null, violation: d.softwareInfringement === true, location: locations.get(id(d)) || null };
  });
  if (map.background.kind === 'reference') map.background = referenceImage();
  res.set('Cache-Control', 'private, no-store');
  return ok(res, { map, devices: summary, serverTime: new Date(now).toISOString() });
});
exports.save = respond(async (req, res) => {
  const body = req.body || {};
  if (Object.keys(body).some((k) => !['revision', 'zones', 'changes'].includes(k))) fail('Unsupported map update field');
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) fail('A valid map revision is required');
  const current = await model().findOne({ _id: mapId(req), removed: false }).lean();
  if (!current) fail('Map not found', 404);
  if (current.revision !== body.revision) fail('Map was edited by another user. Reload before saving.', 409);
  const zones = validateZones(body.zones ?? current.zones);
  const validParts = await mongoose.model('Part').find({ _id: { $in: zones.map((z) => z.part) }, removed: false }).select('_id').lean();
  const partIds = new Set(validParts.map(id));
  if (zones.some((z) => !partIds.has(z.part))) fail('One or more departments are no longer available', 422);
  const changes = body.changes ?? [];
  if (!Array.isArray(changes) || changes.length > 2000 || changes.some((c) => !c || !validId(c.device))) fail('Invalid placement changes');
  const devices = await mongoose.model('Device').find({ _id: { $in: changes.filter((c) => !c.remove).map((c) => c.device) }, removed: false })
    .select('info.factory info.part').lean();
  const placements = mergePlacements(current.placements, changes, zones, devices, current.factory);
  const previousZones = new Map(current.zones.map((z) => [z.id, z]));
  if (zones.some((z) => previousZones.has(z.id) && id(previousZones.get(z.id).part) !== z.part && placements.some((p) => p.zoneId === z.id))) {
    fail('Remove existing positions before assigning an occupied area to another department', 422);
  }
  await ensureIndexes();
  const updated = await model().findOneAndUpdate({ _id: current._id, removed: false, revision: body.revision },
    { $set: { zones, placements, updatedBy: req.admin._id }, $inc: { revision: 1 } }, { new: true, runValidators: true })
    .select('revision updated').lean();
  if (!updated) fail('Map changed while saving. Reload and try again.', 409);
  req.auditContext = { action: 'factory-map.update', resource: { type: 'FactoryMap', id: id(current), label: current.name }, summary: 'Updated department areas and device positions',
    changes: [{ field: 'revision', before: current.revision, after: updated.revision }, { field: 'zones', before: current.zones, after: zones }],
    metadata: { placementChanges: changes, placementChangeCount: changes.length, previousPlacementCount: current.placements.length, placementCount: placements.length, evidence: 'Revision-checked map update; arrays limited to 30 entries in audit' } };
  return ok(res, { revision: updated.revision, updated: updated.updated });
});
