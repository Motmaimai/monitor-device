const id = (v) => String(v?._id || v || '');
const validId = (v) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);
const fail = (message, status = 400) => { const error = new Error(message); error.status = status; throw error; };
const unit = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const inside = (p, z) => unit(p.x) && unit(p.y) && p.x >= z.x - 1e-8 && p.y >= z.y - 1e-8 &&
  p.x <= z.x + z.width + 1e-8 && p.y <= z.y + z.height + 1e-8;

function validateZones(zones) {
  if (!Array.isArray(zones) || zones.length > 200) fail('A map supports up to 200 areas');
  const ids = new Set();
  return zones.map((z) => {
    if (!z || typeof z.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(z.id) || ids.has(z.id)) fail('Invalid or duplicate area id');
    ids.add(z.id);
    if (!validId(id(z.part))) fail('Every area must belong to a department');
    if (typeof z.name !== 'string' || !z.name.trim() || z.name.trim().length > 100) fail('Area name is required (maximum 100 characters)');
    if (![z.x, z.y, z.width, z.height].every(unit) || z.width < 0.005 || z.height < 0.005 ||
        z.x + z.width > 1 + 1e-8 || z.y + z.height > 1 + 1e-8) fail('Area must be inside the floor plan');
    if (!/^#[a-f\d]{6}$/i.test(z.color || '')) fail('Invalid area color');
    return { id: z.id, part: id(z.part), name: z.name.trim(), x: z.x, y: z.y, width: z.width, height: z.height, color: z.color };
  });
}

function mergePlacements(existing, changes, zones, devices, factory) {
  if (!Array.isArray(changes) || changes.length > 2000) fail('At most 2000 placements can be saved at once');
  const result = new Map((existing || []).map((p) => [id(p.device), { device: id(p.device), zoneId: p.zoneId, x: p.x, y: p.y }]));
  const zoneById = new Map(zones.map((z) => [z.id, z]));
  const deviceById = new Map(devices.map((d) => [id(d), d]));
  const changed = new Set();
  for (const change of changes) {
    if (!change || !validId(change.device) || changed.has(change.device)) fail('Invalid or duplicate device in changes');
    changed.add(change.device);
    if (change.remove === true) { result.delete(change.device); continue; }
    const zone = zoneById.get(change.zoneId), device = deviceById.get(change.device);
    if (!device || device.removed || id(device.info?.factory) !== id(factory)) fail('Device does not belong to this factory', 422);
    if (!zone || id(device.info?.part) !== id(zone.part)) fail('Device and area must belong to the same department', 422);
    if (!inside(change, zone)) fail('Device must be placed inside its department area', 422);
    result.set(change.device, { device: change.device, zoneId: zone.id, x: change.x, y: change.y });
  }
  if (result.size > 10000) fail('A map supports up to 10000 placements');
  // Existing records can become stale after reassignment. They may be explicitly
  // removed, but deleting/resizing an area must not leave dangling coordinates.
  for (const p of result.values()) {
    const zone = zoneById.get(p.zoneId);
    if (!zone || !inside(p, zone)) fail('Remove or move devices before deleting/resizing their area', 422);
  }
  return [...result.values()];
}

function rasterInfo(dataUrl) {
  if (typeof dataUrl !== 'string' || dataUrl.length > 5600000) fail('Image must not exceed 4 MB');
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z\d+/]+={0,2})$/.exec(dataUrl);
  if (!match) fail('Only PNG and JPEG raster floor plans are accepted');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > 4 * 1024 * 1024 || bytes.length < 32) fail('Invalid image or image larger than 4 MB');
  let width, height;
  if (match[1] === 'png') {
    if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || bytes.toString('ascii', 12, 16) !== 'IHDR') fail('Invalid PNG image');
    width = bytes.readUInt32BE(16); height = bytes.readUInt32BE(20);
  } else {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('Invalid JPEG image');
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const length = bytes.readUInt16BE(offset + 2);
      if (length < 2 || offset + length + 2 > bytes.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        height = bytes.readUInt16BE(offset + 5); width = bytes.readUInt16BE(offset + 7); break;
      }
      offset += length + 2;
    }
  }
  if (!width || !height || width > 20000 || height > 20000 || width * height > 80000000) fail('Image dimensions are invalid or too large');
  return { width, height };
}

module.exports = { id, validId, fail, inside, validateZones, mergePlacements, rasterInfo };
