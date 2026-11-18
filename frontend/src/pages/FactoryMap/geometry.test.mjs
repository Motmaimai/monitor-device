import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rectangleBetween,
  clusterPoints,
  constrainView,
  fitZone,
  inside,
  placementChanges,
  zoneFor,
  zoomView,
} from './geometry.mjs';
test('area gestures are direction independent and clip image letterboxing correctly', () => {
  assert.deepEqual(rectangleBetween({ x: -0.1, y: 0.1 }, { x: 0.5, y: 1.1 }), {
    x: 0,
    y: 0.1,
    width: 0.5,
    height: 0.9,
  });
  const a = { x: 0.2, y: 0.1 },
    b = { x: 0.7, y: 0.8 };
  assert.deepEqual(rectangleBetween(a, b), rectangleBetween(b, a));
});
const view = { x: 0, y: 0, width: 1000, height: 600 };
test('1500 nearby devices collapse into counted screen-space clusters without losing any', () => {
  const points = Array.from({ length: 1500 }, (_, i) => ({
    device: String(i),
    zoneId: 'IT',
    x: 0.4 + (i % 10) / 1000,
    y: 0.4 + (i % 15) / 1000,
    online: i % 2 === 0,
  }));
  const clusters = clusterPoints(points, view, 600, 1);
  assert.ok(clusters.length < 10);
  assert.equal(
    clusters.reduce((n, c) => n + c.count, 0),
    1500
  );
  assert.equal(
    clusters.reduce((n, c) => n + c.online, 0),
    750
  );
});
test('clusters separate department areas and preserve a selected device as its own draggable point', () => {
  const points = [
    { device: 'a', zoneId: 'one', x: 0.5, y: 0.5 },
    { device: 'b', zoneId: 'one', x: 0.5, y: 0.5 },
    { device: 'c', zoneId: 'two', x: 0.5, y: 0.5 },
  ];
  assert.equal(clusterPoints(points, view, 600, 1).length, 2);
  const selected = clusterPoints(points, view, 600, 1, 44, 'a');
  assert.equal(selected.length, 3);
  assert.deepEqual(selected.find((g) => g.key === 'selected:a').devices, ['a']);
});
test('zoom, viewport culling and screen size change clusters, never stored normalized coordinates', () => {
  const point = { device: 'a', zoneId: 'one', x: 0.5, y: 0.5 };
  const original = JSON.stringify(point);
  for (const scale of [0.4, 1, 4]) clusterPoints([point], view, 600, scale);
  assert.equal(JSON.stringify(point), original);
  assert.equal(
    clusterPoints([{ ...point, x: 0.95 }], { x: 0, y: 0, width: 200, height: 120 }, 600, 1).length,
    0
  );
});
test('zoom anchors and pan limits stay inside the image and preserve aspect ratio', () => {
  const next = zoomView(view, 2, 600, { x: 500, y: 300 });
  assert.deepEqual(next, { x: 250, y: 150, width: 500, height: 300 });
  const bounded = constrainView({ x: -100, y: 900, width: 200 }, 600);
  assert.equal(bounded.x, 0);
  assert.equal(bounded.y + bounded.height, 600);
  assert.equal(zoomView(view, 100, 600).width, 62.5);
});
test('area focus includes its full bounding rectangle', () => {
  const zone = { x: 0.2, y: 0.3, width: 0.4, height: 0.2 };
  const focused = fitZone(zone, 600);
  assert.ok(focused.x <= zone.x * 1000);
  assert.ok(focused.x + focused.width >= (zone.x + zone.width) * 1000);
  assert.ok(focused.y <= zone.y * 600);
});
test('point placement resolves only matching departments and chooses the smallest matching area', () => {
  const large = { id: 'large', part: 'IT', x: 0, y: 0, width: 1, height: 1 };
  const small = { id: 'small', part: 'IT', x: 0.4, y: 0.4, width: 0.2, height: 0.2 };
  assert.equal(zoneFor({ x: 0.5, y: 0.5 }, [large, small], 'IT').id, 'small');
  assert.equal(zoneFor({ x: 0.5, y: 0.5 }, [large, small], 'HR'), null);
  assert.equal(inside({ x: -1, y: 0.5 }, large), false);
});
test('bulk diffs include only changed and explicitly removed devices', () => {
  const a = { device: 'a', zoneId: 'IT', x: 0.1, y: 0.2 },
    b = { device: 'b', zoneId: 'IT', x: 0.3, y: 0.4 };
  const changes = placementChanges([a, b], [{ ...a, x: 0.2 }]);
  assert.deepEqual(changes, [
    { device: 'b', remove: true },
    { ...a, x: 0.2 },
  ]);
  assert.deepEqual(placementChanges([a, b], [b, a]), []);
});
