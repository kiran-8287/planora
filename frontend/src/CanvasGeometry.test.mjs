import assert from 'node:assert/strict';
import test from 'node:test';
import { createFloor } from './planner/model.ts';
import {
  BASE_SCALE, alignmentAdjustment, boxSelection, closestDimensionReference, fitCamera,
  itemHandlePoints, project, resizeItem, rotateItem, unproject, zoomAt,
} from './CanvasGeometry.js';

const sofa = {
  id: 'sofa', type: 'sofa', name: 'Sofa', x: 1000, y: 800, width: 2000, depth: 900,
  rotation: 90, color: '#bfdbfe',
};

test('zoom keeps the model location under the cursor, even when scale is clamped', () => {
  const camera = { x: 46, y: -28, scale: BASE_SCALE };
  const pointer = { x: 317, y: 428 };
  const modelPoint = unproject(pointer, camera);
  const zoomed = zoomAt(camera, pointer, 20);
  assert.equal(zoomed.scale, 3);
  const projected = project(modelPoint, zoomed);
  assert.ok(Math.abs(projected.x - pointer.x) < 0.001);
  assert.ok(Math.abs(projected.y - pointer.y) < 0.001);
});

test('fit keeps the entire drawing in the mobile viewport clear of rulers', () => {
  const bounds = { minX: -1800, minY: -600, maxX: 10500, maxY: 13000, width: 12300, height: 13600 };
  const size = { width: 390, height: 710 };
  const camera = fitCamera(bounds, size);
  const top = project({ x: bounds.minX, y: bounds.minY }, camera);
  const bottom = project({ x: bounds.maxX, y: bounds.maxY }, camera);
  assert.ok(top.x >= 28 && top.y >= 28);
  assert.ok(bottom.x <= size.width && bottom.y <= size.height);
});

test('resizing a rotated item keeps the opposite handle and depth in place', () => {
  const initial = itemHandlePoints(sofa, 22);
  const patch = resizeItem(sofa, 'e', initial.e, { x: initial.e.x, y: initial.e.y + 275 }, false);
  const resized = itemHandlePoints({ ...sofa, ...patch }, 22);
  assert.equal(patch.depth, sofa.depth);
  assert.equal(patch.width, 2275);
  assert.ok(Math.hypot(resized.w.x - initial.w.x, resized.w.y - initial.w.y) <= 0.71);
  assert.equal(rotateItem(sofa, initial.e, initial.s, true).rotation, 180);
});

test('box selection respects lock and visibility and crosses rotated footprints', () => {
  const floor = { ...createFloor(), items: [
    sofa,
    { ...sofa, id: 'locked', x: 2250, locked: true },
    { ...sofa, id: 'hidden', x: 2250, hidden: true },
  ] };
  assert.deepEqual(boxSelection(floor, { x: 1200, y: 0 }, { x: 2800, y: 2500 }),
    [{ kind: 'item', id: sofa.id }]);
  assert.deepEqual(boxSelection(floor, { x: 2100, y: 500 }, { x: 1400, y: 1200 }),
    [{ kind: 'item', id: sofa.id }]);
});

test('furniture guides align nearest model-space edges, and dimensions choose real entity anchors', () => {
  const item = { ...sofa, rotation: 0 };
  const adjacent = { ...item, id: 'chair', x: 3080, y: 800 };
  const aligned = alignmentAdjustment([item, adjacent], item, new Set([item.id]), 65, 8, 20);
  assert.deepEqual(aligned, { dx: 80, dy: 0, guides: { x: 3080, y: 800 } });
  const floor = { ...createFloor(), items: [item] };
  const reference = closestDimensionReference(floor, { x: 2990, y: 803 }, 25);
  assert.deepEqual(reference.reference, { kind: 'item', id: item.id, anchor: 'ne' });
  assert.deepEqual(reference.point, { x: 3000, y: 800 });
});
