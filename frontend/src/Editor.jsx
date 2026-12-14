import React, { useEffect, useState } from 'react';
import {
  ArrowDown, ArrowDownToLine, ArrowUp, Box, Calculator, Check, ChevronDown, CircleAlert, CircleHelp, Copy,
  DoorOpen, Ellipsis, FileDown, Grid3X3, Layers, Map as MapIcon, Maximize, MousePointer2, Move, PanelLeft,
  PanelRight, Pencil, Plus, Redo2, Ruler, ScanLine, Settings2, Share2, Square, Trash2, Type, Undo2, X,
} from 'lucide-react';
import PlanCanvas from './PlanCanvas.jsx';
import {
  activeFloor, addItem, clearRoom, cloneFloor, createFloor, deleteEntity, id, replaceFloor, roomAtPoint, updateEntity,
} from './planner/model.ts';
import { insertRoomStarter, ROOM_STARTERS } from './planner/templates.ts';
import { exportProject } from './planner/export.js';
import { currencyScale, tools, toolShortcuts } from './planner/controls.js';
import { Costs, ExportDialog, FloorLayers, Inspector, Library, Modal, Settings, ShareDialog, selectedEntities } from './PlannerPanels.jsx';
import { Brand, ConfirmDialog, NameDialog } from './ProjectHome.jsx';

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

function Menu({ label, children }) {
  return <details className="small-menu">
    <summary className="icon-button" aria-label={label}><Ellipsis size={18} /></summary>
    <div className="popup-menu" onClick={event => { event.currentTarget.closest('details').open = false; }}>{children}</div>
  </details>;
}

function FloorPanel({ project, floor, selection, onFloor, onFloorAction, onSelect, onRoomAction, onPreset, onPatch, placement, onPlace, favorites, onFavorite, onClose, panelTab, onPanelTab }) {
  return <>
    <div className="panel-tabs">
      <button className={'tab-button' + activeClass(panelTab === 'design')} aria-pressed={panelTab === 'design'} onClick={() => onPanelTab('design')}>Design</button>
      <button className={'tab-button' + activeClass(panelTab === 'layers')} aria-pressed={panelTab === 'layers'} onClick={() => onPanelTab('layers')}>Layers</button>
      <button className="icon-button panel-close" aria-label="Close left panel" onClick={onClose}><X size={17} /></button>
    </div>
    {panelTab === 'design' ? <>
      <section className="panel-section floor-panel">
        <div className="section-heading"><h2>Floors</h2><button className="icon-button" aria-label="Add floor" onClick={() => onFloorAction('add')}><Plus size={17} /></button></div>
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
  const [panelTab, setPanelTab] = useState('design');
  const [isometric, setIsometric] = useState(false);
  const [showReference, setShowReference] = useState(false);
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

  function camera(type) { setCameraAction({ id: id(), type }); }

  function run(action) {
    try { return action(); }
    catch (error) { notify(error.message, 'error'); return undefined; }
  }

  function changeFloor(label, rule, targetId = floor.id) {
    workspace.commit(label, latest => {
      const original = latest.floors.find(level => level.id === targetId);
      return original ? replaceFloor(latest, rule(original)) : latest;
    });
  }

  function patchEntity(kind, entityId, patch, label, targetId) {
    changeFloor(label, level => updateEntity(level, kind, entityId, patch), targetId);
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
    const groups = new Map();
    const created = [];
    run(() => {
      changeFloor('Duplicate objects', level => selected.reduce((next, { entity }) => {
        const { id: previousId, ...copy } = entity;
        if (copy.groupId) {
          if (!groups.has(copy.groupId)) groups.set(copy.groupId, id());
          copy.groupId = groups.get(copy.groupId);
        }
        copy.x += options.gridStep;
        copy.y += options.gridStep;
        if (entity.roomId !== null) copy.roomId = roomAtPoint(level, { x: copy.x + copy.width / 2, y: copy.y + copy.depth / 2 })?.id;
        const result = addItem(next, copy);
        created.push({ kind: 'item', id: result.items.at(-1).id });
        return result;
      }, level));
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

  function togglePanel(next) { setPanel(previous => previous === next ? null : next); }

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
  if (modal?.type === 'export') dialog = <ExportDialog project={project} onClose={closeModal} onExport={doExport} />;
  if (modal?.type === 'share') dialog = <ShareDialog onClose={closeModal} onExport={doExport} />;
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
        <button type="button" aria-pressed={!isometric} onClick={() => setIsometric(false)}>
          <Layers size={14} /><span>2D Plan</span>
        </button>
        <button type="button" aria-pressed={isometric} onClick={() => { chooseTool('select'); setIsometric(true); }}>
          <Box size={14} /><span>Isometric</span>
        </button>
      </div>
      <div className="bar-actions">
        <button className="button costs-button" onClick={() => setModal({ type: 'costs' })} aria-label="Cost estimate">
          <Calculator size={15} /><span>Costs</span>
        </button>
        <button className="button share-button" onClick={() => setModal({ type: 'share' })} aria-label="Share"><Share2 size={15} /><span>Share</span></button>
        <button className="button primary" onClick={() => setModal({ type: 'export' })}><ArrowDownToLine size={15} /><span>Export</span></button>
      </div>
    </header>
    <nav className="toolbar" aria-label="Drawing tools">
      <button className="icon-button responsive-panel-toggle" aria-label="Toggle library and floors" aria-expanded={panel === 'left'} onClick={() => togglePanel('left')}><PanelLeft size={18} /></button>
      <div className="tool-scroll">
        {toolGroups.map((group, index) => (
          <div className="tool-group" key={index}>
            {group.map(entry => {
              const Icon = toolIcons[entry.id];
              return (
                <button key={entry.id} className={'tool-button' + activeClass(tool === entry.id)}
                  title={entry.title + ' (' + entry.key + ')'} aria-pressed={tool === entry.id} onClick={() => chooseTool(entry.id)}>
                  <Icon size={16} /><span>{entry.title}</span><kbd className="tool-shortcut" aria-hidden="true">{entry.key}</kbd>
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
        <button type="button" className={'toolbar-pill' + (options.showMinimap ? ' active-toggle' : '')}
          onClick={() => setPreferences({ ...preferences, showMinimap: !options.showMinimap })}
          title="Toggle minimap" aria-pressed={options.showMinimap}>
          <MapIcon size={14} /><span>Map</span>
        </button>
        <button className="icon-button" title="Project settings" aria-label="Settings" onClick={() => setModal({ type: 'settings' })}><Settings2 size={17} /></button>
        <button className="icon-button" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" onClick={() => setModal({ type: 'help' })}><CircleHelp size={17} /></button>
        <button className="icon-button responsive-panel-toggle" aria-label="Toggle properties" aria-expanded={panel === 'right'} onClick={() => togglePanel('right')}><PanelRight size={18} /></button>
        <Menu label="More actions">
          <button onClick={() => { setPanelTab('layers'); setPanel('left'); }}><Layers size={16} />Layers</button>
          <button onClick={() => setModal({ type: 'costs' })}><FileDown size={16} />Cost estimate</button>
          <button onClick={() => { chooseTool('select'); setIsometric(!isometric); }}><Box size={16} />{isometric ? 'Return to 2D' : 'Isometric preview'}</button>
          <button disabled={project.floors.length < 2} onClick={() => setShowReference(!showReference)}><Layers size={16} />{showReference ? 'Hide reference floor' : 'Show reference floor'}</button>
          <button onClick={() => workspace.commit('Toggle grid', latest => ({ ...latest, settings: { ...latest.settings, gridEnabled: !options.grid } }))}><Grid3X3 size={16} />{options.grid ? 'Hide grid' : 'Show grid'}</button>
          <button onClick={() => setModal({ type: 'settings' })}><Settings2 size={16} />Settings</button>
          <button onClick={() => setModal({ type: 'help' })}><CircleHelp size={16} />Keyboard shortcuts</button>
        </Menu>
      </div>
    </nav>
    <main className="editor-workspace" id="main-content">
      {panel && <button className="panel-backdrop" aria-label="Close sidebar" onClick={() => setPanel(null)} />}
      <aside className={'left-panel panel' + activeClass(panel === 'left')} aria-label="Floors and library">
        <FloorPanel project={project} floor={floor} selection={selection} onFloor={switchFloor} onFloorAction={floorAction}
          onSelect={selectEntity} onRoomAction={roomAction} onPreset={() => setModal({ type: 'room-preset' })}
          onPatch={(...args) => run(() => patchEntity(...args))} panelTab={panelTab} onPanelTab={setPanelTab}
          placement={placement} onPlace={choosePlacement} favorites={favorites} onFavorite={changeFavorite} onClose={() => setPanel(null)} />
      </aside>
      <section className="drawing-region" aria-label="Drawing workspace">
        <PlanCanvas project={project} floor={floor} referenceFloor={referenceFloor || null} tool={tool} placement={placement}
          selection={refs.map(({ kind, id: entityId }) => ({ kind, id: entityId }))} onSelectionChange={acceptSelection}
          onToolChange={chooseTool} onCommit={(nextFloor, label) => run(() => changeFloor(label, () => nextFloor, nextFloor.id))}
          onStatus={(message, type) => { if (typeof message === 'string') notify(message, type); }}
          grid={options.grid} snap={options.snap} gridStep={options.gridStep}
          showMinimap={options.showMinimap} showAreas={showAreas} isometric={isometric} cameraAction={cameraAction}
          onToggleSnap={() => workspace.commit('Toggle snap', latest => ({ ...latest, settings: { ...latest.settings, snapToGrid: !options.snap } }))}
          onToggleAreas={() => setShowAreas(value => !value)} />
      </section>
      <aside className={'right-panel panel' + activeClass(panel === 'right')} aria-label="Properties inspector">
        <div className="panel-tabs"><h2>Properties</h2><button className="icon-button panel-close" aria-label="Close properties" onClick={() => setPanel(null)}><X size={17} /></button></div>
        {isometric ? <section className="panel-section"><h2>Isometric preview</h2><p className="muted small">Return to the 2D view to edit the plan.</p>
          <button className="button" onClick={() => setIsometric(false)}>Return to 2D</button></section> :
          <Inspector project={project} floor={floor} selection={selection} tool={tool} placement={placement}
            onCommit={(next, label) => changeFloor(label, () => next, next.id)} onPatch={patchEntity}
            onDelete={deleteSelection} onDuplicate={duplicateSelection} onLayer={layerOrder}
            onGroup={clear => { const groupId = clear ? undefined : id(); transformSelected(clear ? 'Ungroup objects' : 'Group objects', () => ({ groupId })); }} />}
      </aside>
    </main>
    {dialog}
  </>;
}

function RoomPreset({ onClose, onInsert }) {
  const entries = ROOM_STARTERS;
  const [starter, setStarter] = useState(entries[0]?.id ?? 'room');
  const [furnished, setFurnished] = useState(true);
  return <Modal title="Insert room preset" onClose={onClose}>
    <form className="fields" onSubmit={event => { event.preventDefault(); onInsert(starter, furnished); }}>
      <label className="field"><span>Room type</span><select value={starter} onChange={event => setStarter(event.target.value)}>
        {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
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
      <div><dt>Fit drawing</dt><dd><kbd>F</kbd></dd></div><div><dt>Rotate object</dt><dd><kbd>R</kbd></dd></div>
      <div><dt>Nudge object</dt><dd><kbd>Arrows</kbd> or <kbd>Shift</kbd> + <kbd>Arrows</kbd></dd></div>
      <div><dt>Save now</dt><dd><kbd>Ctrl / ⌘</kbd> + <kbd>S</kbd></dd></div>
      <div><dt>Undo / redo</dt><dd><kbd>Ctrl / ⌘</kbd> + <kbd>Z</kbd> / <kbd>Shift Z</kbd></dd></div>
      <div><dt>Duplicate</dt><dd><kbd>Ctrl / ⌘</kbd> + <kbd>D</kbd></dd></div>
      <div><dt>Cancel or deselect</dt><dd><kbd>Esc</kbd></dd></div>
    </dl>
  </Modal>;
}
