import { useCallback, useEffect, useRef, useState } from 'react';
import { clearRecovery, saveProject, saveRecovery } from './storage.js';

const MAX_HISTORY = 100;

export function useWorkspace() {
  const session = useRef(null);
  const [view, setView] = useState(null);
  const timer = useRef(null);

  const publish = useCallback((current) => {
    if (session.current === current) {
      setView(current && {
        project: current.project,
        status: current.status,
        error: current.error,
        dirty: current.sequence !== current.savedSequence,
        canUndo: current.undo.length > 0,
        canRedo: current.redo.length > 0,
        undoLabel: current.undo.at(-1)?.label,
        redoLabel: current.redo.at(-1)?.label,
      });
    }
  }, []);

  const persist = useCallback((current = session.current) => {
    if (!current) return Promise.resolve(true);
    if (timer.current) clearTimeout(timer.current);
    if (current.saving) return current.saving;
    if (current.sequence === current.savedSequence) return Promise.resolve(true);
    const save = async () => {
      current.status = 'saving';
      current.error = '';
      publish(current);
      while (current.sequence !== current.savedSequence) {
        const sequence = current.sequence;
        const snapshot = { ...current.project, revision: current.revision };
        try {
          await saveRecovery(snapshot);
        } catch {
          // Main storage gets an independent attempt even if the recovery write fails.
        }
        try {
          const saved = await saveProject(snapshot, current.revision);
          current.revision = saved.revision;
          current.savedSequence = sequence;
          if (current.sequence === sequence) {
            current.project = { ...current.project, revision: saved.revision, updatedAt: saved.updatedAt };
            await clearRecovery(snapshot.id).catch(() => {});
          }
        } catch (error) {
          current.status = error.code === 'CONFLICT' ? 'conflict' : 'error';
          current.error = error.message;
          publish(current);
          return false;
        }
      }
      current.status = 'saved';
      publish(current);
      return true;
    };
    current.saving = save().finally(() => { current.saving = null; });
    return current.saving;
  }, [publish]);

  const queue = useCallback((current) => {
    if (timer.current) clearTimeout(timer.current);
    current.sequence += 1;
    if (current.status !== 'conflict') {
      current.status = 'pending';
      timer.current = setTimeout(() => persist(current), 450);
    } else {
      timer.current = setTimeout(() => saveRecovery(current.project).catch(() => {}), 450);
    }
    publish(current);
  }, [persist, publish]);

  function open(project, { draft = false, revision = project.revision ?? 0 } = {}) {
    if (timer.current) clearTimeout(timer.current);
    const current = {
      project, revision, sequence: 0, savedSequence: 0, undo: [], redo: [],
      status: 'saved', error: '', saving: null,
    };
    session.current = current;
    if (draft) queue(current);
    else publish(current);
  }

  function commit(label, change, { record = true } = {}) {
    const current = session.current;
    if (!current) return;
    const before = current.project;
    const next = change(before);
    if (!next || next === before) return;
    if (record) {
      current.undo = [...current.undo.slice(1 - MAX_HISTORY), { before, next, label }];
      current.redo = [];
    }
    current.project = next;
    queue(current);
  }

  function step(direction) {
    const current = session.current;
    if (!current) return;
    const from = direction === 'undo' ? current.undo : current.redo;
    const to = direction === 'undo' ? current.redo : current.undo;
    const entry = from.pop();
    if (!entry) return;
    to.push(entry);
    current.project = direction === 'undo' ? entry.before : entry.next;
    queue(current);
  }

  function close() {
    if (timer.current) clearTimeout(timer.current);
    session.current = null;
    publish(null);
  }

  useEffect(() => {
    const closeWarning = (event) => {
      const current = session.current;
      if (current && current.sequence !== current.savedSequence) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const saveOnHide = () => {
      if (document.visibilityState === 'hidden' && session.current?.status !== 'conflict') void persist();
    };
    window.addEventListener('beforeunload', closeWarning);
    document.addEventListener('visibilitychange', saveOnHide);
    return () => {
      window.removeEventListener('beforeunload', closeWarning);
      document.removeEventListener('visibilitychange', saveOnHide);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [persist]);

  return { view, open, commit, close, persist, undo: () => step('undo'), redo: () => step('redo') };
}
