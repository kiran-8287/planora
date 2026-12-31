import { updateEntity, type Floor, type Wall } from './model.ts';
import { checkPlacement, swing, type Target, type Issue } from './placement.ts';
import {
  collinearOverlap, itemCorners, openingPoint, pointInPolygon, pointOnSegment, pointOnWall,
} from './geometry.ts';

export function targetKind(target: Target) {
  if ('points' in target) return 'room';
  if ('wallId' in target) return 'opening';
  if ('thickness' in target) return 'wall';
  return 'item';
}

export function outline(floor: Floor, target: Target) {
  if ('points' in target) return target.points;
  if ('thickness' in target) return pointOnWall(target);
  if ('wallId' in target) {
    const wall = floor.walls.find(w => w.id === target.wallId)!;
    return target.type === 'door' ? swing(target,wall) :
      [openingPoint(wall,target.offset-target.width/2), openingPoint(wall,target.offset+target.width/2)];
  }
  return itemCorners(target);
}

// Only a loose segment can be removed without changing the room graph.
function looseSegment(floor: Floor, wall: Wall) {
  const [a,b] = pointOnWall(wall);
  return !floor.openings.some(o => o.wallId === wall.id) &&
    !floor.rooms.some(r => r.points.some((p,i) =>
      collinearOverlap(a,b,p,r.points[(i+1)%r.points.length]))) &&
    [a,b].some(p => !floor.walls.some(other => other !== wall && pointOnSegment(p,...pointOnWall(other))));
}

export type Repair = { next: Floor; label: string; original: Target; replacement?: Target };

function* candidates(floor: Floor, issue: Issue): Generator<Repair> {
  const available = issue.targets.filter(t => !floor.dimensions.some(d =>
    d.startRef?.id === t.id || d.endRef?.id === t.id));
  for (const target of available) {
    if ('thickness' in target && looseSegment(floor,target)) {
      yield {next:{...floor,walls:floor.walls.filter(w => w !== target)},
        original:target, label:'Remove the loose wall segment'};
    }
    if ('wallId' in target && target.type === 'door') {
      const hinge = target.hinge === 'right' ? 'left' : 'right';
      const swing = target.swing === 'outward' ? 'inward' : 'outward';
      for (const patch of [{hinge},{swing},{hinge,swing}] as const) {
        const next = updateEntity(floor,'opening',target.id,patch);
        yield {next, original:target, replacement:next.openings.find(o => o.id === target.id),
          label:'swing' in patch ? ('hinge' in patch ? 'Reverse hinge and swing' : 'Reverse door swing') : 'Switch hinge side'};
      }
    }
  }
  // Try short moves for either participant before suggesting larger ones.
  for (let distance=50; distance<=2500; distance+=50) {
    for (const target of available) {
      if ('wallId' in target) {
        for (const offset of [target.offset+distance,target.offset-distance]) {
          let next;
          try { next = updateEntity(floor,'opening',target.id,{offset}); }
          catch { continue; } // Wall end or adjacent opening.
          yield {next,original:target,replacement:next.openings.find(o => o.id === target.id),
            label:'Slide '+target.type+' along the wall'};
        }
      }
      if (!('depth' in target) || target.locked || target.groupId || target.hidden) continue;
      const room = floor.rooms.find(r => r.closed!==false && r.id === target.roomId) ??
        floor.rooms.find(r => r.closed!==false && pointInPolygon(
          {x:target.x+target.width/2,y:target.y+target.depth/2},r.points));
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
        const x = target.x+dx*distance, y = target.y+dy*distance;
        if (room && !pointInPolygon({x:x+target.width/2,y:y+target.depth/2},room.points)) continue;
        let next;
        try { next = updateEntity(floor,'item',target.id,{x,y}); }
        catch { continue; }
        yield {next,original:target,replacement:next.items.find(i => i.id === target.id),
          label:'Move '+target.name+' to the green outline'};
      }
    }
  }
}

export function suggestRepair(floor: Floor, issue: Issue): Repair | null {
  if (issue.repairable === false) return null;
  for (const candidate of candidates(floor,issue)) {
    try { checkPlacement(floor,candidate.next); }
    catch { continue; }
    return candidate;
  }
  return null;
}
