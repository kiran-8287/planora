import { ProjectIssues } from './LayoutReview.jsx';
import { Reveal, CapabilitiesSection } from './Workshop.jsx';
import ApartmentPreview from './ApartmentPreview.jsx';
import React, { useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Copy, FileUp, FolderOpen, Layers, Plus, Search, Trash2,
} from 'lucide-react';
import { Modal } from './PlannerPanels.jsx';
import { readLegacyServerProjects } from './planner/storage.js';
import { formatArea, roomArea } from './planner/model.ts';
import { innerRoomPoints } from './planner/geometry.ts';
import { starterFloor } from './planner/templates.ts';
import { DrawingScene, drawingBounds } from './DrawingScene.jsx';

const starters = [
  ['blank', 'Blank plan', 'Draw from a clean measured canvas'],
  ['1bhk', '1BHK apartment', 'One bath, separate kitchen and laundry'],
  ['2bhk', '2BHK apartment', 'Two double bedrooms, two baths and a utility room'],
  ['3bhk', '3BHK apartment', 'Two baths, a study bedroom and dining for six'],
  ['apartment', 'One-bedroom apartment', 'Open living and dining with a separate bedroom'],
  ['studio', 'Studio', 'A bookshelf divides the bed from the lounge'],
  ['room', 'Single room', 'A measured 4.2 × 3.6 m rectangle'],
  ['living', 'Living room', 'Facing chairs and a sofa around a shared table'],
  ['bedroom', 'Bedroom', 'King bed, sliding wardrobe and a low dresser'],
  ['kitchen', 'Kitchen', 'Window sink and island with a 1.28 m work aisle'],
  ['bathroom', 'Bathroom', 'Separate bath and shower with a side vanity'],
  ['office', 'Office', 'Window desk with a separate reading corner'],
  ['dining', 'Dining room', 'Four seats, a sideboard and a display cabinet'],
  ['kids', 'Kids room', 'A study desk by the window and open play space'],
  ['hallway', 'Hallway', 'Coat storage and a bench along one wall'],
];

// Preview geometry is read-only. Creating a project still generates fresh IDs.
// Only cache built-in starters, never the user's editable floors.
const previews = new Map();
function previewFloor(id) {
  if (!previews.has(id)) previews.set(id, starterFloor(id));
  return previews.get(id);
}

const apartmentStyles = [
  { id:'classic', label:'Classic', colors:['#b66f48','#edcda5','#749e89'] },
  { id:'coastal', label:'Coastal', colors:['#478d9e','#bad9dc','#dfb986'] },
  { id:'japandi', label:'Japandi', colors:['#714b36','#dab78e','#909769'] },
];

function layoutId(base, style) {
  return base.endsWith('bhk') && style !== 'classic' ? base+'-'+style : base;
}

function StylePicker({style, onChange}) {
  return <div className="apartment-styles" role="group" aria-label="Apartment layout and style">
    {apartmentStyles.map(({id,label,colors}) => <button key={id} type="button"
      aria-pressed={style===id} onClick={()=>onChange(id)}>
      <span aria-hidden="true">{colors.map(color=><i key={color} style={{background:color}}/>)}</span>
      {label}
    </button>)}
  </div>;
}

function apartmentDescription(id, style, original) {
  if (style==='classic') return original;
  if (style==='coastal') return id==='1bhk' ? 'Open kitchen and a planted lounge balcony' :
    id==='2bhk' ? 'Island kitchen and a lounge balcony' : 'Island kitchen, writing desk and a lounge balcony';
  return id==='1bhk' ? 'Rear kitchen and a cedar bench on the balcony' :
    id==='2bhk' ? 'Galley kitchen and a tea balcony off the lounge' : 'Central dining room, desk and a tea balcony';
}

function PlanArea({floor}) {
  const balcony = floor.rooms.find(room=>room.name==='Balcony');
  const outside = balcony ? roomArea(balcony,floor) : 0;
  return <>{formatArea(floorTotalArea(floor)-outside,'metric')} indoors{outside>0 && ' + '+formatArea(outside,'metric')+' balcony'}</>;
}

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect x="6.2" y="4.5" width="2.8" height="15" fill="#20221f" />
        <rect x="6.2" y="4.5" width="5.8" height="2.8" fill="#20221f" />
        <rect x="9" y="11.35" width="9.3" height="1.7" fill="#20221f" />
        <path d="M 12 5.9 A 6.3 6.3 0 0 1 18.3 12.2" stroke="#20221f" strokeWidth="1.4" fill="none" />
      </svg>
    </span>
  );
}

export function Brand({ onClick, showTag = false }) {
  return (
    <button className="brand" onClick={onClick} aria-label="Planora projects">
      <BrandMark />
      <span>Planora</span>
      {showTag && <span className="brand-tag">2D STUDIO</span>}
    </button>
  );
}

export function NameDialog({ title, label, initial = '', action = 'Save', onClose, onSubmit }) {
  const [name, setName] = useState(initial);
  return (
    <Modal title={title} onClose={onClose}>
      <form className="fields" onSubmit={event => {
        event.preventDefault();
        if (name.trim()) onSubmit(name.trim());
      }}>
        <label className="field">
          <span>{label}</span>
          <input autoFocus value={name} onChange={event => setName(event.target.value)} required maxLength={100} />
        </label>
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={!name.trim()}>{action}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmDialog({ title, message, onClose, onConfirm }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="dialog-actions">
        <button className="button" onClick={onClose}>Cancel</button>
        <button className="button danger-solid" onClick={onConfirm}>Confirm</button>
      </div>
    </Modal>
  );
}

export function NewProject({ initial = 'blank', onClose, onCreate }) {
  const [base, initialStyle = 'classic'] = initial.split('-');
  const [starter, setStarter] = useState(base);
  const [style, setStyle] = useState(initialStyle);
  const selected = layoutId(starter,style);
  const isApartment = starter.endsWith('bhk');
  const floor = previewFloor(selected);
  const index = starters.findIndex(([value]) => value === starter);
  const [, title, description] = starters[index];
  const current = React.useRef(null);
  React.useLayoutEffect(() => {
    const radio = current.current;
    if (!radio) return;
    const option = radio.parentElement;
    const list = option.parentElement;
    function revealSelection() {
      const top = option.offsetTop;
      const bottom = top + option.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    }
    revealSelection();
    const observer = new ResizeObserver(revealSelection);
    observer.observe(list);
    return () => observer.disconnect();
  },[starter]);
  const defaultTitle = isApartment ? title + (style==='classic' ? '' : ' · '+apartmentStyles.find(s=>s.id===style).label) : starter === 'apartment'
    ? 'Oak Street Apartment'
    : starter === 'studio'
      ? 'City Studio'
      : 'Untitled project';
  const [customName, setName] = useState(null);
  const name = customName ?? defaultTitle;
  return (
    <Modal title="New project" onClose={onClose} wide>
      <form className="fields" onSubmit={event => { event.preventDefault(); if (name.trim()) onCreate(name.trim(), selected); }}>
        <label className="field">
          <span>Project name</span>
          <input autoFocus value={name} required maxLength={100} onChange={event => setName(event.target.value)} />
        </label>
        <fieldset className="starter-list">
          <legend>Choose a starting point <span>{index + 1} of {starters.length}</span></legend>
          <div className="starter-browser">
            <div className="starter-options">
              {starters.map(([value,label]) => (
                <label key={value}>
                  <input ref={starter===value ? current : null} type="radio" name="starter" value={value}
                    checked={starter===value} onChange={()=>setStarter(value)}/>
                  {label}
                </label>
              ))}
            </div>
            <figure key={starter}>
              {isApartment && <StylePicker style={style} onChange={setStyle}/>}
              <TemplatePreview key={selected} id={selected} floor={floor}/>
              <figcaption><strong>{title}</strong>{isApartment ? <PlanArea floor={floor}/> : description}</figcaption>
            </figure>
          </div>
        </fieldset>
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary">Create project</button>
        </div>
      </form>
    </Modal>
  );
}

export function LegacyDialog({ local, onClose, onImport }) {
  const [server, setServer] = useState({ projects: [], failures: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const records = [...local.projects, ...server.projects];
  const failures = local.failures.length + server.failures.length;
  return (
    <Modal title="Import previous designs" onClose={onClose}>
      <p>Import designs as new projects. Your original designs stay available for recovery.</p>
      {(error || failures > 0) && <p className="inline-error" role="alert">{error || failures + ' designs could not be read.'}</p>}
      {records.length ? (
        <ul className="import-list">
          {records.map((record, index) => (
            <li key={record.id + index}>
              <span>{record.name}</span>
              <button className="button compact" onClick={() => onImport([record])}>Import</button>
            </li>
          ))}
        </ul>
      ) : <p className="muted">No earlier designs found in this browser.</p>}
      <div className="dialog-actions">
        {import.meta.env.DEV && <button className="button" disabled={loading} onClick={async () => {
          setLoading(true); setError('');
          try { setServer(await readLegacyServerProjects()); }
          catch (problem) { setError(problem.message); }
          finally { setLoading(false); }
        }}>{loading ? 'Checking…' : 'Check local server'}</button>}
        {records.length > 1 && <button className="button primary" onClick={() => onImport(records)}>Import all</button>}
      </div>
    </Modal>
  );
}

function projectDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
    : '';
}

function floorTotalArea(floor) {
  if (!floor?.rooms?.length) return 0;
  return floor.rooms.reduce((sum, room) => sum + (room.closed === false ? 0 : roomArea(room, floor)), 0);
}

const ProjectPreview = React.memo(function ProjectPreview({ project }) {
  const floor = project.floors.find(({ id }) => id === project.activeFloorId) ?? project.floors[0];
  if (!floor) return <div className="project-preview-empty"><Layers size={22} /></div>;
  const bounds = drawingBounds(floor, { illustrated: true, showLabels: false, showDimensions: false });
  const padding = Math.max(240, Math.max(bounds.width, bounds.height) * 0.12);
  const viewBox = [
    bounds.minX - padding, bounds.minY - padding,
    Math.max(1, bounds.width + padding * 2), Math.max(1, bounds.height + padding * 2),
  ].join(' ');
  const populated = floor.walls.length || floor.rooms.length || floor.items.length;
  return (
    <div className="project-preview-art" aria-hidden="true">
      {populated ? (
        <svg className="project-preview-drawing" viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
          <DrawingScene preview floor={floor} units={project.units} showLabels={false} showDimensions={false} />
        </svg>
      ) : (
        <div className="project-preview-empty"><Layers size={22} /></div>
      )}
      <span className="project-preview-floor">{floor.name}</span>
    </div>
  );
});

function RoomSizes({floor}) {
  return <div className="room-sizes" tabIndex={0} role="region" aria-label="Room dimensions">
    <h3>Clear room sizes</h3>
    <dl>{[...floor.rooms].sort((a,b) => Number(b.name === 'Main bedroom') - Number(a.name === 'Main bedroom')).map(room => {
      const [a,b,c] = innerRoomPoints(room,floor);
      const metres = (mm) => (Math.abs(mm)/1000).toFixed(2);
      return <div key={room.id}><dt>{room.name}</dt><dd>{metres(b.x-a.x)} × {metres(c.y-b.y)} m</dd></div>;
    })}</dl>
    <p><PlanArea floor={floor}/></p>
  </div>;
}

export const TemplatePreview = React.memo(function TemplatePreview({ id, floor: supplied }) {
  const [sizes, setSizes] = useState(false);
  const floor = supplied ?? previewFloor(id);
  const populated = floor.walls.length || floor.rooms.length || floor.items.length;
  if (!populated) {
    return (
      <div className="template-preview" aria-hidden="true">

        <svg viewBox="0 0 180 110" fill="none">
          <rect x="22" y="16" width="136" height="78" rx="3" stroke="#878576" strokeWidth="1.5" strokeDasharray="4 4" />
          <path d="M90 43V67M78 55H102" stroke="#20221f" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  const bounds = drawingBounds(floor, { illustrated: true, showLabels: false, showDimensions: false });
  const pad = Math.max(240, Math.max(bounds.width, bounds.height) * 0.12);
  const viewBox = [bounds.minX - pad, bounds.minY - pad, bounds.width + pad * 2, bounds.height + pad * 2].join(' ');
  return (
    <div className="template-preview">
      {id?.includes('bhk') && <button className="sizes-toggle" type="button" aria-pressed={sizes}
        onClick={() => setSizes(!sizes)}>{sizes ? 'Show plan' : 'Room sizes'}</button>}
      {sizes ? <RoomSizes floor={floor}/> : <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        <DrawingScene preview floor={floor} units="metric" showLabels={false} showDimensions={false} />
      </svg>}
    </div>
  );
});

function PlanIndex({ onNew }) {
  const plans = useMemo(() => starters.slice(1).map(([id, name, description]) => {
    // The BHK rows show a layout count. Build only the selected apartment.
    if (id.endsWith('bhk')) return { id, name, description };
    const floor = previewFloor(id);
    return { id, name, description, floor, area: formatArea(floorTotalArea(floor), 'metric') };
  }), []);
  const [selection, select] = useState(0);
  const plan = plans[selection];
  const [style,setStyle] = useState('classic');
  const apartment = plan.id.endsWith('bhk');
  const selected = layoutId(plan.id,style);
  const floor = plan.floor ?? previewFloor(selected);
  return <Reveal className="home-section" id="templates" aria-labelledby="templates-heading">
    <h2 id="templates-heading">Pick a floor plan.</h2>
    <div className="catalogue">
      <div className="catalogue-list">
        {plans.map(({id, name, area}, i) => <button key={id} aria-pressed={i === selection}
          onClick={() => select(i)}>
          {name}<span>{id.endsWith('bhk') ? '3 layouts' : area}</span>
        </button>)}
      </div>
      <div className="catalogue-preview">
        <i data-perch="templates"/>
        {apartment && <StylePicker style={style} onChange={setStyle}/>}
        <TemplatePreview key={selected} id={selected} floor={floor}/>
        {apartment && <div className="layout-note">
          <strong><PlanArea floor={floor}/></strong>
          {apartmentDescription(plan.id,style,plan.description)}
        </div>}
        <button className="button primary" onClick={() => onNew(selected)}>
          Use {plan.id.endsWith('bhk') ? plan.name : plan.name.toLowerCase()} <ArrowUpRight size={20}/>
        </button>
      </div>
    </div>
  </Reveal>;
}

export function ProjectHome({
  projects, recovery, legacy, loading,
  onNew, onQuickStart, onImport, onOpen, onRecover, onDiscardRecovery, onLegacy, onDuplicate, onDelete,
}) {
  const [query, setQuery] = useState('');
  const visible = projects.filter(project => project.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <main className="projects-page" id="main-content">
      <section className="home-hero-band" id="overview" aria-labelledby="hero-heading">
        <div className="home-hero">
          <div className="hero-copy">
            <h1 id="hero-heading">Room to<br/> play.</h1>
            <p className="hero-lead">A free 2D room planner. Draw your walls to scale and try a few layouts before you lift the sofa.</p>
            <div className="hero-actions">
              <button className="button primary" onClick={() => onNew('blank')}>Start planning <ArrowRight size={19}/></button>
              <a href="#templates">Browse templates</a>
            </div>
          </div>
          <ApartmentPreview floor={previewFloor('apartment')} onOpen={() => onQuickStart('apartment', 'Oak Street Apartment')} />
        </div>
      </section>

      <div className="project-page-inner">
        {!!recovery.length && (
          <section className="home-section" aria-label="Recovered edits">
            <div className="section-heading"><h2>Recovered edits</h2></div>
            {recovery.map(project => (
              <div key={project.recoveryId} className="recovery-card">
                <div>
                  <strong>{project.name}</strong>
                  <small className="muted">{project.recoveredAt ? projectDate(project.recoveredAt) : 'Unsaved draft'}</small>
                </div>
                <div className="button-row">
                  <button className="button" onClick={() => onRecover(project)}>Open as copy</button>
                  <button className="icon-button danger" aria-label={'Discard recovery for ' + project.name} onClick={() => onDiscardRecovery(project)}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        <Reveal className="home-section project-library" id="projects" aria-labelledby="saved-heading">
          <div className="project-library-heading">
            <div className="project-library-title">
              <h2 id="saved-heading">Projects</h2>
              {!loading && projects.length > 0 && <span className="project-count">{projects.length}</span>}
              <i data-perch="projects"/>
            </div>
            {!!projects.length && (
              <label className="project-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Search projects</span>
                <input type="search" placeholder="Search saved projects" value={query} onChange={event => setQuery(event.target.value)} />
              </label>
            )}
          </div>

          {loading && (
            <div className="project-grid project-grid-loading" role="status" aria-label="Loading saved projects">
              {[0, 1, 2].map(index => <div className="project-card project-card-skeleton" key={index} />)}
            </div>
          )}

          {!loading && !projects.length && (
            <div className="project-empty">

              <svg className="loose-plans" viewBox="0 0 148 108" aria-hidden="true">
                {[-12, 0, 11].map((angle,i) => <g key={angle} style={{'--tilt':angle+'deg'}}>
                  <rect x="24" y="16" width="100" height="76" fill={i === 1 ? '#ffdb59' : '#fffef7'} stroke="currentColor" strokeWidth="2"/>
                  <path d="M38 69V28H111V69H58M74 28V54H111M74 69V63" stroke="currentColor" strokeWidth="4" fill="none"/>
                  <path d="M38 69V50A19 19 0 0 1 57 69M37 80H72M97 80H113" stroke="currentColor" fill="none"/>
                </g>)}
              </svg>
              <div className="project-empty-copy">
                <h3>No plans saved on this device.</h3>
                <p>Start with a one-bedroom apartment or import a Planora file.</p>
              </div>
              <div className="button-row">
                <button className="button" onClick={onImport}><FileUp size={15} />Import file</button>
                <button className="button primary" onClick={() => onNew('apartment')}>Open apartment template</button>
              </div>
            </div>
          )}

          {!loading && !!projects.length && !visible.length && (
            <div className="project-no-results">
              <Search size={18} />
              <p>No projects match: {query.trim()}</p>
              <button className="button quiet" onClick={() => setQuery('')}>Clear search</button>
            </div>
          )}

          {!loading && !!visible.length && (
            <div className="project-grid">
              {visible.map(project => {
                const active = project.floors.find(({ id }) => id === project.activeFloorId) ?? project.floors[0];
                const area = floorTotalArea(active);
                return (
                  <article className="project-card" key={project.id}>
                    <button className="project-preview" onClick={() => onOpen(project)} aria-label={'Open ' + project.name}>
                      <ProjectPreview project={project} />
                      <ProjectIssues project={project} />
                    </button>
                    <div className="project-card-body">
                      <div className="project-card-title-row">
                        <button className="project-title-button" onClick={() => onOpen(project)}>{project.name}</button>
                        <button className="icon-button project-delete" aria-label={'Delete ' + project.name} title="Delete project" onClick={() => onDelete(project)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <p className="project-card-meta">
                        <span>{project.floors.length} {project.floors.length === 1 ? 'floor' : 'floors'}</span>
                        {area > 0 && (
                          <>
                            <span className="project-meta-separator" aria-hidden="true" />
                            <span className="mono">{formatArea(area, project.units)}</span>
                          </>
                        )}
                        {projectDate(project.updatedAt) && (
                          <>
                            <span className="project-meta-separator" aria-hidden="true" />
                            <time dateTime={project.updatedAt}>{projectDate(project.updatedAt)}</time>
                          </>
                        )}
                      </p>
                      <div className="project-card-actions">
                        <button className="button compact" onClick={() => onOpen(project)}>Open project</button>
                        <button className="button compact project-duplicate" onClick={() => onDuplicate(project)}>
                          <Copy size={13} />Duplicate
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <svg className="footprints" viewBox="0 0 440 88" aria-hidden="true">
            <defs>
              <g id="planora-track" fill="#664c32">
                <path d="M-7 5Q0-7 7 5Q11 14 0 11Q-11 14-7 5"/>
                {[-9,-3,3,9].map(x => <ellipse key={x} cx={x} cy={Math.abs(x)-11} rx="2.5" ry="3.6"/>)}
              </g>
            </defs>
            {[26,50,36,55,30,41,18].map((y,i) =>
              <g key={i} transform={'translate('+(30+62*i)+' '+y+') rotate('+(116-9*i)+')'}>
                <use href="#planora-track" style={{'--i':i}}/>
              </g>)}
          </svg>
        </Reveal>

        <PlanIndex onNew={onNew}/>

        <CapabilitiesSection onNew={onNew}/>

        <footer className="home-footer">
          <a href="#overview">Planora <span>Back to top ↑</span></a>
          <i data-perch="footer"/>
          <div className="legacy-section">
            <span>Older Planora backup?</span>
            <button className="button compact" onClick={onLegacy}>
              <FolderOpen size={15} />Import previous designs{legacy ? ' (' + legacy + ')' : ''}
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
}
