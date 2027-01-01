import { suggestRepair } from './review.ts';
import { checkPlacement, scanFloor } from './placement.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeFloor, duplicateItems, addDimension, addItem, addOpening, addRoom, addText, addWall,
  clearRoom, cloneFloor, createFloor, createProject, deleteEntity, formatLength,
  itemCorners, openingPoint, normalizeProject, parseLength, polygonArea, resolveDimension,
  roomArea, snapPoint, translateRoom, translateWalls, updateEntity,
} from './model.ts';
import { insertRoomStarter, rectangle, ROOM_STARTERS } from './templates.ts';
import { catalog } from './catalog.js';

const apartments = [1,2,3].flatMap(n => ['', '-coastal', '-japandi'].map(style => n+'bhk'+style));
const roomDraft = (x, y, width, depth, name = 'Room') => ({ name, points: rectangle(x, y, width, depth) });
const itemDraft = (x, y, name = 'Sofa') => ({ x, y, name, type: 'sofa', width: 2000, depth: 750 });

test('all starters normalize and round-trip, including the original furnished presets', () => {
  for (const starter of ['blank', 'studio', 'apartment', ...apartments, ...ROOM_STARTERS.map(({ id }) => id)]) {
    const project = createProject('Project', starter);
    checkPlacement(createFloor(),activeFloor(project));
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

test('finishes survive geometry edits, renaming, and a project file round trip', () => {
  const project = createProject('Materials', 'apartment');
  let floor = activeFloor(project);
  const room = floor.rooms[0], wall = floor.walls[0];
  const sofa = floor.items.find(item => item.type === 'sofa');
  floor = updateEntity(floor, 'room', room.id, { texture:'parquet', color:'#bb9966' });
  floor = updateEntity(floor, 'wall', wall.id, { texture:'brick', color:'#883322', height:3100 });
  floor = updateEntity(floor, 'wall', wall.id, { thickness:180 });
  floor = updateEntity(floor, 'item', sofa.id, { texture:'stripe', color:'#dd8066' });
  floor = updateEntity(floor, 'item', sofa.id, { width:1800, rotation:90, name:'Reading spot' });
  const saved = normalizeProject(JSON.parse(JSON.stringify({...project, floors:[floor]})));
  const restored = activeFloor(saved);
  const seat = restored.items.find(item => item.id === sofa.id);
  assert.equal(seat.variant, sofa.name);
  assert.equal(seat.texture, 'stripe');
  assert.equal(seat.color.toLowerCase(), '#dd8066');
  assert.equal(restored.rooms.find(entry => entry.id === room.id).texture,'parquet');
  assert.equal(restored.walls.find(entry => entry.id === wall.id).texture,'brick');
  assert.equal(restored.walls.find(entry => entry.id === wall.id).height,3100);
});

test('unsupported material identifiers do not enter normalized plans', () => {
  const project = createProject('Materials', 'apartment');
  const floor = activeFloor(project);
  for (const list of [floor.items, floor.rooms, floor.walls]) list[0].texture = 'unsupported';
  const safe = activeFloor(normalizeProject(project));
  for (const list of [safe.items,safe.rooms,safe.walls]) assert.equal(list[0].texture, undefined);
});

function extent(points) {
  const xs = points.map(p => Math.round(p.x)), ys = points.map(p => Math.round(p.y));
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

test('furnished starters fit inside finished walls, clear door sweeps and avoid solid overlaps', () => {
  for (const key of ['studio', 'apartment', ...apartments, ...ROOM_STARTERS.map(room => room.id).filter(id => id !== 'room')]) {
    const floor = activeFloor(createProject('Test', key));
    const solids = [];
    assert.ok(!scanFloor(floor).some(issue => issue.message.includes('no route')), key+' has an unreachable room');
    // All template walls are axis aligned. Reserve the entire swing square.
    const swings = floor.openings.filter(o => o.type === 'door').map(door => {
      const wall = floor.walls.find(w => w.id === door.wallId);
      const a = openingPoint(wall, door.offset - door.width / 2);
      const b = openingPoint(wall, door.offset + door.width / 2);
      const side = door.swing === 'outward' ? -1 : 1;
      return extent([a, b, { x: a.x - side * (b.y - a.y), y: a.y + side * (b.x - a.x) }]);
    });
    assert.ok(swings.length, key);
    for (const item of floor.items) {
      const room = floor.rooms.find(r => r.id === item.roomId);
      const bounds = extent(room.points);
      const box = extent(itemCorners(item));
      const name = key + ' / ' + item.name;
      const inset = floor.walls[0].thickness / 2;
      assert.ok(box.left >= bounds.left + inset && box.top >= bounds.top + inset &&
        box.right <= bounds.right - inset && box.bottom <= bounds.bottom - inset, name + ' touches a wall');
      assert.ok(!swings.some(s => overlaps(box, s)), name + ' obstructs a door');
      if (item.type.includes('rug')) continue;
      for (const other of solids) assert.ok(!overlaps(box, other.box), name + ' overlaps ' + other.name);
      solids.push({box, name});
    }
  }
});

test('inserting a room without furniture keeps its openings, floor finish and offset label', () => {
  const origin = {x: 7500, y: -4800};
  const kitchen = insertRoomStarter(createFloor(), 'kitchen', origin, false);
  assert.equal(kitchen.items.length, 0);
  assert.equal(kitchen.rooms[0].texture, 'check');
  assert.equal(kitchen.openings.length, 2);
  assert.ok(kitchen.rooms[0].labelX > origin.x && kitchen.rooms[0].labelY < 0);
  const {items} = insertRoomStarter(createFloor(), 'kitchen', origin);
  const island = items.find(item => item.type === 'island');
  const sink = items.find(item => item.type === 'sink');
  assert.equal(island.y - sink.y - sink.depth, 1280);
});

test('BHK plans have the stated bedrooms and a clear route from the entrance into every room', () => {
  // Sample a 700 mm square every 50 mm. Treat doors as open and windows as walls.
  const step = 50, radius = 350;
  for (const key of apartments) {
    const count = Number(key[0]);
    const floor = activeFloor(createProject('Plan', key));
    if (key.includes('-')) {
      assert.equal(floor.rooms.filter(r => r.name==='Balcony').length,1,key);
      assert.equal(floor.walls.filter(w => w.height===1100).length,3,key);
    }
    assert.equal(floor.rooms.filter(room => /bedroom/i.test(room.name)).length, count);
    assert.equal(floor.rooms.filter(room => /bath|en-suite/i.test(room.name)).length, Math.min(count, 2));
    assert.equal(floor.dimensions.length, 2);
    const {right, bottom} = extent(floor.rooms.flatMap(room => room.points));
    const cols = right/step + 1;
    const cells = new Uint8Array(cols * (bottom/step + 1));
    function block(box) {
      const left = Math.max(0, Math.floor((box.left-radius)/step)+1);
      const end = Math.min(cols, Math.ceil((box.right+radius)/step));
      for (let row = Math.max(0,Math.floor((box.top-radius)/step)+1);
        row <= bottom/step && row*step < box.bottom+radius; row++) {
        cells.fill(1,row*cols+left,row*cols+end);
      }
    }
    for (const item of floor.items) if (!item.type.includes('rug')) block(extent(itemCorners(item)));
    const entries = [];
    for (const wall of floor.walls) {
      const horizontal = wall.y1 === wall.y2;
      const half = wall.thickness/2;
      const segments = floor.openings.filter(o => o.wallId === wall.id && o.type !== 'window')
        .sort((a,b) => a.offset-b.offset);
      let start = 0;
      function solid(end) {
        const rect = extent([openingPoint(wall,start),openingPoint(wall,end)]);
        if (horizontal) { rect.top -= half; rect.bottom += half; }
        else { rect.left -= half; rect.right += half; }
        block(rect);
      }
      for (const o of segments) {
        solid(o.offset-o.width/2);
        start = o.offset+o.width/2;
        const p = openingPoint(wall,o.offset);
        if (p.y === bottom) entries.push(p);
      }
      solid(Math.hypot(wall.x2-wall.x1,wall.y2-wall.y1));
    }
    assert.equal(entries.length,1);
    const queue = [bottom/step*cols + Math.round(entries[0].x/step)];
    assert.equal(cells[queue[0]],0);
    cells[queue[0]]=2;
    for (const index of queue) {
      for (const n of [index-1,index+1,index-cols,index+cols]) {
        if (cells[n] === 0) { cells[n]=2; queue.push(n); }
      }
    }
    for (const room of floor.rooms) {
      const r = extent(room.points);
      assert.ok(queue.some(i => {
        const x = (i%cols)*step, y = Math.floor(i/cols)*step;
        return x >= r.left+425 && x <= r.right-425 && y >= r.top+425 && y <= r.bottom-425;
      }), key+' cannot reach '+room.name);
    }
  }
});

test('layout review finds rooms cut off from an exterior entrance', () => {
  const single = addRoom(createFloor(),roomDraft(0,0,4000,3000,'Room'));
  assert.ok(scanFloor(single).some(issue => issue.message.includes('no route')));
  let floor = addRoom(createFloor(), roomDraft(0, 0, 4000, 3000, 'Living room'));
  floor = addRoom(floor, roomDraft(4000, 0, 4000, 3000, 'Bedroom'));
  const unreachable = () => scanFloor(floor).filter(issue => issue.message.includes('no route'));
  assert.deepEqual(unreachable().map(issue => issue.targets[0].name), ['Living room', 'Bedroom']);

  const exterior = floor.walls.find(wall => wall.y1 === 0 && wall.y2 === 0 && Math.min(wall.x1,wall.x2) === 0);
  const shared = floor.walls.find(wall => wall.x1 === 4000 && wall.x2 === 4000);
  floor = addOpening(floor,{wallId:exterior.id,type:'door',offset:2000,width:900});
  floor = addOpening(floor,{wallId:shared.id,type:'window',offset:600,width:900});
  assert.deepEqual(unreachable().map(issue => issue.targets[0].name), ['Bedroom']);
  floor = addOpening(floor,{wallId:shared.id,type:'passage',offset:1600,width:900});
  assert.equal(unreachable().length,0);
});

test('narrow doors warn without rejecting existing plans', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,4000,3000));
  const wall = room.walls.find(candidate => candidate.y1 === 3000 && candidate.y2 === 3000);
  const floor = addOpening(room,{wallId:wall.id,type:'door',offset:2000,width:100});
  assert.ok(scanFloor(floor).some(issue => issue.message.includes('narrower than 500 mm')));
  assert.ok(scanFloor(floor).some(issue => issue.message.includes('no route')));
});

test('wall strokes stop at boundaries and corners but can form T junctions', () => {
  const studio = activeFloor(createProject('Test','studio'));
  const saved = JSON.stringify(studio);
  assert.throws(() => addWall(studio,{x1:500,y1:-1800,x2:3700,y2:3400}), /End the wall/);
  assert.equal(JSON.stringify(studio),saved);
  const floor = addRoom(createFloor(),roomDraft(0,0,5000,4000));
  assert.throws(() => addWall(floor,{x1:-500,y1:-500,x2:1200,y2:1200}), /corner/);
  const joined = addWall(floor,{x1:1000,y1:-1000,x2:1000,y2:0});
  checkPlacement(floor,joined);
  assert.equal(joined.rooms.length,1);
  const detached = addWall(floor,{x1:-500,y1:500,x2:-500,y2:2000});
  assert.throws(() => translateWalls(detached,[detached.walls.at(-1).id],1000,-1000), /End the wall/);
});

test('placement checks full rotated footprints, including walls drawn over existing objects', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,5000,4000));
  const floor = addItem(room,itemDraft(200,200));
  checkPlacement(room,floor);
  assert.throws(() => checkPlacement(floor,addWall(floor,{x1:1000,y1:0,x2:1000,y2:4000})), /overlaps a wall/);
  assert.throws(() => checkPlacement(floor,updateEntity(floor,'item',floor.items[0].id,{rotation:90})), /overlaps a wall/);
  assert.throws(() => checkPlacement(floor,addItem(floor,itemDraft(5100,200))), /inside a room/);
  assert.throws(() => checkPlacement(floor,addItem(floor,itemDraft(2190,200))), /overlaps Sofa/);
  checkPlacement(floor,addItem(floor,itemDraft(2200,200)));
  checkPlacement(floor,addItem(floor,{...itemDraft(200,200),type:'rug'}));
  const copy = duplicateItems(floor,floor.items,100);
  assert.equal(copy.items.length,2);
  checkPlacement(floor,copy);
});

test('mounted items need an in-room support and may intersect only their host wall', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,5000,4000));
  const outside = addItem(room,{type:'mirror',name:'Mirror',x:12000,y:12000,width:1000,depth:100});
  assert.throws(() => checkPlacement(room,outside), /within a room/);
  assert.ok(scanFloor(outside).some(issue => issue.message.includes('within a room')));

  const floating = addItem(room,{type:'mirror',name:'Mirror',x:1500,y:1500,width:1000,depth:100});
  assert.throws(() => checkPlacement(room,floating), /wall-mounted surface/);

  const supported = addItem(room,{type:'mirror',name:'Mirror',x:1000,y:75,width:1000,depth:100});
  checkPlacement(room,supported);
});

test('default vertical furniture heights allow valid stacking and still reject intersections', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,4000,3000));
  const table = addItem(room,{type:'coffee_table',name:'Coffee table',x:1000,y:1000,width:800,depth:800});
  const vaseAbove = addItem(table,{type:'decor',name:'Vase',x:1250,y:1250,width:300,depth:300,elevation:500,verticalHeight:300});
  checkPlacement(room,vaseAbove);
  const vaseIntersecting = addItem(table,{type:'decor',name:'Vase',x:1250,y:1250,width:300,depth:300,elevation:400,verticalHeight:300});
  assert.throws(() => checkPlacement(room,vaseIntersecting), /overlaps Coffee table/);
});

test('openings retain validated vertical dimensions and catalog assets use matching render types', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,5000,4000));
  const wall = room.walls.find(candidate => candidate.y1 === 0 && candidate.y2 === 0);
  const door = addOpening(room,{wallId:wall.id,type:'door',offset:2000,width:900,height:2000});
  assert.equal(door.openings[0].height,2000);
  assert.throws(() => addOpening(room,{wallId:wall.id,type:'door',offset:2000,width:900,height:2800}), /fit within the wall/);
  const tallDoor = addOpening(room,{wallId:wall.id,type:'door',offset:2000,width:900,height:2600});
  assert.throws(() => checkPlacement(tallDoor,updateEntity(tallDoor,'wall',wall.id,{height:2200})), /height and sill/);
  const window = addOpening(room,{wallId:wall.id,type:'window',offset:2000,width:1200,height:1300,sillHeight:900});
  assert.equal(window.openings[0].height,1300);
  assert.equal(window.openings[0].sillHeight,900);
  const lowWall = updateEntity(room,'wall',wall.id,{height:1000});
  const passage = addOpening(lowWall,{wallId:wall.id,type:'passage',offset:2000,width:900});
  checkPlacement(lowWall,passage);
  assert.equal(catalog.find(item => item.id === 'toilet-suite').type,'toilet');
  assert.equal(catalog.find(item => item.id === 'oven-hob').type,'stove');
  assert.equal(catalog.find(item => item.id === 'dishwasher-unit').type,'dishwasher');
});

test('door clearance works in both edit directions and respects swing side', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,5000,4000));
  const door = {wallId:room.walls[0].id,type:'door',offset:1500,width:900,swing:'inward'};
  const sofa = itemDraft(1000,200);
  const furnished = addItem(room,sofa);
  const entry = addOpening(room,door);
  assert.throws(() => checkPlacement(entry,addItem(entry,sofa)), /blocks the door/);
  assert.throws(() => checkPlacement(furnished,addOpening(furnished,door)), /blocks the door/);
  checkPlacement(furnished,addOpening(furnished,{...door,swing:'outward'}));
});

test('wall thickness cannot consume a room, clip a window or leave furniture outside', () => {
  const empty = createFloor();
  const tiny = addRoom(empty,{...roomDraft(0,0,120,120),thickness:200});
  assert.throws(() => checkPlacement(empty,tiny), /usable interior/);
  const room = addRoom(empty,roomDraft(0,0,5000,4000));
  const window = addOpening(room,{wallId:room.walls[0].id,type:'window',offset:510,width:1000});
  assert.throws(() => checkPlacement(room,window), /blocks this opening/);
  const floor = addItem(room,itemDraft(200,200));
  const moved = translateWalls(floor,[floor.walls[0].id],0,1600);
  assert.throws(() => checkPlacement(floor,moved), /inside a room/);
});

test('a simultaneous group move may reuse space vacated in the same edit', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,7000,4000));
  const floor = addItem(addItem(room,itemDraft(200,200)),itemDraft(2200,200));
  const shifted = floor.items.reduce((f,item) => updateEntity(f,'item',item.id,{x:item.x+2000}),floor);
  checkPlacement(floor,shifted);
});

test('review collects independent issues and fixes just one without touching saved data', () => {
  let floor = addItem(createFloor(),itemDraft(0,0));
  floor = addItem(floor,{...itemDraft(1900,0),locked:true});
  floor = addItem(floor,itemDraft(0,4000));
  floor = addItem(floor,itemDraft(1800,4000));
  const snapshot = JSON.stringify(floor);
  const issues = scanFloor(floor);
  assert.equal(issues.length,2);
  const fix = suggestRepair(floor,issues[0]);
  assert.equal(JSON.stringify(floor),snapshot);
  assert.equal(fix.original.id,floor.items[0].id);
  assert.deepEqual(fix.next.items.slice(1),floor.items.slice(1));
  assert.deepEqual(scanFloor(fix.next),issues.slice(1));
  const grouped = updateEntity(floor,'item',floor.items[0].id,{groupId:'group'});
  assert.equal(suggestRepair(grouped,scanFloor(grouped)[0]),null);
});

test('review protects structural walls and linked elements, allowing isolated spur removal', () => {
  const room = addRoom(createFloor(),roomDraft(0,0,5000,4000));
  const floor = addItem(room,{...itemDraft(500,400),locked:true});
  const spur = addWall(floor,{x1:1300,y1:0,x2:1300,y2:1500});
  const fix = suggestRepair(spur,scanFloor(spur).find(i=>i.message.includes('overlaps a wall')));
  assert.equal(fix.next.rooms,spur.rooms);
  assert.equal(fix.next.items,spur.items);
  assert.deepEqual(scanFloor(fix.next),scanFloor(floor));
  const divider = addWall(floor,{x1:1300,y1:0,x2:1300,y2:4000});
  assert.equal(suggestRepair(divider,scanFloor(divider).find(i=>i.message.includes('overlaps a wall'))),null);
});

test('saved crossing reported once and blocked swing preview changes only the door', () => {
  const walls = addWall(createFloor(),{x1:0,y1:0,x2:2000,y2:0});
  const cross = addWall(createFloor(),{x1:900,y1:-800,x2:900,y2:1000});
  const legacy = {...walls,walls:[...walls.walls,...cross.walls]};
  assert.equal(scanFloor(legacy).length,1);
  const floor = addItem(addOpening(walls,{type:'door',wallId:walls.walls[0].id,width:900,offset:1000}),itemDraft(0,200));
  const fix = suggestRepair(floor,scanFloor(floor)[0]);
  assert.equal(fix.next.items,floor.items);
  assert.deepEqual(scanFloor(fix.next),[]);
});
