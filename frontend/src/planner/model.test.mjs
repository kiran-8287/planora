import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeFloor, addDimension, addItem, addOpening, addRoom, addText, addWall,
  clearRoom, cloneFloor, createFloor, createProject, deleteEntity, formatLength,
  itemCorners, normalizeProject, parseLength, polygonArea, resolveDimension,
  roomArea, snapPoint, translateRoom, translateWalls, updateEntity,
} from './model.ts';
import { rectangle, ROOM_STARTERS } from './templates.ts';

const roomDraft = (x, y, width, depth, name = 'Room') => ({ name, points: rectangle(x, y, width, depth) });
const itemDraft = (x, y, name = 'Sofa') => ({ x, y, name, type: 'sofa', width: 2000, depth: 750 });

test('all starters normalize and round-trip, including the original furnished presets', () => {
  for (const starter of ['blank', 'studio', 'apartment', ...ROOM_STARTERS.map(({ id }) => id)]) {
    const project = createProject('Project', starter);
    assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(project))), normalizeProject(project));
    if (['living', 'bedroom', 'kitchen'].includes(starter)) assert.ok(activeFloor(project).items.length > 0);
  }
});

test('creating a neighboring room reuses the segment it shares with another room', () => {
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'Left'));
  floor = addRoom(floor, roomDraft(4000, 0, 3200, 3000, 'Right'));
  assert.equal(floor.walls.length, 7);
  assert.equal(floor.rooms.length, 2);
  assert.equal(floor.walls.filter(({ x1, x2 }) => x1 === 4000 && x2 === 4000).length, 1);
  assert.throws(() => addRoom(floor, roomDraft(100, 100, 500, 500)), /cannot overlap/);
});

test('closed wall boundaries derive rooms and a divider splits and merges them', () => {
  let floor = createFloor();
  for (const [x1, y1, x2, y2] of [[0,0,4000,0],[4000,0,4000,3000],[4000,3000,0,3000],[0,3000,0,0]]) {
    floor = addWall(floor, { x1, y1, x2, y2 });
  }
  assert.equal(floor.rooms.length, 1);
  const roomId = floor.rooms[0].id;
  floor = addItem(floor, itemDraft(200, 200));
  floor = addWall(floor, { x1: 2220, y1: 0, x2: 2220, y2: 3000 });
  assert.equal(floor.rooms.length, 2);
  assert.equal(floor.items[0].roomId, roomId);
  const divider = floor.walls.find((wall) => wall.x1 === 2220 && wall.x2 === 2220);
  floor = deleteEntity(floor, 'wall', divider.id);
  assert.equal(floor.rooms.length, 1);
  assert.equal(floor.items[0].roomId, floor.rooms[0].id);
});

test('legacy centers and interior wall faces define different measurable areas', () => {
  const floor = addRoom(createFloor(), roomDraft(0, 0, 4150, 3150));
  const room = floor.rooms[0];
  assert.equal(roomArea(room, floor), 12000000);
  assert.equal(polygonArea(room.points), 13072500);
});

test('wall junctions rebase openings without permitting a junction through an opening', () => {
  let floor = addWall(createFloor(), { x1: 0, y1: 0, x2: 5000, y2: 0 });
  floor = addOpening(floor, { wallId: floor.walls[0].id, type: 'door', offset: 3600, width: 900 });
  assert.throws(() => addWall(floor, { x1: 3600, y1: 0, x2: 3600, y2: 2000 }), /opening/);
  assert.throws(() => addOpening(floor, { wallId: floor.walls[0].id, type: 'window', offset: 4850, width: 900 }), /fit/);
  assert.throws(() => addOpening(floor, { wallId: floor.walls[0].id, type: 'window', offset: 3900, width: 900 }), /overlaps/);
  floor = addWall(floor, { x1: 2000, y1: 0, x2: 2000, y2: 2000 });
  const door = floor.openings[0];
  assert.equal(door.offset, 1600);
  assert.equal(floor.walls.find((wall) => door.wallId === wall.id).x1, 2000);
});

test('wall endpoints update connected room vertices and persistent dimensions', () => {
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000));
  const wallId = floor.walls[0].id;
  floor = addDimension(floor, {
    x1: 0, y1: 0, x2: 4000, y2: 0,
    startRef: { kind: 'wall', id: wallId, anchor: 'start' },
    endRef: { kind: 'wall', id: wallId, anchor: 'end' },
  });
  floor = updateEntity(floor, 'wall', wallId, { x2: 4200 });
  assert.equal(floor.rooms[0].points[1].x, 4200);
  assert.equal(floor.walls[1].x1, 4200);
  assert.equal(resolveDimension(floor, floor.dimensions[0]).x2, 4200);
  floor = deleteEntity(floor, 'wall', wallId);
  const broken = resolveDimension(floor, floor.dimensions[0]);
  assert.equal(broken.x2, 4200);
  assert.equal(broken.brokenReference, true);
  assert.equal(floor.rooms[0].closed, false);
  assert.equal(roomArea(floor.rooms[0], floor), 0);
  floor = addWall(floor, { x1: 0, y1: 0, x2: 4200, y2: 0 });
  assert.equal(floor.rooms[0].closed, true);
  assert.ok(roomArea(floor.rooms[0], floor) > 0);
});

test('room outline changes move a shared wall and its neighboring room vertices together', () => {
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'Left'));
  floor = addRoom(floor, roomDraft(4000, 0, 3000, 3000, 'Right'));
  floor = updateEntity(floor, 'room', floor.rooms[0].id, { points: rectangle(0, 0, 4100, 3000) });
  assert.equal(floor.rooms[1].points[0].x, 4100);
  assert.equal(floor.walls.filter(({ x1, x2 }) => x1 === 4100 && x2 === 4100).length, 1);
});

test('moving a room translates its shared wall, opening, and unlocked furniture together', () => {
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'Left'));
  floor = addRoom(floor, roomDraft(4000, 0, 3000, 3000, 'Right'));
  floor = addItem(floor, itemDraft(800, 900, 'Sofa'));
  const shared = floor.walls.find(({ x1, x2, y1, y2 }) => x1 === 4000 && x2 === 4000 && y1 === 0 && y2 === 3000);
  floor = addOpening(floor, { wallId: shared.id, type: 'door', offset: 1500, width: 900 });
  const room = floor.rooms.find(({ name }) => name === 'Left');
  const moved = translateRoom(floor, room.id, 100, 0);
  const door = moved.openings[0];
  const host = moved.walls.find(({ id }) => id === door.wallId);
  assert.equal(host.x1, 4100);
  assert.equal(host.x2, 4100);
  assert.equal(door.offset, 1500);
  assert.equal(moved.items[0].x, floor.items[0].x + 100);
  assert.equal(moved.rooms.find(({ name }) => name === 'Right').points[0].x, 4100);
  assert.equal(moved.walls.length, floor.walls.length);
});

test('moving a wall into another wall creates one connected junction without duplicate segments', () => {
  let floor = addWall(createFloor(), { x1: 0, y1: 1000, x2: 4000, y2: 1000 });
  floor = addWall(floor, { x1: 2000, y1: -1000, x2: 2000, y2: 0 });
  const moving = floor.walls.find(({ x1, y1, x2, y2 }) => x1 === 2000 && x2 === 2000 && y1 === -1000 && y2 === 0);
  const moved = translateWalls(floor, [moving.id], 0, 2000);
  const atJunction = moved.walls.filter(({ x1, y1, x2, y2 }) =>
    (x1 === 2000 && y1 === 1000) || (x2 === 2000 && y2 === 1000));
  assert.equal(atJunction.length, 3);
  assert.equal(moved.walls.length, 3);
  assert.equal(new Set(moved.walls.map(({ id }) => id)).size, 3);
});

test('wall movement rejects a new junction through an opening and room movement rejects overlap', () => {
  let floor = addWall(createFloor(), { x1: 0, y1: 1000, x2: 4000, y2: 1000 });
  floor = addOpening(floor, { wallId: floor.walls[0].id, type: 'door', offset: 2000, width: 1000 });
  floor = addWall(floor, { x1: 2000, y1: -1000, x2: 2000, y2: 0 });
  const moving = floor.walls.find(({ x1, y1, x2, y2 }) => x1 === 2000 && x2 === 2000 && y1 === -1000 && y2 === 0);
  assert.throws(() => translateWalls(floor, [moving.id], 0, 2000), /opening/);
  assert.equal(floor.openings[0].offset, 2000);

  let rooms = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'A'));
  rooms = addRoom(rooms, roomDraft(6000, 0, 4000, 3000, 'B'));
  const detached = rooms.rooms.find(({ name }) => name === 'B');
  assert.throws(() => translateRoom(rooms, detached.id, -3000, 0), /overlap/);
});

test('room labels move independently, room moves carry custom labels, and text notes persist', () => {
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'Living room'));
  const room = floor.rooms[0];
  floor = updateEntity(floor, 'room', room.id, { labelX: 1800, labelY: 1450 });
  const labelMoved = updateEntity(floor, 'room', room.id, { labelX: 2100, labelY: 1700 });
  assert.deepEqual(labelMoved.rooms[0].points, room.points);
  const roomMoved = translateRoom(labelMoved, room.id, 100, 200);
  assert.equal(roomMoved.rooms[0].labelX, 2200);
  assert.equal(roomMoved.rooms[0].labelY, 1900);

  let project = createProject('Text project', 'blank');
  floor = addText(activeFloor(project), { text: 'Kitchen note', x: 500, y: 600, fontSize: 240, color: '#334155' });
  const note = floor.texts[0];
  floor = updateEntity(floor, 'text', note.id, { x: 750, text: 'Island' });
  project = { ...project, floors: [floor], activeFloorId: floor.id };
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(project))).floors[0].texts, floor.texts);
  assert.notEqual(cloneFloor(floor).texts[0].id, note.id);
});

test('clear targets one room, respects locks, and preserves unassigned furniture', () => {
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'Target'));
  floor = addRoom(floor, roomDraft(4000, 0, 4000, 3000, 'Other'));
  floor = addItem(floor, itemDraft(100, 100, 'Target item'));
  floor = addItem(floor, { ...itemDraft(100, 900, 'Locked cabinet'), locked: true });
  floor = addItem(floor, itemDraft(4300, 100, 'Other item'));
  floor = addItem(floor, { ...itemDraft(100, 1800, 'Unassigned'), roomId: null });
  const updated = clearRoom(floor, floor.rooms[0].id);
  assert.equal(floor.items.length, 4);
  assert.deepEqual(updated.items.map((item) => item.name), ['Locked cabinet', 'Other item', 'Unassigned']);
  assert.throws(() => updateEntity(updated, 'item', updated.items[0].id, { x: 1000 }), /Unlock/);
});

test('costs preserve explicit zero, floor cloning remaps references, and movement updates room ownership', () => {
  let floor = activeFloor(createProject('Apartment', 'apartment'));
  const sofa = floor.items[0];
  floor = updateEntity(floor, 'item', sofa.id, { costMinor: 0, groupId: 'group-one' });
  floor = updateEntity(floor, 'item', sofa.id, { x: 5200, y: 1300 });
  assert.equal(floor.rooms.find((room) => room.id === floor.items[0].roomId).name, 'Bedroom');
  floor = updateEntity(floor, 'item', sofa.id, { roomId: null });
  floor = updateEntity(floor, 'item', sofa.id, { x: 2000, y: 2000 });
  assert.equal(floor.items[0].roomId, null);
  floor = updateEntity(floor, 'item', sofa.id, { roomAssignment: 'auto' });
  assert.equal(floor.rooms.find((room) => room.id === floor.items[0].roomId).name, 'Living / Dining');
  const clone = cloneFloor(floor);
  assert.notEqual(clone.id, floor.id);
  assert.notEqual(clone.items[0].id, sofa.id);
  assert.notEqual(clone.items[0].groupId, 'group-one');
  assert.equal(clone.items[0].costMinor, 0);
  assert.ok(clone.rooms.some((room) => room.id === clone.items[0].roomId));
  assert.ok(clone.openings.every((opening) => clone.walls.some((wall) => wall.id === opening.wallId)));
});

test('units and snapping change presentation and interaction without changing saved coordinates', () => {
  const project = createProject('Apartment', 'apartment');
  const floor = activeFloor(project);
  assert.equal(formatLength(4000), '4.00 m');
  assert.equal(parseLength('400 cm'), 4000);
  assert.equal(parseLength("4' 8 1/2\"", 'imperial'), 1435);
  assert.equal(parseLength('7.5 ft'), 2286);
  assert.equal(parseLength('1 1/2 in', 'imperial'), 38);
  assert.ok(Number.isNaN(parseLength('three metres')));
  assert.deepEqual(snapPoint({ x: 40, y: 30 }, floor, { step: 50, tolerance: 70 }), { x: 0, y: 0 });
  assert.deepEqual(snapPoint({ x: 40, y: 30 }, floor, { enabled: false }), { x: 40, y: 30 });
  assert.deepEqual(normalizeProject({ ...project, units: 'imperial' }).floors, normalizeProject(project).floors);
  assert.deepEqual(itemCorners({ ...floor.items[0], x: 0, y: 0, rotation: 0 })[0], { x: 0, y: 0 });
});

test('legacy import keeps each floor, authoritative active-floor edits, costs, and orphaned furniture', () => {
  const legacy = {
    id: 'layout-old', name: 'Saved layout', activeFloorId: 'upper', activeRoomId: 'two',
    roomWidth: 460, roomHeight: 300,
    rooms: [{ id: 'two', name: 'Bedroom', width: 400, height: 250 }],
    items: [
      { id: 'bed', name: 'Bed', type: 'bed', roomId: 'two', x: 11, y: 55, width: 190, height: 210, unitCost: 350.25 },
      { id: 'orphan', name: 'Legacy object', type: 'decor', roomId: 'missing', x: 2, y: 3, width: 50, height: 50 },
    ],
    floors: [
      { id: 'ground', name: 'Ground', rooms: [], items: [{ id: 'sofa', type: 'sofa', name: 'Sofa', x: 5, y: 5, width: 120, height: 85 }] },
      { id: 'upper', name: 'First floor', rooms: [], items: [] },
    ],
  };
  const project = normalizeProject(legacy);
  assert.deepEqual(normalizeProject(legacy), project);
  assert.equal(project.floors.length, 2);
  const upper = activeFloor(project);
  assert.equal(upper.id, 'upper');
  assert.equal(upper.rooms[0].points[1].x, 4600);
  assert.equal(upper.items[0].x, 110);
  assert.equal(upper.items[0].costMinor, 35025);
  assert.equal(upper.items[1].roomId, null);
  assert.equal(project.floors[0].items[0].width, 1200);
});

test('legacy flat exports can be reopened and invalid or future documents fail without writing', () => {
  const legacy = normalizeProject({ floorName: 'From shared link', roomWidth: 420, roomHeight: 310, items: [] });
  assert.equal(legacy.name, 'From shared link');
  assert.equal(activeFloor(legacy).rooms.length, 1);
  assert.throws(() => normalizeProject({ name: 'Only a name' }), /supported Planora project/);
  assert.throws(() => normalizeProject({ ...legacy, schemaVersion: 999 }), /unsupported Planora version/);
  assert.throws(() => normalizeProject({ ...legacy, floors: [] }), /at least one floor/);
});
