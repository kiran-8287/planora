import { id, normalizeProject } from './model.ts';

const DATABASE_NAME = 'planora-projects';
const PROJECTS = 'projects';
const RECOVERIES = 'recoveries';
const LEGACY_STORAGE_KEY = 'roomplanner_layouts';
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const sessionId = id();

export class ProjectStorageError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'ProjectStorageError';
    this.code = code;
  }
}

function storageError(cause) {
  if (cause instanceof ProjectStorageError) return cause;
  const message = cause?.name === 'QuotaExceededError'
    ? 'Browser storage is full. Download a project file before clearing storage.'
    : 'Planora could not access this browser’s project storage.';
  return new ProjectStorageError('STORAGE', message, { cause });
}

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.reject(storageError());
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(DATABASE_NAME, 1);
    } catch (error) {
      reject(storageError(error));
      return;
    }
    let blocked = false;
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore(PROJECTS, { keyPath: 'id' });
      const drafts = database.createObjectStore(RECOVERIES, { keyPath: 'recoveryId' });
      drafts.createIndex('projectId', 'projectId');
    };
    request.onerror = () => reject(storageError(request.error));
    request.onblocked = () => {
      blocked = true;
      reject(new ProjectStorageError('STORAGE', 'Close other Planora tabs so browser storage can be opened.'));
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      if (blocked) database.close();
      else resolve(database);
    };
  });
}

async function transaction(storeName, mode, operation) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const work = database.transaction(storeName, mode);
      const store = work.objectStore(storeName);
      let result;
      let failure;
      const done = (value) => { result = value; };
      const abort = (error) => {
        failure = error;
        work.abort();
      };
      work.oncomplete = () => resolve(result);
      work.onabort = () => reject(storageError(failure || work.error));
      try {
        operation(store, done, abort);
      } catch (error) {
        abort(error);
      }
    });
  } finally {
    database.close();
  }
}

function conflict() {
  return new ProjectStorageError('CONFLICT', 'This project changed in another tab. Open the latest saved version or save your edits as a copy.');
}

function readAll(store, done) {
  const request = store.getAll();
  request.onsuccess = () => done(request.result);
}

export async function listProjects() {
  const projects = await transaction(PROJECTS, 'readonly', readAll);
  return projects.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function loadProject(projectId) {
  return transaction(PROJECTS, 'readonly', (store, done) => {
    const request = store.get(projectId);
    request.onsuccess = () => done(request.result ?? null);
  });
}

export function saveProject(project, expectedRevision = project.revision ?? 0) {
  const clean = normalizeProject(project);
  return transaction(PROJECTS, 'readwrite', (store, done, abort) => {
    const request = store.get(clean.id);
    request.onsuccess = () => {
      const previous = request.result;
      if ((previous?.revision ?? 0) !== expectedRevision) {
        abort(conflict());
        return;
      }
      const saved = {
        ...clean,
        revision: expectedRevision + 1,
        updatedAt: new Date().toISOString(),
      };
      const write = store.put(saved);
      write.onsuccess = () => done(saved);
    };
  });
}

export function deleteProject(projectId, expectedRevision) {
  return transaction(PROJECTS, 'readwrite', (store, done, abort) => {
    const request = store.get(projectId);
    request.onsuccess = () => {
      const previous = request.result;
      if (expectedRevision !== undefined && previous?.revision !== expectedRevision) {
        abort(conflict());
        return;
      }
      if (!previous) {
        done(false);
        return;
      }
      const write = store.delete(projectId);
      write.onsuccess = () => done(true);
    };
  });
}

function recoveryKey(projectId) {
  return [sessionId, projectId].join(':');
}

function recoveryView(record) {
  if (!record) return null;
  return {
    ...record.project,
    recoveryId: record.recoveryId,
    recoveredAt: record.recoveredAt,
  };
}

export async function listRecoveries() {
  const records = await transaction(RECOVERIES, 'readonly', readAll);
  return records
    .sort((a, b) => b.recoveredAt.localeCompare(a.recoveredAt))
    .map(recoveryView);
}

export function loadRecovery(recoveryId) {
  return transaction(RECOVERIES, 'readonly', (store, done) => {
    const request = store.get(recoveryId);
    request.onsuccess = () => {
      if (request.result) {
        done(recoveryView(request.result));
        return;
      }
      const matches = store.index('projectId').getAll(recoveryId);
      matches.onsuccess = () => {
        const drafts = matches.result.sort((a, b) => b.recoveredAt.localeCompare(a.recoveredAt));
        done(recoveryView(drafts[0]));
      };
    };
  });
}

export function saveRecovery(project) {
  const clean = normalizeProject(project);
  const record = {
    recoveryId: recoveryKey(clean.id),
    projectId: clean.id,
    project: clean,
    recoveredAt: new Date().toISOString(),
  };
  return transaction(RECOVERIES, 'readwrite', (store, done) => {
    const request = store.put(record);
    request.onsuccess = () => done(recoveryView(record));
  });
}

export function clearRecovery(projectIdOrRecoveryId) {
  return transaction(RECOVERIES, 'readwrite', (store, done) => {
    const request = store.get(projectIdOrRecoveryId);
    request.onsuccess = () => {
      const remove = store.delete(request.result?.recoveryId || recoveryKey(projectIdOrRecoveryId));
      remove.onsuccess = () => done();
    };
  });
}

function convertLegacy(layouts) {
  const projects = [];
  const failures = [];
  if (!Array.isArray(layouts)) return { projects, failures: ['The legacy library was not a list of projects.'] };
  for (const [index, record] of layouts.entries()) {
    try {
      projects.push(normalizeProject(record));
    } catch (error) {
      failures.push((record?.name || 'Project ' + (index + 1)) + ': ' + error.message);
    }
  }
  return { projects, failures };
}

export function loadLegacyProjects() {
  try {
    const data = localStorage.getItem(LEGACY_STORAGE_KEY);
    return convertLegacy(data ? JSON.parse(data) : []);
  } catch {
    return { projects: [], failures: ['The older browser library could not be read. The original data has been kept.'] };
  }
}

export async function readLegacyServerProjects({ token, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  try {
    const response = await fetch('/api/layouts', { headers, signal });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error(response.status === 401
        ? 'The legacy server requires authorization.'
        : 'The legacy API is not available on this site.');
    }
    return convertLegacy(await response.json());
  } catch (error) {
    return { projects: [], failures: [error.message || 'The legacy API could not be reached.'] };
  }
}

function portableCopy(record) {
  const data = record?.format === 'planora-project' ? record.project : record;
  const project = normalizeProject(data);
  return { ...project, id: id(), revision: 0 };
}

export async function importProjectFile(file) {
  if (!file || typeof file.text !== 'function') {
    throw new ProjectStorageError('IMPORT', 'Choose a Planora project file.');
  }
  if (file.size > MAX_IMPORT_BYTES) {
    throw new ProjectStorageError('IMPORT', 'Project files must be 10 MB or smaller.');
  }
  try {
    return portableCopy(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
  } catch (cause) {
    throw new ProjectStorageError('IMPORT', 'This file is not a supported Planora project. ' + cause.message, { cause });
  }
}

export function parseSharedProject(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_IMPORT_BYTES) {
    throw new ProjectStorageError('IMPORT', 'This share link does not include a supported project.');
  }
  try {
    const legacy = JSON.parse(decodeURIComponent(atob(value.replace(/ /g, '+'))));
    if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) throw new Error('Expected a project object.');
    const source = legacy.schemaVersion === undefined
      ? { ...legacy, name: legacy.name || legacy.floorName || 'Shared project' }
      : legacy;
    return portableCopy(source);
  } catch (cause) {
    throw new ProjectStorageError('IMPORT', 'This share link could not be opened. ' + cause.message, { cause });
  }
}
