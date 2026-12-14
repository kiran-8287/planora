import { itemCorners, openingPoint, snapPoint } from './planner/model.ts';

export const MIN_SCALE = 0.0075;
export const MAX_SCALE = 3;
export const BASE_SCALE = 0.085;
export const RULER_SIZE = 28;

export function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

export function samePoint(a, b, tolerance = 1) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
}

export function project(point, camera) {
  return { x: point.x * camera.scale + camera.x, y: point.y * camera.scale + camera.y };
}

export function unproject(point, camera) {
  return { x: (point.x - camera.x) / camera.scale, y: (point.y - camera.y) / camera.scale };
}

export function zoomAt(camera, position, scale, target = position) {
  const world = unproject(position, camera);
  const next = clamp(scale, MIN_SCALE, MAX_SCALE);
  return { x: target.x - world.x * next, y: target.y - world.y * next, scale: next };
}

export function fitCamera(bounds, size, isometric = false) {
  const sidePadding = Math.min(64, size.width / 10);
  const topPadding = Math.min(64, size.height / 10);
  const width = (isometric ? 0.866 * (bounds.width + bounds.height) : bounds.width) || 1;
  const height = (isometric ? 0.46 * (bounds.width + bounds.height) : bounds.height) || 1;
  const availableWidth = Math.max(50, size.width - RULER_SIZE - sidePadding * 2);
  const availableHeight = Math.max(50, size.height - RULER_SIZE - topPadding * 2);
  const scale = clamp(Math.min(availableWidth / width, availableHeight / height, 0.35),
    MIN_SCALE, MAX_SCALE);
  const focus = {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
  };
  return {
    x: (size.width + RULER_SIZE) / 2 - focus.x * scale,
    y: (size.height + RULER_SIZE) / 2 - focus.y * scale,
    scale,
  };
}

export function toolPoint(point, floor, camera, options = {}) {
  const { snap, gridStep, bypassSnap, origin, constrainAngle } = options;
  const stepped = snapPoint(point, floor, {
    step: gridStep,
    tolerance: Math.min(300, 10 / camera.scale),
    enabled: snap && !bypassSnap,
  });
  if (origin && constrainAngle) {
    const dx = stepped.x - origin.x;
    const dy = stepped.y - origin.y;
    const length = Math.hypot(dx, dy);
    const angularStep = Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / angularStep) * angularStep;
    return {
      x: Math.round(origin.x + Math.cos(angle) * length),
      y: Math.round(origin.y + Math.sin(angle) * length),
    };
  }
  return { x: Math.round(stepped.x), y: Math.round(stepped.y) };
}

export function rectPoints(a, b) {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x, b.x);
  const maxY = Math.max(a.y, b.y);
  return [
    { x: minX, y: minY }, { x: maxX, y: minY },
    { x: maxX, y: maxY }, { x: minX, y: maxY },
  ];
}

export function pointList(points) {
  return points.map(({ x, y }) => [x, y].join(',')).join(' ');
}

export function footprintCenter(item) {
  return { x: item.x + item.width / 2, y: item.y + item.depth / 2 };
}

function rotatingAxes(item) {
  const radians = (item.rotation || 0) * Math.PI / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

export function itemHandlePoints(item, spacing) {
  const axes = rotatingAxes(item);
  const center = footprintCenter(item);
  const above = item.depth / 2 + spacing;
  const rotate = { x: center.x + axes.sin * above, y: center.y - axes.cos * above };
  const [nw, ne, se, sw] = itemCorners(item);
  const half = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return {
    nw, n: half(nw, ne), ne, e: half(ne, se),
    se, s: half(se, sw), sw, w: half(sw, nw), rotate,
  };
}

export function resizeItem(item, handle, start, point, ratioLocked) {
  const axes = rotatingAxes(item);
  const dx = point.x - start.x;
  const dy = point.y - start.y;
  const localX = dx * axes.cos + dy * axes.sin;
  const localY = -dx * axes.sin + dy * axes.cos;
  let left = -item.width / 2;
  let right = item.width / 2;
  let top = -item.depth / 2;
  let bottom = item.depth / 2;
  const min = 50;

  if (handle.includes('w')) left = Math.min(left + localX, right - min);
  if (handle.includes('e')) right = Math.max(right + localX, left + min);
  if (handle.includes('n')) top = Math.min(top + localY, bottom - min);
  if (handle.includes('s')) bottom = Math.max(bottom + localY, top + min);

  if (ratioLocked && handle.length === 2) {
    const ratio = item.width / item.depth;
    const width = right - left;
    const depth = bottom - top;
    const adjustedWidth = Math.max(width, depth * ratio);
    const adjustedDepth = adjustedWidth / ratio;
    if (handle.includes('w')) left = right - adjustedWidth;
    else right = left + adjustedWidth;
    if (handle.includes('n')) top = bottom - adjustedDepth;
    else bottom = top + adjustedDepth;
  }

  const original = footprintCenter(item);
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const center = { x: original.x + cx * axes.cos - cy * axes.sin, y: original.y + cx * axes.sin + cy * axes.cos };
  const width = Math.round(right - left);
  const depth = Math.round(bottom - top);
  return { x: Math.round(center.x - width / 2), y: Math.round(center.y - depth / 2), width, depth };
}

export function rotateItem(item, initial, point, stepped) {
  const center = footprintCenter(item);
  const from = Math.atan2(initial.y - center.y, initial.x - center.x);
  const to = Math.atan2(point.y - center.y, point.x - center.x);
  const angle = ((item.rotation || 0) + (to - from) * 180 / Math.PI + 360) % 360;
  const step = stepped ? 15 : 1;
  return { rotation: (Math.round(angle / step) * step) % 360 };
}

export function alignmentAdjustment(items, movingItem, movingIds, dx, dy, tolerance) {
  let bestX;
  let bestY;
  const current = itemCorners({ ...movingItem, x: movingItem.x + dx, y: movingItem.y + dy });

  function alignmentAxes(points) {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    return { xs: [left, (left + right) / 2, right], ys: [top, (top + bottom) / 2, bottom] };
  }

  const axes = alignmentAxes(current);
  for (const item of items) {
    if (item.hidden || movingIds.has(item.id)) continue;
    const others = alignmentAxes(itemCorners(item));
    for (const x of axes.xs) {
      for (const to of others.xs) {
        const delta = to - x;
        if (Math.abs(delta) <= tolerance && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
          bestX = { delta, value: to };
        }
      }
    }
    for (const y of axes.ys) {
      for (const to of others.ys) {
        const delta = to - y;
        if (Math.abs(delta) <= tolerance && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
          bestY = { delta, value: to };
        }
      }
    }
  }

  return {
    dx: dx + (bestX?.delta ?? 0), dy: dy + (bestY?.delta ?? 0),
    guides: { x: bestX?.value, y: bestY?.value },
  };
}

export function boxSelection(floor, from, to) {
  const [low, , high] = rectPoints(from, to);
  const crossing = to.x < from.x;
  const selected = floor.items.filter((item) => {
    if (item.hidden || item.locked) return false;
    const corners = itemCorners(item);
    if (!crossing) return corners.every(({ x, y }) => x >= low.x && x <= high.x && y >= low.y && y <= high.y);
    const xs = corners.map(({ x }) => x);
    const ys = corners.map(({ y }) => y);
    return Math.min(...xs) <= high.x && Math.max(...xs) >= low.x
      && Math.min(...ys) <= high.y && Math.max(...ys) >= low.y;
  }).map((item) => ({ kind: 'item', id: item.id }));
  const overlaps = (points) => {
    const xs = points.map(({ x }) => x);
    const ys = points.map(({ y }) => y);
    const minX = Math.min(...xs); const maxX = Math.max(...xs);
    const minY = Math.min(...ys); const maxY = Math.max(...ys);
    if (crossing) return minX <= high.x && maxX >= low.x && minY <= high.y && maxY >= low.y;
    return minX >= low.x && maxX <= high.x && minY >= low.y && maxY <= high.y;
  };
  for (const wall of floor.walls) {
    if (overlaps([{ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }])) selected.push({ kind: 'wall', id: wall.id });
  }
  for (const room of floor.rooms) {
    if (overlaps(room.points)) selected.push({ kind: 'room', id: room.id });
  }
  for (const note of floor.texts ?? []) {
    const width = note.text.length * note.fontSize * 0.35;
    const height = note.fontSize;
    const points = [{ x: note.x, y: note.y - height / 2 }, { x: note.x + width, y: note.y + height / 2 }];
    if (overlaps(points)) selected.push({ kind: 'text', id: note.id });
  }
  return selected;
}

export function closestDimensionReference(floor, point, tolerance) {
  let nearest;
  const include = (position, reference) => {
    const distance = Math.hypot(position.x - point.x, position.y - point.y);
    if (distance <= tolerance && (!nearest || distance < nearest.distance)) {
      nearest = { point: position, reference, distance };
    }
  };
  for (const wall of floor.walls) {
    include({ x: wall.x1, y: wall.y1 }, { kind: 'wall', id: wall.id, anchor: 'start' });
    include({ x: wall.x2, y: wall.y2 }, { kind: 'wall', id: wall.id, anchor: 'end' });
  }
  for (const item of floor.items) {
    if (item.hidden) continue;
    itemCorners(item).forEach((corner, index) => {
      include(corner, { kind: 'item', id: item.id, anchor: ['nw', 'ne', 'se', 'sw'][index] });
    });
    include(footprintCenter(item), { kind: 'item', id: item.id, anchor: 'center' });
  }
  for (const opening of floor.openings) {
    const host = floor.walls.find((wall) => wall.id === opening.wallId);
    if (host) include(openingPoint(host, opening.offset), { kind: 'opening', id: opening.id, anchor: 'center' });
  }
  return nearest;
}
