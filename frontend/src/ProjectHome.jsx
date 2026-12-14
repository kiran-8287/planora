import React, { useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Box, Copy, FileUp, FolderOpen, Layers, Plus, Search, Sparkles, Trash2,
} from 'lucide-react';
import { Modal } from './PlannerPanels.jsx';
import { readLegacyServerProjects } from './planner/storage.js';
import { formatArea, roomArea } from './planner/model.ts';
import { starterFloor } from './planner/templates.ts';
import { DrawingScene, drawingBounds } from './DrawingScene.jsx';

const starters = [
  ['blank', 'Blank plan', 'Draw from a clean measured canvas'],
  ['apartment', 'One-bedroom apartment', 'Connected living, bedroom, bath & entry hall'],
  ['studio', 'Studio', 'Open living space with bath and kitchenette'],
  ['room', 'Single room', 'A measured 4.2 × 3.6 m rectangle'],
  ['living', 'Living room', 'Furnished lounge template'],
  ['bedroom', 'Bedroom', 'Furnished bedroom template'],
  ['kitchen', 'Kitchen', 'Furnished kitchen template'],
  ['bathroom', 'Bathroom', 'Furnished bathroom template'],
  ['office', 'Office', 'Furnished workspace template'],
  ['dining', 'Dining room', 'Furnished dining template'],
  ['kids', 'Kids room', 'Furnished kids room template'],
  ['hallway', 'Hallway', 'Furnished entry corridor template'],
];

const TEMPLATE_CARDS = [
  { id: 'blank', name: 'Blank canvas', detail: 'Empty drafting grid', badge: 'EMPTY' },
  { id: 'apartment', name: '1-BR Apartment', detail: '4 rooms · 52.1 m²', badge: '8.4 × 6.2 m' },
  { id: 'studio', name: 'Open studio', detail: '3 zones · 40.2 m²', badge: '7.3 × 5.5 m' },
  { id: 'living', name: 'Living room', detail: 'Lounge & dining · 54 m²', badge: '9.0 × 6.0 m' },
  { id: 'kitchen', name: 'Kitchen', detail: 'Island & counters · 43.2 m²', badge: '8.0 × 5.4 m' },
  { id: 'office', name: 'Home office', detail: 'Desk & storage · 48 m²', badge: '8.0 × 6.0 m' },
];

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect x="6.2" y="4.5" width="2.8" height="15" fill="#0f172a" />
        <rect x="6.2" y="4.5" width="5.8" height="2.8" fill="#0f172a" />
        <rect x="9" y="11.35" width="9.3" height="1.7" fill="#2563eb" />
        <path d="M 12 5.9 A 6.3 6.3 0 0 1 18.3 12.2" stroke="#2563eb" strokeWidth="1.4" fill="none" />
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
  const [starter, setStarter] = useState(initial);
  const defaultTitle = initial === 'apartment'
    ? 'Oak Street Apartment'
    : initial === 'studio'
      ? 'City Studio'
      : 'Untitled project';
  const [name, setName] = useState(defaultTitle);
  return (
    <Modal title="New project" onClose={onClose}>
      <form className="fields" onSubmit={event => { event.preventDefault(); if (name.trim()) onCreate(name.trim(), starter); }}>
        <label className="field">
          <span>Project name</span>
          <input autoFocus value={name} required maxLength={100} onChange={event => setName(event.target.value)} />
        </label>
        <fieldset className="starter-list">
          <legend>Starting point</legend>
          {starters.map(([value, label, description]) => (
            <label className="starter-option" key={value}>
              <input type="radio" name="starter" value={value} checked={starter === value} onChange={() => setStarter(value)} />
              <span><strong>{label}</strong><small>{description}</small></span>
            </label>
          ))}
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
      ) : <p className="muted">No browser-local designs found.</p>}
      <div className="dialog-actions">
        <button className="button" disabled={loading} onClick={async () => {
          setLoading(true); setError('');
          try { setServer(await readLegacyServerProjects()); }
          catch (problem) { setError(problem.message); }
          finally { setLoading(false); }
        }}>{loading ? 'Checking…' : 'Check local API'}</button>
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

function ProjectPreview({ project }) {
  const floor = project.floors.find(({ id }) => id === project.activeFloorId) ?? project.floors[0];
  if (!floor) return <div className="project-preview-empty"><Layers size={22} /></div>;
  const bounds = drawingBounds(floor, { showLabels: false, showDimensions: false });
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
          <DrawingScene floor={floor} units={project.units} showLabels={false} showDimensions={false} />
        </svg>
      ) : (
        <div className="project-preview-empty"><Layers size={22} /></div>
      )}
      <span className="project-preview-floor">{floor.name}</span>
    </div>
  );
}

function HeroShowcase({ onTryDemo }) {
  const [iso, setIso] = useState(false);
  const [showAreas, setShowAreas] = useState(true);
  const demoFloor = useMemo(() => starterFloor('apartment'), []);
  const bounds = useMemo(() => drawingBounds(demoFloor, {
    units: 'metric', showLabels: true, showDimensions: true, showAreas,
  }), [demoFloor, showAreas]);
  const pad = 560;
  const viewBox = [
    bounds.minX - pad,
    bounds.minY - pad,
    bounds.width + pad * 2,
    bounds.height + pad * 2,
  ].join(' ');
  const [cx, cy] = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
  const isoTransform = iso
    ? `translate(${cx} ${cy}) matrix(0.866 0.44 -0.866 0.44 0 0) scale(0.76) translate(${-cx} ${-cy})`
    : undefined;

  return (
    <div className="hero-showcase" aria-label="Interactive floor plan preview">
      <div className="showcase-chrome">
        <div className="showcase-title">
          <span className="showcase-dot" aria-hidden="true" />
          <strong>Oak Street Apartment</strong>
          <span>8.40 × 6.20 m</span>
        </div>
        <div className="mode-switch" role="group" aria-label="Preview mode">
          <button type="button" aria-pressed={!iso} onClick={() => setIso(false)}>2D Plan</button>
          <button type="button" aria-pressed={iso} onClick={() => setIso(true)}>
            <Box size={13} /><span>Isometric</span>
          </button>
        </div>
      </div>

      <div className="showcase-viewport">
        <span className="showcase-crosshair tl" aria-hidden="true">+ 0,0</span>
        <span className="showcase-crosshair tr" aria-hidden="true">SCALE 1:50</span>
        <span className="showcase-crosshair bl" aria-hidden="true">UNITS: MM</span>
        <span className="showcase-crosshair br" aria-hidden="true">52.1 m²</span>
        <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sample one-bedroom apartment floor plan">
          <g transform={isoTransform}>
            <DrawingScene floor={demoFloor} units="metric" showLabels showDimensions={!iso} showAreas={showAreas} />
          </g>
        </svg>
      </div>

      <div className="showcase-footer">
        <div className="showcase-meta-pills">
          <span>4 ROOMS · 10 FIXTURES</span>
          <button
            type="button"
            className="button compact quiet"
            onClick={() => setShowAreas(value => !value)}
          >
            {showAreas ? 'Hide areas' : 'Show areas'}
          </button>
        </div>
        <button type="button" className="button compact studio-dark" onClick={onTryDemo}>
          Open in editor <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

function TemplatePreview({ id }) {
  const floor = useMemo(() => starterFloor(id), [id]);
  const populated = floor.walls.length || floor.rooms.length || floor.items.length;
  if (!populated) {
    return (
      <div className="template-preview" aria-hidden="true">
        <span className="template-badge">EMPTY</span>
        <svg viewBox="0 0 180 110" fill="none">
          <rect x="22" y="16" width="136" height="78" rx="3" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 4" />
          <path d="M90 43V67M78 55H102" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  const bounds = drawingBounds(floor, { showLabels: false, showDimensions: false });
  const pad = Math.max(240, Math.max(bounds.width, bounds.height) * 0.12);
  const viewBox = [bounds.minX - pad, bounds.minY - pad, bounds.width + pad * 2, bounds.height + pad * 2].join(' ');
  return (
    <div className="template-preview" aria-hidden="true">
      <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        <DrawingScene floor={floor} units="metric" showLabels={false} showDimensions={false} />
      </svg>
    </div>
  );
}

function CapabilitiesSection() {
  return (
    <section className="home-section" id="capabilities" aria-labelledby="capabilities-heading">
      <div className="home-section-header">
        <div>
          <span className="section-kicker">CAPABILITIES</span>
          <h2 id="capabilities-heading">Everything needed for a 2D plan</h2>
        </div>
      </div>
      <div className="capabilities-grid">
        <article className="capability-cell">
          <div className="capability-schematic" aria-hidden="true">
            <svg width="160" height="46" viewBox="0 0 160 46" fill="none">
              <path d="M18 36V12H142V36" stroke="#334155" strokeWidth="5" strokeLinecap="square" />
              <path d="M82 12V36" stroke="#334155" strokeWidth="5" />
              <line x1="18" y1="6" x2="142" y2="6" stroke="#2563eb" strokeWidth="1.2" />
              <circle cx="18" cy="12" r="3" fill="#fff" stroke="#2563eb" strokeWidth="1.5" />
              <circle cx="82" cy="12" r="3" fill="#fff" stroke="#2563eb" strokeWidth="1.5" />
              <circle cx="142" cy="12" r="3" fill="#fff" stroke="#2563eb" strokeWidth="1.5" />
            </svg>
          </div>
          <span className="capability-num">01 / WALLS</span>
          <h3>Connected geometry</h3>
          <p>Auto-healing L &amp; T junctions with live area calculation.</p>
        </article>

        <article className="capability-cell">
          <div className="capability-schematic" aria-hidden="true">
            <svg width="160" height="46" viewBox="0 0 160 46" fill="none">
              <path d="M14 34H58M102 34H146" stroke="#334155" strokeWidth="6" />
              <line x1="58" y1="34" x2="58" y2="8" stroke="#2563eb" strokeWidth="2.2" />
              <path d="M58 8A26 26 0 0 1 84 34" stroke="#2563eb" strokeWidth="1.3" strokeDasharray="3 2" />
            </svg>
          </div>
          <span className="capability-num">02 / OPENINGS</span>
          <h3>Doors &amp; windows</h3>
          <p>Snap onto walls with hinge side, swing arc, and overlap checks.</p>
        </article>

        <article className="capability-cell">
          <div className="capability-schematic" aria-hidden="true">
            <svg width="160" height="46" viewBox="0 0 160 46" fill="none">
              <rect x="30" y="10" width="46" height="26" rx="2" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.5" />
              <rect x="36" y="14" width="34" height="17" fill="#fff" stroke="#334155" strokeWidth="1.2" />
              <rect x="92" y="10" width="38" height="26" rx="2" fill="#f8fafc" stroke="#334155" strokeWidth="1.4" />
              <line x1="92" y1="19" x2="130" y2="19" stroke="#94a3b8" strokeWidth="1" />
              <line x1="92" y1="28" x2="130" y2="28" stroke="#94a3b8" strokeWidth="1" />
            </svg>
          </div>
          <span className="capability-num">03 / FURNISH</span>
          <h3>Catalog &amp; budget</h3>
          <p>130+ top-down symbols, multi-floor layers, and CSV schedules.</p>
        </article>

        <article className="capability-cell">
          <div className="capability-schematic" aria-hidden="true">
            <svg width="160" height="46" viewBox="0 0 160 46" fill="none">
              <rect x="38" y="6" width="84" height="34" rx="2" fill="#fff" stroke="#334155" strokeWidth="1.5" />
              <rect x="46" y="12" width="48" height="22" stroke="#94a3b8" strokeWidth="1" />
              <path d="M100 14H114M100 19H114M100 29H114" stroke="#2563eb" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </div>
          <span className="capability-num">04 / EXPORT</span>
          <h3>True-scale output</h3>
          <p>Vector PDF (1:20–1:100), SVG, high-DPI PNG, and JSON.</p>
        </article>
      </div>
    </section>
  );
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
            <span className="hero-eyebrow">2D FLOOR PLANNER</span>
            <h1 id="hero-heading">Measured floor plans, drawn to scale.</h1>
            <p className="hero-lead">
              Sketch connected walls, place scaled furniture, estimate costs, and export vector PDFs — right in your browser.
            </p>
            <div className="hero-actions">
              <button type="button" className="button primary" onClick={() => onNew('blank')}>
                <Plus size={17} />Start blank plan
              </button>
              <button type="button" className="button studio-dark" onClick={() => onQuickStart('apartment', 'Oak Street Apartment')}>
                <Sparkles size={15} />Try 1-BR demo
              </button>
            </div>
            <div className="hero-specs">
              <div className="hero-spec-item">
                <span>PRECISION</span>
                <strong>Millimetre grid &amp; snap</strong>
              </div>
              <div className="hero-spec-item">
                <span>CATALOG</span>
                <strong>130+ top-down blocks</strong>
              </div>
              <div className="hero-spec-item">
                <span>EXPORTS</span>
                <strong>Scale PDF · SVG · PNG · CSV</strong>
              </div>
              <div className="hero-spec-item">
                <span>STORAGE</span>
                <strong>Private IndexedDB + offline</strong>
              </div>
            </div>
          </div>

          <HeroShowcase onTryDemo={() => onQuickStart('apartment', 'Oak Street Apartment')} />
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

        <section className="home-section project-library" id="projects" aria-labelledby="saved-heading">
          <div className="project-library-heading">
            <div className="project-library-title">
              <h2 id="saved-heading">Projects</h2>
              {!loading && <span className="project-count">{projects.length}</span>}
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
              <div className="project-empty-copy">
                <h3>No saved projects yet</h3>
                <p>Start a blank plan, choose a template below, or import a .planora.json file.</p>
              </div>
              <div className="button-row">
                <button className="button" onClick={onImport}><FileUp size={15} />Import file</button>
                <button className="button primary" onClick={() => onNew('apartment')}>Start from apartment</button>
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
        </section>

        <section className="home-section" id="templates" aria-labelledby="templates-heading">
          <div className="home-section-header">
            <div>
              <span className="section-kicker">TEMPLATES</span>
              <h2 id="templates-heading">Start from a template</h2>
              <p>Editable layouts ready to resize, furnish, and export.</p>
            </div>
          </div>
          <div className="template-grid">
            {TEMPLATE_CARDS.map(item => (
              <button key={item.id} type="button" className="template-card" onClick={() => onNew(item.id)}>
                <div style={{ position: 'relative', width: '100%' }}>
                  <TemplatePreview id={item.id} />
                  {item.id !== 'blank' && <span className="template-badge">{item.badge}</span>}
                </div>
                <div className="template-body">
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.detail}</small>
                  </div>
                  <span className="template-arrow" aria-hidden="true"><ArrowUpRight size={15} /></span>
                </div>
              </button>
            ))}
          </div>
        </section>

        <CapabilitiesSection />

        <footer className="home-footer">
          <div className="title-block-meta">
            <span><strong>PLANORA</strong> // 2D FLOOR PLANNER</span>
            <span>SCHEMA V1 · MM COORDINATES</span>
            <span>STORAGE: LOCAL INDEXEDDB</span>
          </div>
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
