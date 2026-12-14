import {
  addItem, addOpening, addRoom, addDimension, closestWall, createFloor, floorBounds,
  type Floor, type Item, type Point,
} from './model.ts';
import { ROOM_FURNISHINGS } from './room-furnishings.ts';

export const ROOM_STARTERS = [
  { id: 'room', name: 'Empty room', width: 4200, depth: 3600 },
  { id: 'living', name: 'Living room', width: 9000, depth: 6000 },
  { id: 'kitchen', name: 'Kitchen', width: 8000, depth: 5400 },
  { id: 'bedroom', name: 'Bedroom', width: 8000, depth: 6000 },
  { id: 'kids', name: 'Kids room', width: 7000, depth: 5000 },
  { id: 'bathroom', name: 'Bathroom', width: 6000, depth: 4800 },
  { id: 'dining', name: 'Dining room', width: 8000, depth: 5400 },
  { id: 'hallway', name: 'Hallway', width: 5000, depth: 7000 },
  { id: 'office', name: 'Office', width: 8000, depth: 6000 },
  { id: 'public', name: 'Public space', width: 9000, depth: 6000 },
  { id: 'decor', name: 'Decor', width: 9000, depth: 6000 },
] as const;

export function rectangle(x: number, y: number, width: number, depth: number): Point[] {
  return [{ x, y }, { x: x + width, y }, { x: x + width, y: y + depth }, { x, y: y + depth }];
}

export function rectangleInterior(x: number, y: number, width: number, depth: number, thickness = 150): Point[] {
  const half = thickness / 2;
  return rectangle(x - half, y - half, width + thickness, depth + thickness);
}

export function insertRoomStarter(floor: Floor, starter: string, origin?: Point, furnished = true) {
  const key = starter.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const preset = ROOM_STARTERS.find(({ id, name }) => id === key || name.toLowerCase().replace(/\s+/g, '_') === key) ?? ROOM_STARTERS[0];
  const bounds = floor.walls.length || floor.rooms.length ? floorBounds(floor) : null;
  const at = origin ?? (bounds ? { x: Math.ceil(bounds.maxX / 100) * 100 + 600, y: Math.floor(bounds.minY / 100) * 100 } : { x: 0, y: 0 });
  let draft = addRoom(floor, { name: preset.id === 'room' ? 'Room' : preset.name, points: rectangle(at.x, at.y, preset.width, preset.depth) });
  const room = draft.rooms.at(-1)!;
  for (const original of furnished ? ROOM_FURNISHINGS[preset.id] ?? [] : []) {
    draft = addItem(draft, {
      ...original,
      x: at.x + original.x * 10,
      y: at.y + original.y * 10,
      width: original.width * 10,
      depth: original.depth * 10,
      elevation: (original.elevation ?? 0) * 10,
      roomId: room.id,
    });
  }
  return draft;
}

function insetOpening(floor: Floor, at: Point, type: 'door' | 'window' | 'passage', width: number) {
  const match = closestWall(at, floor, 2);
  if (!match) throw new Error('The template is missing a wall for one of its openings.');
  return addOpening(floor, { type, width, offset: match.offset, wallId: match.wall.id });
}

function withFurniture(floor: Floor, furnishing: Array<Pick<Item, 'type' | 'name' | 'x' | 'y' | 'width' | 'depth'> & Partial<Item>>) {
  return furnishing.reduce((current, item) => addItem(current, item), floor);
}

function studio() {
  let floor = createFloor();
  floor = addRoom(floor, { name: 'Studio', points: rectangle(0, 0, 5000, 5500) });
  floor = addRoom(floor, { name: 'Bathroom', points: rectangle(5000, 0, 2300, 2600) });
  floor = addRoom(floor, { name: 'Entry and kitchen', points: rectangle(5000, 2600, 2300, 2900) });
  floor = insetOpening(floor, { x: 6130, y: 5500 }, 'door', 920);
  floor = insetOpening(floor, { x: 5000, y: 3750 }, 'passage', 1250);
  floor = insetOpening(floor, { x: 6100, y: 2600 }, 'door', 760);
  floor = insetOpening(floor, { x: 2400, y: 0 }, 'window', 1800);
  return withFurniture(floor, [
    { type: 'bed', name: 'Double bed', x: 600, y: 550, width: 1550, depth: 2100 },
    { type: 'sofa', name: 'Two-seat sofa', x: 700, y: 3900, width: 1800, depth: 870, color: '#BFDBFE' },
    { type: 'dining_table', name: 'Dining table', x: 3100, y: 2900, width: 1100, depth: 760 },
    { type: 'counter', name: 'Kitchen counter', x: 6650, y: 2880, width: 550, depth: 1900 },
    { type: 'shower', name: 'Shower', x: 6260, y: 230, width: 830, depth: 850 },
    { type: 'sink', name: 'Vanity', x: 5300, y: 350, width: 650, depth: 550 },
  ]);
}

function apartment() {
  let floor = createFloor();
  floor = addRoom(floor, { name: 'Living / Dining', points: rectangle(0, 0, 4500, 6200) });
  floor = addRoom(floor, { name: 'Bedroom', points: rectangle(4500, 0, 3900, 3650) });
  floor = addRoom(floor, { name: 'Bath', points: rectangle(6200, 3650, 2200, 2550) });
  floor = addRoom(floor, { name: 'Entry hall', points: rectangle(4500, 3650, 1700, 2550) });
  floor = insetOpening(floor, { x: 5400, y: 6200 }, 'door', 900);
  floor = insetOpening(floor, { x: 4500, y: 5250 }, 'passage', 1050);
  floor = insetOpening(floor, { x: 5400, y: 3650 }, 'door', 850);
  floor = insetOpening(floor, { x: 6200, y: 4580 }, 'door', 760);
  floor = insetOpening(floor, { x: 1900, y: 0 }, 'window', 1700);
  floor = insetOpening(floor, { x: 6600, y: 0 }, 'window', 1600);
  return withFurniture(floor, [
    { type: 'sofa', name: 'Sofa', x: 1650, y: 900, width: 2200, depth: 900, color: '#BFDBFE' },
    { type: 'coffee_table', name: 'Coffee table', x: 2100, y: 2270, width: 1300, depth: 600 },
    { type: 'dining_table', name: 'Dining table', x: 1320, y: 4320, width: 1750, depth: 1000 },
    { type: 'counter', name: 'Kitchen counter', x: 190, y: 440, width: 610, depth: 3030 },
    { type: 'bed', name: 'Double bed', x: 6070, y: 480, width: 1550, depth: 2120 },
    { type: 'nightstand', name: 'Nightstand', x: 5400, y: 500, width: 520, depth: 470 },
    { type: 'nightstand', name: 'Nightstand', x: 7740, y: 500, width: 490, depth: 470 },
    { type: 'shower', name: 'Shower', x: 7290, y: 3860, width: 930, depth: 1270 },
    { type: 'sink', name: 'Vanity', x: 7240, y: 5500, width: 880, depth: 510 },
    { type: 'toilet', name: 'Toilet', x: 6480, y: 5410, width: 450, depth: 600 },
  ]);
}

export function starterFloor(starter: string) {
  if (starter === 'blank') return createFloor();
  if (starter === 'studio') return studio();
  if (starter === 'apartment' || starter === 'demo') {
    const floor = apartment();
    return addDimension(floor, { x1: 0, y1: 0, x2: 8400, y2: 0, offset: -370 });
  }
  return insertRoomStarter(createFloor(), starter);
}
