import { checkPlacement, checkWallPath } from './placement.ts';
import {
  collinearOverlap, distance, floorFaces, itemCorners, openingPoint, pointInPolygon, pointKey, pointOnSegment, pointOnWall,
  polygonCenter, polygonKey, projectPoint, resolveDimension, roomAtPoint, samePoint, segmentIntersection,
  validPolygon, wallLength,
} from './geometry.ts';
import { starterFloor } from './templates.ts';

export {
  closestWall, distance, floorBounds, formatArea, formatLength, itemCorners, openingPoint, parseLength,
  pointInPolygon, polygonArea, polygonCenter, polygonPerimeter, resolveDimension, roomArea, roomAtPoint, roomPerimeter,
  snapPoint, wallLength,
} from './geometry.ts';
export { normalizeProject } from './migration.ts';

export type Units = 'metric' | 'imperial';
export type Point = { x: number; y: number };
export const FINISHES = ['plain', 'oak', 'parquet', 'tile', 'check', 'linen', 'stone', 'brick', 'stripe'] as const;
type Finish = typeof FINISHES[number];
function finishFields(draft: { texture?: Finish }) {
  return draft.texture && FINISHES.includes(draft.texture) ? { texture: draft.texture } : {};
}

export type Wall = { height?: number; color?: string; texture?: Finish; id: string; x1: number; y1: number; x2: number; y2: number; thickness: number };
export type Room = { texture?: Finish; id: string; name: string; points: Point[]; color?: string; closed?: boolean; labelX?: number; labelY?: number };
export type TextNote = { id: string; text: string; x: number; y: number; fontSize: number; color: string };
export type Opening = {
  id: string;
  wallId: string;
  type: 'door' | 'window' | 'passage';
  offset: number;
  width: number;
  height?: number;
  sillHeight?: number;
  hinge?: 'left' | 'right';
  swing?: 'inward' | 'outward';
};
export type Item = {
  variant?: string;
  id: string;
  type: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  rotation: number;
  texture?: Finish;
  color: string;
  flipX?: boolean;
  elevation?: number;
  verticalHeight?: number;
  roomId?: string | null;
  roomAssignment?: 'auto' | 'manual';
  locked?: boolean;
  hidden?: boolean;
  costMinor?: number | null;
  groupId?: string | null;
  favorite?: boolean;
  zIndex?: number;
};
export type DimensionRef = {
  kind: 'wall' | 'item' | 'opening';
  id: string;
  anchor?: 'start' | 'end' | 'center' | 'nw' | 'ne' | 'se' | 'sw';
};
export type Dimension = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  offset?: number;
  startRef?: DimensionRef;
  endRef?: DimensionRef;
  label?: string;
};
export type Floor = {
  id: string;
  name: string;
  walls: Wall[];
  rooms: Room[];
  openings: Opening[];
  items: Item[];
  dimensions: Dimension[];
  texts: TextNote[];
};
export type Project = {
  schemaVersion: 1;
  id: string;
  name: string;
  floors: Floor[];
  activeFloorId: string;
  units: Units;
  currency: string;
  updatedAt?: string;
  revision?: number;
  settings?: {
    gridStep?: number;
    gridEnabled?: boolean;
    snapToGrid?: boolean;
    northAngle?: number;
    dimensionPrecision?: number;
  };
};
type WallDraft = Omit<Wall, 'id' | 'thickness'> & Partial<Pick<Wall, 'id' | 'thickness'>>;
type RoomDraft = { texture?: Finish; id?: string; name?: string; color?: string; points: Point[]; thickness?: number; closed?: boolean; labelX?: number; labelY?: number };
type ItemDraft = Pick<Item, 'type' | 'name' | 'x' | 'y' | 'width' | 'depth'> & Partial<Item>;
type OpeningDraft = Omit<Opening, 'id'> & Partial<Pick<Opening, 'id'>>;
type DimensionDraft = Omit<Dimension, 'id'> & Partial<Pick<Dimension, 'id'>>;
type TextDraft = Omit<TextNote, 'id'> & Partial<Pick<TextNote, 'id'>>;
export type EntityKind = 'wall' | 'room' | 'opening' | 'item' | 'dimension' | 'text';

export const ENTITY_COLLECTIONS = { wall: 'walls', room: 'rooms', opening: 'openings', item: 'items', dimension: 'dimensions', text: 'texts' } as const;

const DEFAULT_WALL_THICKNESS = 150;
const MAX_COORDINATE = 1000000;

export function id() {
  return globalThis.crypto?.randomUUID?.() ?? 'planora-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

export function modelName(value: unknown, fallback = '') {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name && !fallback) throw new Error('A name is required.');
  return (name || fallback).slice(0, 120);
}

export function validId(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
}

export function coordinate(value: number, label = 'Coordinate') {
  if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE) throw new Error(label + ' must be a finite value within 1,000 m.');
  return Math.round(value);
}

export function modelLength(value: number, label: string, minimum = 1, maximum = MAX_COORDINATE) {
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(label + ' must be between ' + minimum + ' and ' + maximum + ' mm.');
  }
  return Math.round(value);
}

export function modelAngle(value: number) {
  if (!Number.isFinite(value)) throw new Error('Rotation must be a finite angle.');
  return ((Math.round(value * 100) / 100 % 360) + 360) % 360;
}

export function modelColor(value: unknown, fallback = '#BFDBFE') {
  return typeof value === 'string' && /^#(?:[a-f0-9]{3}|[a-f0-9]{6}|[a-f0-9]{8})$/i.test(value) ? value : fallback;
}

function checkUnique(collection: { id: string }[], entityId: string) {
  if (collection.some((entity) => entity.id === entityId)) throw new Error('This element already exists.');
}

export function createFloor(name = 'Ground floor'): Floor {
  return { id: id(), name: modelName(name, 'Ground floor'), walls: [], rooms: [], openings: [], items: [], dimensions: [], texts: [] };
}

export function createProject(name = 'Untitled project', starter = 'blank'): Project {
  const floor = starterFloor(starter);
  return {
    schemaVersion: 1,
    id: id(),
    name: modelName(name, 'Untitled project'),
    floors: [floor],
    activeFloorId: floor.id,
    units: 'metric',
    currency: 'USD',
    settings: { gridStep: 100, gridEnabled: true, snapToGrid: true, dimensionPrecision: 2 },
  };
}

export function activeFloor(project: Project): Floor {
  return project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0];
}

export function replaceFloor(project: Project, next: Floor): Project {
  if (!project.floors.some((floor) => floor.id === next.id)) throw new Error('This floor no longer exists.');
  return { ...project, floors: project.floors.map((floor) => floor.id === next.id ? next : floor) };
}

export function validateWall(draft: WallDraft): Wall {
  const wall = {
    id: validId(draft.id) ? draft.id! : id(),
    x1: coordinate(draft.x1), y1: coordinate(draft.y1),
    x2: coordinate(draft.x2), y2: coordinate(draft.y2),
    ...finishFields(draft),
    ...(draft.color ? { color: modelColor(draft.color) } : {}),
    ...(draft.height != null ? {height:modelLength(draft.height,'Wall height',100,30000)} : {}),
    thickness: modelLength(draft.thickness ?? DEFAULT_WALL_THICKNESS, 'Wall thickness', 20, 2000),
  };
  if (wallLength(wall) < 25) throw new Error('A wall needs at least 25 mm between its endpoints.');
  return wall;
}

function fragment(wall: Wall, a: Point, b: Point, newId: string): Wall {
  return validateWall({ ...wall, id: newId, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
}

function isWallEdge(wall: Wall, points: Point[]) {
  const [a, b] = pointOnWall(wall);
  return points.some((point, index) => {
    const next = points[(index + 1) % points.length];
    return pointOnSegment(a, point, next) && pointOnSegment(b, point, next);
  });
}

function splitPoints(points: Point[], a: Point, b: Point) {
  const unique = Array.from(new Map(points.map((point) => [pointKey(point), point])).values());
  return unique.sort((one, two) => projectPoint(one, a, b).ratio - projectPoint(two, a, b).ratio);
}

function wallsBetween(walls: Wall[], a: Point, b: Point) {
  return walls.filter((wall) => {
    const [c, d] = pointOnWall(wall);
    return pointOnSegment(a, c, d) && pointOnSegment(b, c, d);
  });
}

function remapSplitDimensions(dimensions: Dimension[], old: Wall, fragments: Wall[]) {
  function remap(ref: DimensionRef | undefined): DimensionRef | undefined {
    if (ref?.kind !== 'wall' || ref.id !== old.id || fragments.length < 2) return ref;
    if (ref.anchor === 'end') return { ...ref, id: fragments.at(-1)!.id };
    if (ref.anchor === 'center' || !ref.anchor) {
      const center = openingPoint(old, wallLength(old) / 2);
      const fragmentAtCenter = fragments.find((wall) => pointOnSegment(center, ...pointOnWall(wall)));
      return { ...ref, id: fragmentAtCenter?.id ?? fragments[0].id };
    }
    return ref;
  }
  return dimensions.map((dimension) => {
    const startRef = remap(dimension.startRef);
    const endRef = remap(dimension.endRef);
    return startRef !== dimension.startRef || endRef !== dimension.endRef ? { ...dimension, startRef, endRef } : dimension;
  });
}

function installWall(floor: Floor, proposed: Wall, reuse: boolean): Floor {
  checkWallPath(proposed, floor.walls);
  const [start, end] = pointOnWall(proposed);
  const proposedPoints = [start, end];
  const splitWalls: Wall[] = [];
  let dimensions = floor.dimensions;
  const openings = [...floor.openings];

  for (const existing of floor.walls) {
    const [a, b] = pointOnWall(existing);
    const points = [a, b];
    const intersection = segmentIntersection(start, end, a, b);
    if (intersection) {
      const at = { x: Math.round(intersection.point.x), y: Math.round(intersection.point.y) };
      if (distance(at, a) > 1 && distance(at, b) > 1) points.push(at);
      if (distance(at, start) > 1 && distance(at, end) > 1) proposedPoints.push(at);
    } else {
      for (const point of [start, end]) if (pointOnSegment(point, a, b) && distance(point, a) > 1 && distance(point, b) > 1) points.push(point);
      for (const point of [a, b]) if (pointOnSegment(point, start, end) && distance(point, start) > 1 && distance(point, end) > 1) proposedPoints.push(point);
    }
    const ordered = splitPoints(points, a, b);
    if (ordered.length === 2) {
      splitWalls.push(existing);
      continue;
    }
    const fragments = ordered.slice(1).map((next, index) => fragment(existing, ordered[index], next, index === 0 ? existing.id : id()));
    const cutOffsets = ordered.slice(1, -1).map((point) => projectPoint(point, a, b).offset);
    const openingIndexes = openings.map((opening, index) => opening.wallId === existing.id ? index : -1).filter((index) => index !== -1);
    for (const index of openingIndexes) {
      const opening = openings[index];
      if (cutOffsets.some((value) => value > opening.offset - opening.width / 2 && value < opening.offset + opening.width / 2)) {
        throw new Error('Move the opening before adding a wall junction through it.');
      }
      const segmentIndex = cutOffsets.filter((value) => value <= opening.offset).length;
      const precedingLength = segmentIndex ? cutOffsets[segmentIndex - 1] : 0;
      openings[index] = { ...opening, wallId: fragments[segmentIndex].id, offset: Math.round(opening.offset - precedingLength) };
      validateOpening({ ...floor, walls: fragments, openings }, openings[index]);
    }
    dimensions = remapSplitDimensions(dimensions, existing, fragments);
    splitWalls.push(...fragments);
  }
  const ordered = splitPoints(proposedPoints, start, end);
  const pieces: Wall[] = [];
  for (let index = 1; index < ordered.length; index++) {
    const a = ordered[index - 1];
    const b = ordered[index];
    if (wallsBetween(splitWalls, a, b).length) {
      if (!reuse) throw new Error('This wall overlaps a wall already in the plan.');
      continue;
    }
    pieces.push(fragment(proposed, a, b, pieces.length === 0 ? proposed.id : id()));
  }
  if (!pieces.length && ordered.length === 2 && splitWalls.length === floor.walls.length) return floor;
  return { ...floor, walls: [...splitWalls, ...pieces], openings, dimensions };
}

function reconcileRooms(floor: Floor): Floor {
  const faces = floorFaces(floor.walls);
  if (faces.length === floor.rooms.length && faces.every((points) => floor.rooms.some((room) => room.closed !== false && polygonKey(room.points) === polygonKey(points)))) return floor;
  const unmatched = [...floor.rooms];
  const rooms = faces.map((points): Room => {
    const key = polygonKey(points);
    const matchingIndex = unmatched.findIndex((room) => polygonKey(room.points) === key);
    if (matchingIndex !== -1) {
      const matching = unmatched.splice(matchingIndex, 1)[0];
      return matching.closed === false ? { ...matching, closed: true } : matching;
    }

    const center = polygonCenter(points);
    const likelyIndex = unmatched.findIndex((room) => pointInPolygon(center, room.points, false) ||
      pointInPolygon(polygonCenter(room.points), points, false));
    const previous = likelyIndex < 0 ? null : unmatched.splice(likelyIndex, 1)[0];
    return { id: previous?.id ?? id(), name: previous?.name ?? 'Room', points, ...finishFields(previous ?? {}), color: previous?.color };
  });

  const remaining = unmatched.filter((room) => !faces.some((points) => pointInPolygon(polygonCenter(room.points), points, false)))
    .map((room) => ({ ...room, closed: false }));
  const updated = { ...floor, rooms: [...rooms, ...remaining] };
  return {
    ...updated,
    items: floor.items.map((item) => {
      if (item.roomAssignment === 'manual' && (item.roomId === null || updated.rooms.some((room) => room.id === item.roomId))) return item;
      if (item.roomId && updated.rooms.some((room) => room.id === item.roomId && pointInPolygon(itemCenter(item), room.points))) return item;
      return { ...item, roomId: roomAtPoint(updated, itemCenter(item))?.id ?? null };
    }),
  };
}

export function addWall(floor: Floor, draft: WallDraft): Floor {
  const wall = validateWall(draft);
  checkUnique(floor.walls, wall.id);
  const [a,b] = pointOnWall(wall);
  if (floor.rooms.some(room => room.closed !== false && room.points.some(p =>
    distance(p,a)>1 && distance(p,b)>1 && pointOnSegment(p,a,b,1)))) {
    throw new Error('End the wall at the room corner before continuing.');
  }
  return reconcileRooms(installWall(floor, wall, false));
}

export function validateRoom(draft: RoomDraft): Room {
  const points = draft.points.map(({ x, y }) => ({ x: coordinate(x), y: coordinate(y) }));
  if (points.length > 200 || !validPolygon(points)) throw new Error('Draw a closed room boundary with at least three unique corners and no crossed edges.');
  return {
    id: validId(draft.id) ? draft.id! : id(),
    name: modelName(draft.name, 'Room'),
    points,
    ...finishFields(draft),
    ...(draft.color ? { color: modelColor(draft.color) } : {}),
    ...(typeof draft.closed === 'boolean' ? { closed: draft.closed } : {}),
    ...(typeof draft.labelX === 'number' && Number.isFinite(draft.labelX)
      && typeof draft.labelY === 'number' && Number.isFinite(draft.labelY)
      ? { labelX: coordinate(draft.labelX, 'Room label X'), labelY: coordinate(draft.labelY, 'Room label Y') } : {}),
  };
}

function roomsOverlap(a: Room, b: Room) {
  if (polygonKey(a.points) === polygonKey(b.points)) return true;
  const hasInteriorSample = (one: Point[], two: Point[]) => one.some((point, index) => {
    const next = one[(index + 1) % one.length];
    return pointInPolygon(point, two, false) || pointInPolygon({ x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 }, two, false);
  });
  if (hasInteriorSample(a.points, b.points) || hasInteriorSample(b.points, a.points)) return true;
  return a.points.some((start, i) => b.points.some((other, j) => {
    const intersection = segmentIntersection(start, a.points[(i + 1) % a.points.length], other, b.points[(j + 1) % b.points.length]);
    return intersection && intersection.t > 0 && intersection.t < 1 && intersection.u > 0 && intersection.u < 1;
  }));
}

export function addRoom(floor: Floor, draft: RoomDraft): Floor {
  const room = validateRoom(draft);
  const match = floor.rooms.find((existing) => polygonKey(existing.points) === polygonKey(room.points));
  if (match?.closed === false && !draft.id) {
    return addRoom({ ...floor, rooms: floor.rooms.filter((existing) => existing.id !== match.id) }, {
      ...draft, id: match.id, color: room.color ?? match.color,
    });
  }
  if (match && !draft.id) return {
    ...floor,
    rooms: floor.rooms.map((existing) => existing.id === match.id ? { ...existing, name: room.name, color: room.color ?? existing.color } : existing),
  };
  checkUnique(floor.rooms, room.id);
  if (floor.rooms.some((existing) => roomsOverlap(room, existing))) throw new Error('Room boundaries cannot overlap another room.');
  let updated = { ...floor, rooms: [...floor.rooms, room] };
  for (let index = 0; index < room.points.length; index++) {
    const a = room.points[index];
    const b = room.points[(index + 1) % room.points.length];
    updated = installWall(updated, validateWall({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, thickness: draft.thickness }), true);
  }
  return {
    ...updated,
    items: updated.items.map((item) => !item.roomId && item.roomAssignment !== 'manual' &&
      pointInPolygon(itemCenter(item), room.points) ? { ...item, roomId: room.id } : item),
  };
}

export function validateOpening(floor: Floor, draft: OpeningDraft): Opening {
  const wall = floor.walls.find((wall) => wall.id === draft.wallId);
  if (!wall) throw new Error('Choose a wall before placing an opening.');
  if (!['door', 'window', 'passage'].includes(draft.type)) throw new Error('Choose a door, window, or passage.');
  const opening: Opening = {
    id: validId(draft.id) ? draft.id! : id(),
    wallId: wall.id,
    type: draft.type,
    width: modelLength(draft.width, 'Opening width', 100, 12000),
    offset: coordinate(draft.offset, 'Opening offset'),
    ...(draft.type !== 'passage' && draft.height != null
      ? { height: modelLength(draft.height, 'Opening height', 100, 12000) } : {}),
    ...(draft.type === 'window' && draft.sillHeight != null
      ? { sillHeight: modelLength(draft.sillHeight, 'Window sill height', 0, 30000) } : {}),
    ...(draft.type === 'door' ? { hinge: draft.hinge === 'right' ? 'right' : 'left', swing: draft.swing === 'outward' ? 'outward' : 'inward' } as const : {}),
  };
  const wallHeight = wall.height ?? 2700;
  const defaultScale = Math.min(1, wallHeight / 2400);
  const openingHeight = opening.type === 'passage'
    ? wallHeight
    : opening.height ?? (opening.type === 'door' ? 2120 : 1440) * defaultScale;
  const sillHeight = opening.type === 'window' ? opening.sillHeight ?? 840 * defaultScale : 0;
  if (sillHeight + openingHeight > wallHeight) {
    throw new Error('The opening height and sill must fit within the wall.');
  }
  const start = opening.offset - opening.width / 2;
  const end = opening.offset + opening.width / 2;
  if (start < -0.5 || end > wallLength(wall) + 0.5) throw new Error('The opening does not fit within this wall.');
  if (floor.openings.some((other) => other.id !== opening.id && other.wallId === wall.id && start < other.offset + other.width / 2 && end > other.offset - other.width / 2)) {
    throw new Error('This opening overlaps another opening.');
  }
  return opening;
}

export function addOpening(floor: Floor, draft: OpeningDraft): Floor {
  const opening = validateOpening(floor, draft);
  checkUnique(floor.openings, opening.id);
  return { ...floor, openings: [...floor.openings, opening] };
}

export function itemCenter(item: Pick<Item, 'x' | 'y' | 'width' | 'depth'>): Point {
  return { x: item.x + item.width / 2, y: item.y + item.depth / 2 };
}

export function validateItem(floor: Floor, draft: ItemDraft, autoAssign = false): Item {
  const item: Item = {
    id: validId(draft.id) ? draft.id! : id(),
    type: modelName(draft.type, 'item'),
    ...(typeof draft.variant === 'string' ? { variant: modelName(draft.variant, draft.name) } : {}),
    name: modelName(draft.name, 'Furniture'),
    x: coordinate(draft.x, 'X position'), y: coordinate(draft.y, 'Y position'),
    width: modelLength(draft.width, 'Width', 10),
    depth: modelLength(draft.depth, 'Depth', 10),
    rotation: modelAngle(draft.rotation ?? 0),
    ...finishFields(draft),
    color: modelColor(draft.color),
    ...(typeof draft.flipX === 'boolean' ? { flipX: draft.flipX } : {}),
    ...(typeof draft.locked === 'boolean' ? { locked: draft.locked } : {}),
    ...(typeof draft.hidden === 'boolean' ? { hidden: draft.hidden } : {}),
    ...(typeof draft.favorite === 'boolean' ? { favorite: draft.favorite } : {}),
    ...(draft.roomAssignment === 'auto' || draft.roomAssignment === 'manual' ? { roomAssignment: draft.roomAssignment } : {}),
  };
  if (draft.elevation != null) item.elevation = modelLength(draft.elevation, 'Elevation', 0);
  if (draft.verticalHeight != null) item.verticalHeight = modelLength(draft.verticalHeight, 'Height', 0);
  if (draft.costMinor === null) item.costMinor = null;
  else if (draft.costMinor !== undefined) {
    if (!Number.isSafeInteger(draft.costMinor) || draft.costMinor < 0 || draft.costMinor > 1000000000000) throw new Error('Enter a valid nonnegative price.');
    item.costMinor = draft.costMinor;
  }
  if (draft.groupId === null || validId(draft.groupId)) item.groupId = draft.groupId;
  if (draft.zIndex != null && Number.isSafeInteger(draft.zIndex)) item.zIndex = draft.zIndex;
  if (draft.roomId === null) item.roomId = null;
  else if (draft.roomId !== undefined) {
    if (!floor.rooms.some((room) => room.id === draft.roomId)) throw new Error('The chosen room no longer exists.');
    item.roomId = draft.roomId;
  } else if (autoAssign) item.roomId = roomAtPoint(floor, itemCenter(item))?.id ?? null;
  return item;
}

export function addItem(floor: Floor, draft: ItemDraft): Floor {
  const item = validateItem(floor, draft, true);
  checkUnique(floor.items, item.id);
  return { ...floor, items: [...floor.items, item] };
}

// Search nearby grid positions as a unit so copies keep their relative layout.
export function duplicateItems(floor: Floor, selected: Item[], step: number): Floor {
  const groups = new Map<string,string>();
  const copies = selected.map(item => {
    const copy = { ...item, id: id() };
    if (item.groupId) {
      if (!groups.has(item.groupId)) groups.set(item.groupId, id());
      copy.groupId = groups.get(item.groupId);
    }
    return copy;
  });
  const corners = copies.flatMap(itemCorners);
  const span = (key: 'x'|'y') => {
    const values = corners.map(p => p[key]);
    return Math.ceil((Math.max(...values)-Math.min(...values))/step)*step;
  };
  const stride = Math.ceil(200/step)*step;
  const offsets = [[step,step]];
  function ring(x: number,y: number) {
    offsets.push([x,0],[0,y],[-x,0],[0,-y],[x,y],[-x,y],[x,-y],[-x,-y]);
  }
  ring(span('x'),span('y'));
  for (let radius=stride; radius<=5000; radius+=stride) ring(radius,radius);
  for (const [dx,dy] of offsets) {
    try {
      const moved = copies.map(item => validateItem(floor, {
        ...item, x:item.x+dx, y:item.y+dy,
        roomId:item.roomId===null ? null : undefined,
      },true));
      if (moved.some((item,i) => copies[i].roomId && item.roomId!==copies[i].roomId)) continue;
      const next = { ...floor, items: [...floor.items,...moved] };
      checkPlacement(floor,next);
      return next;
    } catch (error) {
      if (!(error instanceof Error) || error instanceof TypeError) throw error;
    }
  }
  throw new Error('No clear space nearby for a copy. Make space and try again.');
}

export function validateDimension(draft: DimensionDraft): Dimension {
  const dimension: Dimension = {
    id: validId(draft.id) ? draft.id! : id(),
    x1: coordinate(draft.x1), y1: coordinate(draft.y1),
    x2: coordinate(draft.x2), y2: coordinate(draft.y2),
    offset: coordinate(draft.offset ?? 220, 'Dimension offset'),
  };
  for (const key of ['startRef', 'endRef'] as const) {
    const ref = draft[key];
    if (ref && validId(ref.id) && ['wall', 'item', 'opening'].includes(ref.kind)) {
      dimension[key] = {
        kind: ref.kind,
        id: ref.id,
        ...(['start', 'end', 'center', 'nw', 'ne', 'se', 'sw'].includes(ref.anchor ?? '') ? { anchor: ref.anchor } : {}),
      };
    }
  }
  if (!dimension.startRef && !dimension.endRef && Math.hypot(dimension.x2 - dimension.x1, dimension.y2 - dimension.y1) < 1) {
    throw new Error('Pick two different dimension points.');
  }
  if (draft.label?.trim()) dimension.label = modelName(draft.label);
  return dimension;
}

export function addDimension(floor: Floor, draft: DimensionDraft): Floor {
  const dimension = validateDimension(draft);
  checkUnique(floor.dimensions, dimension.id);
  return { ...floor, dimensions: [...floor.dimensions, dimension] };
}

export function validateTextNote(draft: TextDraft): TextNote {
  const text = typeof draft.text === 'string' ? draft.text.trim().slice(0, 500) : '';
  if (!text) throw new Error('Enter some text to place on the plan.');
  return {
    id: validId(draft.id) ? draft.id! : id(), text,
    x: coordinate(draft.x, 'Text X position'), y: coordinate(draft.y, 'Text Y position'),
    fontSize: modelLength(draft.fontSize, 'Text size', 80, 1500),
    color: modelColor(draft.color, '#334155'),
  };
}

export function addText(floor: Floor, draft: TextDraft): Floor {
  const text = validateTextNote(draft);
  checkUnique(floor.texts, text.id);
  return { ...floor, texts: [...floor.texts, text] };
}

function stashDimensionAnchors(floor: Floor): Floor {
  return {
    ...floor,
    dimensions: floor.dimensions.map((dimension) => {
      if (!dimension.startRef && !dimension.endRef) return dimension;
      const resolved = resolveDimension(floor, dimension);
      return { ...dimension, x1: Math.round(resolved.x1), y1: Math.round(resolved.y1), x2: Math.round(resolved.x2), y2: Math.round(resolved.y2) };
    }),
  };
}

export function clearRoom(floor: Floor, roomId: string): Floor {
  if (!floor.rooms.some((room) => room.id === roomId)) throw new Error('Choose a room to clear.');
  const items = floor.items.filter((item) => item.roomId !== roomId || item.locked);
  return items.length === floor.items.length ? floor : { ...stashDimensionAnchors(floor), items };
}

export function cloneFloor(floor: Floor, name = floor.name + ' copy'): Floor {
  const entities = [floor.walls, floor.rooms, floor.openings, floor.items, floor.dimensions, floor.texts].flat();
  const ids = new Map(entities.map((entity) => [entity.id, id()]));
  const groupIds = new Map(floor.items.filter((item) => item.groupId).map((item) => [item.groupId!, id()]));
  const reference = (ref?: DimensionRef) => ref ? { ...ref, id: ids.get(ref.id) ?? ref.id } : undefined;
  return {
    id: id(),
    name: modelName(name),
    rooms: floor.rooms.map((room) => ({ ...room, id: ids.get(room.id)!, points: room.points.map((point) => ({ ...point })) })),
    walls: floor.walls.map((wall) => ({ ...wall, id: ids.get(wall.id)! })),
    openings: floor.openings.map((opening) => ({ ...opening, id: ids.get(opening.id)!, wallId: ids.get(opening.wallId)! })),
    items: floor.items.map((item) => ({
      ...item,
      id: ids.get(item.id)!,
      roomId: item.roomId ? ids.get(item.roomId) ?? null : item.roomId,
      groupId: item.groupId ? groupIds.get(item.groupId) : item.groupId,
    })),
    dimensions: floor.dimensions.map((dimension) => ({
      ...dimension,
      id: ids.get(dimension.id)!,
      startRef: reference(dimension.startRef),
      endRef: reference(dimension.endRef),
    })),
    texts: floor.texts.map((text) => ({ ...text, id: ids.get(text.id)! })),
  };
}

export function deleteEntity(floor: Floor, kind: EntityKind, entityId: string): Floor {
  const collection = ENTITY_COLLECTIONS[kind];
  if (!floor[collection].some((entity) => entity.id === entityId)) return floor;
  const frozen = stashDimensionAnchors(floor);
  if (kind === 'wall') {
    return reconcileRooms({
      ...frozen,
      walls: floor.walls.filter((wall) => wall.id !== entityId),
      openings: floor.openings.filter((opening) => opening.wallId !== entityId),
    });
  }
  if (kind === 'room') {
    const removed = floor.rooms.find((room) => room.id === entityId)!;
    const rooms = floor.rooms.filter((room) => room.id !== entityId);
    const walls = floor.walls.filter((wall) => !isWallEdge(wall, removed.points) || rooms.some((room) => isWallEdge(wall, room.points)));
    return {
      ...frozen,
      rooms,
      walls,
      openings: floor.openings.filter((opening) => walls.some((wall) => wall.id === opening.wallId)),
      items: floor.items.filter((item) => item.roomId !== entityId || item.locked).map((item) => item.roomId === entityId ? { ...item, roomId: null } : item),
    };
  }
  if (kind === 'item' && floor.items.find((item) => item.id === entityId)?.locked) throw new Error('Unlock this item before deleting it.');
  return { ...frozen, [collection]: frozen[collection].filter((entity) => entity.id !== entityId) };
}

function validateWallEdit(floor: Floor, updated: Floor) {
  for (const opening of updated.openings) validateOpening(updated, opening);
  for (const [index, first] of updated.walls.entries()) {
    if (first.x1 === floor.walls[index].x1 && first.x2 === floor.walls[index].x2 &&
        first.y1 === floor.walls[index].y1 && first.y2 === floor.walls[index].y2) continue;
    for (const second of updated.walls) {
      if (first.id === second.id) continue;
      const [a, b] = pointOnWall(first);
      const [c, d] = pointOnWall(second);
      const crossing = segmentIntersection(a, b, c, d);
      if (crossing && ((crossing.t > 0.00001 && crossing.t < 0.99999) || (crossing.u > 0.00001 && crossing.u < 0.99999))) {
        throw new Error('Wall edits cannot create an unsplit junction. Use the wall tool to draw a new connection.');
      }
      if (!crossing && collinearOverlap(a, b, c, d)) {
        throw new Error('Wall segments cannot overlap.');
      }
    }
  }
  return updated;
}

function editWall(floor: Floor, wall: Wall, patch: Partial<Wall>): Floor {
  const next = validateWall({ ...wall, ...patch, id: wall.id });
  const [a, b] = pointOnWall(wall);
  const [newA, newB] = pointOnWall(next);
  function moveJunction(point: Point) {
    return samePoint(point, a) ? newA : samePoint(point, b) ? newB : point;
  }
  const walls = floor.walls.map((other) => {
    if (other.id === wall.id) return next;
    const [start, end] = pointOnWall(other).map(moveJunction);
    return fragment(other, start, end, other.id);
  });
  const rooms = floor.rooms.map((room) => validateRoom({ ...room, points: room.points.map(moveJunction) }));
  if (rooms.some((room,i) => rooms.slice(i+1).some(other => roomsOverlap(room,other)))) {
    throw new Error('Moving this junction would overlap another room.');
  }
  return validateWallEdit(floor, { ...floor, walls, rooms });
}

function editRoomOutline(floor: Floor, before: Room, after: Room): Floor {
  const updated = outlineEditDraft(floor, before, after);
  if (updated.rooms.some((room, index) => updated.rooms.slice(index + 1).some((other) => roomsOverlap(room, other)))) {
    throw new Error('Room boundaries cannot overlap another room.');
  }
  return validateWallEdit(floor, updated);
}

function outlineEditDraft(floor: Floor, before: Room, after: Room): Floor {
  if (before.points.length !== after.points.length) throw new Error('Use the wall tool to add or remove room corners.');
  function moveBoundaryPoint(point: Point) {
    const index = before.points.findIndex((a, index) => pointOnSegment(point, a, before.points[(index + 1) % before.points.length]));
    if (index === -1) return point;
    const next = (index + 1) % before.points.length;
    const ratio = projectPoint(point, before.points[index], before.points[next]).ratio;
    const a = after.points[index];
    const b = after.points[next];
    return { x: Math.round(a.x + (b.x - a.x) * ratio), y: Math.round(a.y + (b.y - a.y) * ratio) };
  }
  const walls = floor.walls.map((wall) => {
    const [a, b] = pointOnWall(wall).map(moveBoundaryPoint);
    return fragment(wall, a, b, wall.id);
  });
  const rooms = floor.rooms.map((room) => room.id === before.id ? after : validateRoom({ ...room, points: room.points.map(moveBoundaryPoint) }));
  return { ...floor, walls, rooms };
}

function wallAnchor(wall: Wall, anchor: DimensionRef['anchor'] = 'center'): Point {
  if (anchor === 'start') return { x: wall.x1, y: wall.y1 };
  if (anchor === 'end') return { x: wall.x2, y: wall.y2 };
  return openingPoint(wall, wallLength(wall) / 2);
}

function wallAtPoint(walls: Wall[], point: Point) {
  return walls.find((wall) => pointOnSegment(point, ...pointOnWall(wall)));
}

function normalizeWallNetwork(floor: Floor, drafts: Wall[], rooms: Room[], items: Item[]) {
  let rebuilt: Floor = { ...floor, walls: [], openings: [], dimensions: [] };
  for (const wall of drafts) rebuilt = installWall(rebuilt, wall, true);

  const openings: Opening[] = [];
  for (const opening of floor.openings) {
    const source = drafts.find((wall) => wall.id === opening.wallId) ?? floor.walls.find((wall) => wall.id === opening.wallId);
    if (!source) throw new Error('Move the opening back onto a wall before moving this plan element.');
    const center = openingPoint(source, opening.offset);
    const start = openingPoint(source, opening.offset - opening.width / 2);
    const end = openingPoint(source, opening.offset + opening.width / 2);
    const host = rebuilt.walls.find((wall) => pointOnSegment(start, ...pointOnWall(wall)) && pointOnSegment(end, ...pointOnWall(wall)));
    if (!host) throw new Error('A wall junction would split an opening. Move the opening or junction and try again.');
    openings.push(validateOpening({ ...rebuilt, openings }, {
      ...opening, wallId: host.id, offset: Math.round(projectPoint(center, ...pointOnWall(host)).offset),
    }));
  }

  const geometry = { ...rebuilt, openings };
  const dimensions = floor.dimensions.map((dimension) => {
    const next = { ...dimension };
    for (const side of ['start', 'end'] as const) {
      const referenceKey = side === 'start' ? 'startRef' : 'endRef';
      const reference = dimension[referenceKey];
      if (reference?.kind !== 'wall') continue;
      const source = drafts.find((wall) => wall.id === reference.id) ?? floor.walls.find((wall) => wall.id === reference.id);
      if (!source) continue;
      const point = wallAnchor(source, reference.anchor);
      const host = wallAtPoint(rebuilt.walls, point);
      if (!host) {
        delete next[referenceKey];
        if (side === 'start') { next.x1 = point.x; next.y1 = point.y; }
        else { next.x2 = point.x; next.y2 = point.y; }
        continue;
      }
      const anchor = samePoint(point, { x: host.x1, y: host.y1 }) ? 'start'
        : samePoint(point, { x: host.x2, y: host.y2 }) ? 'end'
          : samePoint(point, wallAnchor(host, 'center')) ? 'center' : undefined;
      if (anchor) next[referenceKey] = { kind: 'wall', id: host.id, anchor };
      else {
        delete next[referenceKey];
        if (side === 'start') { next.x1 = point.x; next.y1 = point.y; }
        else { next.x2 = point.x; next.y2 = point.y; }
      }
    }
    return validateDimension(next);
  });
  return reconcileRooms({ ...geometry, rooms, items, dimensions });
}

function movedNodeMap(walls: Wall[], ids: Set<string>, dx: number, dy: number) {
  const nodes = new Map<string, Point>();
  for (const wall of walls) {
    if (!ids.has(wall.id)) continue;
    for (const point of pointOnWall(wall)) nodes.set(pointKey(point), { x: point.x + dx, y: point.y + dy });
  }
  return nodes;
}

function translatedWallDrafts(floor: Floor, wallIds: string[], dx: number, dy: number) {
  const selected = new Set(wallIds);
  if (!selected.size || wallIds.some((wallId) => !floor.walls.some((wall) => wall.id === wallId))) {
    throw new Error('Select a wall that still exists on this floor.');
  }
  const nodes = movedNodeMap(floor.walls, selected, dx, dy);
  const move = (point: Point) => nodes.get(pointKey(point)) ?? point;
  const walls = floor.walls.map((wall) => {
    const [a, b] = pointOnWall(wall).map(move);
    return samePoint(a, { x: wall.x1, y: wall.y1 }) && samePoint(b, { x: wall.x2, y: wall.y2 })
      ? wall : fragment(wall, a, b, wall.id);
  });
  const rooms = floor.rooms.map((room) => validateRoom({ ...room, points: room.points.map(move) }));
  return { walls, rooms };
}

export function previewWallsTranslation(floor: Floor, wallIds: string[], dx: number, dy: number): Floor {
  const translated = translatedWallDrafts(floor, wallIds, dx, dy);
  return { ...floor, ...translated };
}

export function translateWalls(floor: Floor, wallIds: string[], dx: number, dy: number): Floor {
  const x = coordinate(dx, 'Horizontal movement');
  const y = coordinate(dy, 'Vertical movement');
  if (!x && !y) return floor;
  const translated = translatedWallDrafts(floor, wallIds, x, y);
  if (translated.rooms.some((room, index) => translated.rooms.slice(index + 1).some((other) => roomsOverlap(room, other)))) {
    throw new Error('This wall move would make rooms overlap. Move the wall to a shared boundary instead.');
  }
  return normalizeWallNetwork(floor, translated.walls, translated.rooms, floor.items);
}

function translatedRoomDraft(floor: Floor, roomId: string, dx: number, dy: number) {
  const room = floor.rooms.find((entry) => entry.id === roomId);
  if (!room) throw new Error('This room no longer exists.');
  const after = validateRoom({
    ...room,
    ...(room.labelX === undefined ? {} : { labelX: room.labelX + dx, labelY: room.labelY! + dy }),
    points: room.points.map((point) => ({ x: point.x + dx, y: point.y + dy })),
  });
  const outlined = outlineEditDraft(floor, room, after);
  if (outlined.rooms.some((entry, index) => outlined.rooms.slice(index + 1).some((other) => roomsOverlap(entry, other)))) {
    throw new Error('This room move would overlap another room. Move it to a shared boundary instead.');
  }
  const items = floor.items.map((item) => {
    const center = itemCenter(item);
    const belongs = item.roomId === room.id || (item.roomId === undefined && pointInPolygon(center, room.points));
    return belongs && !item.locked ? { ...item, x: coordinate(item.x + dx, 'Furniture X position'), y: coordinate(item.y + dy, 'Furniture Y position') } : item;
  });
  return { ...outlined, items };
}

export function previewRoomTranslation(floor: Floor, roomId: string, dx: number, dy: number): Floor {
  return translatedRoomDraft(floor, roomId, dx, dy);
}

export function translateRoom(floor: Floor, roomId: string, dx: number, dy: number): Floor {
  const x = coordinate(dx, 'Horizontal movement');
  const y = coordinate(dy, 'Vertical movement');
  if (!x && !y) return floor;
  const translated = translatedRoomDraft(floor, roomId, x, y);
  return normalizeWallNetwork(floor, translated.walls, translated.rooms, translated.items);
}

type EntityPatch = Partial<Wall & Room & Opening & Item & Dimension>;

export function updateEntity(floor: Floor, kind: EntityKind, entityId: string, patch: EntityPatch): Floor {
  if (kind === 'wall') {
    const wall = floor.walls.find((wall) => wall.id === entityId);
    if (!wall) throw new Error('This wall no longer exists.');
    return editWall(floor, wall, patch);
  }
  if (kind === 'room') {
    const room = floor.rooms.find((room) => room.id === entityId);
    if (!room) throw new Error('This room no longer exists.');
    const updated = validateRoom({ ...room, ...patch, id: room.id });
    if (patch.points) return editRoomOutline(floor, room, updated);
    return { ...floor, rooms: floor.rooms.map((room) => room.id === entityId ? updated : room) };
  }
  if (kind === 'opening') {
    const opening = floor.openings.find((opening) => opening.id === entityId);
    if (!opening) throw new Error('This opening no longer exists.');
    const updated = validateOpening(floor, { ...opening, ...patch, id: opening.id });
    return { ...floor, openings: floor.openings.map((opening) => opening.id === entityId ? updated : opening) };
  }
  if (kind === 'item') {
    const item = floor.items.find((item) => item.id === entityId);
    if (!item) throw new Error('This item no longer exists.');
    const transform = ['x', 'y', 'width', 'depth', 'rotation', 'flipX', 'groupId'];
    if (item.locked && transform.some((key) => key in patch)) throw new Error('Unlock this item before changing its position or size.');
    const moved = ['x', 'y', 'width', 'depth'].some((key) => key in patch);
    const next = { ...item, ...patch, id: item.id };
    if (patch.name && !item.variant) next.variant = item.name;
    if (Object.hasOwn(patch, 'roomId')) next.roomAssignment = patch.roomAssignment ?? 'manual';
    if ((moved || patch.roomAssignment === 'auto') && !Object.hasOwn(patch, 'roomId') && next.roomAssignment !== 'manual') {
      next.roomId = roomAtPoint(floor, itemCenter(next))?.id ?? null;
    }
    const updated = validateItem(floor, next);
    return { ...floor, items: floor.items.map((item) => item.id === entityId ? updated : item) };
  }
  if (kind === 'text') {
    const text = floor.texts.find((entry) => entry.id === entityId);
    if (!text) throw new Error('This text no longer exists.');
    const updated = validateTextNote({ ...text, ...patch, id: text.id });
    return { ...floor, texts: floor.texts.map((entry) => entry.id === entityId ? updated : entry) };
  }
  const dimension = floor.dimensions.find((dimension) => dimension.id === entityId);
  if (!dimension) throw new Error('This dimension no longer exists.');
  return { ...floor, dimensions: floor.dimensions.map((dimension) => dimension.id === entityId ? validateDimension({ ...dimension, ...patch, id: dimension.id }) : dimension) };
}
