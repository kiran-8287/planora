import {
  addRoom, createFloor, id, modelName, validId, validateDimension, validateItem,
  validateOpening, validateRoom, validateTextNote, validateWall,
  type Dimension, type Floor, type Item, type Opening, type Point, type Project, type TextNote,
} from './model.ts';

type RecordValue = Record<string, unknown>;
const MAX_FLOORS = 100;
const MAX_ENTITIES = 5000;

function record(value: unknown, label: string): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(label + ' must be an object.');
  return value as RecordValue;
}

function collection(value: unknown, label: string, max = MAX_ENTITIES) {
  if (!Array.isArray(value) || value.length > max) throw new Error(label + ' must be a list with at most ' + max + ' entries.');
  return value as unknown[];
}

function requiredId(value: unknown, label: string) {
  if (!validId(value)) throw new Error(label + ' is missing a valid ID.');
  return value as string;
}

function unique<T extends { id: string }>(entities: T[], label: string) {
  if (new Set(entities.map(({ id }) => id)).size !== entities.length) throw new Error(label + ' contains duplicate IDs.');
  return entities;
}

function metadata(raw: RecordValue) {
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : raw.lastUpdated;
  const revision = typeof raw.revision === 'number' && Number.isSafeInteger(raw.revision) && raw.revision >= 0 ? raw.revision : undefined;
  return {
    ...(typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)) ? { updatedAt: new Date(updatedAt).toISOString() } : {}),
    ...(revision !== undefined ? { revision } : {}),
  };
}

function settings(raw: RecordValue): Project['settings'] {
  const input = raw.settings;
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input as RecordValue : raw;
  const step = typeof source.gridStep === 'number' ? source.gridStep : Number(source.gridSnapSize) * 10;
  return {
    gridStep: Number.isFinite(step) && step >= 1 && step <= 10000 ? Math.round(step) : 100,
    gridEnabled: typeof source.gridEnabled === 'boolean' ? source.gridEnabled : true,
    snapToGrid: typeof source.snapToGrid === 'boolean' ? source.snapToGrid : true,
    ...(typeof source.northAngle === 'number' && Number.isFinite(source.northAngle) ? { northAngle: source.northAngle } : {}),
    dimensionPrecision: typeof source.dimensionPrecision === 'number' && Number.isInteger(source.dimensionPrecision) &&
      source.dimensionPrecision >= 0 && source.dimensionPrecision <= 4 ? source.dimensionPrecision : 2,
  };
}

function normalizeFloor(input: unknown): Floor {
  const raw = record(input, 'Floor');
  const floor: Floor = {
    id: requiredId(raw.id, 'Floor'),
    name: modelName(raw.name),
    walls: unique(collection(raw.walls, 'Walls').map((input) => {
      const wall = record(input, 'Wall');
      return validateWall({ ...wall, id: requiredId(wall.id, 'Wall') } as unknown as Parameters<typeof validateWall>[0]);
    }), 'Walls'),
    rooms: unique(collection(raw.rooms, 'Rooms').map((input) => {
      const room = record(input, 'Room');
      const points = collection(room.points, 'Room boundary', 200).map((point) => record(point, 'Room corner') as unknown as Point);
      return validateRoom({ ...room, id: requiredId(room.id, 'Room'), points } as Parameters<typeof validateRoom>[0]);
    }), 'Rooms'),
    openings: [],
    items: [],
    dimensions: [],
    texts: [],
  };
  for (const input of collection(raw.openings, 'Openings')) {
    const opening = record(input, 'Opening');
    floor.openings.push(validateOpening(floor, { ...opening, id: requiredId(opening.id, 'Opening') } as unknown as Opening));
  }
  unique(floor.openings, 'Openings');
  floor.items = unique(collection(raw.items, 'Furniture').map((input) => {
    const item = record(input, 'Furniture item');
    return validateItem(floor, { ...item, id: requiredId(item.id, 'Furniture item') } as unknown as Item);
  }), 'Furniture');
  floor.dimensions = unique(collection(raw.dimensions, 'Dimensions').map((input) => {
    const dimension = record(input, 'Dimension');
    return validateDimension({ ...dimension, id: requiredId(dimension.id, 'Dimension') } as unknown as Dimension);
  }), 'Dimensions');
  floor.texts = unique((raw.texts === undefined ? [] : collection(raw.texts, 'Texts')).map((input) => {
    const text = record(input, 'Text note');
    return validateTextNote({ ...text, id: requiredId(text.id, 'Text note') } as unknown as TextNote);
  }), 'Texts');
  unique([...floor.walls, ...floor.rooms, ...floor.items, ...floor.openings, ...floor.dimensions, ...floor.texts], 'Floor elements');
  return floor;
}

function numberOr(value: unknown, fallback: number, min = -100000, max = 100000) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

function legacyValue(value: unknown, fallback: number, minimum = 1) {
  return Math.round(numberOr(value, fallback, minimum, 50000) * 10);
}

function legacyArray(value: unknown, label: string, max = MAX_ENTITIES) {
  return value === undefined || value === null ? [] : collection(value, label, max);
}

function legacyId(preferred: unknown, fallback: string, used: Set<string>) {
  let candidate = validId(preferred) ? preferred as string : fallback;
  if (used.has(candidate)) candidate = fallback;
  let suffix = 2;
  while (used.has(candidate)) candidate = fallback + '-' + suffix++;
  used.add(candidate);
  return candidate;
}

function getCurrency(raw: RecordValue) {
  return typeof raw.currency === 'string' && /^[a-z]{3}$/i.test(raw.currency) ? raw.currency.toUpperCase() : 'USD';
}

function legacyCost(item: RecordValue, known: RecordValue) {
  if (typeof item.costMinor === 'number' && Number.isSafeInteger(item.costMinor) && item.costMinor >= 0 && item.costMinor <= 1000000000000) return item.costMinor;
  for (const value of [item.unitCost, item.cost, item.price, typeof item.id === 'string' ? known[item.id] : undefined]) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10000000000) return Math.round(value * 100);
  }
  return undefined;
}

function convertLegacyFloor(raw: RecordValue, floorId: string, fallbackName: string, legacyCosts: RecordValue, synthesizeBlankRoom = true) {
  let floor = { ...createFloor(modelName(raw.name, fallbackName)), id: floorId };
  const ids = new Set<string>();
  const byLegacyId = new Map<string, { x: number; y: number; id: string }>();
  const sourceRooms = legacyArray(raw.rooms, 'Legacy rooms');
  const fallbackWidth = legacyValue(raw.roomWidth, 900, 3);
  const fallbackDepth = legacyValue(raw.roomHeight, 600, 3);
  const sourceItems = [...legacyArray(raw.items, 'Legacy furniture')];
  const seenItems = new Set(sourceItems.map((item) => item && typeof item === 'object' ? (item as RecordValue).id : undefined));
  let roomX = 0;

  for (const [index, candidate] of sourceRooms.entries()) {
    const room = record(candidate, 'Legacy room');
    const roomId = legacyId(room.id, floorId + '-room-' + (index + 1), ids);
    const isActive = typeof raw.activeRoomId === 'string' && raw.activeRoomId === room.id;
    const width = isActive && Number.isFinite(raw.roomWidth) ? fallbackWidth : legacyValue(room.width, fallbackWidth / 10, 3);
    const depth = isActive && Number.isFinite(raw.roomHeight) ? fallbackDepth : legacyValue(room.height, fallbackDepth / 10, 3);
    const roomY = 0;
    if (roomX + width > 1000000) throw new Error('Legacy rooms exceed the supported floor plan width.');
    const points = [{ x: roomX, y: roomY }, { x: roomX + width, y: roomY }, { x: roomX + width, y: roomY + depth }, { x: roomX, y: roomY + depth }];
    floor = addRoom(floor, { id: roomId, name: modelName(room.name, 'Room ' + (index + 1)), points });
    if (typeof room.id === 'string' && !byLegacyId.has(room.id)) byLegacyId.set(room.id, { x: roomX, y: roomY, id: roomId });
    byLegacyId.set(roomId, { x: roomX, y: roomY, id: roomId });

    for (const nested of legacyArray(room.items, 'Legacy room furniture')) {
      const item = record(nested, 'Legacy furniture item');
      if (typeof item.id !== 'string' || !seenItems.has(item.id)) {
        if (sourceItems.length >= MAX_ENTITIES) throw new Error('Legacy furniture exceeds the supported item count.');
        sourceItems.push({ ...item, roomId });
        if (typeof item.id === 'string') seenItems.add(item.id);
      }
    }
    roomX += width + 1000;
  }

  if (!sourceRooms.length && (sourceItems.length > 0 || (synthesizeBlankRoom && (raw.roomWidth !== undefined || raw.roomHeight !== undefined)))) {
    const roomId = legacyId(raw.activeRoomId, floorId + '-room-1', ids);
    floor = addRoom(floor, {
      id: roomId,
      name: 'Room',
      points: [{ x: 0, y: 0 }, { x: fallbackWidth, y: 0 }, { x: fallbackWidth, y: fallbackDepth }, { x: 0, y: fallbackDepth }],
    });
  }
  floor.walls = floor.walls.map((wall, index) => ({ ...wall, id: legacyId(undefined, floorId + '-wall-' + (index + 1), ids) }));
  floor.items = sourceItems.map((candidate, index) => {
    const item = record(candidate, 'Legacy furniture item');
    const room = typeof item.roomId === 'string' ? byLegacyId.get(item.roomId) : undefined;
    return validateItem(floor, {
      id: legacyId(item.id, floorId + '-item-' + (index + 1), ids),
      name: modelName(item.name, 'Furniture ' + (index + 1)),
      type: modelName(item.type, 'item'),
      x: Math.round(numberOr(item.x, 0) * 10) + (room?.x ?? 0),
      y: Math.round(numberOr(item.y, 0) * 10) + (room?.y ?? 0),
      width: legacyValue(item.width, 80),
      depth: legacyValue(item.depth ?? item.height, 80),
      rotation: numberOr(item.rotation, 0, -1000000, 1000000),
      elevation: item.elevation === undefined ? undefined : legacyValue(item.elevation, 0, 0),
      verticalHeight: item.verticalHeight === undefined ? undefined : legacyValue(item.verticalHeight, 0, 0),
      color: typeof item.color === 'string' ? item.color : '#BFDBFE',
      roomId: room?.id ?? null,
      zIndex: typeof item.zIndex === 'number' ? item.zIndex : undefined,
      costMinor: legacyCost(item, legacyCosts),
      favorite: typeof item.favorite === 'boolean' ? item.favorite : undefined,
      locked: typeof item.locked === 'boolean' ? item.locked : undefined,
      hidden: typeof item.hidden === 'boolean' ? item.hidden : undefined,
      flipX: typeof item.flipX === 'boolean' ? item.flipX : undefined,
    });
  });
  return floor;
}

function migrateLegacy(raw: RecordValue): Project {
  if (!Array.isArray(raw.floors) && !Array.isArray(raw.items) && !Array.isArray(raw.rooms) &&
      typeof raw.roomWidth !== 'number' && typeof raw.roomHeight !== 'number') {
    throw new Error('This file is not a supported Planora project.');
  }
  const floorsRaw = legacyArray(raw.floors, 'Legacy floors', MAX_FLOORS).map((floor) => record(floor, 'Legacy floor'));
  const floorIds = new Set<string>();
  const preferId = validId(raw.activeFloorId) ? raw.activeFloorId : undefined;
  const activeIndex = Math.max(0, floorsRaw.findIndex((floor) => floor.id === preferId));
  const costs = raw.bomItemCosts && typeof raw.bomItemCosts === 'object' ? raw.bomItemCosts as RecordValue : {};
  const floors = floorsRaw.length > 0
    ? floorsRaw.map((floor, index) => {
        const source = { ...floor };
        if (index === activeIndex) {
          for (const key of ['items', 'rooms', 'activeRoomId', 'roomWidth', 'roomHeight']) {
            if (raw[key] !== undefined) source[key] = raw[key];
          }
        }
        const floorId = legacyId(floor.id, 'floor-' + (index + 1), floorIds);
        return convertLegacyFloor(source, floorId, index === 0 ? 'Ground floor' : 'Floor ' + (index + 1), costs, false);
      })
    : [convertLegacyFloor({ ...raw, name: raw.floorName ?? 'Ground floor' }, typeof preferId === 'string' ? preferId : 'floor-ground', 'Ground floor', costs)];
  return {
    schemaVersion: 1,
    id: validId(raw.id) ? raw.id as string : id(),
    name: modelName(raw.name ?? raw.floorName, 'Imported project'),
    activeFloorId: floors[activeIndex].id,
    floors,
    units: raw.units === 'imperial' || raw.measurementUnit === 'in' ? 'imperial' : 'metric',
    currency: getCurrency(raw),
    settings: settings(raw),
    ...metadata(raw),
  };
}

export function normalizeProject(input: unknown): Project {
  const raw = record(input, 'Project');
  if (raw.schemaVersion === undefined || raw.schemaVersion === 0) return migrateLegacy(raw);
  if (raw.schemaVersion !== 1) throw new Error('This project was created by an unsupported Planora version.');
  const floors = unique(collection(raw.floors, 'Floors', MAX_FLOORS).map(normalizeFloor), 'Floors');
  if (!floors.length) throw new Error('A project must have at least one floor.');
  const activeFloorId = requiredId(raw.activeFloorId, 'Active floor');
  if (!floors.some((floor) => floor.id === activeFloorId)) throw new Error('The active floor is missing from this project.');
  if (raw.units !== 'metric' && raw.units !== 'imperial') throw new Error('The project must specify metric or imperial units.');
  return {
    schemaVersion: 1,
    id: requiredId(raw.id, 'Project'),
    name: modelName(raw.name),
    floors,
    activeFloorId,
    units: raw.units,
    currency: getCurrency(raw),
    settings: settings(raw),
    ...metadata(raw),
  };
}
