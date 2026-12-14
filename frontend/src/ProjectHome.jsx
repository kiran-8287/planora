import React, { useState } from 'react';
import { Copy, FileUp, FolderOpen, Home, Plus, Search, Trash2 } from 'lucide-react';
import { Modal } from './PlannerPanels.jsx';
import { readLegacyServerProjects } from './planner/storage.js';
import { DrawingScene, drawingBounds } from './DrawingScene.jsx';

const starters = [
  ['blank', 'Blank plan', 'Draw from a clean canvas'],
  ['apartment', 'One-bedroom apartment', 'A connected and furnished floor'],
  ['studio', 'Studio', 'An open living space'], ['room', 'Single room', 'A measured rectangle'],
  ['living', 'Living room', 'Furnished template'], ['bedroom', 'Bedroom', 'Furnished template'],
  ['kitchen', 'Kitchen', 'Furnished template'], ['bathroom', 'Bathroom', 'Furnished template'],
  ['office', 'Office', 'Furnished template'], ['dining', 'Dining room', 'Furnished template'],
  ['kids', 'Kids room', 'Furnished template'], ['hallway', 'Hallway', 'Furnished template'],
];

export function Brand({ onClick }) {
  return <button className="brand" onClick={onClick} aria-label="Planora projects"><Home size={21} strokeWidth={2.4} />Planora</button>;
}

export function NameDialog({ title, label, initial = '', action = 'Save', onClose, onSubmit }) {
  const [name, setName] = useState(initial);
  return <Modal title={title} onClose={onClose}><form className="fields" onSubmit={event => {
    event.preventDefault();
    if (name.trim()) onSubmit(name.trim());
  }}>
    <label className="field"><span>{label}</span><input autoFocus value={name} onChange={event => setName(event.target.value)} required maxLength={100} /></label>
    <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button>
      <button type="submit" className="button primary" disabled={!name.trim()}>{action}</button></div>
  </form></Modal>;
}

export function ConfirmDialog({ title, message, onClose, onConfirm }) {
  return <Modal title={title} onClose={onClose}>
    <p>{message}</p><div className="dialog-actions"><button className="button" onClick={onClose}>Cancel</button>
      <button className="button danger-solid" onClick={onConfirm}>Confirm</button></div>
  </Modal>;
}

export function NewProject({ initial = 'blank', onClose, onCreate }) {
  const [starter, setStarter] = useState(initial);
  const [name, setName] = useState(initial === 'apartment' ? 'Oak Street Apartment' : 'Untitled project');
  return <Modal title="New project" onClose={onClose}>
    <form className="fields" onSubmit={event => { event.preventDefault(); if (name.trim()) onCreate(name.trim(), starter); }}>
      <label className="field"><span>Project name</span><input autoFocus value={name} required maxLength={100} onChange={event => setName(event.target.value)} /></label>
      <fieldset className="starter-list"><legend>Starting point</legend>
        {starters.map(([value, label, description]) => <label className="starter-option" key={value}>
          <input type="radio" name="starter" value={value} checked={starter === value} onChange={() => setStarter(value)} />
          <span><strong>{label}</strong><small>{description}</small></span>
        </label>)}
      </fieldset>
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary">Create project</button></div>
    </form>
  </Modal>;
}

export function LegacyDialog({ local, onClose, onImport }) {
  const [server, setServer] = useState({ projects: [], failures: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const records = [...local.projects, ...server.projects];
  const failures = local.failures.length + server.failures.length;
  return <Modal title="Import previous designs" onClose={onClose}>
    <p>Import designs as new projects. Your original designs stay available for recovery.</p>
    {(error || failures > 0) && <p className="inline-error" role="alert">{error || failures + ' designs could not be read.'}</p>}
    {records.length ? <ul className="import-list">{records.map((record, index) => <li key={record.id + index}>
      <span>{record.name}</span><button className="button compact" onClick={() => onImport([record])}>Import</button>
    </li>)}</ul> : <p className="muted">No browser-local designs found.</p>}
    <div className="dialog-actions">
      <button className="button" disabled={loading} onClick={async () => {
        setLoading(true); setError('');
        try { setServer(await readLegacyServerProjects()); }
        catch (problem) { setError(problem.message); }
        finally { setLoading(false); }
      }}>{loading ? 'Checkingâ€¦' : 'Check local API'}</button>
      {records.length > 1 && <button className="button primary" onClick={() => onImport(records)}>Import all</button>}
    </div>
  </Modal>;
}

function projectDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
    : '';
}

function ProjectPreview({ project }) {
  const floor = project.floors.find(({ id }) => id === project.activeFloorId) ?? project.floors[0];
  if (!floor) return <div className="project-preview-empty"><Home size={25} /></div>;
  const bounds = drawingBounds(floor, { showLabels: false, showDimensions: false });
  const padding = Math.max(220, Math.max(bounds.width, bounds.height) * 0.10);
  const viewBox = [bounds.minX - padding, bounds.minY - padding,
    Math.max(1, bounds.width + padding * 2), Math.max(1, bounds.height + padding * 2)].join(' ');
  const populated = floor.walls.length || floor.rooms.length || floor.items.length;
  return <div className="project-preview-art" aria-hidden="true">
    {populated ? <svg className="project-preview-drawing" viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
      <DrawingScene floor={floor} units={project.units} showLabels={false} showDimensions={false} />
    </svg> : <div className="project-preview-empty"><Home size={25} /></div>}
    <span className="project-preview-floor">{floor.name}</span>
  </div>;
}

export function ProjectHome({ projects, recovery, legacy, loading, onNew, onImport, onOpen, onRecover, onDiscardRecovery, onLegacy, onDuplicate, onDelete }) {
  const [query, setQuery] = useState('');
  const visible = projects.filter(project => project.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <main className="projects-page" id="main-content">
    <div className="project-page-inner">
      <section className="projects-welcome" aria-labelledby="projects-title">
        <div className="projects-welcome-copy">
          <span className="workspace-kicker"><span aria-hidden="true" />YOUR WORKSPACE</span>
          <h1 id="projects-title">Projects</h1>
          <p>Continue a plan or start a new one.</p>
        </div>
        <div className="button-row project-primary-actions">
          <button className="button" onClick={onImport}><FileUp size={17} />Import project</button>
          <button className="button primary" onClick={() => onNew('blank')}><Plus size={18} />New project</button>
        </div>
      </section>
      {!!recovery.length && <section className="library-section" aria-label="Recovered edits">
        <div className="section-heading"><h2>Recovered edits</h2></div>
        {recovery.map(project => <div key={project.recoveryId} className="recovery-card">
          <div><strong>{project.name}</strong><small className="muted">{project.recoveredAt ? projectDate(project.recoveredAt) : 'Unsaved draft'}</small></div>
          <div className="button-row"><button className="button" onClick={() => onRecover(project)}>Open as copy</button>
            <button className="icon-button danger" aria-label={'Discard recovery for ' + project.name} onClick={() => onDiscardRecovery(project)}><Trash2 size={16} /></button></div>
        </div>)}
      </section>}
      <section className="library-section project-library" aria-labelledby="saved-heading">
        <div className="project-library-heading">
          <div className="project-library-title"><h2 id="saved-heading">Saved projects</h2>
            {!loading && <span className="project-count">{projects.length}</span>}
          </div>
          {!!projects.length && <label className="project-search"><Search size={17} aria-hidden="true" />
            <span className="sr-only">Search projects</span>
            <input type="search" placeholder="Search projects" value={query} onChange={event => setQuery(event.target.value)} />
          </label>}
        </div>
        {loading && <div className="project-grid project-grid-loading" role="status" aria-label="Loading saved projects">
          {[0, 1, 2].map(index => <div className="project-card project-card-skeleton" key={index} />)}
        </div>}
        {!loading && !projects.length && <div className="project-empty">
          <div className="project-empty-mark"><div className="project-empty-grid"><Home size={28} /></div><span className="project-empty-line" /></div>
          <div className="project-empty-copy"><span className="workspace-kicker">A GOOD PLACE TO BEGIN</span>
            <h3>Start with a floor plan</h3><p>Create a blank plan or begin with a furnished apartment.</p>
          </div>
          <div className="button-row"><button className="button primary" onClick={() => onNew('blank')}><Plus size={17} />Create a blank plan</button>
            <button className="button" onClick={() => onNew('apartment')}>Start with an apartment</button></div>
        </div>}
        {!loading && !!projects.length && !visible.length && <div className="project-no-results">
          <Search size={19} /><p>No projects match: {query.trim()}</p><button className="button quiet" onClick={() => setQuery('')}>Clear search</button>
        </div>}
        {!loading && !!visible.length && <div className="project-grid">{visible.map(project => <article className="project-card" key={project.id}>
          <button className="project-preview" onClick={() => onOpen(project)} aria-label={'Open ' + project.name}>
            <ProjectPreview project={project} />
          </button>
          <div className="project-card-body">
            <div className="project-card-title-row"><button className="project-title-button" onClick={() => onOpen(project)}>{project.name}</button>
              <button className="icon-button project-delete" aria-label={'Delete ' + project.name} title="Delete project" onClick={() => onDelete(project)}><Trash2 size={16} /></button>
            </div>
            <p className="project-card-meta"><span>{project.floors.length} {project.floors.length === 1 ? 'floor' : 'floors'}</span>
              {projectDate(project.updatedAt) && <><span className="project-meta-separator" aria-hidden="true" />
                <time dateTime={project.updatedAt}>{projectDate(project.updatedAt)}</time></>}</p>
            <div className="project-card-actions"><button className="button compact" onClick={() => onOpen(project)}>Open project</button>
              <button className="button compact project-duplicate" onClick={() => onDuplicate(project)}><Copy size={14} />Duplicate</button>
            </div>
          </div>
        </article>)}</div>}
      </section>
      <section className="legacy-section" aria-label="Import older designs">
        <span>Looking for an older plan?</span>
        <button className="button quiet" onClick={onLegacy}><FolderOpen size={16} />Import previous Planora designs{legacy ? ' (' + legacy + ')' : ''}</button>
      </section>
    </div>
  </main>;
}
