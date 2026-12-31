import { FurnitureArt } from './FurnitureArt.jsx';
import { Material, finish } from './Finishes.jsx';
import React from 'react';
import {
  floorBounds, formatArea, formatLength, openingPoint, pointInPolygon, polygonCenter, resolveDimension, roomArea,
} from './planner/model.ts';

const INK = '#1e293b';
const WALL = '#1e293b';
const DIMENSION = '#475569';
const FONT = '"Inter", system-ui, -apple-system, sans-serif';
const WHITE = '#ffffff';

function descriptor(type, attrs, entity, text) {
  return { type, attrs, entity, text };
}

function coordinates(points) {
  return points.map(({ x, y }) => [Number(x.toFixed(3)), Number(y.toFixed(3))].join(',')).join(' ');
}

function line(a, b, attrs = {}, entity) {
  return descriptor('line', {
    x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: INK, strokeWidth: 12, ...attrs,
  }, entity);
}

function polyline(points, attrs = {}, entity) {
  return descriptor('polyline', {
    points: coordinates(points), fill: 'none', stroke: INK, strokeWidth: 12,
    strokeLinejoin: 'round', ...attrs,
  }, entity);
}

function polygon(points, attrs = {}, entity) {
  return descriptor('polygon', {
    points: coordinates(points), fill: WHITE, stroke: INK, strokeWidth: 12,
    strokeLinejoin: 'round', ...attrs,
  }, entity);
}

function circle(point, r, attrs = {}, entity) {
  return descriptor('circle', {
    cx: point.x, cy: point.y, r, fill: WHITE, stroke: INK, strokeWidth: 12, ...attrs,
  }, entity);
}

function textAt(point, text, attrs = {}, entity) {
  return descriptor('text', {
    x: point.x, y: point.y, fill: INK, fontFamily: FONT, fontSize: 155,
    textAnchor: 'middle', dominantBaseline: 'central', ...attrs,
  }, entity, text);
}

function axisOf(a, b) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (!length) return null;
  const dx = (b.x - a.x) / length;
  const dy = (b.y - a.y) / length;
  return { length, dx, dy };
}

function offsetPoint(origin, axis, along, side = 0) {
  return {
    x: origin.x + axis.dx * along - axis.dy * side,
    y: origin.y + axis.dy * along + axis.dx * side,
  };
}

function wallParts(wall, openings) {
  const start = { x: wall.x1, y: wall.y1 };
  const axis = axisOf(start, { x: wall.x2, y: wall.y2 });
  if (!axis) return [];
  const half = wall.thickness / 2;
  const entity = { kind: 'wall', id: wall.id };
  const ordered = [...openings].sort((a, b) => a.offset - b.offset);
  function span(from, to) {
    return polygon([
      offsetPoint(start, axis, from, -half),
      offsetPoint(start, axis, to, -half),
      offsetPoint(start, axis, to, half),
      offsetPoint(start, axis, from, half),
    ], { fill: wall.color || WALL, stroke: 'none' }, entity);
  }

  const parts = [];
  let cursor = -half;
  for (const opening of ordered) {
    const from = Math.max(0, opening.offset - opening.width / 2);
    const to = Math.min(axis.length, opening.offset + opening.width / 2);
    if (from > cursor) parts.push(span(cursor, from));
    cursor = Math.max(cursor, to);
  }
  if (cursor < axis.length + half) parts.push(span(cursor, axis.length + half));
  return parts;
}

function openingParts(opening, wall, preview = false) {
  const center = openingPoint(wall, opening.offset);
  const axis = axisOf({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
  if (!axis) return [];
  const color = preview ? '#006858' : INK;
  const half = opening.width / 2;
  const edge = wall.thickness / 2;
  const entity = { kind: 'opening', id: opening.id };
  const style = { stroke: color, strokeWidth: 15 };
  const pieces = [-half, half].map((at) => line(
    offsetPoint(center, axis, at, -edge),
    offsetPoint(center, axis, at, edge),
    style,
    entity,
  ));
  if (opening.type === 'window') {
    for (const side of [-edge * 0.55, 0, edge * 0.55]) {
      pieces.push(line(offsetPoint(center, axis, -half, side), offsetPoint(center, axis, half, side),
        { stroke: color, strokeWidth: side === 0 ? 9 : 15 }, entity));
    }
  } else if (opening.type === 'door') {
    const direction = opening.hinge === 'right' ? -1 : 1;
    const side = opening.swing === 'outward' ? -1 : 1;
    const hinge = offsetPoint(center, axis, -half * direction);
    const leaf = offsetPoint(hinge, axis, 0, opening.width * side);
    const arc = Array.from({ length: 21 }, (_, index) => {
      const angle = index * Math.PI / 40;
      return offsetPoint(hinge, axis, opening.width * Math.cos(angle) * direction,
        opening.width * Math.sin(angle) * side);
    });
    pieces.push(line(hinge, leaf, { stroke: color, strokeWidth: 25 }, entity));
    pieces.push(polyline(arc, { stroke: color, strokeWidth: 12 }, entity));
  }
  return pieces;
}

function tint(hex, amount = 0.2) {
  if (typeof hex !== 'string' || !/^#[\da-f]{6}$/i.test(hex)) return WHITE;
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
  return '#' + channels.map((channel) => Math.round(255 - (255 - channel) * amount)
    .toString(16).padStart(2, '0')).join('');
}

function itemParts(item) {
  const { width, depth } = item;
  if (width <= 0 || depth <= 0) return [];
  const x = item.x ?? 0;
  const y = item.y ?? 0;
  const angle = (item.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const weight = Math.max(8, Math.min(15, Math.min(width, depth) * 0.035));
  const entity = { kind: 'item', id: item.id };
  const baseFill = item.texture ? item.color : tint(item.color);
  const style = { strokeWidth: weight };
  const pieces = [];

  function world(rx, ry) {
    const localX = (rx - 0.5) * width * (item.flipX ? -1 : 1);
    const localY = (ry - 0.5) * depth;
    return {
      x: x + width / 2 + localX * cos - localY * sin,
      y: y + depth / 2 + localX * sin + localY * cos,
    };
  }

  function box(left, top, right, bottom, fill = baseFill, overrides = {}) {
    const points = [world(left, top), world(right, top), world(right, bottom), world(left, bottom)];
    pieces.push(polygon(points, { ...style, fill, ...overrides }, entity));
  }

  function stroke(points, overrides = {}) {
    const global = points.map(([rx, ry]) => world(rx, ry));
    pieces.push(polyline(global, { ...style, ...overrides }, entity));
  }

  function round(rx, ry, size, fill = baseFill) {
    pieces.push(circle(world(rx, ry), size * Math.min(width, depth), { ...style, fill }, entity));
  }

  const name = (item.variant ?? item.name ?? '').toLowerCase();
  const type = /toilet/.test(name) ? 'toilet'
    : /oven.*hob/.test(name) ? 'stove'
      : /round coffee table/.test(name) ? 'round_table'
        : /office.*chair|ergonomic/.test(name) ? 'office_chair'
          : /recliner/.test(name) ? 'recliner'
            : /wingback/.test(name) ? 'wingback'
              : /egg/.test(name) ? 'egg_chair'
                : /coffee.*table/.test(name) ? 'coffee_table'
                  : /nightstand/.test(name) ? 'nightstand'
                    : /tv.*console/.test(name) ? 'tv_console'
                      : /fridge|refrigerator/.test(name) ? 'fridge_unit'
                        : item.type ?? '';
  if (type === 'l_sofa') {
    pieces.push(polygon([
      world(0, 0), world(1, 0), world(1, 0.43), world(0.44, 0.43),
      world(0.44, 1), world(0, 1),
    ], { ...style, fill: baseFill }, entity));
    box(0.08, 0.12, 0.91, 0.37, WHITE);
    box(0.08, 0.37, 0.37, 0.91, WHITE);
    stroke([[0.06, 0.12], [0.94, 0.12]]);
    stroke([[0.4, 0.12], [0.4, 0.37]]);
    stroke([[0.65, 0.12], [0.65, 0.37]]);
    stroke([[0.08, 0.64], [0.37, 0.64]]);
  } else if (type === 'recliner') {
    box(0, 0, 1, 0.88);
    box(0.14, 0.16, 0.86, 0.72, WHITE);
    box(0, 0.1, 0.14, 0.84);
    box(0.86, 0.1, 1, 0.84);
    box(0.18, 0.74, 0.82, 0.98, tint(item.color, 0.14));
  } else if (type === 'wingback') {
    box(0.04, 0, 0.96, 0.92);
    box(0.14, 0.16, 0.86, 0.82, WHITE);
    stroke([[0.04, 0.04], [0.16, 0.32]]);
    stroke([[0.96, 0.04], [0.84, 0.32]]);
    box(0, 0.16, 0.14, 0.86);
    box(0.86, 0.16, 1, 0.86);
  } else if (type === 'egg_chair') {
    round(0.5, 0.5, 0.46);
    round(0.5, 0.54, 0.31, WHITE);
    stroke([[0.22, 0.24], [0.5, 0.16], [0.78, 0.24]]);
  } else if (/sofa|couch|sectional|loveseat|armchair/.test(type)) {
    box(0, 0, 1, 1);
    box(0.1, 0.18, 0.9, 0.86, WHITE);
    box(0, 0.1, 0.12, 0.92);
    box(0.88, 0.1, 1, 0.92);
    stroke([[0.12, 0.18], [0.88, 0.18]]);
    if (!/armchair/.test(type)) {
      stroke([[0.39, 0.18], [0.39, 0.86]]);
      stroke([[0.62, 0.18], [0.62, 0.86]]);
    }
  } else if (/bed/.test(type)) {
    box(0, 0, 1, 1);
    box(0.04, 0.03, 0.96, 0.27, WHITE);
    if (/single|kids/.test(type)) {
      box(0.16, 0.07, 0.84, 0.23, WHITE);
    } else {
      box(0.08, 0.07, 0.46, 0.23, WHITE);
      box(0.54, 0.07, 0.92, 0.23, WHITE);
    }
    box(0.04, 0.31, 0.96, 0.95, tint(item.color, 0.16));
    stroke([[0.04, 0.45], [0.96, 0.45]]);
  } else if (type === 'office_chair') {
    stroke([[0.5, 0.12], [0.5, 0.88]]);
    stroke([[0.15, 0.3], [0.85, 0.7]]);
    stroke([[0.85, 0.3], [0.15, 0.7]]);
    round(0.5, 0.52, 0.36, baseFill);
    box(0.16, 0.08, 0.84, 0.24, WHITE);
  } else if (/chair|stool/.test(type)) {
    box(0.06, 0, 0.94, 0.9);
    box(0.14, 0.18, 0.86, 0.82, WHITE);
    stroke([[0.08, 0.18], [0.92, 0.18]]);
  } else if (/round.*table|circular.*table|ottoman/.test(type)) {
    if (width / depth > 1.4 || /bench|dock|cushion/.test(name)) box(0, 0, 1, 1);
    else {
      round(0.5, 0.5, 0.48);
      round(0.5, 0.5, 0.36, WHITE);
    }
  } else if (/dining.*table/.test(type)) {
    for (const left of (/table for six/.test(name) ? [0.07, 0.39, 0.71] : [0.18, 0.58])) {
      box(left, 0, left + 0.22, 0.22, WHITE);
      box(left, 0.78, left + 0.22, 1, WHITE);
    }
    box(0.02, 0.16, 0.98, 0.84);
  } else if (type === 'coffee_table') {
    box(0, 0, 1, 1);
    box(0.05, 0.08, 0.95, 0.92, WHITE);
    box(0.24, 0.28, 0.46, 0.72, baseFill, { strokeWidth: weight * 0.65 });
    round(0.68, 0.5, 0.14, baseFill);
  } else if (type === 'nightstand') {
    box(0, 0, 1, 1);
    round(0.5, 0.46, 0.24, WHITE);
    round(0.5, 0.46, 0.07, baseFill);
  } else if (type === 'tv_console') {
    box(0, 0.15, 1, 1);
    box(0.12, 0.04, 0.88, 0.22, WALL);
    stroke([[0.33, 0.35], [0.33, 1]]);
    stroke([[0.67, 0.35], [0.67, 1]]);
  } else if (/writing_desk|play_desk/.test(type)) {
    box(0, 0, 1, 1);
    box(0.28, 0.12, 0.72, 0.24, WHITE);
    box(0.32, 0.42, 0.68, 0.62, WHITE, { strokeWidth: weight * 0.7 });
    box(0.76, 0.46, 0.84, 0.62, WHITE, { strokeWidth: weight * 0.7 });
  } else if (/table|desk|island/.test(type)) {
    box(0, 0, 1, 1);
    box(0.045, 0.055, 0.955, 0.945, baseFill, { strokeWidth: weight * 0.75 });
  } else if (/stairs|staircase/.test(type)) {
    box(0, 0, 1, 1, WHITE);
    for (let index = 1; index < 10; index += 1) stroke([[0, index / 10], [1, index / 10]]);
    stroke([[0.5, 0.85], [0.5, 0.15], [0.38, 0.29]]);
    stroke([[0.5, 0.15], [0.62, 0.29]]);
  } else if (/column|shaft/.test(type)) {
    box(0, 0, 1, 1, type.includes('column') ? WALL : '#e2e8f0');
    if (type.includes('shaft')) {
      stroke([[0, 0], [1, 1]]);
      stroke([[1, 0], [0, 1]]);
    }
  } else if (/shower/.test(type)) {
    box(0, 0, 1, 1);
    stroke([[0, 0], [0.5, 0.5], [1, 0]]);
    stroke([[0, 1], [0.5, 0.5], [1, 1]]);
    round(0.5, 0.5, 0.08);
  } else if (/bath|tub/.test(type)) {
    box(0, 0, 1, 1);
    box(0.11, 0.13, 0.89, 0.87, WHITE);
    round(0.76, 0.5, 0.06);
  } else if (/toilet/.test(type)) {
    box(0.14, 0, 0.86, 0.25, WHITE);
    round(0.5, 0.6, 0.37);
    round(0.5, 0.6, 0.24, WHITE);
  } else if (/plant|tree/.test(type)) {
    round(0.5, 0.5, 0.29, WHITE);
    for (let index = 0; index < 7; index += 1) {
      const a = index * 2 * Math.PI / 7;
      const [u, v] = [Math.cos(a), Math.sin(a)];
      const start = [0.5, 0.5];
      stroke([
        start,
        [0.5 + 0.30 * u - 0.11 * v, 0.5 + 0.30 * v + 0.11 * u],
        [0.5 + 0.48 * u, 0.5 + 0.48 * v],
        [0.5 + 0.30 * u + 0.11 * v, 0.5 + 0.30 * v - 0.11 * u],
        start,
      ]);
    }
  } else if (/light|lamp/.test(type)) {
    round(0.5, 0.5, 0.46);
    round(0.5, 0.5, 0.19, WHITE);
  } else if (/circular.*rug|round.*rug/.test(type) && width / depth < 1.2 && depth / width < 1.2) {
    round(0.5, 0.5, 0.48, tint(item.color, 0.25));
    round(0.5, 0.5, 0.43);
  } else if (/rug|carpet/.test(type)) {
    box(0, 0, 1, 1, tint(item.color, 0.25));
    box(0.045, 0.055, 0.955, 0.945);
  } else if (/cooktop|stove|range/.test(type)) {
    box(0, 0, 1, 1);
    for (const rx of [0.27, 0.73]) {
      for (const ry of [0.27, 0.73]) round(rx, ry, 0.14, WHITE);
    }
  } else if (/sink|vanity/.test(type)) {
    box(0, 0, 1, 1);
    box(0.16, 0.18, 0.84, 0.83, WHITE);
    round(0.5, 0.5, 0.06);
  } else if (/washing_machine/.test(type)) {
    box(0, 0, 1, 1);
    stroke([[0, 0.22], [1, 0.22]]);
    round(0.5, 0.61, 0.3, WHITE);
    round(0.77, 0.11, 0.045, WHITE);
  } else if (type === 'fridge_unit') {
    box(0, 0, 1, 1);
    stroke([[0, 0.84], [1, 0.84]]);
    stroke([[0.76, 0.9], [0.9, 0.9]]);
  } else if (/fireplace/.test(type)) {
    box(0, 0, 1, 1);
    box(0.14, 0.18, 0.86, 0.86, WHITE);
    stroke([[0.3, 0.62], [0.5, 0.34], [0.7, 0.62]]);
  } else if (/ac_unit/.test(type)) {
    box(0, 0, 1, 1);
    for (const ry of [0.32, 0.52, 0.72]) stroke([[0.08, ry], [0.92, ry]]);
  } else if (/yoga_mat/.test(type)) {
    box(0, 0, 1, 1, tint(item.color, 0.24));
    box(0.02, 0.06, 0.12, 0.94, WHITE);
  } else if (/sport/.test(type)) {
    box(0, 0, 1, 1);
    box(0.14, 0.1, 0.86, 0.74, WHITE);
    box(0.08, 0.76, 0.92, 0.94, baseFill);
  } else if (/curtain|blind/.test(type)) {
    box(0, 0, 1, 1);
    const waves = Array.from({ length: 15 }, (_, index) => [index / 14, index % 2 ? 0.8 : 0.2]);
    stroke(waves);
  } else if (/person/.test(type)) {
    round(0.5, 0.32, 0.2, WHITE);
    stroke([[0.28, 0.9], [0.22, 0.66], [0.35, 0.56], [0.65, 0.56], [0.78, 0.66], [0.72, 0.9]]);
  } else if (/pet_/.test(type)) {
    box(0.14, 0.26, 0.76, 0.74);
    round(0.78, 0.5, 0.24, WHITE);
    stroke([[0.14, 0.5], [0.025, 0.3]]);
  } else if (/mirror|art|screen/.test(type)) {
    box(0, 0, 1, 1, '#eff6ff');
    stroke([[0.09, 0.75], [0.25, 0.23]]);
  } else if (/shelf/.test(type)) {
    box(0, 0, 1, 1);
    for (const rx of [0.22, 0.38, 0.58, 0.76]) stroke([[rx, 0.1], [rx, 0.9]]);
  } else if (/wardrobe/.test(type)) {
    box(0, 0, 1, 1);
    stroke([[0.06, 0.5], [0.94, 0.5]]);
    stroke([[0.5, 0], [0.5, 1]]);
  } else if (/dresser/.test(type)) {
    box(0, 0, 1, 1);
    stroke([[0.12, 0.88], [0.88, 0.88]]);
    stroke([[0.42, 0.94], [0.58, 0.94]]);
  } else if (/cabinet|closet|drawer|storage|console|fridge/.test(type)) {
    box(0, 0, 1, 1);
    stroke([[0.5, 0], [0.5, 1]]);
    stroke([[0.39, 0.31], [0.39, 0.69]]);
    stroke([[0.61, 0.31], [0.61, 0.69]]);
  } else {
    box(0, 0, 1, 1);
    box(0.06, 0.08, 0.94, 0.92, baseFill, { strokeWidth: weight * 0.75 });
  }
  return pieces;
}

function roomLabelCenter(room, original, items) {
  if (Number.isFinite(room.labelX) && Number.isFinite(room.labelY)) return { x: room.labelX, y: room.labelY };
  const points = room.points;
  const padding = Math.max(180,room.name.length * 55);
  const occupied = (point) => items.some((item) => !item.hidden
    && point.x > item.x - padding && point.x < item.x + item.width + padding
    && point.y > item.y - 140 && point.y < item.y + item.depth + 140);
  if (pointInPolygon(original, points) && !occupied(original)) return original;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;
  let best = null;
  for (let dx = 2; dx <= 6; dx += 1) {
    for (let dy = 1; dy <= 7; dy += .5) {
      const candidate = { x: minX + width * dx / 8, y: minY + height * dy / 8 };
      if (!pointInPolygon(candidate, points) || occupied(candidate)) continue;
      const distance = Math.hypot(candidate.x - original.x, candidate.y - original.y);
      if (!best || distance < best.distance) best = { candidate, distance };
    }
  }
  return best?.candidate ?? original;
}

function dimensionParts(dimension, units, opts = {}) {
  const a = { x: dimension.x1, y: dimension.y1 };
  const b = { x: dimension.x2, y: dimension.y2 };
  const axis = axisOf(a, b);
  if (!axis) return [];
  const offset = dimension.offset ?? -350;
  const aLine = offsetPoint(a, axis, 0, offset);
  const bLine = offsetPoint(b, axis, 0, offset);
  const color = opts.color ?? (dimension.brokenReference ? '#b45309' : DIMENSION);
  const style = { stroke: color, strokeWidth: 13 };
  const entity = { kind: 'dimension', id: dimension.id };
  const label = formatLength(axis.length, units, opts.precision);
  const middle = { x: (aLine.x + bLine.x) / 2, y: (aLine.y + bLine.y) / 2 };
  const fontSize = opts.fontSize ?? 145;
  const pad = Math.max(fontSize * 1.05, label.length * fontSize * 0.28);

  return [
    line(offsetPoint(a, axis, 0, Math.sign(offset) * 45),
      offsetPoint(aLine, axis, 0, Math.sign(offset) * 85), style, entity),
    line(offsetPoint(b, axis, 0, Math.sign(offset) * 45),
      offsetPoint(bLine, axis, 0, Math.sign(offset) * 85), style, entity),
    line(aLine, bLine, style, entity),
    line(offsetPoint(aLine, axis, -40, -45), offsetPoint(aLine, axis, 40, 45), style, entity),
    line(offsetPoint(bLine, axis, -40, -45), offsetPoint(bLine, axis, 40, 45), style, entity),
    polygon([
      { x: middle.x - pad, y: middle.y - fontSize * 0.65 },
      { x: middle.x + pad, y: middle.y - fontSize * 0.65 },
      { x: middle.x + pad, y: middle.y + fontSize * 0.65 },
      { x: middle.x - pad, y: middle.y + fontSize * 0.65 },
    ], { fill: WHITE, stroke: 'none' }, entity),
    textAt(middle, label, { fill: color, fontSize, fontWeight: 600 }, entity),
  ];
}

export function drawingPrimitives(floor, {
  units = 'metric', showDimensions = true, showLabels = true, showFurniture = true,
  showAreas = false, translucentRooms = false, precision, illustrated = false,
} = {}) {
  if (!floor) return [];
  const rooms = (floor.rooms ?? []).filter((room) => room.points.length >= 3);
  const openings = floor.openings ?? [];
  const walls = floor.walls ?? [];
  const items = floor.items ?? [];
  const parts = [];

  for (const room of rooms) {
    parts.push(polygon(room.points, {
      fill: room.texture && room.color ? room.color : tint(room.color, 0.10), fillOpacity: translucentRooms ? 0.68 : undefined,
      stroke: room.closed === false ? '#94a3b8' : 'none',
      strokeDasharray: room.closed === false ? '45 32' : undefined,
    }, { kind: 'room', id: room.id }));
  }
  if (showFurniture && !illustrated) {
    for (const item of items) {
      if (!item.hidden) parts.push(...itemParts(item));
    }
  }

  for (const wall of walls) {
    parts.push(...wallParts(wall, openings.filter((opening) => opening.wallId === wall.id)));
  }
  for (const opening of openings) {
    const wall = walls.find((candidate) => candidate.id === opening.wallId);
    if (wall) parts.push(...openingParts(opening, wall));
  }

  if (showLabels) {
    for (const room of rooms) {
      const at = roomLabelCenter(room, polygonCenter(room.points), showFurniture ? items : []);
      const entity = { kind: 'room', id: room.id, part: 'label' };
      parts.push(textAt(at, room.name, {
        fill: '#0f172a', fontSize: 205, fontWeight: 600, stroke: WHITE,
        strokeWidth: 24, strokeLinejoin: 'round', paintOrder: 'stroke',
      }, entity));
      const detail = room.closed === false ? 'Open boundary' : formatArea(roomArea(room, floor), units, precision);
      if (showAreas) parts.push(textAt({ x: at.x, y: at.y + 230 }, detail, {
        fill: '#475569', fontSize: 145, stroke: WHITE, strokeWidth: 20, paintOrder: 'stroke',
      }, { kind: 'room', id: room.id, part: 'area' }));
    }
  }
  if (showDimensions) {
    for (const dimension of floor.dimensions ?? []) {
      parts.push(...dimensionParts(resolveDimension(floor, dimension), units, { precision }));
    }
  }
  for (const note of floor.texts ?? []) {
    parts.push(textAt({ x: note.x, y: note.y }, note.text, {
      fill: note.color, fontSize: note.fontSize, textAnchor: 'start', fontWeight: 500,
      stroke: WHITE, strokeWidth: Math.max(10, note.fontSize * 0.08), strokeLinejoin: 'round', paintOrder: 'stroke',
    }, { kind: 'text', id: note.id }));
  }
  return parts;
}

export function drawingBounds(floor, { padding = 0, ...options } = {}) {
  const { minX, minY, maxX, maxY } = floorBounds(floor);
  const limits = { minX, minY, maxX, maxY };

  function include(x, y, radius = 0) {
    limits.minX = Math.min(limits.minX, x - radius);
    limits.minY = Math.min(limits.minY, y - radius);
    limits.maxX = Math.max(limits.maxX, x + radius);
    limits.maxY = Math.max(limits.maxY, y + radius);
  }

  for (const part of drawingPrimitives(floor, options)) {
    const attrs = part.attrs;
    if (part.type === 'line') {
      include(attrs.x1, attrs.y1, (attrs.strokeWidth ?? 0) / 2);
      include(attrs.x2, attrs.y2, (attrs.strokeWidth ?? 0) / 2);
    } else if (part.type === 'circle') {
      include(attrs.cx, attrs.cy, attrs.r + (attrs.strokeWidth ?? 0) / 2);
    } else if (part.type === 'text') {
      const span = (part.text?.length ?? 0) * attrs.fontSize * 0.35;
      include(attrs.x - span, attrs.y - attrs.fontSize * 0.65);
      include(attrs.x + span, attrs.y + attrs.fontSize * 0.65);
    } else {
      for (const point of attrs.points.split(' ')) {
        const [x, y] = point.split(',').map(Number);
        include(x, y, (attrs.strokeWidth ?? 0) / 2);
      }
    }
  }

  return {
    minX: limits.minX - padding, minY: limits.minY - padding,
    maxX: limits.maxX + padding, maxY: limits.maxY + padding,
    width: limits.maxX - limits.minX + 2 * padding,
    height: limits.maxY - limits.minY + 2 * padding,
  };
}

function Primitive({ part, interactive = false }) {
  const Tag = part.type;
  const props = interactive && part.entity?.id ? {
    'data-plan-kind': part.entity.kind,
    'data-plan-id': part.entity.id,
    ...(part.entity.part ? { 'data-plan-part': part.entity.part } : {}),
  } : {};
  return <Tag {...part.attrs} {...props}>{part.text}</Tag>;
}

function Primitives({ parts, interactive = false }) {
  return <>{parts.map((part, index) => (
    <Primitive key={[part.entity?.id, part.type, index].join(':')} part={part} interactive={interactive} />
  ))}</>;
}

function Surface({part, entity, interactive}) {
  const id = React.useId();
  const wall = part.entity.kind === 'wall';
  const {color,texture} = finish(part.entity.kind, entity);
  const attrs = { ...part.attrs, fill: texture === 'plain' ? color : 'url(#'+id+')', fillOpacity:1 };
  if (wall) Object.assign(attrs,{stroke:'#172418',strokeOpacity:.24,strokeWidth:9});
  return <>
    {texture !== 'plain' && <defs><Material id={id} texture={texture} color={color}/></defs>}
    <Primitive part={{...part,attrs}} interactive={interactive}/>
  </>;
}

export const DrawingScene = React.memo(function DrawingScene({ floor, interactive = false, furnished = true, preview = false, ...options }) {
  const shadow = React.useId();
  const filter = preview ? undefined : 'url(#'+shadow+')';
  if (!furnished) return <g><Primitives parts={drawingPrimitives(floor, options)} interactive={interactive} /></g>;
  const parts = drawingPrimitives(floor, {...options, illustrated:true});
  const entities = new Map([...floor.rooms,...floor.walls].map(entity=>[entity.id,entity]));
  const floors = [], walls = [], details = [];
  parts.forEach((part,index) => {
    const kind = part.entity?.kind;
    if (part.type === 'polygon' && (kind === 'room' || kind === 'wall')) {
      (kind === 'room' ? floors : walls).push(<Surface key={index} part={part} entity={entities.get(part.entity.id)} interactive={interactive}/>);
    } else details.push(part);
  });
  return <g>
    {!preview && <defs><filter id={shadow} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
      <feDropShadow dx="20" dy="36" stdDeviation="23" floodColor="#442c17" floodOpacity=".29"/>
    </filter></defs>}
    {floors}
    {options.showFurniture !== false && <g filter={filter}>
      {floor.items.filter(item=>!item.hidden).map(item=><FurnitureArt key={item.id} item={item} interactive={interactive} preview={preview}/>)}
    </g>}
    <g filter={filter}>{walls}</g>
    <Primitives parts={details} interactive={interactive}/>
  </g>;
});

export function FurnitureSymbol({ item }) {
  return <FurnitureArt item={item}/>;
}

export function OpeningSymbol({ opening, wall }) {
  return <g><Primitives parts={openingParts(opening, wall, true)} /></g>;
}

export function DimensionGraphic({ dimension, units = 'metric', color, fontSize, precision }) {
  return <g><Primitives parts={dimensionParts(dimension, units, { color, fontSize, precision })} /></g>;
}
