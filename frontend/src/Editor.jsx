import { useLayoutReview, ReviewControls } from './LayoutReview.jsx';
import { checkPlacement } from './planner/placement.ts';
import './Studio.css';
import React, { useEffect, useState } from 'react';
import {
  PanelLeftClose, PanelRightClose, Expand, Shrink, Armchair, ArrowDown, ArrowDownToLine, ArrowUp, Box, Calculator, Check, ChevronDown, CircleAlert, CircleHelp, Copy,
  DoorOpen, Ellipsis, FileDown, Grid3X3, Layers, Map as MapIcon, Maximize, MousePointer2, Move, PanelLeft,
  PanelRight, Pencil, Plus, Redo2, Ruler, ScanLine, Settings2, Share2, Square, Trash2, Type, Undo2,
} from 'lucide-react';
import PlanCanvas from './PlanCanvas.jsx';
import {
  activeFloor, duplicateItems, clearRoom, cloneFloor, createFloor, deleteEntity, id, replaceFloor, roomAtPoint, updateEntity,
} from './planner/model.ts';
import { insertRoomStarter, ROOM_STARTERS } from './planner/templates.ts';
import { exportProject } from './planner/export.js';
import { currencyScale, tools, toolShortcuts } from './planner/controls.js';
import { Costs, ExportDialog, FloorLayers, Inspector, Library, Modal, Settings, ShareDialog, selectedEntities } from './PlannerPanels.jsx';
import { TemplatePreview, Brand, ConfirmDialog, NameDialog } from './ProjectHome.jsx';

const Isometric = React.lazy(() => import('./Isometric.jsx'));
const toolIcons = { select: MousePointer2, pan: Move, wall: ScanLine, room: Square, door: DoorOpen, window: PanelRight, measure: Ruler, dimension: Maximize, text: Type };
const statusLabels = { pending: 'Unsaved changes', saving: 'Saving…', saved: 'Saved on this device', error: 'Save failed', conflict: 'Save conflict' };
const activeClass = active => active ? ' active' : '';

function usePreference(key, initial) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial; }
    catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }, [key, value]);
  return [value, setValue];
}

function useDocked(minWidth) {
  const query = '(min-width: ' + minWidth + 'px)';
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function Menu({ label, children }) {
  const [open, setOpen] = useState(false);
  const menu = React.useRef(null);
  useEffect(() => {
    if (!open) return;
    const element = menu.current;
    function dismiss(event) {
      if (!element.contains(event.target)) element.open = false;
    }
    function escape(event) {
      if (event.key !== 'Escape' || !element.open) return;
      event.preventDefault();
      element.open = false;
      element.querySelector('summary').focus();
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return <details ref={menu} className="small-menu" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="icon-button" aria-label={label}><Ellipsis size={18} /></summary>
    <div className="popup-menu" onClick={event => { event.currentTarget.closest('details').open = false; }}>{children}</div>
  </details>;
}

function FloorPanel({ project, floor, selection, onFloor, onFloorAction, onSelect, onRoomAction, onPreset, onPatch, placement, onPlace, favorites, onFavorite, onClose, panelTab, onPanelTab }) {
  const [showFloors, setShowFloors] = useState(true);
  return <>
    <div className="panel-tabs">
      <button className={'tab-button' + activeClass(panelTab === 'design')} aria-pressed={panelTab === 'design'} onClick={() => onPanelTab('design')}>Design</button>
      <button className={'tab-button' + activeClass(panelTab === 'layers')} aria-pressed={panelTab === 'layers'} onClick={() => onPanelTab('layers')}>Layers</button>
      <button className="icon-button panel-close" aria-label="Close left panel" title="Collapse library" onClick={onClose}><PanelLeftClose size={18} /></button>
    </div>
    {panelTab === 'design' ? <>
      <section className="panel-section floor-panel">
        <div className="section-heading"><h2><button className="floor-toggle" aria-expanded={showFloors} onClick={() => setShowFloors(!showFloors)}>
          <ChevronDown size={15}/>Floors
        </button></h2><button className="icon-button" aria-label="Add floor" onClick={() => onFloorAction('add')}><Plus size={17} /></button></div>
        <div hidden={!showFloors}>
        {project.floors.map((level, index) => <div key={level.id} className="floor-row">
          <button className="tree-button" aria-current={level.id === floor.id ? 'true' : undefined} onClick={() => onFloor(level.id)}>
            <Layers size={16} /><span>{level.name}</span>
          </button>
          <Menu label={'Actions for ' + level.name}>
            <button onClick={() => onFloorAction('rename', level)}><Pencil size={15} />Rename floor</button>
            <button onClick={() => onFloorAction('duplicate', level)}><Copy size={15} />Duplicate floor</button>
            <button disabled={index === 0} onClick={() => onFloorAction('up', level)}><ArrowUp size={15} />Move up</button>
            <button disabled={index === project.floors.length - 1} onClick={() => onFloorAction('down', level)}><ArrowDown size={15} />Move down</button>
            <button className="danger" disabled={project.floors.length === 1} onClick={() => onFloorAction('delete', level)}><Trash2 size={15} />Delete floor</button>
          </Menu>
        </div>)}
        <section className="rooms-list" aria-label="Rooms on this floor">
          <div className="section-heading"><h3>Rooms</h3><button className="icon-button" aria-label="Insert room preset" onClick={onPreset}><Plus size={15} /></button></div>
          {floor.rooms.map(room => <div className="floor-row" key={room.id}>
            <button className="tree-button" aria-pressed={selection.some(ref => ref.id === room.id)}
              onClick={event => onSelect({ kind: 'room', id: room.id }, event.shiftKey)}><Square size={14} /><span>{room.name}</span></button>
            <Menu label={'Actions for ' + room.name}>
              <button onClick={() => onRoomAction('rename', room)}><Pencil size={15} />Rename room</button>
              <button className="danger" onClick={() => onRoomAction('clear', room)}><Trash2 size={15} />Clear room furniture</button>
            </Menu>
          </div>)}
        </section>
        </div>
      </section>
      <Library project={project} placement={placement} onPlace={onPlace} favorites={favorites} onFavorite={onFavorite} />
    </> : <FloorLayers project={project} floor={floor} selection={selection} onSelect={onSelect} onPatch={onPatch} />}
  </>;
}

export default function Editor({ workspace, notify, onHome, onCopy }) {
  const { view } = workspace;
  const project = view.project;
  const floor = activeFloor(project);
  const [modal, setModal] = useState(null);
  const [tool, setTool] = useState('select');
  const [placement, setPlacement] = useState(null);
  const [selection, setSelection] = useState([]);
  const [panel, setPanel] = useState(null);
  const [collapsed, setCollapsed] = usePreference('planora.workspace.collapsed', {});
  const [focusMode, setFocusMode] = useState(false);
  const leftDocked = useDocked(801);
  const rightDocked = useDocked(1121);
  const docked = { left: leftDocked, right: rightDocked };
  const visible = side => docked[side] ? !focusMode && !collapsed[side] : panel === side;
  useEffect(() => { setPanel(null); }, [leftDocked, rightDocked]);

  function showPanel(side, open) {
    if (!open) document.querySelector('[aria-controls="' + (side === 'left' ? 'library-panel' : 'properties-panel') + '"]')?.focus();
    if (docked[side]) {
      setPanel(null);
      if (open) setFocusMode(false);
      setCollapsed(old => ({ ...old, [side]: !open }));
    } else {
      setPanel(open ? side : null);
    }
  }

  function toggleFocus() {
    setPanel(null);
    setFocusMode(value => !value);
  }

  const [panelTab, setPanelTab] = useState('design');
  const [isometric, setIsometric] = useState(false);
  const review = useLayoutReview(project, floor, !isometric && tool === 'select');
  const [showReference, setShowReference] = useState(false);
  const [furnished, setFurnished] = useState(true);
  const [showAreas, setShowAreas] = useState(false);
  const [cameraAction, setCameraAction] = useState(null);
  const [savedFavorites, setFavorites] = usePreference('planora.catalog.favorites', []);
  const favorites = Array.isArray(savedFavorites) ? savedFavorites : [];
  const [preferences, setPreferences] = usePreference('planora.workspace.preferences', { showMinimap: false });
  const options = { grid: project.settings?.gridEnabled ?? true, snap: project.settings?.snapToGrid ?? true,
    gridStep: project.settings?.gridStep ?? 200, showMinimap: Boolean(preferences?.showMinimap) };
  const refs = selectedEntities(floor, selection);
  const referenceFloor = showReference ? project.floors.find(level => level.id !== floor.id) : null;
  const closeModal = () => setModal(null);

  function camera(type, point) { setCameraAction({ id: id(), type, point }); }

  function locateEntity(kind, entity) {
    let point;
    if (kind === 'room') {
      point = entity.points.reduce((sum, corner) => ({ x: sum.x + corner.x / entity.points.length, y: sum.y + corner.y / entity.points.length }), { x: 0, y: 0 });
    } else if (kind === 'wall') {
      point = { x: (entity.x1 + entity.x2) / 2, y: (entity.y1 + entity.y2) / 2 };
    } else if (kind === 'opening') {
      const wall = floor.walls.find(entry => entry.id === entity.wallId);
      if (wall) {
        const length = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) || 1;
        const t = entity.offset / length;
        point = { x: wall.x1 + (wall.x2 - wall.x1) * t, y: wall.y1 + (wall.y2 - wall.y1) * t };
      }
    } else if (kind === 'dimension') {
      point = { x: (entity.x1 + entity.x2) / 2, y: (entity.y1 + entity.y2) / 2 };
    } else {
      point = { x: entity.x + (kind === 'item' ? entity.width / 2 : 0), y: entity.y + (kind === 'item' ? entity.depth / 2 : 0) };
    }
    if (point) camera('focus', point);
  }

  function run(action) {
    try { return action(); }
    catch (error) { notify(error.message, 'error'); return undefined; }
  }

  function changeFloor(label, rule, targetId = floor.id) {
    workspace.commit(label, latest => {
      const original = latest.floors.find(level => level.id === targetId);
      if (!original) return latest;
      const next = rule(original);
      checkPlacement(original, next);
      return replaceFloor(latest, next);
    });
  }

  function patchEntity(kind, entityId, patch, label, targetId) {
    if (patch.texture) setFurnished(true);
    changeFloor(label, level => updateEntity(level, kind, entityId, patch), targetId);
  }

  function applyFinishes(kind, ids, changes) {
    const collection = {room:'rooms', item:'items', wall:'walls'}[kind];
    const selected = new Set(ids);
    setFurnished(true);
    changeFloor('Apply finishes', level => ({
      ...level, [collection]: level[collection].map(entity =>
        selected.has(entity.id) ? {...entity, ...changes} : entity)
    }));
  }

  function applyRepair(repair, source) {
    run(() => {
      changeFloor(repair.label, level => {
        if (level !== source) throw new Error('The layout changed. Review this issue again.');
        return repair.next;
      });
      review.setChosen(null);
      setSelection([]);
      notify('Fix applied. Use Undo to restore the previous layout.');
    });
  }

  function switchFloor(floorId) {
    if (floorId === floor.id) return;
    workspace.commit('Switch floor', latest => ({ ...latest, activeFloorId: floorId }), { record: false });
    setSelection([]);
    setPlacement(null);
    setTool('select');
    camera('fit');
  }

  function floorAction(action, level) {
    if (['add', 'rename'].includes(action)) { setModal({ type: 'floor-name', level }); return; }
    if (action === 'duplicate') {
      run(() => {
        const next = cloneFloor(level, level.name + ' copy');
        workspace.commit('Duplicate floor', latest => ({ ...latest,
          floors: latest.floors.flatMap(entry => entry.id === level.id ? [entry, next] : [entry]), activeFloorId: next.id,
        }));
        setSelection([]);
        camera('fit');
      });
    } else if (action === 'delete' && project.floors.length > 1) {
      setModal({ type: 'confirm', title: 'Delete ' + level.name + '?',
        message: 'Remove this floor and its ' + level.rooms.length + ' rooms, ' + level.walls.length + ' walls, and ' + level.items.length + ' objects. You can undo the deletion.',
        submit: () => {
          workspace.commit('Delete floor', latest => {
            const floors = latest.floors.filter(entry => entry.id !== level.id);
            if (!floors.length) return latest;
            return { ...latest, floors, activeFloorId: latest.activeFloorId === level.id ? floors[0].id : latest.activeFloorId };
          });
          setSelection([]);
          camera('fit');
        } });
    } else if (['up', 'down'].includes(action)) {
      workspace.commit('Reorder floor', latest => {
        const floors = [...latest.floors];
        const from = floors.findIndex(entry => entry.id === level.id);
        const index = from + (action === 'up' ? -1 : 1);
        if (from < 0 || index < 0 || index >= floors.length) return latest;
        const [entry] = floors.splice(from, 1);
        floors.splice(index, 0, entry);
        return { ...latest, floors };
      });
    }
  }

  function chooseTool(next) {
    setTool(next);
    if (next !== 'place') setPlacement(null);
    if (next !== 'select') setSelection([]);
    if (next !== 'select' && next !== 'pan') setIsometric(false);
  }

  function startWithTool(next) {
    chooseTool(next);
    showPanel('right', true);
  }

  function selectEntity(ref, append = false) {
    const item = ref.kind === 'item' && floor.items.find(entry => entry.id === ref.id);
    const group = item?.groupId ? floor.items.filter(entry => entry.groupId === item.groupId).map(entry => ({ kind: 'item', id: entry.id })) : [ref];
    setTool('select');
    setPlacement(null);
    setSelection(previous => append ? [
      ...previous.filter(entry => !group.some(other => other.id === entry.id && other.kind === entry.kind)),
      ...group.filter(entry => !previous.some(other => other.id === entry.id && other.kind === entry.kind)),
    ] : group);
  }

  function acceptSelection(next) {
    if (next.length === 1 && next[0].kind === 'item') {
      const selected = floor.items.find(entry => entry.id === next[0].id);
      if (selected?.groupId) {
        setSelection(floor.items.filter(entry => entry.groupId === selected.groupId).map(entry => ({ kind: 'item', id: entry.id })));
        return;
      }
    }
    setSelection(next);
  }

  function roomAction(action, room) {
    if (action === 'rename') { setModal({ type: 'room-name', room }); return; }
    const affected = floor.items.filter(item => !item.locked && (item.roomId === room.id || item.roomId === undefined &&
      roomAtPoint(floor, { x: item.x + item.width / 2, y: item.y + item.depth / 2 })?.id === room.id)).length;
    setModal({ type: 'confirm', title: 'Clear furniture from ' + room.name + '?',
      message: 'Remove ' + affected + ' unlocked objects from this room. You can undo the change.',
      submit: () => { changeFloor('Clear room furniture', level => clearRoom(level, room.id)); setSelection([]); } });
  }

  function deleteSelection() {
    const selected = refs.filter(ref => !ref.entity.locked);
    if (!selected.length) return;
    const apply = () => {
      changeFloor(selected.length === 1 ? 'Delete ' + selected[0].kind : 'Delete selected elements',
        level => selected.reduce((previous, ref) => deleteEntity(previous, ref.kind, ref.id), level));
      setSelection([]);
    };
    if (selected.length > 1 || selected.some(ref => ['wall', 'room'].includes(ref.kind))) {
      setModal({ type: 'confirm', title: 'Delete selected elements?', message: 'Remove the selected elements and any openings on selected walls. You can undo the deletion.', submit: apply });
    } else run(apply);
  }

  function duplicateSelection() {
    const selected = refs.filter(ref => ref.kind === 'item' && !ref.entity.locked);
    if (!selected.length) return;
    run(() => {
      let created;
      changeFloor('Duplicate objects', level => {
        const next = duplicateItems(level, selected.map(ref => ref.entity), options.gridStep);
        created = next.items.slice(level.items.length).map(item => ({ kind: 'item', id: item.id }));
        return next;
      });
      setSelection(created);
    });
  }

  function transformSelected(label, change) {
    const selected = refs.filter(ref => ref.kind === 'item' && !ref.entity.locked);
    if (selected.length) run(() => changeFloor(label, level => selected.reduce((next, ref) =>
      updateEntity(next, 'item', ref.id, change(ref.entity, level)), level)));
  }

  function layerOrder(itemId, direction) {
    changeFloor('Change stacking order', level => {
      const items = [...level.items];
      const from = items.findIndex(item => item.id === itemId);
      const index = from + direction;
      if (from < 0 || index < 0 || index >= items.length) return level;
      const [item] = items.splice(from, 1);
      items.splice(index, 0, item);
      return { ...level, items: items.map((entry, order) => ({ ...entry, zIndex: order + 1 })) };
    });
  }

  function moveSelection(dx, dy) {
    transformSelected('Move selected objects', item => ({ x: item.x + dx, y: item.y + dy }));
  }

  function stepHistory(direction) {
    workspace[direction]();
    setSelection([]);
    setTool('select');
    setPlacement(null);
  }

  useEffect(() => {
    function onKey(event) {
      const key = event.key.toLowerCase();
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const target = event.target;
      const editing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      const command = event.metaKey || event.ctrlKey;
      if (command && key === 's') { event.preventDefault(); void workspace.persist(); return; }
      if (editing || event.altKey) return;
      if (isometric) {
        if (key === 'escape') setIsometric(false);
        if (!command && key === 'f') camera('fit');
        return;
      }
      if (!command && key === 'f' && event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) toggleFocus();
        return;
      }
      if (!command && key === 'escape' && panel) { setPanel(null); return; }
      if (command && (key === 'z' || key === 'y')) {
        event.preventDefault();
        stepHistory(key === 'y' || event.shiftKey ? 'redo' : 'undo');
      } else if (command && key === 'd') {
        event.preventDefault();
        duplicateSelection();
      } else if (!command && key === 'escape') {
        chooseTool('select');
        if (tool === 'select') setSelection([]);
      } else if (!command && toolShortcuts.has(key)) {
        event.preventDefault(); chooseTool(toolShortcuts.get(key));
      } else if (!command && key === 'f') {
        event.preventDefault(); camera('fit');
      } else if (!command && key === '?') {
        event.preventDefault(); setModal({ type: 'help' });
      } else if (!command && key === 'r' && refs.length && !isometric) {
        event.preventDefault(); transformSelected('Rotate objects', item => ({ rotation: (item.rotation + 90) % 360 }));
      } else if (!command && ['delete', 'backspace'].includes(key) && refs.length && !isometric) {
        event.preventDefault(); deleteSelection();
      } else if (!command && key.startsWith('arrow') && refs.length && !isometric) {
        const delta = event.shiftKey ? options.gridStep : 10;
        const movement = { arrowleft: [-delta, 0], arrowright: [delta, 0], arrowup: [0, -delta], arrowdown: [0, delta] }[key];
        if (movement) { event.preventDefault(); moveSelection(...movement); }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function doExport(exportOptions) {
    const result = await exportProject(project, exportOptions);
    notify('Downloaded ' + result.filename);
    return result;
  }

  function choosePlacement(entry) {
    setPlacement(entry);
    setTool('place');
    setIsometric(false);
    setSelection([]);
    setPanel(null);
  }

  function changeFavorite(entryId) {
    setFavorites(favorites.includes(entryId) ? favorites.filter(entry => entry !== entryId) : [...favorites, entryId]);
  }

  function togglePanel(next) { showPanel(next, !visible(next)); }

  let dialog;
  if (modal?.type === 'project-name') dialog = <NameDialog title="Rename project" label="Project name" initial={project.name} onClose={closeModal} onSubmit={name => {
    workspace.commit('Rename project', latest => ({ ...latest, name })); closeModal();
  }} />;
  if (modal?.type === 'floor-name') dialog = <NameDialog title={modal.level ? 'Rename floor' : 'Add floor'} label="Floor name"
    initial={modal.level?.name ?? 'Floor ' + (project.floors.length + 1)} action={modal.level ? 'Rename floor' : 'Add floor'} onClose={closeModal} onSubmit={name => {
      if (modal.level) changeFloor('Rename floor', level => ({ ...level, name }), modal.level.id);
      else {
        const next = createFloor(name);
        workspace.commit('Add floor', latest => ({ ...latest, activeFloorId: next.id, floors: [...latest.floors, next] }));
        setSelection([]); camera('fit');
      }
      closeModal();
    }} />;
  if (modal?.type === 'room-name') dialog = <NameDialog title="Rename room" label="Room name"
    initial={modal.room.name} onClose={closeModal} onSubmit={name => { run(() => patchEntity('room', modal.room.id, { name }, 'Rename room')); closeModal(); }} />;
  if (modal?.type === 'room-preset') dialog = <RoomPreset onClose={closeModal} onInsert={(starter, furnished) => {
    run(() => {
      changeFloor('Insert room preset', level => insertRoomStarter(level, starter, undefined, furnished));
      camera('fit');
      closeModal();
    });
  }} />;
  if (modal?.type === 'confirm') dialog = <ConfirmDialog title={modal.title} message={modal.message} onClose={closeModal}
    onConfirm={() => { closeModal(); run(modal.submit); }} />;
  if (modal?.type === 'settings') dialog = <Settings project={project} options={options} onClose={closeModal} onApply={draft => {
    workspace.commit('Change project settings', latest => ({ ...latest, units: draft.units, currency: draft.currency,
      floors: latest.currency === draft.currency ? latest.floors : latest.floors.map(level => ({ ...level,
        items: level.items.map(item => item.costMinor == null ? item : ({ ...item,
          costMinor: Math.round(item.costMinor / currencyScale(latest.currency) * currencyScale(draft.currency)) })),
      })),
      settings: { ...latest.settings, gridStep: draft.gridStep, gridEnabled: draft.grid, snapToGrid: draft.snap,
        northAngle: draft.northAngle, dimensionPrecision: draft.dimensionPrecision },
    }));
    setPreferences({ showMinimap: draft.showMinimap });
    closeModal();
  }} />;
  if (modal?.type === 'export') dialog = <ExportDialog project={project} onClose={closeModal} onExport={doExport}
    initialFormat={modal.initialFormat} initialScope={modal.initialScope} />;
  if (modal?.type === 'share') dialog = <ShareDialog onClose={closeModal} onExport={doExport}
    onConfigureExport={() => setModal({ type: 'export', initialFormat: 'pdf', initialScope: 'project' })} />;
  if (modal?.type === 'costs') dialog = <Modal title="Cost estimate" onClose={closeModal} wide>
    <Costs project={project} onPrice={(floorId, itemId, costMinor) => patchEntity('item', itemId, { costMinor }, 'Edit unit cost', floorId)}
      onExport={(format, scope) => { void doExport({ format, scope }).catch(error => notify(error.message, 'error')); }} />
  </Modal>;
  if (modal?.type === 'help') dialog = <Shortcuts onClose={closeModal} />;
  if (modal?.type === 'save-error') dialog = <Modal title={view.status === 'conflict' ? 'This project changed in another tab' : 'Project could not be saved'} onClose={closeModal}>
    <p>{view.error || 'Your edits are still open.'}</p>
    <div className="dialog-actions">
      <button className="button" onClick={() => { void doExport({ format: 'json', scope: 'project' }).catch(error => notify(error.message, 'error')); }}>Download recovery file</button>
      <button className="button primary" onClick={() => onCopy(project)}>Save as new copy</button>
    </div>
  </Modal>;

  const toolGroups = [
    tools.filter(entry => ['select', 'pan'].includes(entry.id)),
    tools.filter(entry => ['wall', 'room', 'door', 'window'].includes(entry.id)),
    tools.filter(entry => ['measure', 'dimension', 'text'].includes(entry.id)),
  ];

  return <>
    <header className="project-bar">
      <div className="project-identity">
        <Brand onClick={async () => { if (await workspace.persist()) onHome(); else setModal({ type: 'save-error' }); }} />
        <span className="bar-divider" />
        <button className="project-name" title="Rename project" onClick={() => setModal({ type: 'project-name' })}>{project.name}<ChevronDown size={13} /></button>
        <button className={'save-state ' + view.status} onClick={() => {
          if (view.status === 'conflict' || view.status === 'error') setModal({ type: 'save-error' });
          else void workspace.persist();
        }} title={view.error || 'Save now'} aria-label={statusLabels[view.status] + '. Save now'}>
          {view.status === 'saved' ? <Check size={13} /> : ['error', 'conflict'].includes(view.status) ? <CircleAlert size={14} /> : <span className="status-dot" />}
          <span role="status">{statusLabels[view.status]}</span>
        </button>
      </div>
      <div className="mode-switch" role="group" aria-label="View mode">
        <button type="button" aria-label="2D Plan" aria-pressed={!isometric && !furnished} onClick={() => { setIsometric(false); setFurnished(false); }}>
          <Layers size={14} /><span>2D Plan</span>
        </button>
        <button type="button" aria-label="Furnished" aria-pressed={!isometric && furnished} onClick={() => { setIsometric(false); setFurnished(true); }}>
          <Armchair size={15}/><span>Furnished</span>
        </button>
        <button type="button" aria-label="Isometric" aria-pressed={isometric} onClick={() => { chooseTool('select'); setPanel(null); setIsometric(true); }}>
          <Box size={14} /><span>Isometric</span>
        </button>
      </div>
      <div className="bar-actions">
        <button className="button costs-button" onClick={() => setModal({ type: 'costs' })}>
          <Calculator size={15} /><span>Costs</span>
        </button>
        <button className="button share-button" onClick={() => setModal({ type: 'share' })} aria-label="Share"><Share2 size={15} /><span>Share</span></button>
        <button className="button primary" aria-label="Export" onClick={() => setModal({ type: 'export' })}><ArrowDownToLine size={15} /><span>Export</span></button>
      </div>
    </header>
    {isometric ? <nav className="model-bar" aria-label="Isometric preview">
      <button className="button" onClick={() => setIsometric(false)}>Return to 2D</button>
      <span>Drag to orbit · Scroll or pinch to zoom · Right-drag to pan</span>
      {project.floors.length > 1 ? <select aria-label="Preview floor" value={floor.id} onChange={event=>switchFloor(event.target.value)}>
        {project.floors.map(level=><option key={level.id} value={level.id}>{level.name}</option>)}
      </select> : <strong>{floor.name}</strong>}
    </nav> : <nav className="toolbar" aria-label="Drawing tools">
      <button className="icon-button responsive-panel-toggle" aria-label="Toggle library and floors" aria-controls="library-panel" title={visible('left') ? 'Collapse library' : 'Show library'} aria-expanded={visible('left')} onClick={() => togglePanel('left')}><PanelLeft size={18} /><span>Library</span></button>
      <div className="tool-scroll">
        {toolGroups.map((group, index) => (
          <div className="tool-group" key={index}>
            {group.map(entry => {
              const Icon = toolIcons[entry.id];
              return (
                <button key={entry.id} className={'tool-button' + activeClass(tool === entry.id)}
                  aria-label={entry.title} title={entry.title + ' (' + entry.key + ')'} aria-pressed={tool === entry.id} onClick={() => chooseTool(entry.id)}>
                  <Icon size={16} /><span>{entry.title}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="toolbar-end">
        <button className="icon-button" title={view.undoLabel ? 'Undo ' + view.undoLabel : 'Undo (Ctrl+Z)'} aria-label="Undo" disabled={!view.canUndo} onClick={() => stepHistory('undo')}><Undo2 size={18} /></button>
        <button className="icon-button" title={view.redoLabel ? 'Redo ' + view.redoLabel : 'Redo (Ctrl+Y)'} aria-label="Redo" disabled={!view.canRedo} onClick={() => stepHistory('redo')}><Redo2 size={18} /></button>
        <span className="bar-divider" />
        <button type="button" className={'toolbar-pill' + (options.grid ? ' active-toggle' : '')}
          onClick={() => workspace.commit('Toggle grid', latest => ({ ...latest, settings: { ...latest.settings, gridEnabled: !options.grid } }))}
          title="Toggle drawing grid" aria-pressed={options.grid}>
          <Grid3X3 size={14} /><span>Grid</span>
        </button>
        <button type="button" className={'toolbar-pill' + (options.showMinimap && !focusMode ? ' active-toggle' : '')}
          onClick={() => { if (focusMode) setFocusMode(false); setPreferences({ ...preferences, showMinimap: focusMode || !options.showMinimap }); }}
          title="Toggle minimap" aria-pressed={options.showMinimap && !focusMode}>
          <MapIcon size={14} /><span>Map</span>
        </button>
        <button className="icon-button" title="Project settings" aria-label="Settings" onClick={() => setModal({ type: 'settings' })}><Settings2 size={17} /></button>
        <button className="icon-button" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" onClick={() => setModal({ type: 'help' })}><CircleHelp size={17} /></button>
        <button className="icon-button focus-toggle" aria-label="Focus mode" aria-pressed={focusMode}
          aria-keyshortcuts="Shift+F" title={(focusMode ? 'Restore workspace' : 'Focus mode') + ' (Shift+F)'} onClick={toggleFocus}>
          {focusMode ? <Shrink size={18}/> : <Expand size={18}/>}<span>{focusMode ? 'Restore' : 'Focus'}</span>
        </button>
        <button className="icon-button model-shortcut" title="Isometric" aria-label="Open 3D view" onClick={()=>{ chooseTool("select"); setPanel(null); setIsometric(true); }}><Box size={17}/></button>
        <button className="icon-button responsive-panel-toggle" aria-label="Toggle properties" aria-controls="properties-panel" title={visible('right') ? 'Collapse properties' : 'Show properties'} aria-expanded={visible('right')} onClick={() => togglePanel('right')}><PanelRight size={18} /><span>Properties</span></button>
        <Menu label="More actions">
          <button onClick={() => { setPanelTab('layers'); showPanel('left',true); }}><Layers size={16} />Layers</button>
          <button onClick={() => setModal({ type: 'costs' })}><FileDown size={16} />Cost estimate</button>
          <button onClick={() => { setFurnished(!furnished); setIsometric(false); }}><Armchair size={16}/>{furnished ? 'Show 2D plan' : 'Show furnished view'}</button>
          <button onClick={() => { chooseTool('select'); setPanel(null); setIsometric(!isometric); }}><Box size={16} />{isometric ? 'Return to 2D' : 'Isometric preview'}</button>
          <button disabled={project.floors.length < 2} onClick={() => setShowReference(!showReference)}><Layers size={16} />{showReference ? 'Hide reference floor' : 'Show reference floor'}</button>
          <button onClick={() => workspace.commit('Toggle grid', latest => ({ ...latest, settings: { ...latest.settings, gridEnabled: !options.grid } }))}><Grid3X3 size={16} />{options.grid ? 'Hide grid' : 'Show grid'}</button>
          <button onClick={() => setModal({ type: 'settings' })}><Settings2 size={16} />Settings</button>
          <button onClick={() => setModal({ type: 'help' })}><CircleHelp size={16} />Keyboard shortcuts</button>
        </Menu>
      </div>
    </nav>}
    <main className={'editor-workspace'+(isometric?' touring':'')} id="main-content"
      data-left={visible('left')} data-right={visible('right')} data-focus={focusMode && !isometric}>
      {isometric && <React.Suspense fallback={<div className="model-message">Building room…</div>}>
        <Isometric floor={floor} action={cameraAction}/>
      </React.Suspense>}
      {panel && <button className="panel-backdrop" aria-label="Close sidebar" onClick={() => setPanel(null)} />}
      <aside id="library-panel" className={'left-panel panel' + activeClass(panel === 'left')} aria-label="Floors and library">
        <FloorPanel project={project} floor={floor} selection={selection} onFloor={switchFloor} onFloorAction={floorAction}
          onSelect={selectEntity} onRoomAction={roomAction} onPreset={() => setModal({ type: 'room-preset' })}
          onPatch={(...args) => run(() => patchEntity(...args))} panelTab={panelTab} onPanelTab={setPanelTab}
          placement={placement} onPlace={choosePlacement} favorites={favorites} onFavorite={changeFavorite} onClose={() => showPanel("left", false)} />
      </aside>
      <section className="drawing-region" aria-label="Drawing workspace">
        <PlanCanvas review={review} reviewControls={tool === 'select' && !isometric &&
          <ReviewControls review={review} onApply={applyRepair}
            onNavigate={(level,point) => {
              switchFloor(level.id);
              setSelection([]);
              camera('focus', point);
            }}
            onEdit={ref => { selectEntity(ref); showPanel('right',true); }} />}
          furnished={furnished} project={project} floor={floor} referenceFloor={referenceFloor || null} tool={tool} placement={placement}
          selection={refs.map(({ kind, id: entityId }) => ({ kind, id: entityId }))} onSelectionChange={acceptSelection}
          onToolChange={chooseTool} onCommit={(nextFloor, label) => changeFloor(label, () => nextFloor, nextFloor.id)}
          onStatus={(message, type) => { if (typeof message === 'string') notify(message, type); }}
          grid={options.grid} snap={options.snap} gridStep={options.gridStep}
          showMinimap={options.showMinimap && !focusMode} showAreas={showAreas} cameraAction={isometric ? null : cameraAction}
          onToggleSnap={() => workspace.commit('Toggle snap', latest => ({ ...latest, settings: { ...latest.settings, snapToGrid: !options.snap } }))}
          onToggleAreas={() => setShowAreas(value => !value)} />
        {tool === 'select' && !isometric && !referenceFloor &&
          [floor.rooms, floor.walls, floor.items, floor.openings, floor.dimensions, floor.texts].every(list => !list.length) &&
          <div className="first-room">
            <svg viewBox="0 0 170 105" aria-hidden="true">
              <path d="M20 87V16H148V87H74M43 87H20" stroke="#26392e" strokeWidth="5" fill="#fffdf6" pathLength="1"/>
              <path d="M43 87V56Q74 56 74 87M92 16V53H148" stroke="#26392e" strokeWidth="2" fill="none"/>
              <path d="M13 13H3M13 90H3M8 13V90" stroke="#447962"/>
              <g transform="rotate(36 136 63)" stroke="#302d26" strokeWidth="2">
                <path d="M130 14H142V86L136 99 130 86Z" fill="#ffdb59"/>
                <path d="M130 14V7H142V14Z" fill="#e29972"/>
                <path d="M130 86H142M136 14V86M134 95H138"/>
              </g>
            </svg>
            <h2>Start with a room.</h2>
            <p>Draw two opposite corners or pick a ready-made layout.</p>
            <div className="button-row">
              <button className="button primary" onClick={() => chooseTool('room')}>Draw a room</button>
              <button className="button" onClick={() => setModal({type:'room-preset'})}>Room presets</button>
            </div>
          </div>}
      </section>
      <aside id="properties-panel" className={'right-panel panel' + activeClass(panel === 'right')} aria-label="Properties inspector">
        <div className="panel-tabs"><h2>Properties</h2>
          {!isometric && (refs.length > 0 || tool !== 'select') && <button className="button compact" onClick={() => { setSelection([]); chooseTool('select'); }}>Done</button>}<button className="icon-button panel-close" aria-label="Close properties" title="Collapse properties" onClick={() => showPanel("right", false)}><PanelRightClose size={18} /></button></div>
        <Inspector applyFinishes={applyFinishes} project={project} floor={floor} selection={selection} tool={tool} placement={placement}
            onCommit={(next, label) => changeFloor(label, () => next, next.id)}
            onPatch={(kind, key, patch, label) => {
              const edit = () => patchEntity(kind, key, patch, label);
              if (kind === 'opening' && ('hinge' in patch || 'swing' in patch || 'type' in patch)) return run(edit);
              return edit();
            }}
            onDelete={deleteSelection} onDuplicate={duplicateSelection} onLayer={layerOrder}
            selectRoom={selectEntity} onLocate={ref => locateEntity(ref.kind, ref.entity)} onToolSelect={startWithTool}
            onGroup={clear => { const groupId = clear ? undefined : id(); transformSelected(clear ? 'Ungroup objects' : 'Group objects', () => ({ groupId })); }} />
      </aside>
    </main>
    {dialog}
  </>;
}

function RoomPreset({ onClose, onInsert }) {
  const entries = ROOM_STARTERS;
  const [starter, setStarter] = useState(entries[0]?.id ?? 'room');
  const [furnished, setFurnished] = useState(true);
  const preview = React.useMemo(() => insertRoomStarter(createFloor('Preview'), starter, undefined, furnished), [starter, furnished]);
  return <Modal title="Insert room preset" onClose={onClose}>
    <form className="fields" onSubmit={event => { event.preventDefault(); onInsert(starter, furnished); }}>
      <label className="field"><span>Room type</span><select value={starter} onChange={event => setStarter(event.target.value)}>
        {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <div className="room-sample" key={starter+furnished}>
        <TemplatePreview id={starter} floor={preview}/>
      </div>
      <label className="checkbox-row"><input type="checkbox" checked={furnished} onChange={event => setFurnished(event.target.checked)} />Include furniture</label>
      <p className="small muted">The room is placed next to the existing drawing and can be edited on the canvas.</p>
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary">Insert room</button></div>
    </form>
  </Modal>;
}

function Shortcuts({ onClose }) {
  return <Modal title="Keyboard shortcuts" onClose={onClose}>
    <dl className="shortcut-list">{tools.map(entry => <div key={entry.id}><dt>{entry.title}</dt><dd><kbd>{entry.key}</kbd></dd></div>)}
      <div><dt>Focus mode</dt><dd><kbd>Shift</kbd> + <kbd>F</kbd></dd></div>
      <div><dt>Fit drawing</dt><dd><kbd>F</kbd></dd></div><div><dt>Rotate object</dt><dd><kbd>R</kbd></dd></div>
      <div><dt>Nudge object</dt><dd><kbd>Arrows</kbd> or <kbd>Shift</kbd> + <kbd>Arrows</kbd></dd></div>
      <div><dt>Save now</dt><dd><kbd>Ctrl / ⌘</kbd> + <kbd>S</kbd></dd></div>
      <div><dt>Undo / redo</dt><dd><kbd>Ctrl / ⌘</kbd> + <kbd>Z</kbd> / <kbd>Shift Z</kbd></dd></div>
      <div><dt>Duplicate</dt><dd><kbd>Ctrl / ⌘</kbd> + <kbd>D</kbd></dd></div>
      <div><dt>Cancel or deselect</dt><dd><kbd>Esc</kbd></dd></div>
    </dl>
  </Modal>;
}
