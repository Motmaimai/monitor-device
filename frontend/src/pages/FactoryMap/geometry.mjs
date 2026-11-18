export const identity = (value) => String(value?._id || value || '');
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const inside = (p, z) =>
  p.x >= z.x && p.y >= z.y && p.x <= z.x + z.width && p.y <= z.y + z.height;
export function rectangleBetween(a, b) {
  const x = clamp(Math.min(a.x, b.x), 0, 1),
    y = clamp(Math.min(a.y, b.y), 0, 1);
  return {
    x,
    y,
    width: clamp(Math.max(a.x, b.x), 0, 1) - x,
    height: clamp(Math.max(a.y, b.y), 0, 1) - y,
  };
}
export function zoneFor(point, zones, part) {
  return (
    zones
      .filter((z) => identity(z.part) === identity(part) && inside(point, z))
      .sort((a, b) => a.width * a.height - b.width * b.height)[0] || null
  );
}
export function constrainView(view, height) {
  const width = clamp(view.width, 1000 / 16, 1000),
    h = (width * height) / 1000;
  return { x: clamp(view.x, 0, 1000 - width), y: clamp(view.y, 0, height - h), width, height: h };
}
export function zoomView(
  view,
  factor,
  height,
  anchor = { x: view.x + view.width / 2, y: view.y + view.height / 2 }
) {
  const width = clamp(view.width / factor, 1000 / 16, 1000),
    scale = width / view.width;
  return constrainView(
    { x: anchor.x - (anchor.x - view.x) * scale, y: anchor.y - (anchor.y - view.y) * scale, width },
    height
  );
}
export function fitZone(zone, height) {
  const zoom = clamp(Math.min(1 / (zone.width * 1.25), 1 / (zone.height * 1.25)), 1, 16);
  return constrainView(
    {
      x: (zone.x + zone.width / 2) * 1000 - 500 / zoom,
      y: (zone.y + zone.height / 2) * height - height / (2 * zoom),
      width: 1000 / zoom,
    },
    height
  );
}
// O(n) screen-space grid, not all-pairs distance comparisons. Counted clusters
// remain selectable even for coincident locations at the maximum zoom level.
export function clusterPoints(points, view, height, pixelsPerUnit, radius = 44, selected = '') {
  const groups = new Map();
  for (const p of points) {
    const x = p.x * 1000,
      y = p.y * height;
    if (
      x < view.x - 30 / pixelsPerUnit ||
      x > view.x + view.width + 30 / pixelsPerUnit ||
      y < view.y - 30 / pixelsPerUnit ||
      y > view.y + view.height + 30 / pixelsPerUnit
    )
      continue;
    const cell =
      p.device === selected
        ? 'selected:' + p.device
        : `${p.zoneId}:${Math.floor(((x - view.x) * pixelsPerUnit) / radius)}:${Math.floor(
            ((y - view.y) * pixelsPerUnit) / radius
          )}`;
    if (!groups.has(cell))
      groups.set(cell, { key: cell, x: 0, y: 0, devices: [], online: 0, violations: 0 });
    const group = groups.get(cell);
    group.x += p.x;
    group.y += p.y;
    group.devices.push(p.device);
    group.online += p.online ? 1 : 0;
    group.violations += p.violation ? 1 : 0;
  }
  return [...groups.values()].map((g) => ({
    ...g,
    count: g.devices.length,
    x: g.x / g.devices.length,
    y: g.y / g.devices.length,
  }));
}
export function placementChanges(before, after) {
  const old = new Map(before.map((p) => [identity(p.device), p]));
  const next = new Map(after.map((p) => [identity(p.device), p]));
  const changes = [];
  for (const id of old.keys()) if (!next.has(id)) changes.push({ device: id, remove: true });
  for (const [id, p] of next) {
    const previous = old.get(id);
    if (!previous || p.zoneId !== previous.zoneId || p.x !== previous.x || p.y !== previous.y) {
      changes.push({ device: id, zoneId: p.zoneId, x: p.x, y: p.y });
    }
  }
  return changes;
}
