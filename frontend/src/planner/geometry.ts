import type { Dimension, DimensionRef, Floor, Item, Point, Room, Units, Wall } from './model.ts';

const EPSILON = 1e-7;
const JOIN_TOLERANCE = 1;

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function samePoint(a: Point, b: Point) {
  return a.x === b.x && a.y === b.y;
}

export function pointKey(point: Point) {
  return point.x + ',' + point.y;
}

export function pointOnWall(wall: Wall) {
  return [{ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }] as const;
}

export function wallLength(wall: Wall) {
  return Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
}

export function openingPoint(wall: Wall, offset: number): Point {
  const fraction = wallLength(wall) ? offset / wallLength(wall) : 0;
  return {
    x: wall.x1 + (wall.x2 - wall.x1) * fraction,
    y: wall.y1 + (wall.y2 - wall.y1) * fraction,
  };
}

export function projectPoint(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const squared = dx * dx + dy * dy;
  const ratio = squared ? ((point.x - a.x) * dx + (point.y - a.y) * dy) / squared : 0;
  const pinnedRatio = Math.max(0, Math.min(1, ratio));
  const projected = { x: a.x + dx * pinnedRatio, y: a.y + dy * pinnedRatio };
  return { point: projected, ratio, offset: pinnedRatio * Math.sqrt(squared), distance: distance(point, projected) };
}

export function pointOnSegment(point: Point, a: Point, b: Point, tolerance = JOIN_TOLERANCE) {
  return projectPoint(point, a, b).distance <= tolerance;
}

function cross(a: Point, b: Point) {
  return a.x * b.y - a.y * b.x;
}

function offset(origin: Point, point: Point) {
  return { x: point.x - origin.x, y: point.y - origin.y };
}

export function lineIntersection(a: Point, b: Point, c: Point, d: Point) {
  const first = offset(a, b);
  const second = offset(c, d);
  const difference = offset(a, c);
  const denominator = cross(first, second);
  if (Math.abs(denominator) < EPSILON) return null;
  const t = cross(difference, second) / denominator;
  const u = cross(difference, first) / denominator;
  return { point: { x: a.x + t * first.x, y: a.y + t * first.y }, t, u };
}

export function segmentIntersection(a: Point, b: Point, c: Point, d: Point) {
  const result = lineIntersection(a, b, c, d);
  if (!result || result.t < -EPSILON || result.t > 1 + EPSILON || result.u < -EPSILON || result.u > 1 + EPSILON) return null;
  return result;
}

export function collinearOverlap(a: Point, b: Point, c: Point, d: Point) {
  const line = offset(a, b);
  const length = distance(a, b);
  if (!length || Math.abs(cross(line, offset(a, c))) / length > JOIN_TOLERANCE ||
    Math.abs(cross(line, offset(a, d))) / length > JOIN_TOLERANCE) return false;
  const first = projectPoint(c, a, b).ratio;
  const second = projectPoint(d, a, b).ratio;
  const overlap = Math.min(1, Math.max(first, second)) - Math.max(0, Math.min(first, second));
  return overlap * length > JOIN_TOLERANCE;
}

export function signedPolygonArea(points: Point[]) {
  return points.reduce((area, point, index) => area + cross(point, points[(index + 1) % points.length]), 0) / 2;
}

export function polygonArea(points: Point[]) {
  return Math.abs(signedPolygonArea(points));
}

export function polygonPerimeter(points: Point[]) {
  return points.reduce((total, point, index) => total + distance(point, points[(index + 1) % points.length]), 0);
}

export function validPolygon(points: Point[]) {
  if (points.length < 3 || new Set(points.map(pointKey)).size !== points.length || polygonArea(points) < 2500) return false;
  return points.every((a, index) => {
    const b = points[(index + 1) % points.length];
    if (distance(a, b) < 25) return false;
    return points.every((c, otherIndex) => {
      if (otherIndex <= index + 1 || (index === 0 && otherIndex === points.length - 1)) return true;
      const d = points[(otherIndex + 1) % points.length];
      return !segmentIntersection(a, b, c, d) && !pointOnSegment(a, c, d) && !pointOnSegment(b, c, d) &&
        !pointOnSegment(c, a, b) && !pointOnSegment(d, a, b);
    });
  });
}

export function pointInPolygon(point: Point, points: Point[], includeBoundary = true) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (pointOnSegment(point, a, b, EPSILON)) return includeBoundary;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function polygonCenter(points: Point[]) {
  const area = signedPolygonArea(points);
  if (!area) {
    return {
      x: points.reduce((sum, point) => sum + point.x, 0) / (points.length || 1),
      y: points.reduce((sum, point) => sum + point.y, 0) / (points.length || 1),
    };
  }
  const sum = points.reduce((acc, point, index) => {
    const next = points[(index + 1) % points.length];
    const factor = cross(point, next);
    return { x: acc.x + (point.x + next.x) * factor, y: acc.y + (point.y + next.y) * factor };
  }, { x: 0, y: 0 });
  return { x: sum.x / (6 * area), y: sum.y / (6 * area) };
}

export function roomAtPoint(floor: Floor, point: Point) {
  return floor.rooms.find((room) => pointInPolygon(point, room.points)) ?? null;
}

export function innerRoomPoints(room: Room, floor?: Floor) {
  const points = room.points;
  if (!floor?.walls.length || points.length < 3) return points;
  const direction = Math.sign(signedPolygonArea(points)) || 1;
  const moved = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const midpoint = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
    const wall = floor.walls.find((wall) => {
      const [a, b] = pointOnWall(wall);
      return pointOnSegment(midpoint, a, b) &&
        Math.abs(cross(offset(a, b), offset(point, next))) / (distance(a, b) * distance(point, next)) < 0.001;
    });
    const inset = (wall?.thickness ?? 0) / 2;
    const length = distance(point, next);
    const x = -(next.y - point.y) * direction * inset / length;
    const y = (next.x - point.x) * direction * inset / length;
    return [{ x: point.x + x, y: point.y + y }, { x: next.x + x, y: next.y + y }] as const;
  });
  const interior = moved.map(([start, end], index) => {
    const [previousStart, previousEnd] = moved[(index + moved.length - 1) % moved.length];
    return lineIntersection(previousStart, previousEnd, start, end)?.point ?? start;
  });
  // A very small room can invert both axes and still retain its winding.
  const reversedEdge = interior.some((point,i) => {
    const j = (i+1)%points.length;
    return (interior[j].x-point.x)*(points[j].x-points[i].x) +
      (interior[j].y-point.y)*(points[j].y-points[i].y) <= 0;
  });
  if (reversedEdge || Math.sign(signedPolygonArea(interior)) !== direction ||
      !interior.every((point) => pointInPolygon(point, points) || points.some((a, i) => pointOnSegment(point, a, points[(i + 1) % points.length]))) ||
      !validPolygon(interior)) return [];
  return interior;
}

export function roomArea(room: Room, floor?: Floor) {
  if (room.closed === false) return 0;
  return polygonArea(innerRoomPoints(room, floor));
}

export function roomPerimeter(room: Room, floor?: Floor) {
  if (room.closed === false) return 0;
  return polygonPerimeter(innerRoomPoints(room, floor));
}

export function itemCorners(item: Item): Point[] {
  const angle = item.rotation * Math.PI / 180;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const cx = item.x + item.width / 2;
  const cy = item.y + item.depth / 2;
  return [
    { x: -item.width / 2, y: -item.depth / 2 },
    { x: item.width / 2, y: -item.depth / 2 },
    { x: item.width / 2, y: item.depth / 2 },
    { x: -item.width / 2, y: item.depth / 2 },
  ].map(({ x, y }) => ({ x: cx + x * cos - y * sin, y: cy + x * sin + y * cos }));
}

function resolveAnchor(floor: Floor, ref: DimensionRef): Point | null {
  if (ref.kind === 'wall') {
    const wall = floor.walls.find((wall) => wall.id === ref.id);
    if (!wall) return null;
    const [a, b] = pointOnWall(wall);
    return ref.anchor === 'start' ? a : ref.anchor === 'end' ? b : openingPoint(wall, wallLength(wall) / 2);
  }
  if (ref.kind === 'opening') {
    const opening = floor.openings.find((opening) => opening.id === ref.id);
    const wall = floor.walls.find((wall) => wall.id === opening?.wallId);
    if (!opening || !wall) return null;
    const relativeOffset = ref.anchor === 'start' ? -opening.width / 2 : ref.anchor === 'end' ? opening.width / 2 : 0;
    return openingPoint(wall, opening.offset + relativeOffset);
  }
  const item = floor.items.find((item) => item.id === ref.id);
  if (!item) return null;
  const index = ['nw', 'ne', 'se', 'sw'].indexOf(ref.anchor ?? '');
  return index === -1 ? { x: item.x + item.width / 2, y: item.y + item.depth / 2 } : itemCorners(item)[index];
}

export function resolveDimension(floor: Floor, dimension: Dimension) {
  const start = dimension.startRef ? resolveAnchor(floor, dimension.startRef) : null;
  const end = dimension.endRef ? resolveAnchor(floor, dimension.endRef) : null;
  return {
    ...dimension,
    x1: start?.x ?? dimension.x1, y1: start?.y ?? dimension.y1,
    x2: end?.x ?? dimension.x2, y2: end?.y ?? dimension.y2,
    brokenReference: Boolean((dimension.startRef && !start) || (dimension.endRef && !end)),
  };
}

export function floorBounds(floor: Floor) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  function include(point: Point, padding = 0) {
    minX = Math.min(minX, point.x - padding);
    minY = Math.min(minY, point.y - padding);
    maxX = Math.max(maxX, point.x + padding);
    maxY = Math.max(maxY, point.y + padding);
  }

  for (const wall of floor.walls) {
    for (const point of pointOnWall(wall)) include(point, wall.thickness / 2);
  }
  for (const room of floor.rooms) room.points.forEach((point) => include(point));
  for (const item of floor.items) {
    if (!item.hidden) itemCorners(item).forEach((point) => include(point));
  }
  for (const entry of floor.dimensions) {
    const dimension = resolveDimension(floor, entry);
    const start = { x: dimension.x1, y: dimension.y1 };
    const end = { x: dimension.x2, y: dimension.y2 };
    const length = distance(start, end);
    const offset = dimension.offset ?? 0;
    const dx = length ? -(end.y - start.y) * offset / length : 0;
    const dy = length ? (end.x - start.x) * offset / length : 0;
    include({ x: start.x + dx, y: start.y + dy });
    include({ x: end.x + dx, y: end.y + dy });
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 8000, maxY: 6000, width: 8000, height: 6000 };
  return { minX, minY, maxX, maxY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

export function closestWall(point: Point, floor: Floor, maxDistance = Infinity) {
  let best: { wall: Wall; point: Point; offset: number; distance: number } | null = null;
  for (const wall of floor.walls) {
    const result = projectPoint(point, ...pointOnWall(wall));
    if (result.distance <= maxDistance && (!best || result.distance < best.distance)) best = { wall, ...result };
  }
  return best;
}

export function snapPoint(point: Point, floor: Floor, options: { step?: number; tolerance?: number; enabled?: boolean } = {}): Point {
  const round = ({ x, y }: Point) => ({ x: Math.round(x), y: Math.round(y) });
  if (options.enabled === false) return round(point);
  const step = Math.max(1, options.step ?? 100);
  const tolerance = Math.max(0, options.tolerance ?? 80);
  let best: Point | undefined;
  let delta = tolerance + EPSILON;
  for (const wall of floor.walls) {
    const [a, b] = pointOnWall(wall);
    const projected = projectPoint(point, a, b);
    const ends = [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
    for (const candidate of ends) {
      const distanceTo = distance(candidate, point);
      if (distanceTo < delta) {
        best = candidate;
        delta = distanceTo;
      }
    }
    if (!best && projected.distance < tolerance / 2) {
      best = projected.point;
      delta = projected.distance + tolerance / 2;
    }
    for (const opening of floor.openings) {
      if (opening.wallId !== wall.id) continue;
      for (const edge of [opening.offset - opening.width / 2, opening.offset + opening.width / 2]) {
        const candidate = openingPoint(wall, edge);
        const distanceTo = distance(candidate, point);
        if (distanceTo < delta) {
          best = candidate;
          delta = distanceTo;
        }
      }
    }
  }
  return best ? round(best) : { x: Math.round(point.x / step) * step, y: Math.round(point.y / step) * step };
}

function simplifyBoundary(points: Point[]) {
  const boundary = [...points];
  let changed = true;
  while (changed && boundary.length > 3) {
    changed = false;
    for (let index = 0; index < boundary.length; index++) {
      const previous = boundary[(index + boundary.length - 1) % boundary.length];
      const current = boundary[index];
      const next = boundary[(index + 1) % boundary.length];
      if (samePoint(previous, next)) {
        boundary.splice(index, 1);
        boundary.splice(index % boundary.length, 1);
        changed = true;
        break;
      }
      if (pointOnSegment(current, previous, next, EPSILON)) {
        boundary.splice(index, 1);
        changed = true;
        break;
      }
    }
  }
  return boundary;
}

export function polygonKey(points: Point[]) {
  return simplifyBoundary(points).map(pointKey).sort().join(';');
}

export function floorFaces(walls: Wall[]) {
  const graph = new Map<string, { point: Point; neighbors: Set<string> }>();
  const visited = new Set<string>();
  const faces: Point[][] = [];
  function ensure(point: Point) {
    const key = pointKey(point);
    if (!graph.has(key)) graph.set(key, { point, neighbors: new Set() });
    return key;
  }
  for (const wall of walls) {
    const [a, b] = pointOnWall(wall);
    const first = ensure(a);
    const second = ensure(b);
    graph.get(first)!.neighbors.add(second);
    graph.get(second)!.neighbors.add(first);
  }
  const order = new Map<string, string[]>();
  for (const [key, { point, neighbors }] of graph) {
    const angle = (other: string) => {
      const node = graph.get(other)!.point;
      return Math.atan2(node.y - point.y, node.x - point.x);
    };
    order.set(key, Array.from(neighbors).sort((a, b) => angle(a) - angle(b)));
  }
  for (const [from, neighbors] of order) {
    for (const to of neighbors) {
      let a = from;
      let b = to;
      const face: Point[] = [];
      while (!visited.has(a + '>' + b)) {
        visited.add(a + '>' + b);
        face.push(graph.get(a)!.point);
        const next = order.get(b)!;
        const at = next.indexOf(a);
        [a, b] = [b, next[(at + next.length - 1) % next.length]];
      }
      if (a !== from || b !== to) continue;
      const boundary = simplifyBoundary(face);
      if (signedPolygonArea(boundary) > 10000 && validPolygon(boundary)) faces.push(boundary);
    }
  }
  return faces;
}

export function formatLength(mm: number, units: Units = 'metric', precision = 2) {
  if (!Number.isFinite(mm)) return '—';
  if (units === 'metric') return (mm / 1000).toFixed(Math.max(0, Math.min(4, precision))) + ' m';
  const sixteenths = Math.round(Math.abs(mm) / 25.4 * 16);
  const feet = Math.floor(sixteenths / 192);
  const inches = Math.floor(sixteenths % 192 / 16);
  let numerator = sixteenths % 16;
  let denominator = 16;
  while (numerator && numerator % 2 === 0) {
    numerator /= 2;
    denominator /= 2;
  }
  const fraction = numerator ? ' ' + numerator + '/' + denominator : '';
  return (mm < 0 ? '−' : '') + feet + '′ ' + inches + fraction + '″';
}

export function parseLength(text: string | number, units: Units = 'metric') {
  const value = String(text).trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”]/g, '"').replace(/−/g, '-');
  const decimal = value.match(/^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(mm|cm|m|in|ft|"|')?$/);
  if (decimal) {
    const amount = Number(decimal[1].replace(',', '.'));
    const unit = decimal[2] ?? (units === 'metric' ? 'm' : 'ft');
    const scale: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, ft: 304.8, "'": 304.8 };
    return Math.round(amount * scale[unit]);
  }
  const mixed = value.match(/^([+-])?(?:(\d+)\s*(?:'|ft)\s*(?:-\s*)?)?(?:(\d+(?:\.\d+)?)\s*)?(?:(\d+)\s*\/\s*(\d+)\s*)?(?:in|")?$/);
  if (!mixed || (!mixed[2] && !mixed[3] && !mixed[4]) || mixed[5] === '0' || (!mixed[2] && !mixed[4])) return NaN;
  const feet = Number(mixed[2] ?? 0);
  const inches = Number(mixed[3] ?? 0) + (mixed[4] ? Number(mixed[4]) / Number(mixed[5]) : 0);
  return Math.round((mixed[1] === '-' ? -1 : 1) * (feet * 304.8 + inches * 25.4));
}

export function formatArea(mm2: number, units: Units = 'metric', precision = 2) {
  if (!Number.isFinite(mm2)) return '—';
  return units === 'imperial'
    ? (mm2 / 92903.04).toFixed(Math.max(0, Math.min(4, precision))) + ' ft²'
    : (mm2 / 1000000).toFixed(Math.max(0, Math.min(4, precision))) + ' m²';
}
