import type { Floor, Item, Opening, Point, Room, Wall } from './model.ts';
import {
  distance, innerRoomPoints, itemCorners, openingPoint, pointInPolygon, pointOnWall,
  polygonKey, segmentIntersection, wallLength,
} from './geometry.ts';

// A T junction is intentional. A stroke through the middle of another wall
// must stop there first, otherwise the face finder creates unintended rooms.
export type Target = Wall | Item | Opening | Room;
export type Issue = { message: string; targets: Target[]; point?: Point };

function* crossings(wall: Wall, others: Wall[]): Generator<Issue> {
  const [a,b] = pointOnWall(wall);
  for (const other of others) {
    if (other.id === wall.id) continue;
    const [c,d] = pointOnWall(other);
    const hit = segmentIntersection(a,b,c,d);
    if (hit && [a,b,c,d].every(p => distance(hit.point,p) > 1)) {
      yield {message:'End the wall at the existing wall, then start a new segment from that junction.',
        targets:[wall,other], point:hit.point};
    }
  }
}

export function checkWallPath(wall: Wall, others: Wall[]) {
  for (const issue of crossings(wall,others)) throw new Error(issue.message);
}

function wallBox(wall: Wall) {
  const [a,b] = pointOnWall(wall);
  const scale = wall.thickness / (2 * wallLength(wall));
  const x = (a.y-b.y)*scale, y = (b.x-a.x)*scale;
  return [{x:a.x+x,y:a.y+y},{x:b.x+x,y:b.y+y},{x:b.x-x,y:b.y-y},{x:a.x-x,y:a.y-y}];
}

// Separating axis test for convex footprints. Allow contact along edges
// and half a millimetre of rounding from the integer coordinate model.
function intersects(a: Point[], b: Point[]) {
  for (const points of [a,b]) {
    for (let i=0; i<points.length; i++) {
      const start = points[i], end = points[(i+1)%points.length];
      const nx = start.y-end.y, ny = end.x-start.x;
      const tolerance = .5*Math.hypot(nx,ny);
      let minA=Infinity, maxA=-Infinity, minB=Infinity, maxB=-Infinity;
      for (const p of a) {
        const v = p.x*nx+p.y*ny;
        minA=Math.min(minA,v); maxA=Math.max(maxA,v);
      }
      for (const p of b) {
        const v = p.x*nx+p.y*ny;
        minB=Math.min(minB,v); maxB=Math.max(maxB,v);
      }
      if (maxA <= minB+tolerance || maxB <= minA+tolerance) return false;
    }
  }
  return true;
}

export function swing(door: Opening, wall: Wall) {
  const sign = door.hinge === 'right' ? -1 : 1;
  const side = door.swing === 'outward' ? -1 : 1;
  const hinge = openingPoint(wall, door.offset-sign*door.width/2);
  const dx = (wall.x2-wall.x1)*door.width/wallLength(wall);
  const dy = (wall.y2-wall.y1)*door.width/wallLength(wall);
  const points = [hinge];
  for (let i=0; i<=32; i++) {
    const angle = Math.PI*i/64;
    const along = Math.cos(angle)*sign, across = Math.sin(angle)*side;
    points.push({x:hinge.x+along*dx-across*dy, y:hinge.y+along*dy+across*dx});
  }
  return points;
}

function mounted(item: Item) {
  return /curtain|mirror|ac_unit/.test(item.type) ||
    /chandelier|track lights|wall sconce|ceiling/i.test(item.variant ?? item.name);
}

function solid(item: Item) {
  return !mounted(item) && !/rug|yoga|kitchenware|coffee_maker/.test(item.type) &&
    !/desk clock|knife block|stacked dinnerware|succulent trio/i.test(item.variant ?? item.name);
}

function sameLocation(a: Item, b: Item) {
  return a.x===b.x && a.y===b.y && a.width===b.width && a.depth===b.depth &&
    a.rotation===b.rotation && a.elevation===b.elevation && a.verticalHeight===b.verticalHeight;
}

function sameWall(a: Wall, b: Wall) {
  return a.x1===b.x1 && a.x2===b.x2 && a.y1===b.y1 && a.y2===b.y2 &&
    a.thickness===b.thickness && a.height===b.height;
}

function verticalOverlap(a: Item, b: Item) {
  const bottom = (item: Item) => item.elevation ?? 0;
  const top = (item: Item) => bottom(item) + (item.verticalHeight || Infinity);
  return bottom(a) < top(b) && bottom(b) < top(a);
}

// Validate the completed edit, not intermediate positions of a group or
// partial walls during import. Old plans can still be opened and repaired.
export function checkPlacement(before: Floor, next: Floor) {
  for (const issue of violations(before,next)) throw new Error(issue.message);
}

// Treat every element as newly placed when reviewing a saved floor.
export function scanFloor(floor: Floor): Issue[] {
  return [...violations({...floor, walls:[], items:[], openings:[], rooms:[]},floor)];
}

function* violations(before: Floor, next: Floor): Generator<Issue> {
  const previousWalls = new Map(before.walls.map(w => [w.id,w]));
  const previousItems = new Map(before.items.map(item => [item.id,item]));
  const previousOpenings = new Map(before.openings.map(o => [o.id,o]));
  const changedWalls = new Set(next.walls.filter(w => {
    const old = previousWalls.get(w.id);
    return !old || !sameWall(old,w);
  }));
  const changedItems = new Set(next.items.filter(item => {
    const old = previousItems.get(item.id);
    return !old || !sameLocation(old,item);
  }));
  const changedOpenings = new Set(next.openings.filter(o => {
    const old = previousOpenings.get(o.id);
    return !old || old.wallId!==o.wallId || old.offset!==o.offset || old.width!==o.width ||
      old.type!==o.type || old.swing!==o.swing || old.hinge!==o.hinge;
  }));
  if (!changedItems.size && !changedWalls.size && !changedOpenings.size && next.rooms===before.rooms) return;

  if (changedWalls.size || !before.rooms.length) {
    const seen = new Set<Wall>();
    for (const wall of changedWalls) {
      for (const issue of crossings(wall,next.walls)) {
        if (!seen.has(issue.targets[1] as Wall)) yield issue;
      }
      seen.add(wall);
    }
    for (const room of next.rooms) {
      if (room.closed === false) continue;
      const prev = before.rooms.find(r => r.id===room.id);
      if (!innerRoomPoints(room,next).length &&
          (!prev || polygonKey(prev.points)!==polygonKey(room.points) || innerRoomPoints(prev,before).length)) {
        yield {message:'These walls leave no usable interior. Move them farther apart.', targets:[room]};
      }
    }
  }

  const walls = next.walls.map(wall=>({wall, box:wallBox(wall)}));
  const items = next.items.map(item=>({item, box:itemCorners(item)}));
  for (const opening of next.openings) {
    const host = next.walls.find(w => w.id===opening.wallId)!;
    const a = openingPoint(host,opening.offset-opening.width/2);
    const b = openingPoint(host,opening.offset+opening.width/2);
    const cut = wallBox({...host,x1:a.x,y1:a.y,x2:b.x,y2:b.y});
    for (const {wall,box} of walls) if (wall!==host &&
        (changedOpenings.has(opening) || changedWalls.has(host) || changedWalls.has(wall)) && intersects(cut,box)) {
      yield {message:'Another wall blocks this opening. Leave clearance at the junction.', targets:[opening,wall]};
    }
  }
  const doors = next.openings.filter(o=>o.type==='door').map(door=>{
    const host = next.walls.find(w=>w.id===door.wallId)!;
    return {door, host, box:swing(door,host), changed:changedWalls.has(host) || changedOpenings.has(door)};
  });
  for (const [i,door] of doors.entries()) {
    for (const {wall,box} of walls) {
      if (wall!==door.host && (door.changed || changedWalls.has(wall)) && intersects(door.box,box)) {
        yield {message:'The door would swing into a wall. Move the door or change its swing.', targets:[door.door,wall]};
      }
    }
    for (const other of doors.slice(0,i)) {
      if ((door.changed || other.changed) && intersects(door.box,other.box)) {
        yield {message:'The door swings overlap. Move one door or reverse its swing.', targets:[door.door,other.door]};
      }
    }
  }
  for (const [i,{item,box}] of items.entries()) {
    if (mounted(item)) continue;
    const changed = changedItems.has(item);
    let hitsWall = false;
    for (const {wall,box:boundary} of walls) {
      if ((changed || changedWalls.has(wall)) && (item.elevation ?? 0)<(wall.height ?? 2700) && intersects(box,boundary)) {
        hitsWall = true;
        yield {message:item.name+' overlaps a wall. Leave space for the wall thickness.', targets:[item,wall]};
      }
    }
    const wasInside = !changed && changedWalls.size && before.rooms.some(r =>
      r.closed!==false && box.every(p=>pointInPolygon(p,r.points)));
    if (!hitsWall && (changed || wasInside) && next.rooms.some(r=>r.closed!==false) && !next.rooms.some(r=>r.closed!==false &&
        box.every(p=>pointInPolygon(p,r.points)))) {
      yield {message:'Place the entire '+item.name+' inside a room.', targets:[item]};
    }
    if (!solid(item)) continue;
    for (const door of doors) {
      if ((changed || door.changed) && (item.elevation ?? 0)<2120 && intersects(box,door.box)) {
        yield {message:item.name+' blocks the door swing.', targets:[item,door.door]};
      }
    }
    if (!changed) continue;
    for (const [j,other] of items.entries()) {
      if (j>=i && changedItems.has(other.item)) continue;
      if (solid(other.item) &&
          verticalOverlap(item,other.item) && intersects(box,other.box)) {
        yield {message:item.name+' overlaps '+other.item.name+'. Choose a clear space.', targets:[item,other.item]};
      }
    }
  }
}
