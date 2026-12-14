import React, { useState } from 'react';
import { Copy, FileUp, FolderOpen, Home, Plus, Trash2 } from 'lucide-react';
import { Modal } from './PlannerPanels.jsx';
import { readLegacyServerProjects } from './planner/storage.js';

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
      }}>{loading ? 'Checking…' : 'Check local API'}</button>
      {records.length > 1 && <button className="button primary" onClick={() => onImport(records)}>Import all</button>}
    </div>
  </Modal>;
}

export function ProjectHome({ projects, recovery, legacy, loading, onNew, onImport, onOpen, onRecover, onDiscardRecovery, onLegacy, onDuplicate, onDelete }) {
  const [query, setQuery] = useState('');
  const visible = projects.filter(project => project.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <main className="projects-page" id="main-content">
    <div className="project-page-inner">
      <div className="project-heading"><div><h1>Projects</h1><p className="muted">Plans saved on this device.</p></div>
        <div className="button-row"><button className="button" onClick={onImport}><FileUp size={17} />Import project</button>
          <button className="button primary" onClick={() => onNew('blank')}><Plus size={18} />New project</button></div>
      </div>
      {!!recovery.length && <section className="library-section" aria-label="Recovered edits"><h2>Recovered edits</h2>
        {recovery.map(project => <div key={project.recoveryId} className="recovery-card">
          <div><strong>{project.name}</strong><small className="muted">{project.recoveredAt ? new Date(project.recoveredAt).toLocaleString() : 'Unsaved draft'}</small></div>
          <div className="button-row"><button className="button" onClick={() => onRecover(project)}>Open as copy</button>
            <button className="icon-button danger" aria-label={'Discard recovery for ' + project.name} onClick={() => onDiscardRecovery(project)}><Trash2 size={16} /></button></div>
        </div>)}
      </section>}
      <section className="library-section" aria-labelledby="saved-heading">
        <div className="section-heading"><h2 id="saved-heading">Saved projects</h2>
          {!!projects.length && <label className="field search-projects"><span className="sr-only">Search projects</span>
            <input type="search" placeholder="Search projects" value={query} onChange={event => setQuery(event.target.value)} /></label>}
        </div>
        {loading && <p role="status" className="muted">Loading saved projects…</p>}
        {!loading && !projects.length && <div className="project-empty">
          <div className="project-empty-icon"><Home size={30} /></div><h3>Start your first floor plan</h3>
          <p>Draw from a blank canvas or explore a furnished apartment.</p>
          <div className="button-row"><button className="button primary" onClick={() => onNew('blank')}>Create a project</button>
            <button className="button" onClick={() => onNew('apartment')}>Choose apartment template</button></div>
        </div>}
        {!!projects.length && !visible.length && <p className="muted">No projects match this search.</p>}
        <div className="project-grid">{visible.map(project => <article className="project-card" key={project.id}>
          <button className="project-preview" onClick={() => onOpen(project)} aria-label={'Open ' + project.name}><Home size={33} /></button>
          <div className="project-card-body">
            <button className="project-title-button" onClick={() => onOpen(project)}>{project.name}</button>
            <p className="small muted">{project.floors.length} {project.floors.length === 1 ? 'floor' : 'floors'}
              {project.updatedAt ? ' · ' + new Date(project.updatedAt).toLocaleDateString() : ''}</p>
            <div className="button-row">
              <button className="button compact" onClick={() => onOpen(project)}>Open</button>
              <button className="icon-button" aria-label={'Duplicate ' + project.name} onClick={() => onDuplicate(project)}><Copy size={16} /></button>
              <button className="icon-button danger" aria-label={'Delete ' + project.name} onClick={() => onDelete(project)}><Trash2 size={16} /></button>
            </div>
          </div>
        </article>)}</div>
      </section>
      <section className="legacy-section">
        <button className="button quiet" onClick={onLegacy}><FolderOpen size={16} />Import previous Planora designs{legacy ? ' (' + legacy + ')' : ''}</button>
      </section>
    </div>
  </main>;
}
