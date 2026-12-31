import React from 'react';
import { DrawingScene, DimensionGraphic } from './DrawingScene.jsx';
import { formatLength, itemCorners, openingPoint, resolveDimension } from './planner/model.ts';
import { itemHandlePoints, pointList, RULER_SIZE } from './CanvasGeometry.js';

const ACCENT = 'var(--selection-outline)';
const MUTED = '#474b44';
const BORDER = '#dfdccf';

function rulerMarks(offset, scale, length, units) {
  const candidates = units === 'imperial'
    ? [76.2, 152.4, 304.8, 609.6, 1524, 3048, 6096, 15240, 30480, 60960]
    : [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const major = candidates.find((step) => step * scale >= 70) ?? candidates.at(-1);
  const subdivisions = units === 'imperial' ? 4 : 5;
  const minor = major / subdivisions;
  const first = Math.ceil((RULER_SIZE - offset) / scale / minor);
  const last = Math.floor((length - offset) / scale / minor);
  const marks = [];
  for (let index = first; index <= last && marks.length < 300; index += 1) {
    marks.push({
      position: offset + index * minor * scale,
      amount: index * minor,
      major: index % subdivisions === 0,
    });
  }
  return marks;
}

function rulerLabel(value, units) {
  if (value === 0) return units === 'imperial' ? '0 ft' : '0 m';
  return (value < 0 ? '−' : '') + formatLength(Math.abs(value), units, units === 'metric' ? 2 : undefined)
    .replace(/(\.\d*?)0+ m$/, '$1 m').replace(/\. m$/, ' m');
}

export function PlanRulers({ size, camera, units }) {
  const horizontal = rulerMarks(camera.x, camera.scale, size.width, units);
  const vertical = rulerMarks(camera.y, camera.scale, size.height, units);
  return (
    <g className="plan-rulers" pointerEvents="none" aria-hidden="true">
      <rect x="0" y="0" width={size.width} height={RULER_SIZE} fill="#fffdf6" />
      <rect x="0" y="0" width={RULER_SIZE} height={size.height} fill="#fffdf6" />
      <rect x="0" y="0" width={RULER_SIZE} height={RULER_SIZE} fill="#f0eee4" />
      <line x1={RULER_SIZE} y1={RULER_SIZE - 0.5} x2={size.width} y2={RULER_SIZE - 0.5} stroke={BORDER} />
      <line x1={RULER_SIZE - 0.5} y1={RULER_SIZE} x2={RULER_SIZE - 0.5} y2={size.height} stroke={BORDER} />
      {horizontal.map((mark) => (
        <g key={mark.position}>
          <line x1={mark.position} x2={mark.position} y1={mark.major ? 18 : 23} y2={RULER_SIZE} stroke="#96978b" />
          {mark.major && <text x={mark.position + 4} y="13" fill={MUTED}>{rulerLabel(mark.amount, units)}</text>}
        </g>
      ))}
      {vertical.map((mark) => (
        <g key={mark.position}>
          <line x1={mark.major ? 18 : 23} x2={RULER_SIZE} y1={mark.position} y2={mark.position} stroke="#96978b" />
          {mark.major && (
            <text x="12" y={mark.position - 4} fill={MUTED}
              transform={'rotate(-90 12 ' + (mark.position - 4) + ')'}>{rulerLabel(mark.amount, units)}</text>
          )}
        </g>
      ))}
    </g>
  );
}

function selectionKey(kind, id) {
  return kind + ':' + id;
}

function endpointHandle(point, name, entity, scale) {
  return (
    <g key={name} data-plan-handle={name} data-plan-id={entity.id} data-plan-kind={entity.kind} className="plan-handle">
      <circle cx={point.x} cy={point.y} r={11 / scale} fill="transparent" />
      <circle cx={point.x} cy={point.y} r={4.4 / scale} fill="#fff" stroke={ACCENT} strokeWidth={1.8 / scale} pointerEvents="none" />
    </g>
  );
}

export function PlanSelection({ floor, selection, scale, units, precision }) {
  const selected = new Set(selection.map(({ kind, id }) => selectionKey(kind, id)));
  const outline = { fill: 'none', stroke: ACCENT, strokeWidth: 1.7 / scale, pointerEvents: 'none' };
  const single = selection.length === 1;
  return (
    <g aria-hidden="true">
      {floor.rooms.filter((room) => selected.has(selectionKey('room', room.id))).map((room) => (
        <polygon key={room.id} points={pointList(room.points)} {...outline} fill="#00746412" />
      ))}
      {floor.walls.filter((wall) => selected.has(selectionKey('wall', wall.id))).map((wall) => (
        <g key={wall.id}>
          <line x1={wall.x1} y1={wall.y1} x2={wall.x2} y2={wall.y2} {...outline} strokeWidth={3 / scale} />
          {single && endpointHandle({ x: wall.x1, y: wall.y1 }, 'wall-start', { kind: 'wall', id: wall.id }, scale)}
          {single && endpointHandle({ x: wall.x2, y: wall.y2 }, 'wall-end', { kind: 'wall', id: wall.id }, scale)}
        </g>
      ))}
      {floor.openings.filter((opening) => selected.has(selectionKey('opening', opening.id))).map((opening) => {
        const wall = floor.walls.find((candidate) => candidate.id === opening.wallId);
        if (!wall) return null;
        const start = openingPoint(wall, opening.offset - opening.width / 2);
        const end = openingPoint(wall, opening.offset + opening.width / 2);
        return <line key={opening.id} x1={start.x} y1={start.y} x2={end.x} y2={end.y} {...outline}
          strokeWidth={3 / scale} strokeDasharray={String(4 / scale)} />;
      })}
      {floor.dimensions.filter((dimension) => selected.has(selectionKey('dimension', dimension.id))).map((dimension) => (
        <g key={dimension.id} pointerEvents="none">
          <DimensionGraphic dimension={resolveDimension(floor, dimension)} units={units} color={ACCENT} precision={precision} />
        </g>
      ))}
      {floor.items.filter((item) => !item.hidden && selected.has(selectionKey('item', item.id))).map((item) => {
        const corners = itemCorners(item);
        const handles = itemHandlePoints(item, 22 / scale);
        return (
          <g key={item.id}>
            <polygon points={pointList(corners)} {...outline}
              strokeDasharray={item.locked ? String(5 / scale) : undefined} strokeLinejoin="round" />
            {single && !item.locked && (
              <>
                <line x1={handles.n.x} y1={handles.n.y} x2={handles.rotate.x} y2={handles.rotate.y}
                  {...outline} strokeWidth={1 / scale} />
                {Object.entries(handles).map(([name, point]) => {
                  const extent = 4 / scale;
                  const touchArea = 11 / scale;
                  return (
                    <g key={name} className="plan-handle" data-plan-handle={name}
                      data-plan-id={item.id} data-plan-kind="item">
                      <circle cx={point.x} cy={point.y} r={touchArea} fill="transparent" />
                      {name === 'rotate'
                        ? <circle cx={point.x} cy={point.y} r={extent * 1.2} fill="#ffffff"
                          stroke={ACCENT} strokeWidth={1.7 / scale} pointerEvents="none" />
                        : <rect x={point.x - extent} y={point.y - extent} width={2 * extent} height={2 * extent}
                          fill="#ffffff" stroke={ACCENT} strokeWidth={1.7 / scale} pointerEvents="none" />}
                    </g>
                  );
                })}
              </>
            )}
          </g>
        );
      })}
      {floor.texts.filter((note) => selected.has(selectionKey('text', note.id))).map((note) => (
        <text key={note.id} x={note.x} y={note.y} textAnchor="start" dominantBaseline="central"
          fontSize={note.fontSize} fill="none" stroke={ACCENT} strokeWidth={Math.max(12, note.fontSize * 0.06)}
          pointerEvents="none">{note.text}</text>
      ))}
    </g>
  );
}

export function PlanMinimap({ floor, bounds, viewport, onNavigate }) {
  const pad = Math.max(bounds.width, bounds.height) * 0.05;
  const viewBox = [bounds.minX - pad, bounds.minY - pad, bounds.width + pad * 2, bounds.height + pad * 2].join(' ');
  return (
    <button className="plan-minimap" type="button" title="Fit plan or move the viewport"
      aria-label="Plan overview. Activate to fit the plan"
      onClick={(event) => {
        if (event.detail === 0) return onNavigate(null);
        const svg = event.currentTarget.querySelector('svg');
        const matrix = svg?.getScreenCTM();
        if (!matrix) return;
        const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        onNavigate({ x: at.x, y: at.y });
      }}>
      <svg viewBox={viewBox} aria-hidden="true">
        <g className="plan-minimap-geometry">
          <DrawingScene floor={floor} showLabels={false} showDimensions={false} />
        </g>
        {viewport && <rect x={viewport.minX} y={viewport.minY} width={viewport.width} height={viewport.height}
          fill="#0074641c" stroke={ACCENT} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      </svg>
    </button>
  );
}
