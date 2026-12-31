import { bhkFloor } from './apartments.ts';
import {
  addItem, addOpening, addRoom, addDimension, closestWall, createFloor, floorBounds,
  type Floor, type Point, type Room,
} from './model.ts';
import { ROOM_FURNISHINGS } from './room-furnishings.ts';

export const ROOM_STARTERS = [
  { id: 'room', name: 'Empty room', width: 4200, depth: 3600 },
  { id: 'living', name: 'Living room', width: 5200, depth: 4200 },
  { id: 'kitchen', name: 'Kitchen', width: 4800, depth: 4200 },
  { id: 'bedroom', name: 'Bedroom', width: 4400, depth: 3900 },
  { id: 'kids', name: 'Kids room', width: 3800, depth: 3500 },
  { id: 'bathroom', name: 'Bathroom', width: 3000, depth: 2700 },
  { id: 'dining', name: 'Dining room', width: 4500, depth: 3900 },
  { id: 'hallway', name: 'Hallway', width: 2300, depth: 3900 },
  { id: 'office', name: 'Office', width: 3800, depth: 3400 },
  { id: 'public', name: 'Public space', width: 7500, depth: 4900 },
  { id: 'decor', name: 'Decor', width: 4200, depth: 3700 },
] as const;

type Layout = {
  entry: number; window: number; span: number; side?: boolean;
  texture: Room['texture']; color: string; label: [number, number];
};

// Centres measured from the left (or top for a side window), in mm.
const layouts: Partial<Record<typeof ROOM_STARTERS[number]['id'], Layout>> = {
  living: { entry: 4410, window: 2680, span: 2450, texture:'parquet', color:'#efd0a5', label:[2570,3200] },
  bedroom: { entry: 870, window: 1530, span: 1700, side:true, texture:'oak', color:'#eed6b4', label:[2510,3000] },
  kids: { entry: 2330, window: 2800, span: 1380, texture:'oak', color:'#f3dfbd', label:[1840,1840] },
  kitchen: { entry: 700, window: 1940, span: 1700, texture:'check', color:'#e1decb', label:[2390,1370] },
  bathroom: { entry: 1430, window: 960, span: 1160, texture:'tile', color:'#accfcb', label:[1480,1180] },
  dining: { entry: 700, window: 3010, span: 1280, side:true, texture:'parquet', color:'#e9c79d', label:[2240,1020] },
  hallway: { entry: 1190, window: 1190, span: 940, texture:'check', color:'#cad2bb', label:[1200,1820] },
  office: { entry: 780, window: 1300, span: 1780, texture:'oak', color:'#e1bd97', label:[1480,2150] },
  public: { entry: 5010, window: 2700, span: 3200, texture:'stone', color:'#ddd8c9', label:[2760,4110] },
  decor: { entry: 740, window: 1660, span: 1680, side:true, texture:'oak', color:'#f1d7ad', label:[2100,3170] },
};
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
  const layout = layouts[preset.id];
  let draft = addRoom(floor, {
    name: preset.id === 'room' ? 'Room' : preset.name,
    points: rectangle(at.x, at.y, preset.width, preset.depth),
    ...(layout && { texture: layout.texture, color: layout.color,
      labelX: at.x + layout.label[0], labelY: at.y + layout.label[1] }),
  });
  if (layout) {
    draft = insetOpening(draft, { x: at.x + layout.entry, y: at.y + preset.depth }, 'door', 900,
      layout.entry < preset.width / 2 ? 'right' : 'left');
    const point = layout.side ? { x: at.x + preset.width, y: at.y + layout.window }
      : { x: at.x + layout.window, y: at.y };
    draft = insetOpening(draft, point, preset.id === 'hallway' ? 'passage' : 'window', layout.span);
  }
  return furnished ? furnish(draft, preset.id, at) : draft;
}

function insetOpening(floor: Floor, at: Point, type: 'door' | 'window' | 'passage', width: number, hinge: 'left' | 'right' = 'left') {
  const match = closestWall(at, floor, 2);
  if (!match) throw new Error('The template is missing a wall for one of its openings.');
  return addOpening(floor, { type, width, hinge, offset: match.offset, wallId: match.wall.id });
}

function furnish(floor: Floor, key: string, at: Point = {x:0, y:0}) {
  return (ROOM_FURNISHINGS[key] ?? []).reduce((current, item) =>
    addItem(current, { ...item, x: at.x + item.x, y: at.y + item.y }), floor);
}

function studio() {
  let floor = createFloor();
  floor = addRoom(floor, { name: 'Studio', labelX: 3700, labelY: 2950, texture:'oak', color:'#edd2aa', points: rectangle(0, 0, 5000, 5500) });
  floor = addRoom(floor, { name: 'Bathroom', labelX: 6060, labelY: 1440, texture:'tile', color:'#bad6cf', points: rectangle(5000, 0, 2300, 2600) });
  floor = addRoom(floor, { name: 'Entry and kitchen', labelX: 5760, labelY: 3830, texture:'stone', color:'#e6ddc8', points: rectangle(5000, 2600, 2300, 2900) });
  floor = insetOpening(floor, { x: 5810, y: 5500 }, 'door', 920, 'right');
  floor = insetOpening(floor, { x: 5000, y: 3750 }, 'passage', 1250);
  floor = insetOpening(floor, { x: 5660, y: 2600 }, 'door', 850, 'right');
  floor = insetOpening(floor, { x: 3500, y: 0 }, 'window', 1380);
  floor = insetOpening(floor, { x: 0, y: 3920 }, 'window', 1300);
  floor = insetOpening(floor, { x: 3850, y: 5500 }, 'window', 1700);
  return furnish(floor, 'studio');
}

function apartment() {
  let floor = createFloor();
  floor = addRoom(floor, { name: 'Living / Dining', labelX: 2580, labelY: 3540, points: rectangle(0, 0, 4500, 6200) });
  floor = addRoom(floor, { name: 'Bedroom', labelX: 6880, labelY: 3040, points: rectangle(4500, 0, 3900, 3650) });
  floor = addRoom(floor, { name: 'Bath', labelX: 6830, labelY: 4010, points: rectangle(6200, 3650, 2200, 2550) });
  floor = addRoom(floor, { name: 'Entry hall', points: rectangle(4500, 3650, 1700, 2550) });
  floor = insetOpening(floor, { x: 5400, y: 6200 }, 'door', 900);
  floor = insetOpening(floor, { x: 4500, y: 5250 }, 'passage', 1050);
  floor = insetOpening(floor, { x: 5400, y: 3650 }, 'door', 850);
  floor = insetOpening(floor, { x: 6200, y: 4580 }, 'door', 820);
  floor = insetOpening(floor, { x: 1900, y: 0 }, 'window', 1700);
  floor = insetOpening(floor, { x: 8400, y: 1580 }, 'window', 1600);
  return furnish(floor, 'apartment');
}

export function starterFloor(starter: string) {
  const apartmentType = /^([123])bhk(?:-(coastal|japandi))?$/.exec(starter);
  if (apartmentType) {
    const count = Number(apartmentType[1]) as 1 | 2 | 3;
    return bhkFloor(count, apartmentType[2] as 'coastal' | 'japandi' | undefined);
  }
  if (starter === 'blank') return createFloor();
  if (starter === 'studio') return studio();
  if (starter === 'apartment' || starter === 'demo') {
    const floor = apartment();
    return addDimension(floor, { x1: 0, y1: 0, x2: 8400, y2: 0, offset: -370 });
  }
  return insertRoomStarter(createFloor(), starter);
}
