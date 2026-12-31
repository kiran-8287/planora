import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, FileUp, Plus, X } from 'lucide-react';
import Editor from './Editor.jsx';
import { Brand, ConfirmDialog, LegacyDialog, NewProject, ProjectHome } from './ProjectHome.jsx';
import { createProject, id } from './planner/model.ts';
import {
  clearRecovery, deleteProject, importProjectFile, listProjects, listRecoveries, loadLegacyProjects,
  loadProject, parseSharedProject, saveProject,
} from './planner/storage.js';
import { useWorkspace } from './planner/useWorkspace.js';

const legacyEmpty = { projects: [], failures: [] };

function projectRoute() { return new URLSearchParams(window.location.search).get('project'); }

function setRoute(projectId, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.delete('layout');
  if (projectId) url.searchParams.set('project', projectId);
  else url.searchParams.delete('project');
  if (url.href !== window.location.href) window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
}

function copyProject(source, suffix) {
  const { recoveryId, recoveredAt, ...document } = source;
  return { ...structuredClone(document), id: id(), name: document.name + ' ' + suffix, revision: 0 };
}

export default function App() {
  const workspace = useWorkspace();
  const project = workspace.view?.project;
  const [projects, setProjects] = useState([]);
  const [recovery, setRecovery] = useState([]);
  const [legacy, setLegacy] = useState(legacyEmpty);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState(null);
  const fileInput = useRef(null);
  const latest = useRef(null);
  const noticeTimer = useRef(null);
  const booted = useRef(false);

  const notify = useCallback((message, type = 'info') => {
    if (type === 'canvas-clear') {
      setNotice(current => current?.canvasError ? null : current);
      return;
    }
    if (!message) return;
    clearTimeout(noticeTimer.current);
    const canvasError = type === 'canvas-error';
    if (canvasError) type = 'error';
    setNotice({ message, type, canvasError });
    if (type !== 'error') noticeTimer.current = setTimeout(() => setNotice(null), 3600);
  }, []);

  const refresh = useCallback(async () => {
    const result = await Promise.allSettled([listProjects(), listRecoveries(), loadLegacyProjects()]);
    if (result[0].status === 'fulfilled') setProjects(result[0].value);
    else notify(result[0].reason.message, 'error');
    if (result[1].status === 'fulfilled') setRecovery(result[1].value);
    if (result[2].status === 'fulfilled') setLegacy(result[2].value);
    setLoading(false);
  }, [notify]);

  function open(record, { draft = false, replace = false, syncRoute = true } = {}) {
    workspace.open(record, { draft });
    if (syncRoute) setRoute(record.id, replace);
    setModal(null);
  }

  function home(replace = false) {
    workspace.close();
    setRoute(null, replace);
    setModal(null);
    void refresh();
  }

  async function route() {
    const target = projectRoute();
    if (target === project?.id || !target && !project) return;
    if (project && !await workspace.persist()) {
      setRoute(project.id, true);
      notify('Save a recovery copy before leaving this project.', 'error');
      return;
    }
    if (!target) { home(true); return; }
    try {
      const record = await loadProject(target);
      if (!record) {
        home(true);
        notify('That project was not found on this device.', 'error');
      } else open(record, { syncRoute: false });
    } catch (error) {
      home(true);
      notify(error.message, 'error');
    }
  }
  latest.current = { route, open, home };

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void refresh();
    const shared = new URL(window.location.href).searchParams.get('layout');
    if (shared) {
      try {
        latest.current.open(parseSharedProject(shared), { draft: true, replace: true });
        notify('Shared design opened as a local copy.');
      } catch (error) {
        latest.current.home(true);
        notify(error.message, 'error');
      }
    } else if (projectRoute()) void latest.current.route();
  }, [refresh, notify]);

  useEffect(() => {
    const navigate = () => { void latest.current.route(); };
    window.addEventListener('popstate', navigate);
    return () => {
      window.removeEventListener('popstate', navigate);
      clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    document.title = project ? project.name + ' · Planora' : 'Projects · Planora';
  }, [project?.name]);

  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (project && !await workspace.persist()) throw new Error('Resolve this save before importing a new project.');
      const imported = await importProjectFile(file);
      open(imported, { draft: true });
      notify('Project imported.');
    } catch (error) { notify(error.message, 'error'); }
  }

  async function importLegacy(records) {
    if (records.length === 1) { open(copyProject(records[0], 'import'), { draft: true }); return; }
    setModal(null);
    let count = 0;
    try {
      for (const record of records) { await saveProject(copyProject(record, 'import')); count += 1; }
      notify(count + ' projects imported.');
    } catch (error) {
      notify(count + ' projects imported. ' + error.message, 'error');
    }
    await refresh();
  }

  async function remove(projectId, revision) {
    try { await deleteProject(projectId, revision); await refresh(); }
    catch (error) { notify(error.message, 'error'); }
  }

  const closeModal = () => setModal(null);
  let dialog;
  if (modal?.type === 'new') dialog = <NewProject initial={modal.starter} onClose={closeModal}
    onCreate={(name, starter) => {
      try { open(createProject(name, starter), { draft: true }); }
      catch (error) { notify(error.message, 'error'); }
    }} />;
  if (modal?.type === 'legacy') dialog = <LegacyDialog local={legacy} onClose={closeModal} onImport={importLegacy} />;
  if (modal?.type === 'confirm') dialog = <ConfirmDialog title={modal.title} message={modal.message} onClose={closeModal}
    onConfirm={() => { closeModal(); modal.submit(); }} />;

  return <div className={'app-shell' + (project ? ' editing' : '')}>
    <a href="#main-content" className="skip-link" onClick={event => {
      event.preventDefault();
      const target = document.getElementById('main-content');
      if (target) { target.tabIndex = -1; target.focus(); }
    }}>Skip to workspace</a>
    <input className="sr-only" type="file" ref={fileInput} accept=".json,application/json" aria-label="Import Planora project file" tabIndex={-1} onChange={importFile} />
    {project ? <Editor key={project.id} workspace={workspace} notify={notify} onHome={home}
      onCopy={record => open(copyProject(record, 'recovery'), { draft: true })} /> :
      <><header className="project-bar home-bar"><div className="home-bar-inner">
        <Brand showTag onClick={() => void refresh()} />
        <nav className="home-nav-links" aria-label="Home sections">
          <a className="home-nav-link" href="#overview">Overview</a>
          <a className="home-nav-link" href="#projects">Projects</a>
          <a className="home-nav-link" href="#templates">Templates</a>
          <a className="home-nav-link" href="#capabilities">Capabilities</a>
        </nav>
        <div className="bar-actions">
          <button className="button" onClick={() => fileInput.current?.click()}><FileUp size={15} /><span>Import</span></button>
          <button className="button primary" onClick={() => setModal({ type: 'new', starter: 'blank' })}><Plus size={16} />New project</button>
        </div>
      </div></header>
        <ProjectHome projects={projects} recovery={recovery} legacy={legacy.projects.length} loading={loading}
          onNew={starter => setModal({ type: 'new', starter })}
          onQuickStart={(starter, name) => {
            try { open(createProject(name, starter), { draft: true }); }
            catch (error) { notify(error.message, 'error'); }
          }}
          onImport={() => fileInput.current?.click()}
          onOpen={record => open(record)} onLegacy={() => setModal({ type: 'legacy' })}
          onRecover={record => open(copyProject(record, 'recovery'), { draft: true })}
          onDiscardRecovery={record => setModal({ type: 'confirm', title: 'Discard recovered edits?',
            message: 'Remove this recovery copy from this device.',
            submit: () => { void clearRecovery(record.recoveryId).then(refresh).catch(error => notify(error.message, 'error')); } })}
          onDuplicate={record => open(copyProject(record, 'copy'), { draft: true })}
          onDelete={record => setModal({ type: 'confirm', title: 'Delete ' + record.name + '?',
            message: 'Remove this saved project from this device.', submit: () => { void remove(record.id, record.revision); } })} />
      </>}
    {notice && <aside className={'notice ' + notice.type} role={notice.type === 'error' ? 'alert' : 'status'}>
      {notice.type === 'error' ? <CircleAlert size={17} /> : <Check size={17} />}<span>{notice.message}</span>
      <button className="icon-button" aria-label="Dismiss message" onClick={() => setNotice(null)}><X size={15} /></button>
    </aside>}
    {dialog}
  </div>;
}
