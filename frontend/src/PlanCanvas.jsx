import { IssueMarks } from './LayoutReview.jsx';
import { checkPlacement } from './planner/placement.ts';
import React, {
  useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  addDimension, addItem, addOpening, addRoom, addText, addWall, closestWall,
  formatLength, previewRoomTranslation, previewWallsTranslation, roomAtPoint,
  translateRoom, translateWalls, updateEntity, validateOpening, wallLength,
} from './planner/model.ts';
import {
  DimensionGraphic, DrawingScene, drawingBounds, FurnitureSymbol, OpeningSymbol,
} from './DrawingScene.jsx';
import {
  alignmentAdjustment, BASE_SCALE, boxSelection, clamp, closestDimensionReference,
  fitCamera, pointList, rectPoints, resizeItem, rotateItem, RULER_SIZE, samePoint,
  toolPoint, unproject, zoomAt,
} from './CanvasGeometry.js';
import { PlanMinimap, PlanRulers, PlanSelection } from './PlanOverlays.jsx';
import './PlanCanvas.css';

const ACCENT = 'var(--selection-outline)';
const MIN_DRAW = 100;
const CLICK_DISTANCE = 4;
const LINE_TOOLS = new Set(['wall', 'room', 'measure', 'dimension']);
const OPENING_TOOLS = new Set(['door', 'window', 'passage']);
const EMPTY_FLOOR = { id: 'empty', name: 'Ground floor', walls: [], items: [], rooms: [], openings: [], dimensions: [], texts: [] };

const HINTS = {
  select: 'Drag rooms, walls, or furniture to move · Shift-click to multi-select · Space+drag to pan',
  pan: 'Drag to pan the drawing.',
  wall: 'Click two points or drag to draw a wall. Hold Shift to constrain the angle.',
  room: 'Drag or click opposite corners for a room. Shift-click corners and press Enter for a polygon.',
  door: 'Select a wall to insert a door.',
  window: 'Select a wall to insert a window.',
  passage: 'Select a wall to insert a passage.',
  measure: 'Click two points or drag to measure a distance.',
  dimension: 'Click two points or drag to add a persistent dimension.',
  text: 'Click the plan to place text, then select it to edit or move it.',
  place: 'Click the plan to place the item.',
};

function keyFor({ kind, id }) {
  return kind + ':' + id;
}

function localPoint(event, svg) {
  const rect = svg.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function formatMeasurement(a, b, units, precision) {
  return formatLength(Math.hypot(b.x - a.x, b.y - a.y), units, precision);
}

function dimensionsAt(a, b, extra = {}) {
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, ...extra };
}

function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function ghostItem(entry, point) {
  const { width, depth } = entry;
  return {
    type: entry.type, name: entry.name, width, depth, color: entry.color, rotation: 0,
    verticalHeight: entry.verticalHeight,
    ...(entry.category ? { category: entry.category } : {}),
    x: Math.round(point.x - width / 2), y: Math.round(point.y - depth / 2),
  };
}

function nearestOpening(floor, world, scale, tool) {
  const host = closestWall(world, floor, Math.min(500, 19 / scale));
  if (!host) return null;
  const length = wallLength(host.wall);
  const requested = tool === 'door' ? 900 : tool === 'passage' ? 1100 : 1200;
  const inset = Math.max(50, Math.ceil(host.wall.thickness/2));
  const width = Math.min(requested, Math.floor(length) - 2*inset);
  if (width < 200) return null;
  const opening = {
    wallId: host.wall.id, type: tool, width,
    offset: Math.round(clamp(host.offset, width / 2 + inset, length - width / 2 - inset)),
  };
  try {
    validateOpening(floor, opening);
    return { opening, wall: host.wall };
  } catch (error) {
    return { opening, wall: host.wall, error: error.message };
  }
}

function selectionWith(entities, additions) {
  const merged = new Map(entities.map((entry) => [keyFor(entry), entry]));
  for (const entry of additions) merged.set(keyFor(entry), entry);
  return [...merged.values()];
}

function DraftOverlay({ invalid, draft, tape, hover, tool, polygonPoints, scale, units, precision, placement }) {
  const pen = { stroke: invalid ? "#bd3022" : ACCENT, strokeWidth: 1.5 / scale, fill: 'none', pointerEvents: 'none' };
  const dash = [5 / scale, 4 / scale].join(' ');
  const measurement = draft?.mode === 'measure' ? draft : tape;

  return (
    <g pointerEvents="none" aria-hidden="true">
      {polygonPoints.length > 0 && (
        <>
          <polyline points={pointList(hover ? [...polygonPoints, hover.point] : polygonPoints)}
            {...pen} strokeDasharray={dash} />
          {polygonPoints.map((point, index) => (
            <circle key={index} cx={point.x} cy={point.y} r={3.5 / scale} fill="#ffffff"
              stroke={ACCENT} strokeWidth={1.5 / scale} />
          ))}
        </>
      )}
      {draft?.mode === 'wall' && (
        <line x1={draft.start.x} y1={draft.start.y} x2={draft.end.x} y2={draft.end.y}
          {...pen} strokeWidth={Math.max(3 / scale, 95)} opacity="0.55" />
      )}
      {draft?.mode === 'room' && (
        <polygon points={pointList(rectPoints(draft.start, draft.end))} {...pen}
          fill="#00746418" strokeDasharray={dash} />
      )}
      {draft?.mode === 'box' && (
        <polygon points={pointList(rectPoints(draft.start, draft.end))} {...pen}
          fill="#0074641c" strokeDasharray={dash} />
      )}
      {draft?.mode === 'dimension' && !samePoint(draft.start, draft.end) && (
        <DimensionGraphic dimension={dimensionsAt(draft.start, draft.end, { offset: -220 })}
          units={units} color={ACCENT} precision={precision} fontSize={12 / scale} />
      )}
      {draft?.mode === 'wall' && !samePoint(draft.start, draft.end) && (
        <DimensionGraphic dimension={dimensionsAt(draft.start, draft.end, { offset: -260 })}
          units={units} color={ACCENT} precision={precision} fontSize={12 / scale} />
      )}
      {measurement && !samePoint(measurement.start, measurement.end) && (
        <>
          <line x1={measurement.start.x} y1={measurement.start.y}
            x2={measurement.end.x} y2={measurement.end.y} {...pen} strokeDasharray={dash} />
          <DimensionGraphic dimension={dimensionsAt(measurement.start, measurement.end, { offset: -200 })}
            units={units} color={ACCENT} precision={precision} fontSize={12 / scale} />
        </>
      )}
      {hover?.openingPreview && (
        <g opacity={invalid ? 0.38 : 0.8}>
          <OpeningSymbol opening={hover.openingPreview.opening} wall={hover.openingPreview.wall} />
        </g>
      )}
      {tool === 'place' && placement && hover && (
        <g opacity={invalid ? 0.36 : 0.65}><FurnitureSymbol item={ghostItem(placement, hover.point)} /></g>
      )}
      {hover?.showSnap && (
        <circle cx={hover.point.x} cy={hover.point.y} r={4 / scale} fill="#ffffff"
          stroke={ACCENT} strokeWidth={1.5 / scale} />
      )}
    </g>
  );
}

export default function PlanCanvas({
  review, reviewControls, project, floor: currentFloor, referenceFloor = null, tool = 'select', placement = null,
  selection = [], onSelectionChange, onCommit, onToolChange, onStatus,
  furnished = true, grid = true, snap = true, gridStep = 100, cameraAction,
  showMinimap = false, showAreas = false, onToggleSnap, onToggleAreas,
}) {
  const floor = currentFloor ?? EMPTY_FLOOR;
  const units = project?.units ?? 'metric';
  const precision = project?.dimensionPrecision ?? project?.settings?.dimensionPrecision;
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const patternId = 'plan-grid-' + useId().replaceAll(':', '');
  const majorPatternId = patternId + '-major';
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [camera, setCamera] = useState({ x: 20, y: 20, scale: BASE_SCALE });
  const cameraRef = useRef(camera);
  const [hover, setHover] = useState(null);
  const [cursorWorld, setCursorWorld] = useState(null);
  const [draft, setDraft] = useState(null);
  const [tape, setTape] = useState(null);
  const [polygonPoints, setPolygonPoints] = useState([]);
  const [panning, setPanning] = useState(false);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const anchor = useRef(null);
  const wallOrigin = useRef(null);
  const polygon = useRef([]);
  const spaceDown = useRef(false);
  const previousSize = useRef(null);
  const previousFloor = useRef(null);
  const previousAction = useRef(null);


  const bounds = useMemo(() => drawingBounds(floor, { units, precision }), [floor, units, precision]);
  const fitBounds = useMemo(() => {
    if (!referenceFloor) return bounds;
    const other = drawingBounds(referenceFloor, { units });
    const minX = Math.min(bounds.minX, other.minX);
    const minY = Math.min(bounds.minY, other.minY);
    const maxX = Math.max(bounds.maxX, other.maxX);
    const maxY = Math.max(bounds.maxY, other.maxY);
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  }, [bounds, referenceFloor, units]);

  function applyCamera(next) {
    cameraRef.current = next;
    setCamera(next);
  }

  function fit() {
    applyCamera(fitCamera(fitBounds, size));
  }

  function focusPoint(point, scale = cameraRef.current.scale) {
    applyCamera({
      x: (size.width + RULER_SIZE) / 2 - point.x * scale,
      y: (size.height + RULER_SIZE) / 2 - point.y * scale,
      scale,
    });
  }

  function stepZoom(direction) {
    const center = { x: (size.width + RULER_SIZE) / 2, y: (size.height + RULER_SIZE) / 2 };
    const previous = cameraRef.current;
    applyCamera(zoomAt(previous, center, previous.scale * (direction > 0 ? 1.2 : 1 / 1.2)));
  }

  function clearDraft(clearTape = true) {
    anchor.current = null;
    wallOrigin.current = null;
    polygon.current = [];
    setPolygonPoints([]);
    setDraft(null);
    setHover(null);
    if (clearTape) setTape(null);
  }

  function select(next) {
    onSelectionChange?.(next);
  }

  function status(message, kind = 'info') {
    onStatus?.(message, kind === 'error' ? 'canvas-error' : kind);
  }

  function commit(transform, label) {
    try {
      const next = transform(floor);
      if (next !== floor) {
        onCommit?.(next, label);
        status('', 'canvas-clear');
      }
      return next;
    } catch (error) {
      status(error instanceof Error ? error.message : String(error), 'error');
      return null;
    }
  }

  function cancelGesture() {
    pointers.current.clear();
    gesture.current = null;
    setPanning(false);
    setDraft(null);
  }

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;
    function measure() {
      const rect = element.getBoundingClientRect();
      const next = { width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) };
      setSize((previous) => previous.width === next.width && previous.height === next.height ? previous : next);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (size.width < 10 || size.height < 10) return;
    const previous = previousSize.current;
    const switchedFloor = previousFloor.current !== floor.id;
    previousSize.current = size;
    previousFloor.current = floor.id;
    if (!previous || switchedFloor) {
      applyCamera(fitCamera(fitBounds, size));
    } else if (previous.width !== size.width || previous.height !== size.height) {
      const current = cameraRef.current;
      // Stay fitted through resizes, preserving a manually panned or zoomed view.
      const fitted = fitCamera(fitBounds, previous);
      if (current.scale === fitted.scale && Math.abs(current.x - fitted.x) < 1 && Math.abs(current.y - fitted.y) < 1) {
        fit();
        return;
      }
      applyCamera({
        ...current,
        x: current.x + (size.width - previous.width) / 2,
        y: current.y + (size.height - previous.height) / 2,
      });
    }
  }, [size, floor.id, fitBounds]);



  useEffect(() => {
    if (!cameraAction || cameraAction.id === previousAction.current) return;
    previousAction.current = cameraAction.id;
    if (cameraAction.type === 'fit') fit();
    if (cameraAction.type === 'zoom-in') stepZoom(1);
    if (cameraAction.type === 'zoom-out') stepZoom(-1);
    if (cameraAction.type === 'reset') focusPoint({
      x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2,
    }, BASE_SCALE);
    if (cameraAction.type === 'focus' && cameraAction.point) focusPoint(cameraAction.point);
  }, [cameraAction]);

  useEffect(() => {
    clearDraft();
    cancelGesture();
  }, [tool, floor.id]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    function wheel(event) {
      const position = localPoint(event, svg);
      const before = cameraRef.current;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      applyCamera(zoomAt(before, position, before.scale * Math.exp(-delta * 0.0015)));
      event.preventDefault();
    }
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => svg.removeEventListener('wheel', wheel);
  }, []);

  function pointFrom(world, event = {}, from = null) {
    let point = toolPoint(world, floor, cameraRef.current, {
      snap, gridStep, bypassSnap: event.altKey,
      origin: from, constrainAngle: event.shiftKey && (tool === 'wall' || tool === 'measure' || tool === 'dimension'),
    });
    let reference;
    if (tool === 'dimension' && snap && !event.altKey && !event.shiftKey) {
      const matched = closestDimensionReference(floor, world, Math.min(250, 12 / cameraRef.current.scale));
      if (matched) {
        point = matched.point;
        reference = matched.reference;
      }
    }
    return { point, reference };
  }

  function showHover(world, event) {
    const from = gesture.current?.start ?? anchor.current?.point;
    const { point, reference } = pointFrom(world, event, from);
    const openingPreview = OPENING_TOOLS.has(tool) ? nearestOpening(floor, world, cameraRef.current.scale, tool) : null;
    setHover({ point, reference, openingPreview, showSnap: snap && !event.altKey && LINE_TOOLS.has(tool) });
    if (anchor.current && LINE_TOOLS.has(tool)) setDraft({ mode: tool, start: anchor.current.point, end: point });
    return { point, reference };
  }

  function targetAt(event, point) {
    const element = event.target.closest?.('[data-plan-kind][data-plan-id]');
    if (element) return {
      kind: element.dataset.planKind, id: element.dataset.planId,
      handle: element.dataset.planHandle, part: element.dataset.planPart,
      labelPoint: element.dataset.planPart === 'label'
        ? { x: Number(element.getAttribute('x')), y: Number(element.getAttribute('y')) } : undefined,
    };

    const host = closestWall(point, floor, Math.min(240, 8 / cameraRef.current.scale));
    if (!host) return null;
    const opening = floor.openings.find((entry) => entry.wallId === host.wall.id
      && Math.abs(host.offset - entry.offset) <= entry.width / 2);
    if (opening) return { kind: 'opening', id: opening.id };
    return { kind: 'wall', id: host.wall.id };
  }

  function startSelect(event, screen, world) {
    const target = targetAt(event, world);
    if (!target) return { mode: 'box', screen, start: world, additive: event.shiftKey || event.metaKey || event.ctrlKey };
    const entry = { kind: target.kind, id: target.id };
    const item = target.kind === 'item' ? floor.items.find((candidate) => candidate.id === target.id) : null;
    const group = item?.groupId
      ? floor.items.filter((candidate) => candidate.groupId === item.groupId && !candidate.hidden)
        .map((member) => ({ kind: 'item', id: member.id }))
      : [entry];
    const keys = new Set(selection.map(keyFor));
    const groupAlreadySelected = group.every((member) => keys.has(keyFor(member)));
    let next;

    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      if (groupAlreadySelected) {
        const exclude = new Set(group.map(keyFor));
        next = selection.filter((member) => !exclude.has(keyFor(member)));
      } else {
        next = selectionWith(selection, group);
      }
    } else {
      next = groupAlreadySelected ? selection : group;
    }
    select(next);
    if (!next.some((member) => keyFor(member) === keyFor(entry))) return { mode: 'idle', screen };

    if (item && !item.locked) {
      if (target.handle === 'rotate') return { mode: 'rotate', screen, start: world, item };
      if (target.handle) return { mode: 'resize', screen, start: world, item, handle: target.handle };
      const ids = new Set(next.filter((member) => member.kind === 'item').map((member) => member.id));
      const items = floor.items.filter((candidate) => ids.has(candidate.id) && !candidate.locked && !candidate.hidden);
      return { mode: 'move', screen, start: world, item, items, ids };
    }
    if (target.kind === 'wall' && target.handle) {
      const wall = floor.walls.find((candidate) => candidate.id === target.id);
      if (wall) return { mode: 'wall-end', screen, start: world, wall, handle: target.handle };
    }
    if (target.kind === 'opening') {
      const opening = floor.openings.find((candidate) => candidate.id === target.id);
      const wall = floor.walls.find((candidate) => candidate.id === opening?.wallId);
      if (opening && wall) return { mode: 'slide-opening', screen, start: world, opening, wall };
    }
    if (target.kind === 'room' && target.part === 'label') {
      return { mode: 'move-room-label', screen, start: world, roomId: target.id, labelPoint: target.labelPoint };
    }
    if (target.kind === 'room') return { mode: 'move-room', screen, start: world, roomId: target.id };
    if (target.kind === 'text') {
      const text = floor.texts.find((entry) => entry.id === target.id);
      if (text) return { mode: 'move-text', screen, start: world, text };
    }
    if (target.kind === 'wall' && !target.handle) {
      const selectedWalls = next.filter((member) => member.kind === 'wall').map((member) => member.id);
      return { mode: 'move-walls', screen, start: world, wallIds: selectedWalls.includes(target.id) ? selectedWalls : [target.id] };
    }
    return { mode: 'idle', screen };
  }

  function pointerDown(event) {
    if (event.button !== 0 && event.button !== 1) return;
    const screen = localPoint(event, event.currentTarget);
    if (screen.x < RULER_SIZE || screen.y < RULER_SIZE) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    containerRef.current?.focus({ preventScroll: true });
    pointers.current.set(event.pointerId, screen);

    if (pointers.current.size > 1) {
      const [first, second] = [...pointers.current.values()];
      gesture.current = {
        mode: 'pinch', camera: cameraRef.current, midpoint: midpoint(first, second),
        distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
      };
      setPanning(true);
      setDraft(null);
      return;
    }

    let active;
    const world = unproject(screen, cameraRef.current);
    if (event.button === 1 || spaceDown.current || tool === 'pan') {
      active = { mode: 'pan', screen, camera: cameraRef.current };
      setPanning(true);
    } else if (tool === 'select') {
      active = startSelect(event, screen, world);
    } else if (LINE_TOOLS.has(tool)) {
      const at = pointFrom(world, event, anchor.current?.point);
      active = {
        mode: 'draw', tool, screen, start: anchor.current?.point ?? at.point,
        startRef: anchor.current?.reference ?? at.reference, hadAnchor: Boolean(anchor.current),
      };
    } else {
      active = { mode: 'place', screen };
    }
    gesture.current = { ...active, pointerId: event.pointerId };
  }

  function calculateTransform(active, world, event) {
    if (active.mode === 'move-room' || active.mode === 'move-walls'
      || active.mode === 'move-room-label' || active.mode === 'move-text') {
      const rawDx = world.x - active.start.x;
      const rawDy = world.y - active.start.y;
      const step = snap && !event.altKey ? Math.max(1, gridStep) : 1;
      return {
        mode: active.mode,
        roomId: active.roomId,
        wallIds: active.wallIds,
        dx: Math.round(rawDx / step) * step,
        dy: Math.round(rawDy / step) * step,
        labelPoint: active.labelPoint,
        textId: active.text?.id,
        textX: active.text ? active.text.x + Math.round(rawDx / step) * step : undefined,
        textY: active.text ? active.text.y + Math.round(rawDy / step) * step : undefined,
      };
    }
    if (active.mode === 'move') {
      const rawDx = world.x - active.start.x;
      const rawDy = world.y - active.start.y;
      const moving = active.item;
      const { point } = pointFrom({ x: moving.x + rawDx, y: moving.y + rawDy }, event);
      let dx = point.x - moving.x;
      let dy = point.y - moving.y;
      let guides;
      if (snap && !event.altKey) {
        ({ dx, dy, guides } = alignmentAdjustment(floor.items, moving, active.ids, dx, dy,
          Math.min(175, 7 / cameraRef.current.scale)));
      }
      return {
        mode: active.mode, guides,
        itemPatches: active.items.map((item) => ({
          id: item.id, x: Math.round(item.x + dx), y: Math.round(item.y + dy),
        })),
      };
    }
    if (active.mode === 'resize') {
      let patch = resizeItem(active.item, active.handle, active.start, world, event.shiftKey);
      if (snap && !event.altKey && gridStep > 1) {
        const snapSize = { width: Math.max(50, Math.round(patch.width / gridStep) * gridStep),
          depth: Math.max(50, Math.round(patch.depth / gridStep) * gridStep) };
        if (!event.shiftKey) {
          const width = /e|w/.test(active.handle) ? snapSize.width : patch.width;
          const depth = /n|s/.test(active.handle) ? snapSize.depth : patch.depth;
          const dx = width - patch.width;
          const dy = depth - patch.depth;
          const angle = active.item.rotation * Math.PI / 180;
          const along = active.handle.includes('w') ? -dx / 2 : active.handle.includes('e') ? dx / 2 : 0;
          const across = active.handle.includes('n') ? -dy / 2 : active.handle.includes('s') ? dy / 2 : 0;
          patch = {
            x: Math.round(patch.x + along * Math.cos(angle) - across * Math.sin(angle) - dx / 2),
            y: Math.round(patch.y + along * Math.sin(angle) + across * Math.cos(angle) - dy / 2),
            width,
            depth,
          };
        }
      }
      return { mode: active.mode, itemPatches: [{ id: active.item.id, ...patch }] };
    }
    if (active.mode === 'rotate') {
      return { mode: active.mode, itemPatches: [{
        id: active.item.id, ...rotateItem(active.item, active.start, world, event.shiftKey || (snap && !event.altKey)),
      }] };
    }
    if (active.mode === 'wall-end') {
      const { point } = pointFrom(world, event);
      const patch = active.handle === 'wall-start' ? { x1: point.x, y1: point.y } : { x2: point.x, y2: point.y };
      return { mode: active.mode, wallPatch: { id: active.wall.id, ...patch } };
    }
    if (active.mode === 'slide-opening') {
      const projected = closestWall(world, { ...floor, walls: [active.wall] });
      if (!projected) return null;
      const half = active.opening.width / 2;
      let along = projected.offset;
      if (snap && !event.altKey) along = Math.round(along / gridStep) * gridStep;
      const offset = Math.round(clamp(along, half, wallLength(active.wall) - half));
      return { mode: active.mode, openingPatch: { id: active.opening.id, offset } };
    }
    return null;
  }

  function pointerMove(event) {
    const screen = localPoint(event, event.currentTarget);
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, screen);
    const active = gesture.current;
    if (active?.mode === 'pinch' && pointers.current.size > 1) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      applyCamera(zoomAt(active.camera, active.midpoint, active.camera.scale * distance / active.distance, midpoint(a, b)));
      return;
    }
    if (active?.mode === 'pan') {
      applyCamera({
        ...active.camera,
        x: active.camera.x + screen.x - active.screen.x,
        y: active.camera.y + screen.y - active.screen.y,
      });
      return;
    }
    if (screen.x < RULER_SIZE || screen.y < RULER_SIZE) {
      setCursorWorld(null);
      return;
    }
    const world = unproject(screen, cameraRef.current);
    setCursorWorld(world);

    if (!active) {
      if (tool !== 'select' && tool !== 'pan') showHover(world, event);
      return;
    }
    if (active.pointerId !== event.pointerId) return;
    if (active.mode === 'draw') {
      const { point } = showHover(world, event);
      if (!event.shiftKey || tool !== 'room') setDraft({ mode: active.tool, start: active.start, end: point });
      return;
    }
    if (active.mode === 'place') {
      showHover(world, event);
      return;
    }
    if (samePoint(screen, active.screen, CLICK_DISTANCE)) return;
    if (active.mode === 'box') {
      setDraft({ mode: 'box', start: active.start, end: world });
      return;
    }
    const transformed = calculateTransform(active, world, event);
    if (transformed) setDraft(transformed);
  }

  function placeItem(entry, point) {
    if (!entry || !Number.isFinite(entry.width) || !Number.isFinite(entry.depth)
      || typeof entry.type !== 'string' || typeof entry.name !== 'string') return;
    const next = commit((previous) => addItem(previous, ghostItem(entry, point)), 'Place ' + entry.name);
    if (next) {
      const item = next.items.at(-1);
      select([{ kind: 'item', id: item.id }]);
      onToolChange?.('select');
    }
  }

  function finishPolygon() {
    if (polygon.current.length < 3) {
      status('Add at least three corners to close a room.');
      return;
    }
    const next = commit((previous) => addRoom(previous, {
      name: 'Room ' + (previous.rooms.length + 1), points: polygon.current,
    }), 'Draw polygon room');
    if (next) {
      select([{ kind: 'room', id: next.rooms.at(-1).id }]);
      clearDraft();
    }
  }

  function addCorner(point) {
    const points = polygon.current;
    if (points.length >= 3 && samePoint(points[0], point, 70)) {
      finishPolygon();
    } else if (!points.length || !samePoint(points.at(-1), point)) {
      anchor.current = null;
      polygon.current = [...points, point];
      setPolygonPoints(polygon.current);
      setDraft(null);
    }
  }

  function finishDrawing(active, world, event, moved) {
    const { point, reference } = pointFrom(world, event, active.start);
    if (active.tool === 'room' && (event.shiftKey || polygon.current.length)) {
      addCorner(point);
      return;
    }
    if (!active.hadAnchor && !moved) {
      anchor.current = { point, reference };
      if (active.tool === 'wall') wallOrigin.current = point;
      setDraft({ mode: active.tool, start: point, end: point });
      if (active.tool === 'measure') setTape(null);
      return;
    }
    const start = active.start;
    if (samePoint(start, point, active.tool === 'measure' || active.tool === 'dimension' ? 1 : MIN_DRAW)) {
      if (!active.hadAnchor) clearDraft();
      else status('Choose a second point farther from the first.');
      return;
    }

    if (active.tool === 'wall') {
      const next = commit((previous) => addWall(previous, dimensionsAt(start, point)), 'Draw wall');
      if (next) {
        const closes = closestWall(point, floor, 1) || (wallOrigin.current && samePoint(point, wallOrigin.current, 1));
        if (closes) clearDraft();
        else {
          wallOrigin.current ??= start;
          anchor.current = { point };
          setDraft(null);
        }
      } else clearDraft();
      return;
    }
    if (active.tool === 'room') {
      if (Math.abs(start.x - point.x) < MIN_DRAW || Math.abs(start.y - point.y) < MIN_DRAW) {
        status('Draw a room with a measurable width and depth.', 'error');
        return;
      }
      const next = commit((previous) => addRoom(previous, {
        name: 'Room ' + (previous.rooms.length + 1), points: rectPoints(start, point),
      }), 'Draw room');
      if (next) {
        select([{ kind: 'room', id: next.rooms.at(-1).id }]);
        clearDraft();
      }
      return;
    }
    if (active.tool === 'measure') {
      setTape({ start, end: point });
      status('Measured ' + formatMeasurement(start, point, units, precision));
      clearDraft(false);
      return;
    }
    if (active.tool === 'dimension') {
      const next = commit((previous) => addDimension(previous, dimensionsAt(start, point, {
        offset: -260, startRef: active.startRef, endRef: reference,
      })), 'Add dimension');
      if (next) {
        select([{ kind: 'dimension', id: next.dimensions.at(-1).id }]);
        clearDraft();
      }
    }
  }

  function finishPlacement(world, event) {
    if (tool === 'text') {
      const point = pointFrom(world, event).point;
      const next = commit((previous) => addText(previous, { text: 'Text', x: point.x, y: point.y, fontSize: 200, color: '#334155' }), 'Add text');
      if (next) {
        select([{ kind: 'text', id: next.texts.at(-1).id }]);
        onToolChange?.('select');
      }
      return;
    }
    if (tool === 'place' && placement) {
      placeItem(placement, pointFrom(world, event).point);
      return;
    }
    if (OPENING_TOOLS.has(tool)) {
      const at = nearestOpening(floor, world, cameraRef.current.scale, tool);
      if (!at) {
        status('Choose a wall with room for this opening.', 'error');
        return;
      }
      if (at.error) {
        status(at.error, 'error');
        return;
      }
      const next = commit((previous) => addOpening(previous, at.opening), 'Add ' + tool);
      if (next) select([{ kind: 'opening', id: next.openings.at(-1).id }]);
    }
  }

  function finishTransform(transformed) {
    if (!transformed) return;
    if (transformed.mode === 'move-room') {
      if (transformed.dx || transformed.dy) commit((previous) => translateRoom(previous, transformed.roomId, transformed.dx, transformed.dy), 'Move room and walls');
    } else if (transformed.mode === 'move-walls') {
      if (transformed.dx || transformed.dy) commit((previous) => translateWalls(previous, transformed.wallIds, transformed.dx, transformed.dy), 'Move walls');
    } else if (transformed.mode === 'move-room-label') {
      if (transformed.dx || transformed.dy) commit((previous) => updateEntity(previous, 'room', transformed.roomId, {
        labelX: transformed.labelPoint.x + transformed.dx, labelY: transformed.labelPoint.y + transformed.dy,
      }), 'Move room label');
    } else if (transformed.mode === 'move-text') {
      if (transformed.dx || transformed.dy) commit((previous) => updateEntity(previous, 'text', transformed.textId, {
        x: transformed.textX, y: transformed.textY,
      }), 'Move text');
    } else if (transformed.itemPatches) {
      const label = { move: 'Move furniture', resize: 'Resize furniture', rotate: 'Rotate furniture' }[transformed.mode];
      const changed = transformed.itemPatches.some(({ id, ...patch }) => {
        const previous = floor.items.find((item) => item.id === id);
        return previous && Object.entries(patch).some(([key, value]) => previous[key] !== value);
      });
      if (!changed) return;
      commit((previous) => transformed.itemPatches.reduce(
        (next, { id, ...patch }) => updateEntity(next, 'item', id, patch), previous,
      ), label);
    } else if (transformed.wallPatch) {
      const { id, ...patch } = transformed.wallPatch;
      commit((previous) => updateEntity(previous, 'wall', id, patch), 'Move junction');
    } else if (transformed.openingPatch) {
      const { id, offset } = transformed.openingPatch;
      if (floor.openings.some((opening) => opening.id === id && opening.offset !== offset)) {
        commit((previous) => updateEntity(previous, 'opening', id, { offset }), 'Move opening');
      }
    }
  }

  function pointerUp(event) {
    const active = gesture.current;
    pointers.current.delete(event.pointerId);
    if (!active) return;
    if (active.mode === 'pinch') {
      const [remaining] = pointers.current.entries();
      gesture.current = remaining
        ? { mode: 'pan', pointerId: remaining[0], camera: cameraRef.current, screen: remaining[1] }
        : null;
      if (!remaining) setPanning(false);
      return;
    }
    if (active.pointerId !== event.pointerId) return;
    gesture.current = null;
    setPanning(false);
    setDraft(null);

    const screen = localPoint(event, event.currentTarget);
    const world = unproject(screen, cameraRef.current);
    const moved = !samePoint(screen, active.screen, CLICK_DISTANCE);
    if (active.mode === 'draw') {
      finishDrawing(active, world, event, moved);
    } else if (active.mode === 'place') {
      finishPlacement(world, event);
    } else if (active.mode === 'box') {
      const next = moved ? boxSelection(floor, active.start, world) : [];
      select(active.additive ? selectionWith(selection, next) : next);
    } else if (moved) {
      finishTransform(calculateTransform(active, world, event));
    }
  }

  function pointerCancel(event) {
    if (pointers.current.has(event.pointerId)) cancelGesture();
  }

  function keyDown(event) {
    if (event.target !== event.currentTarget) return;
    if (event.code === 'Space') {
      spaceDown.current = true;
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape' && (anchor.current || polygon.current.length || gesture.current || tape)) {
      cancelGesture();
      clearDraft();
      event.stopPropagation();
      return;
    }
    if (tool === 'select' || tool === 'pan' || event.ctrlKey || event.metaKey) return;
    const center = unproject({ x: (size.width + RULER_SIZE) / 2, y: (size.height + RULER_SIZE) / 2 }, cameraRef.current);
    const at = hover?.point ?? center;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (tool === 'room' && polygon.current.length >= 3) finishPolygon();
      else if (LINE_TOOLS.has(tool)) {
        const next = pointFrom(at, event);
        finishDrawing({
          tool, start: anchor.current?.point ?? next.point,
          startRef: anchor.current?.reference ?? next.reference, hadAnchor: Boolean(anchor.current),
        }, at, event, false);
      } else finishPlacement(at, event);
      return;
    }
    const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const direction = directions[event.key];
    if (direction) {
      const step = (snap ? gridStep : 50) * (event.shiftKey ? 5 : 1);
      showHover({ x: at.x + direction[0] * step, y: at.y + direction[1] * step }, event);
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function dropItem(event) {
    event.preventDefault();

    const raw = event.dataTransfer.getData('application/x-planora-item');
    if (!raw) return;
    try {
      const entry = JSON.parse(raw);
      const view = event.currentTarget;
      const world = unproject(localPoint(event, view), cameraRef.current);
      placeItem(entry, pointFrom(world, event).point);
    } catch {
      status('The library item could not be placed.', 'error');
    }
  }

  const renderedFloor = useMemo(() => {
    if (draft?.mode === 'move-room-label') {
      try { return updateEntity(floor, 'room', draft.roomId, { labelX: draft.labelPoint.x + draft.dx, labelY: draft.labelPoint.y + draft.dy }); }
      catch { return floor; }
    }
    if (draft?.mode === 'move-text') {
      return { ...floor, texts: floor.texts.map((entry) => entry.id === draft.textId
        ? { ...entry, x: draft.textX, y: draft.textY } : entry) };
    }
    if (draft?.mode === 'move-room') {
      try { return previewRoomTranslation(floor, draft.roomId, draft.dx, draft.dy); }
      catch { return floor; }
    }
    if (draft?.mode === 'move-walls') {
      try { return previewWallsTranslation(floor, draft.wallIds, draft.dx, draft.dy); }
      catch { return floor; }
    }
    if (draft?.itemPatches) {
      const patches = new Map(draft.itemPatches.map((patch) => [patch.id, patch]));
      return { ...floor, items: floor.items.map((item) => patches.has(item.id) ? { ...item, ...patches.get(item.id) } : item) };
    }
    if (draft?.wallPatch) {
      const { id, ...patch } = draft.wallPatch;
      try {
        return updateEntity(floor, 'wall', id, patch);
      } catch {
        return { ...floor, walls: floor.walls.map((wall) => wall.id === id ? { ...wall, ...patch } : wall) };
      }
    }
    if (draft?.openingPatch) {
      const patch = draft.openingPatch;
      return { ...floor, openings: floor.openings.map((opening) => opening.id === patch.id ? { ...opening, ...patch } : opening) };
    }
    return floor;
  }, [draft, floor]);

  const placementProblem = useMemo(() => {
    try {
      let candidate = renderedFloor;
      if (draft?.mode === 'wall' && !samePoint(draft.start, draft.end, MIN_DRAW)) {
        candidate = addWall(floor, dimensionsAt(draft.start, draft.end));
      } else if (draft?.mode === 'room' && Math.abs(draft.start.x-draft.end.x)>=MIN_DRAW &&
          Math.abs(draft.start.y-draft.end.y)>=MIN_DRAW) {
        candidate = addRoom(floor, { points: rectPoints(draft.start, draft.end) });
      } else if (tool === 'place' && placement && hover) {
        candidate = addItem(floor, ghostItem(placement, hover.point));
      } else if (OPENING_TOOLS.has(tool) && hover?.openingPreview) {
        if (hover.openingPreview.error) return hover.openingPreview.error;
        candidate = addOpening(floor, hover.openingPreview.opening);
      }
      if (candidate !== floor) checkPlacement(floor, candidate);
      return '';
    } catch (error) {
      return error.message;
    }
  }, [draft, renderedFloor, floor, tool, placement, hover]);

  const baseGrid = Math.max(1, gridStep) * camera.scale;
  const gridPixels = baseGrid < 10 ? baseGrid * Math.ceil(10 / baseGrid) : baseGrid;
  const majorPixels = gridPixels * 5;
  const transform = 'translate(' + camera.x + ' ' + camera.y + ') scale(' + camera.scale + ')';
  const activeMeasurement = (draft?.mode === 'measure' || draft?.mode === 'dimension') ? draft : tape;
  const measurementText = activeMeasurement && !samePoint(activeMeasurement.start, activeMeasurement.end)
    ? formatMeasurement(activeMeasurement.start, activeMeasurement.end, units, precision) : null;
  const roomSize = draft?.mode === 'room' && !samePoint(draft.start, draft.end)
    ? formatLength(Math.abs(draft.end.x - draft.start.x), units, precision) + ' × '
      + formatLength(Math.abs(draft.end.y - draft.start.y), units, precision) : null;
  const startView = unproject({ x: RULER_SIZE, y: RULER_SIZE }, camera);
  const endView = unproject({ x: size.width, y: size.height }, camera);
  const viewport = { minX: startView.x, minY: startView.y, width: endView.x - startView.x, height: endView.y - startView.y };
  const hint = tool === 'place' && placement ? 'Tap to place ' + placement.name + ' · Esc to cancel' : (HINTS[tool] ?? HINTS.select);

  return (
    <section className="plan-canvas" aria-label="Floor plan editor">
      <div ref={containerRef} className="plan-viewport" data-tool={tool}
        data-panning={panning || undefined} tabIndex={0} aria-label={floor.name + ' drawing canvas'}
        aria-description={hint} onKeyDown={keyDown}
        onKeyUp={(event) => { if (event.code === 'Space') spaceDown.current = false; }}
        onBlur={() => { spaceDown.current = false; }}>
        <svg ref={svgRef} className="plan-svg" viewBox={[0, 0, size.width, size.height].join(' ')}
          aria-label={floor.name} role="img" onPointerDown={pointerDown} onPointerMove={pointerMove}
          onPointerUp={pointerUp} onPointerCancel={pointerCancel} onLostPointerCapture={pointerCancel}
          onPointerLeave={() => {
            setCursorWorld(null);
            if (!gesture.current && !anchor.current) setHover(null);
          }}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('application/x-planora-item')) event.preventDefault();
          }}
          onDrop={dropItem}>
          <defs>
            <pattern id={patternId} width={gridPixels} height={gridPixels} patternUnits="userSpaceOnUse"
              patternTransform={'translate(' + (camera.x % gridPixels) + ' ' + (camera.y % gridPixels) + ')'}>
              <path d={'M 0 ' + gridPixels + ' V 0 H ' + gridPixels} fill="none" stroke="#ebe9df" strokeWidth="0.75" />
            </pattern>
            <pattern id={majorPatternId} width={majorPixels} height={majorPixels} patternUnits="userSpaceOnUse"
              patternTransform={'translate(' + (camera.x % majorPixels) + ' ' + (camera.y % majorPixels) + ')'}>
              <rect width={majorPixels} height={majorPixels} fill={'url(#' + patternId + ')'} />
              <path d={'M 0 ' + majorPixels + ' V 0 H ' + majorPixels} fill="none" stroke="#d5d3c8" strokeWidth="1" />
            </pattern>
          </defs>
          {grid && <rect width={size.width} height={size.height} fill={'url(#' + majorPatternId + ')'} pointerEvents="none" />}
          <g transform={transform}>
            {referenceFloor && (
              <g className="plan-reference-floor" aria-hidden="true" pointerEvents="none">
                <DrawingScene furnished={false} floor={referenceFloor} units={units} showLabels={false} showDimensions={false} />
              </g>
            )}
            <g>
              <DrawingScene furnished={furnished} floor={renderedFloor} units={units} precision={precision} showAreas={showAreas}
                translucentRooms={grid} interactive />
            </g>

              <>
                {draft?.guides?.x !== undefined && (
                  <line x1={draft.guides.x} y1={startView.y} x2={draft.guides.x} y2={endView.y}
                    stroke={ACCENT} strokeWidth={1 / camera.scale} strokeDasharray={String(5 / camera.scale)} pointerEvents="none" />
                )}
                {draft?.guides?.y !== undefined && (
                  <line x1={startView.x} y1={draft.guides.y} x2={endView.x} y2={draft.guides.y}
                    stroke={ACCENT} strokeWidth={1 / camera.scale} strokeDasharray={String(5 / camera.scale)} pointerEvents="none" />
                )}
                {review?.local.length > 0 && tool === 'select' && !draft &&
                  <IssueMarks floor={floor} local={review.local} current={review.current} repair={review.repair} scale={camera.scale}/>}
                {tool === 'select' && (
                  <PlanSelection floor={renderedFloor} selection={selection} scale={camera.scale} units={units} precision={precision} />
                )}
                <DraftOverlay invalid={!!placementProblem} draft={draft} tape={tape} hover={hover} tool={tool} polygonPoints={polygonPoints}
                  scale={camera.scale} units={units} precision={precision} placement={placement} />
              </>
          </g>
          <PlanRulers size={size} camera={camera} units={units} />
        </svg>
        {showMinimap && (
          <PlanMinimap floor={floor} bounds={bounds} viewport={viewport} onNavigate={(at) => at ? focusPoint(at) : fit()} />
        )}
        {!draft && reviewControls}
        {placementProblem ? <div className="plan-placement-error">{placementProblem}</div>
          : tool !== 'select' && <div key={hint} className="plan-tool-hint" aria-hidden="true">{hint}</div>}
      </div>
      <footer className="plan-canvas-footer">
        <div className="plan-canvas-status">
          <span className="plan-floor-status" title={floor.name}>{floor.name}</span>
          <button type="button"
              className={'plan-status-pill ' + (snap ? 'plan-snap-active' : 'plan-snap-off')}
              onClick={onToggleSnap}
              disabled={!onToggleSnap}
              title="Toggle grid & point snapping">
              Snap {snap ? 'on' : 'off'}
            </button>
          {onToggleAreas && (
            <button type="button"
              className={'plan-status-pill plan-areas-pill ' + (showAreas ? 'plan-snap-active' : 'plan-snap-off')}
              onClick={onToggleAreas}
              title="Show or hide room areas on the plan">
              Areas {showAreas ? 'on' : 'off'}
            </button>
          )}
          {cursorWorld && (
            <span className="plan-coords" aria-hidden="true">
              X {formatLength(cursorWorld.x, units, precision)} · Y {formatLength(cursorWorld.y, units, precision)}
            </span>
          )}
          {(measurementText || roomSize) && <output className="plan-canvas-readout" aria-live="polite" aria-atomic="true">{measurementText || roomSize}</output>}
        </div>
        <div className="plan-zoom-controls" aria-label="Canvas view controls">
          <button type="button" onClick={() => stepZoom(-1)} title="Zoom out" aria-label="Zoom out"><Minus size={15} /></button>
          <span title="Canvas zoom">{Math.round(camera.scale / BASE_SCALE * 100)}%</span>
          <button type="button" onClick={() => stepZoom(1)} title="Zoom in" aria-label="Zoom in"><Plus size={15} /></button>
          <button className="plan-fit-control" type="button" onClick={fit} title="Fit plan (F)" aria-label="Fit plan">
            <Maximize2 size={14} /><span>Fit</span>
          </button>
        </div>
      </footer>
    </section>
  );
}
