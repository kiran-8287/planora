import { FinishPicker, finish } from './Finishes.jsx';
import FloorOverview from './FloorOverview.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Box, Copy, DoorOpen, Eye, EyeOff, Files, FolderOpen, Group, Heart, Layers, Lock, Plus, Search, Square, Trash2, Type, Unlock, X } from 'lucide-react';
import { addDimension, addItem, addOpening, addRoom, addText, addWall, formatArea, formatLength, parseLength, roomArea, roomAtPoint, wallLength } from './planner/model.ts';
import { catalog, categories } from './planner/catalog.js';
import { currencies, currencyScale, formatMoney, tools } from './planner/controls.js';
import { EXPORT_VIEWS, previewExport } from './planner/export.js';
import { DrawingScene, FurnitureSymbol, drawingBounds } from './DrawingScene.jsx';
import { rectangleInterior } from './planner/templates.ts';

export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  const titleId = React.useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={ref} className={wide ? 'planner-modal wide' : 'planner-modal'} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}>
    <div className="modal-heading">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
    </div>
    <div className="modal-content">{children}</div>
  </dialog>;
}

export function Field({ label, value, onCommit, inputMode, suffix, disabled, min, max, type = 'text' }) {
  const [draft, setDraft] = useState(String(value ?? ''));
  const skip = useRef(false);
  const [error, setError] = useState('');
  const errorId = React.useId();
  useEffect(() => { setDraft(String(value ?? '')); setError(''); }, [value]);
  function finish() {
    if (skip.current) { skip.current = false; return; }
    if (draft === String(value ?? '')) return;
    try {
      onCommit(draft);
      setError('');
    } catch (problem) {
      setError(problem.message);
    }
  }
  return <label className="field">
    <span>{label}</span>
    <span className="field-control">
      <input value={draft} disabled={disabled} type={type} inputMode={inputMode} min={min} max={max}
        aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
        onChange={event => setDraft(event.target.value)} onBlur={finish}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
          if (event.key === 'Escape') {
            skip.current = true;
            setDraft(String(value ?? ''));
            setError('');
            event.currentTarget.blur();
          }
        }} />
      {suffix && <span className="field-suffix">{suffix}</span>}
    </span>
    {error && <small className="field-error" id={errorId}>{error}</small>}
  </label>;
}

function InlineError({ error }) {
  return error ? <p className="inline-error" role="alert">{error}</p> : null;
}

function LibrarySymbol({ entry }) {
  const padding = Math.max(entry.width, entry.depth) * 0.14;
  return <svg viewBox={[-padding, -padding, entry.width + 2 * padding, entry.depth + 2 * padding].join(' ')} aria-hidden="true">
    <FurnitureSymbol item={{ ...entry, x: 0, y: 0, rotation: 0 }} />
  </svg>;
}

export function Library({ project, placement, onPlace, favorites, onFavorite }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const library = useRef(null);
  // When filtering deep in the catalogue, start with the first matching row.
  function resetResults() {
    const panel = library.current.closest('.left-panel');
    const offset = library.current.getBoundingClientRect().top - panel.querySelector('.panel-tabs').getBoundingClientRect().bottom;
    if (offset < 0) panel.scrollTop += offset;
  }
  const normalized = query.trim().toLowerCase();
  const visible = catalog.filter(item =>
    (!category || (category === 'favorites' ? favorites.includes(item.id) : item.category === category)) &&
    (!normalized || [item.name, item.category, item.type.replaceAll('_', ' ')].some(value => value.toLowerCase().includes(normalized))));
  return <section ref={library} className="library panel-section" aria-label="Furniture library">
    <div className="library-controls">
      <div className="section-heading">
        <h2>Library</h2>
        <span className="section-kicker">{visible.length}</span>
      </div>
      <label className="search-field"><Search size={15} /><input type="search" placeholder="Search furniture"
        aria-label="Search furniture" value={query} onChange={event => { resetResults(); setQuery(event.target.value); }} /></label>
      <label className="sr-only" htmlFor="library-category">Category</label>
      <select id="library-category" value={category} onChange={event => { resetResults(); setCategory(event.target.value); }}>
        <option value="">All categories</option>
        <option value="favorites">Favorites</option>
        {categories.map(name => <option key={name}>{name}</option>)}
      </select>
    </div>
    {visible.length === 0 && <div className="empty-library"><p>No furniture matches this filter.</p><button className="button compact" onClick={() => { setCategory(""); setQuery(""); }}>Clear filters</button></div>}
    <div className="catalog-grid" key={category}>
      {visible.map(entry => <div className="catalog-entry" key={entry.id}>
        <button type="button" className="catalog-tile" draggable aria-pressed={placement?.id === entry.id}
          onDragStart={event => event.dataTransfer.setData('application/x-planora-item', JSON.stringify(entry))}
          onClick={() => onPlace(entry)}>
          <span className="catalog-thumb"><LibrarySymbol entry={entry} /></span>
          <strong>{entry.name}</strong>
          <small>{formatLength(entry.width, project.units)} × {formatLength(entry.depth, project.units)}</small>
        </button>
        <button type="button" className="catalog-favorite icon-button" aria-label={(favorites.includes(entry.id) ? 'Remove favorite ' : 'Favorite ') + entry.name}
          aria-pressed={favorites.includes(entry.id)} onClick={() => onFavorite(entry.id)}><Heart size={13} fill={favorites.includes(entry.id) ? 'currentColor' : 'none'} /></button>
      </div>)}
    </div>
  </section>;
}

const entityNames = { wall: 'Wall', room: 'Room', opening: 'Opening', item: 'Object', dimension: 'Dimension', text: 'Text' };
const entityKeys = { wall: 'walls', room: 'rooms', opening: 'openings', item: 'items', dimension: 'dimensions', text: 'texts' };
export function selectedEntities(floor, selection) {
  return selection.flatMap(ref => {
    const entity = floor[entityKeys[ref.kind]]?.find(entry => entry.id === ref.id);
    return entity ? [{ ...ref, entity }] : [];
  });
}

const distanceFields = {
  wall: [['x1', 'Start X'], ['y1', 'Start Y'], ['x2', 'End X'], ['y2', 'End Y'], ['thickness', 'Thickness'], ['height', 'Wall height']],
  item: [['x', 'X'], ['y', 'Y'], ['width', 'Width'], ['depth', 'Depth'], ['verticalHeight', 'Height'], ['elevation', 'Elevation']],
  opening: [['offset', 'Center along wall'], ['width', 'Width'], ['height', 'Opening height'], ['sillHeight', 'Sill height']],
  dimension: [['x1', 'Start X'], ['y1', 'Start Y'], ['x2', 'End X'], ['y2', 'End Y'], ['offset', 'Label offset']],
  text: [['x', 'X'], ['y', 'Y']],
};

function numberFrom(value, label) {
  if (!value.trim() || !Number.isFinite(Number(value))) throw new Error('Enter a valid ' + label.toLowerCase() + '.');
  return Number(value);
}

function readLength(value, units, label) {
  const result = parseLength(value, units);
  if (!Number.isFinite(result)) throw new Error('Enter a valid length for ' + label.toLowerCase() + '.');
  return result;
}

function defaultDistanceFieldValue(kind, entity, key, floor) {
  if (kind === 'opening') {
    const wall = floor.walls.find(candidate => candidate.id === entity.wallId);
    const scale = Math.min(1, (wall?.height ?? 2700) / 2400);
    if (key === 'height') return entity.height ?? (entity.type === 'door' ? 2120 : 1440) * scale;
    if (key === 'sillHeight') return entity.sillHeight ?? 840 * scale;
  }
  return entity[key] ?? (key === 'height' ? 2700 : 0);
}

function ToolForm({ tool, floor, project, placement, onCommit }) {
  const [error, setError] = useState('');
  const defaults = value => formatLength(value, project.units);
  const field = (name, label, value, minimum) => <label className="field" key={name}>
    <span className="field-label-row"><span>{label}{minimum ? '' : ''}</span><small aria-hidden="true">{project.units === 'metric' ? 'metric' : 'ft / in'}</small></span>
    <input name={name} required defaultValue={defaults(value)} />
  </label>;
  let content;
  let action;
  if (tool === 'wall' || tool === 'room') {
    content = <>
      {tool === 'room' && <label className="field"><span>Room name</span><input name="name" defaultValue={'Room ' + (floor.rooms.length + 1)} required /></label>}
      <div className="field-grid">
        {field('x', 'Start X', 0)}{field('y', 'Start Y', 0)}
        {field('width', tool === 'wall' ? 'Length' : 'Width', 4000)}
        {tool === 'room' ? field('depth', 'Depth', 3000) : <label className="field"><span>Angle (°)</span><input name="angle" type="number" defaultValue="0" step="any" required /></label>}
      </div>
      {field('thickness', 'Wall thickness', 150)}
    </>;
    action = (values, length) => {
      const x = length('x');
      const y = length('y');
      const width = length('width');
      const thickness = length('thickness');
      if (width <= 0) throw new Error('Length must be positive.');
      if (tool === 'wall') {
        const angle = numberFrom(String(values.get('angle')), 'angle') * Math.PI / 180;
        return addWall(floor, { x1: x, y1: y, x2: Math.round(x + width * Math.cos(angle)), y2: Math.round(y + width * Math.sin(angle)), thickness });
      }
      const depth = length('depth');
      if (depth <= 0) throw new Error('Depth must be positive.');
      return addRoom(floor, { name: String(values.get('name')).trim(), thickness, points: rectangleInterior(x, y, width, depth, thickness) });
    };
  } else if (tool === 'door' || tool === 'window') {
    if (!floor.walls.length) return <p className="muted small">Draw a wall before placing an opening.</p>;
    content = <>
      <label className="field"><span>Host wall</span><select name="wallId">
        {floor.walls.map((wall, index) => <option key={wall.id} value={wall.id}>Wall {index + 1} · {formatLength(wallLength(wall), project.units)}</option>)}
      </select></label>
      {field('offset', 'Center along wall', Math.round(wallLength(floor.walls[0]) / 2))}
      {field('width', 'Width', tool === 'door' ? 900 : 1200)}
    </>;
    action = (values, length) => addOpening(floor, { wallId: String(values.get('wallId')), type: tool, offset: length('offset'), width: length('width') });
  } else if (tool === 'dimension') {
    content = <div className="field-grid">
      {field('x1', 'Start X', 0)}{field('y1', 'Start Y', 0)}
      {field('x2', 'End X', 4000)}{field('y2', 'End Y', 0)}
      {field('offset', 'Label offset', 300)}
    </div>;
    action = (_values, length) => addDimension(floor, Object.fromEntries(['x1', 'y1', 'x2', 'y2', 'offset'].map(key => [key, length(key)])));
  } else if (tool === 'text') {
    content = <>
      <label className="field"><span>Text</span><input name="text" defaultValue="Text" maxLength={500} required /></label>
      <div className="field-grid">{field('x', 'X', 0)}{field('y', 'Y', 0)}</div>
      <div className="field-grid">
        <label className="field"><span>Text size (mm)</span><input name="fontSize" type="number" min="80" max="1500" step="10" defaultValue="200" required /></label>
        <label className="field"><span>Text color</span><input name="color" type="color" defaultValue="#334155" /></label>
      </div>
    </>;
    action = (values, length) => addText(floor, {
      text: String(values.get('text')), x: length('x'), y: length('y'),
      fontSize: numberFrom(String(values.get('fontSize')), 'text size'), color: String(values.get('color')),
    });
  } else if (tool === 'place' && placement) {
    content = <div className="field-grid">{field('x', 'X', 0)}{field('y', 'Y', 0)}</div>;
    action = (_values, length) => {
      const x = length('x');
      const y = length('y');
      return addItem(floor, { type: placement.type, name: placement.name, width: placement.width, depth: placement.depth,
        color: placement.color, x, y,
        roomId: roomAtPoint(floor, { x: x + placement.width / 2, y: y + placement.depth / 2 })?.id });
    };
  } else return null;
  return <form className="fields" onSubmit={event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    try {
      const label = tool === 'place' ? 'Place ' + placement.name : 'Add ' + tool;
      const next = action(values, key => readLength(String(values.get(key) ?? ''), project.units, key));
      onCommit(next, label);
      setError('');
    } catch (problem) { setError(problem.message); }
  }}>
    <InlineError error={error} />
    {content}
    <button type="submit" className="button primary"><Plus size={16} />{tool === 'place' ? 'Place object' : 'Add ' + tool}</button>
  </form>;
}

export function Inspector({ applyFinishes, selectRoom, project, floor, selection, tool, placement, onCommit, onPatch, onDelete, onDuplicate, onLayer, onGroup, onLocate, onToolSelect }) {
  const refs = selectedEntities(floor, selection);
  const mode = tools.find(entry => entry.id === tool);
  const [keepRatio, setKeepRatio] = useState(false);
  if (tool !== 'select' && tool !== 'pan') return <section className="panel-section inspector-content">
    <h2>{placement && tool === 'place' ? placement.name : mode?.title ?? 'Place object'}</h2>
    <p className="small muted">{tool === 'place' ? 'Click in the plan to place this item, or enter its coordinates.' : mode?.hint}</p>
    <ToolForm key={[project.units, floor.id, tool, placement?.id].join(':')} tool={tool} project={project} floor={floor} placement={placement} onCommit={onCommit} />
  </section>;
  if (!refs.length) return <section className="panel-section inspector-content">
    <h2>{floor.name}</h2><p className="small muted">Select a room, wall or object to edit it.</p>
    {!floor.rooms.length && !floor.walls.length && !floor.items.length && !floor.openings.length && !floor.dimensions.length && !floor.texts.length && <div className="getting-started">
      <strong>Start your plan</strong>
      <p>Choose a measured room to get a layout quickly, or draw walls one segment at a time.</p>
      <button className="button primary" onClick={() => onToolSelect('room')}><Square size={15} />Add a room</button>
      <button className="button" onClick={() => onToolSelect('wall')}><Layers size={15} />Draw walls</button>
      <small>Choose Add a room to enter its width and depth.</small>
    </div>}
    <dl className="floor-summary">
      <div><dt>Rooms</dt><dd>{floor.rooms.length}</dd></div>
      <div><dt>Walls</dt><dd>{floor.walls.length}</dd></div>
      <div><dt>Objects</dt><dd>{floor.items.length}</dd></div>
    </dl>
    <FloorOverview floor={floor} units={project.units} selectRoom={selectRoom}/>
  </section>;
  if (refs.length > 1) {
    const items = refs.filter(ref => ref.kind === 'item');
    const walls = refs.filter(ref => ref.kind === 'wall');
    const grouped = items.some(ref => ref.entity.groupId);
    return <section className="panel-section inspector-content">
      <h2>{refs.length} elements selected</h2>
      {['item','wall','room'].includes(refs[0].kind) && refs.every(ref=>ref.kind === refs[0].kind) &&
        <FinishPicker kind={refs[0].kind} entity={refs[0].entity}
          patch={changes => applyFinishes(refs[0].kind,refs.map(ref=>ref.id),changes)}/>}
      <p className="small muted">{walls.length
        ? 'Drag a selected wall to move the selected wall segments. Connected junctions follow automatically.'
        : 'Drag the selection or use arrow keys to move unlocked objects together.'}</p>
      <div className="inspector-actions">
        {items.length === refs.length && <><button className="button" onClick={() => onGroup(false)}><Group size={16} />Group</button>
          {grouped && <button className="button" onClick={() => onGroup(true)}>Ungroup</button>}
          <button className="button" onClick={onDuplicate}><Copy size={16} />Duplicate</button></>}
        <button className="button danger" onClick={onDelete}><Trash2 size={16} />Delete selected</button>
      </div>
    </section>;
  }
  const { kind, id, entity } = refs[0];
  const patch = (changes, label) => onPatch(kind, id, changes, label);
  const length = (value) => formatLength(value, project.units);
  return <section className="panel-section inspector-content" key={id}>
    <header className="inspector-heading">
      <span className="small muted">{entityNames[kind]}</span>
      <div className="inspector-title-row">
        <h2>{entity.name || (kind === 'opening' ? entity.type[0].toUpperCase() + entity.type.slice(1) : entityNames[kind])}</h2>
        <button className="button compact" type="button" onClick={() => onLocate?.(refs[0])} title="Center this element in the drawing">Locate on canvas</button>
      </div>
    </header>
    {['room','wall','item'].includes(kind) && <FinishPicker kind={kind} entity={entity} patch={patch} />}
    {kind === 'wall' && floor.walls.length > 1 && <button className="button compact" type="button"
      onClick={()=>applyFinishes('wall',floor.walls.map(w=>w.id),finish('wall',entity))}>Apply to all walls on this floor</button>}
    {(kind === 'room' || kind === 'wall') && <p className="small muted">
      {kind === 'room'
        ? 'Drag inside the room to move its walls and unlocked furniture. Drag the room name to reposition that label by itself.'
        : 'Drag the wall to move it. Connected walls follow at junctions; drag an endpoint handle to reshape it.'}
    </p>}
    <div className="fields">
      {distanceFields[kind] && <p className="unit-note">Lengths are shown in {project.units === 'metric' ? 'metric units' : 'feet and inches'}. You can type a different supported unit in a field.</p>}
      {(kind === 'room' || kind === 'item') && <Field label="Name" value={entity.name} onCommit={name => {
        if (!name.trim()) throw new Error('Enter a name.');
        patch({ name: name.trim() }, 'Rename ' + kind);
      }} />}
      {kind === 'room' && <dl className="floor-summary">
        <div><dt>Interior area</dt><dd>{formatArea(roomArea(entity, floor), project.units)}</dd></div>
        <div><dt>Boundary perimeter</dt><dd>{length(entity.points.reduce((total, point, i) => {
          const next = entity.points[(i + 1) % entity.points.length];
          return total + Math.hypot(point.x - next.x, point.y - next.y);
        }, 0))}</dd></div>
      </dl>}
      {kind === 'text' && <Field label="Text" value={entity.text} onCommit={text => patch({ text }, 'Edit text')} />}
      {kind === 'wall' && <dl className="floor-summary"><div><dt>Wall length</dt><dd>{length(wallLength(entity))}</dd></div></dl>}
      {distanceFields[kind] && <div className="field-grid">
        {distanceFields[kind].filter(([key]) =>
          kind === 'item' ? !['verticalHeight', 'elevation'].includes(key) :
            kind !== 'opening' || (key === 'height' ? entity.type !== 'passage' :
              key !== 'sillHeight' || entity.type === 'window'))
          .map(([key, label]) => <Field key={key} label={label} value={length(defaultDistanceFieldValue(kind, entity, key, floor))} disabled={entity.locked}
          onCommit={value => {
            const amount = readLength(value, project.units, label);
            const changes = { [key]: amount };
            if (kind === 'item' && keepRatio && key === 'width') changes.depth = Math.round(entity.depth * amount / entity.width);
            if (kind === 'item' && keepRatio && key === 'depth') changes.width = Math.round(entity.width * amount / entity.depth);
            patch(changes, 'Edit ' + label.toLowerCase());
          }} />)}
      </div>}
      {kind === 'opening' && entity.type !== 'passage' &&
        <p className="small muted">Opening height is measured from its base; window sill height is measured from the floor.</p>}
      {kind === 'item' && <>
        <label className="checkbox-row"><input type="checkbox" checked={keepRatio} onChange={event => setKeepRatio(event.target.checked)} />Lock aspect ratio</label>
        <Field label="Rotation" value={entity.rotation} inputMode="decimal" suffix="°" disabled={entity.locked}
          onCommit={value => patch({ rotation: numberFrom(value, 'rotation') }, 'Rotate object')} />
        <details className="inspector-advanced">
          <summary>More properties</summary>
          <div className="fields">
            <div className="field-grid">{distanceFields.item.filter(([key]) => ['verticalHeight', 'elevation'].includes(key)).map(([key, label]) => <Field key={key} label={label} value={length(entity[key] ?? 0)} disabled={entity.locked}
              onCommit={value => patch({ [key]: readLength(value, project.units, label) }, 'Edit ' + label.toLowerCase())} />)}</div>
            <small className="muted">A height of zero uses the furniture’s default 3D height.</small>
            <label className="field"><span>Room assignment</span><select value={entity.roomId ?? ''} onChange={event => patch({ roomId: event.target.value || undefined }, 'Assign object to room')}>
              <option value="">Automatic</option>{floor.rooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select></label>
          </div>
        </details>
      </>}
      {kind === 'text' && <>
        <Field label="Text size (mm)" value={entity.fontSize} inputMode="numeric"
          onCommit={value => patch({ fontSize: numberFrom(value, 'text size') }, 'Change text size')} />
        <label className="field color-field"><span>Text color</span><input type="color" value={entity.color}
          onChange={event => patch({ color: event.target.value }, 'Change text color')} /></label>
      </>}
      {kind === 'opening' && <>
        <label className="field"><span>Type</span><select value={entity.type} onChange={event => patch({ type: event.target.value }, 'Change opening type')}>
          <option value="door">Door</option><option value="window">Window</option><option value="passage">Open passage</option>
        </select></label>
        {entity.type === 'door' && <div className="field-grid">
          <label className="field"><span>Hinge</span><select value={entity.hinge ?? 'left'} onChange={event => patch({ hinge: event.target.value }, 'Change door hinge')}>
            <option value="left">Left</option><option value="right">Right</option>
          </select></label>
          <label className="field"><span>Swing</span><select value={entity.swing ?? 'inward'} onChange={event => patch({ swing: event.target.value }, 'Change door swing')}>
            <option value="inward">Inward</option><option value="outward">Outward</option>
          </select></label>
        </div>}
      </>}

    </div>
    <div className="inspector-actions">
      {kind === 'item' && <>
        <button className="button" disabled={entity.locked} onClick={onDuplicate}><Copy size={16} />Duplicate</button>
        <button className="button" disabled={entity.locked} onClick={() => patch({ flipX: !entity.flipX }, 'Mirror object')}>Mirror</button>
        <button className="button" onClick={() => patch({ locked: !entity.locked }, entity.locked ? 'Unlock object' : 'Lock object')}>{entity.locked ? <Unlock size={16} /> : <Lock size={16} />}{entity.locked ? 'Unlock' : 'Lock'}</button>
        <button className="button" onClick={() => patch({ hidden: !entity.hidden }, entity.hidden ? 'Show object' : 'Hide object')}>{entity.hidden ? <Eye size={16} /> : <EyeOff size={16} />}{entity.hidden ? 'Show' : 'Hide'}</button>
        <button className="button" onClick={() => onLayer(id, 1)}><ArrowUp size={16} />Bring forward</button>
        <button className="button" onClick={() => onLayer(id, -1)}><ArrowDown size={16} />Send back</button>
        <button className="button" aria-pressed={Boolean(entity.favorite)} onClick={() => patch({ favorite: !entity.favorite }, 'Change object favorite')}><Heart size={16} />Favorite</button>
      </>}
      <button className="button danger" disabled={entity.locked} onClick={onDelete}><Trash2 size={16} />Delete {entityNames[kind].toLowerCase()}</button>
    </div>
  </section>;
}

export function FloorLayers({ project, floor, selection, onSelect, onPatch }) {
  const [filter, setFilter] = useState('');
  const sections = [
    ['room', floor.rooms, Square], ['wall', floor.walls, Layers], ['opening', floor.openings, DoorOpen],
    ['item', [...floor.items].reverse(), Box], ['dimension', floor.dimensions, Files], ['text', floor.texts, Type],
  ];
  const needle = filter.trim().toLowerCase();
  return <section className="panel-section layer-panel">
    <h2>Layers</h2>
    <p className="layer-help">Choose an element to edit it. Focus the canvas and use arrow keys to nudge selected furniture.</p>
    <label className="search-field"><Search size={16} /><input type="search" placeholder="Search layers" aria-label="Search layers" value={filter} onChange={event => setFilter(event.target.value)} /></label>
    {sections.map(([kind, entities, Icon]) => {
      const rows = entities.map((entity, index) => {
        const name = entity.name || (kind === 'text' ? entity.text : kind === 'opening' ? entity.type : entityNames[kind]) + ' ' + (index + 1);
        return { entity, name };
      }).filter(row => !needle || row.name.toLowerCase().includes(needle));
      if (!rows.length) return null;
      return <div key={kind} className="layer-section">
        <h3>{entityNames[kind]}s</h3>
        {rows.map(({ entity, name }) => {
          const selected = selection.some(ref => ref.id === entity.id && ref.kind === kind);
          return <div key={entity.id} className="layer-row">
            <button className="tree-button" aria-pressed={selected} onClick={event => onSelect({ kind, id: entity.id }, event.shiftKey)}>
              <Icon size={15} /><span>{name}</span>
            </button>
            {kind === 'item' && <>
              <button className="icon-button" aria-label={(entity.hidden ? 'Show ' : 'Hide ') + name}
                onClick={() => onPatch(kind, entity.id, { hidden: !entity.hidden }, 'Change object visibility')}>{entity.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
              <button className="icon-button" aria-label={(entity.locked ? 'Unlock ' : 'Lock ') + name}
                onClick={() => onPatch(kind, entity.id, { locked: !entity.locked }, 'Change object lock')}>{entity.locked ? <Lock size={14} /> : <Unlock size={14} />}</button>
            </>}
          </div>;
        })}
      </div>;
    })}
    <p className="layer-empty small muted">{needle ? 'No layers match this search.' : 'Add an element to see it here.'}</p>
  </section>;
}

function moneyInput(item, currency) {
  return item.costMinor == null ? '' : String(item.costMinor / currencyScale(currency));
}

export function Costs({ project, onPrice, onExport }) {
  const [floorId, setFloorId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [sort, setSort] = useState('name');
  const floor = project.floors.find(entry => entry.id === floorId);
  const rows = (floor ? [floor] : project.floors).flatMap(level => level.items.map(item => ({
    level, item,
    room: item.roomId === null ? null : level.rooms.find(entry => entry.id === item.roomId) ??
      (item.roomId === undefined ? roomAtPoint(level, { x: item.x + item.width / 2, y: item.y + item.depth / 2 }) : null),
  }))).filter(row => !roomId || (roomId === 'unassigned' ? !row.room : row.room?.id === roomId))
    .sort((a, b) => sort === 'cost' ? (b.item.costMinor ?? -1) - (a.item.costMinor ?? -1) : a.item.name.localeCompare(b.item.name));
  const priced = rows.filter(({ item }) => item.costMinor != null);
  const subtotal = priced.reduce((value, { item }) => value + item.costMinor, 0);
  return <>
    <div className="cost-controls">
      <label className="field"><span>Floor</span><select value={floorId} onChange={event => { setFloorId(event.target.value); setRoomId(''); }}>
        <option value="">All floors</option>{project.floors.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
      </select></label>
      <label className="field"><span>Room</span><select value={roomId} onChange={event => setRoomId(event.target.value)} disabled={!floor}>
        <option value="">All rooms</option><option value="unassigned">Unassigned</option>{floor?.rooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
      </select></label>
      <label className="field"><span>Sort</span><select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="name">Name</option><option value="cost">Highest cost</option>
      </select></label>
    </div>
    <div className="cost-summary">
      <div><span>{roomId ? (floor?.rooms.find(room => room.id === roomId)?.name ?? 'Unassigned') : (floor?.name ?? 'Project')} total</span>
        <strong>{formatMoney(subtotal, project.currency)}</strong></div>
      <span>{priced.length} priced · {rows.length - priced.length} unpriced</span>
    </div>
    {rows.length > 0 ? <div className="table-scroll"><table className="cost-table">
      <thead><tr><th>Object</th><th>Floor / room</th><th>Unit cost ({project.currency})</th></tr></thead>
      <tbody>{rows.map(({ level, item, room }) => <tr key={level.id + item.id}>
        <td><div className="cost-item"><LibrarySymbol entry={item}/><div>{item.name}
          <small>{level.name} / {room?.name ?? 'Unassigned'}</small></div></div></td>
        <td>{level.name} / {room?.name ?? 'Unassigned'}</td>
        <td><Field label={'Unit cost for ' + item.name} value={moneyInput(item, project.currency)} inputMode="decimal"
          onCommit={raw => {
            const value = raw.trim();
            if (!value) { onPrice(level.id, item.id, null); return; }
            const number = Number(value);
            const minor = Math.round(number * currencyScale(project.currency));
            if (number < 0 || !Number.isSafeInteger(minor)) throw new Error('Enter a valid non-negative price.');
            onPrice(level.id, item.id, minor);
          }} />{item.costMinor == null && <small className="muted">Unpriced</small>}</td>
      </tr>)}</tbody>
    </table></div> : <p className="muted">Place furniture to build a cost estimate.</p>}
    <div className="dialog-actions"><button className="button" onClick={() => onExport('csv', 'project')}>Export project CSV</button></div>
  </>;
}

export function Settings({ project, options, onApply, onClose }) {
  const gridSteps = [10, 50, 100, 200, 500, 1000];
  const [draft, setDraft] = useState({ ...options, units: project.units, currency: project.currency });
  const edit = (key, value) => setDraft(old => ({ ...old, [key]: value }));
  return <Modal title="Project and view settings" onClose={onClose}>
    <form className="fields" onSubmit={event => { event.preventDefault(); onApply(draft); }}>
      <div className="field-grid">
        <label className="field"><span>Measurements</span><select value={draft.units} onChange={event => edit('units', event.target.value)}>
          <option value="metric">Metric</option><option value="imperial">Feet and inches</option>
        </select></label>
        <label className="field"><span>Project currency</span><select value={draft.currency} onChange={event => edit('currency', event.target.value)}>
          {[...new Set([project.currency, ...currencies])].map(currency => <option key={currency}>{currency}</option>)}
        </select></label>
      </div>
      <p className="small muted">Changing currency keeps entered prices at the same numeric amount. Exchange rates are not applied.</p>
      <label className="field"><span>Grid spacing</span><select value={draft.gridStep} onChange={event => edit('gridStep', Number(event.target.value))}>
        {[...new Set([...gridSteps, draft.gridStep])].sort((a, b) => a - b).map(step => <option key={step} value={step}>{formatLength(step, draft.units)}</option>)}
      </select></label>
      <label className="checkbox-row"><input type="checkbox" checked={draft.grid} onChange={event => edit('grid', event.target.checked)} />Show grid</label>
      <label className="checkbox-row"><input type="checkbox" checked={draft.snap} onChange={event => edit('snap', event.target.checked)} />Snap to grid and drawing points</label>
      <label className="checkbox-row"><input type="checkbox" checked={draft.showMinimap} onChange={event => edit('showMinimap', event.target.checked)} />Show minimap</label>
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary">Apply settings</button></div>
    </form>
  </Modal>;
}

export function ExportDialog({ project, onClose, onExport, initialFormat, initialScope }) {
  const saved = (key, fallback) => {
    try { const value = JSON.parse(localStorage.getItem('planora.export.' + key)); return value ?? fallback; }
    catch { return fallback; }
  };
  const [format, setFormat] = useState(() => initialFormat ?? saved('format', 'pdf'));
  const [scope, setScope] = useState(() => initialScope ?? saved('scope', 'floor'));
  const [paper, setPaper] = useState(() => saved('paper', 'a4'));
  const [orientation, setOrientation] = useState(() => saved('orientation', 'landscape'));
  const [scale, setScale] = useState(() => saved('scale', 'fit'));
  const [annotations, setAnnotations] = useState(() => saved('annotations', true));
  const [pngDpi, setPngDpi] = useState(() => saved('pngDpi', 144));
  const [views, setViews] = useState(() => {
    const value = saved('views', ['plan']);
    return Array.isArray(value) ? value.filter(view => EXPORT_VIEWS.some(option => option.id === view)) : ['plan'];
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      for (const [key, value] of Object.entries({ format, scope, paper, orientation, scale, annotations, pngDpi, views })) {
        localStorage.setItem('planora.export.' + key, JSON.stringify(value));
      }
    } catch {}
  }, [format, scope, paper, orientation, scale, annotations, pngDpi, views]);
  const visualFormat = ['pdf', 'svg', 'png'].includes(format);
  const selectedViews = EXPORT_VIEWS.filter(view => views.includes(view.id));
  const options = {
    format, scope, paper, orientation, scale: scale === 'fit' ? scale : Number(scale),
    annotations, pngDpi, views: selectedViews.map(view => view.id),
  };
  let preview;
  let previewError = '';
  if (visualFormat) {
    try { preview = previewExport(project, options); }
    catch (problem) { previewError = problem.message; }
  }
  return <Modal title="Export plan" onClose={onClose}>
    <form className="fields" onSubmit={async event => {
      event.preventDefault();
      setError('');
      setBusy(true);
      try { await onExport(options); onClose(); }
      catch (problem) { setError(problem.message); }
      finally { setBusy(false); }
    }}>
      <InlineError error={error} />
      <div className="field-grid">
        <label className="field"><span>Format</span><select value={format} onChange={event => setFormat(event.target.value)}>
          <option value="pdf">PDF</option><option value="svg">SVG drawing</option><option value="png">PNG image</option>
          <option value="csv">CSV estimate</option><option value="json">Planora project</option>
        </select></label>
        {format !== 'json' && <label className="field"><span>Floors</span><select value={scope} onChange={event => setScope(event.target.value)}>
          <option value="floor">Current floor</option><option value="project">All floors</option>
        </select></label>}
      </div>
      {visualFormat && <>
        <fieldset className="export-views">
          <legend>Views to include</legend>
          <p className="small muted">PDF adds a page for each selected view. SVG and PNG combine them in one file.</p>
          <div className="export-view-list">
            {EXPORT_VIEWS.map(view => <label className="export-view-row" key={view.id}>
              <input type="checkbox" checked={views.includes(view.id)} onChange={() => setViews(current =>
                current.includes(view.id) ? current.filter(value => value !== view.id) : [...current, view.id])} />
              <span><strong>{view.label}</strong><small>{view.description}</small></span>
            </label>)}
          </div>
        </fieldset>
        {format === 'pdf' && <p className="small muted">PDF keeps the 2D plan vector; furnished and isometric views are image-based.</p>}
        <div className="field-grid sheet-options export-sheet-options">
          <label className="field"><span>Paper</span><select value={paper} onChange={event => setPaper(event.target.value)}>
            <option value="a4">A4</option><option value="a3">A3</option><option value="letter">US Letter</option>
          </select></label>
          <label className="field"><span>Orientation</span><select value={orientation} onChange={event => setOrientation(event.target.value)}>
            <option value="landscape">Landscape</option><option value="portrait">Portrait</option>
          </select></label>
          {format === 'pdf' && selectedViews.some(view => view.id !== 'isometric') && <label className="field"><span>Drawing scale</span><select value={scale} onChange={event => setScale(event.target.value)}>
              <option value="fit">Fit to page</option><option value="20">1:20</option><option value="50">1:50</option><option value="100">1:100</option>
            </select></label>}
        </div>
          <InlineError error={previewError} />
        {preview && <div className="export-preview">
            <strong>Sheet order ({preview.pages.length} {preview.pages.length === 1 ? 'sheet' : 'sheets'})</strong>
          {preview.pages.map((page, index) => <div className="export-preview-sheet" key={page.floorId + ':' + page.view + ':' + index}>
            {page.view === 'isometric'
              ? <div className="export-isometric-placeholder" aria-hidden="true"><Box size={25} /></div>
              : <ExportFloorPreview floor={project.floors.find(floor => floor.id === page.floorId)}
                units={project.units} view={page.view} annotations={annotations} />}
            <strong>{page.name}</strong>
            <small>{page.viewLabel}{page.fits ? '' : ' · Drawing exceeds this sheet'}</small>
          </div>)}
          {format === 'pdf' && <small>
            {scale === 'fit' ? 'Fit to page adjusts plan drawings to the available paper area.' :
              `At 1:${scale}, 1 mm on paper represents ${scale} mm in the plan.`}
            {selectedViews.some(view => view.id === 'isometric') && ' Isometric views are not to scale.'}
          </small>}
        </div>}
      </>}
      {!visualFormat && <p className="small muted">CSV estimates and Planora project files contain data, not drawing views.</p>}
      {format === 'png' && <label className="field"><span>Resolution</span><select value={pngDpi} onChange={event => setPngDpi(Number(event.target.value))}>
        <option value="96">96 dpi</option><option value="144">144 dpi</option><option value="300">300 dpi</option>
      </select></label>}
      {visualFormat && selectedViews.some(view => view.id !== 'isometric') && <label className="checkbox-row"><input type="checkbox" checked={annotations}
        onChange={event => setAnnotations(event.target.checked)} />Include room labels and dimensions in plan views</label>}
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary" disabled={busy || (visualFormat && (!selectedViews.length || preview?.fits === false))}>
          {busy ? 'Exporting…' : visualFormat && format === 'pdf' && preview
            ? `Download PDF (${preview.pages.length} ${preview.pages.length === 1 ? 'sheet' : 'sheets'})` :
            visualFormat && format !== 'pdf' && preview ? `Download combined ${format.toUpperCase()}` : 'Download'}
        </button></div>
    </form>
  </Modal>;
}

function ExportFloorPreview({ floor, units, view, annotations }) {
  if (!floor) return null;
  const bounds = drawingBounds(floor, {
    showLabels: view !== 'isometric' && annotations,
    showDimensions: view !== 'isometric' && annotations,
    showFurniture: view !== 'isometric',
  });
  const padding = Math.max(200, Math.max(bounds.width, bounds.height) * 0.12);
  const viewBox = [bounds.minX - padding, bounds.minY - padding, bounds.width + padding * 2, bounds.height + padding * 2].join(' ');
  return <svg className="export-floor-preview" viewBox={viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label={floor.name + ' ' + view + ' preview'}>
    <DrawingScene furnished={view === 'furniture'} floor={floor} units={units}
      showLabels={annotations} showDimensions={annotations} />
  </svg>;
}

export function ShareDialog({ onClose, onExport, onConfigureExport }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function exportCopy(format) {
    setBusy(true); setError('');
    try { await onExport({ format, scope: 'project' }); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <Modal title="Share project" onClose={onClose}>
    <p>Download all floors in one file, then send it to your collaborator.</p>
    <InlineError error={error} />
    <div className="share-options">
      <button onClick={() => exportCopy('json')} disabled={busy} aria-label="Download project file">
        <FolderOpen/><span><strong>Download project file</strong>Reopen and edit in Planora</span>
      </button>
      <button onClick={() => { onClose(); onConfigureExport(); }} disabled={busy} aria-label="Choose visual export options">
        <Files/><span><strong>Choose export options</strong>Select views for an all-floor PDF or visual file</span>
      </button>
    </div>
  </Modal>;
}
