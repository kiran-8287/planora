const express = require('express');
const cors = require('cors');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID, timingSafeEqual } = require('node:crypto');

const DEFAULT_PORT = 5050;
const DEFAULT_HOST = '127.0.0.1';
const MAX_BODY_SIZE = '10mb';
const MAX_LAYOUT_BYTES = 10 * 1024 * 1024;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const RESERVED_ID = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function validId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id) && !RESERVED_ID.test(id);
}

function layoutPath(directory, id) {
  if (!validId(id)) return null;
  const filename = path.resolve(directory, id + '.json');
  return path.dirname(filename) === directory ? filename : null;
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateLayout(body) {
  if (!isObject(body) || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 200) {
    return 'A layout name of 1 to 200 characters is required.';
  }
  if (body.id !== undefined && body.id !== null && !validId(body.id)) return 'Invalid layout identifier.';
  if (body.schemaVersion !== undefined && body.schemaVersion !== 1) return 'Unsupported project version.';
  if (body.schemaVersion === 1) {
    const structures = ['items', 'walls', 'rooms', 'openings', 'dimensions'];
    if (!Array.isArray(body.floors) || !body.floors.length || body.floors.length > 64) {
      return 'A project must have between 1 and 64 floors.';
    }
    if (body.floors.some((floor) => !isObject(floor) || !validId(floor.id) || typeof floor.name !== 'string'
      || structures.some((key) => !Array.isArray(floor[key]) || floor[key].length > 5000 || floor[key].some((entity) => !isObject(entity) || !validId(entity.id))))) {
      return 'Each project floor must contain supported geometry and identifiers.';
    }
    if (!body.floors.some((floor) => floor.id === body.activeFloorId)) return 'The active floor does not exist.';
    if (!['metric', 'imperial'].includes(body.units) || !/^[A-Z]{3}$/.test(body.currency || '')) {
      return 'Project units and currency are required.';
    }
  } else if (!Array.isArray(body.items) || body.items.length > 5000
    || (body.floors !== undefined && (!Array.isArray(body.floors) || body.floors.length > 64))) {
    return 'A legacy layout must contain a supported item and floor list.';
  }
  return null;
}

function revision(record) {
  return Number.isSafeInteger(record?.revision) && record.revision >= 0 ? record.revision : 0;
}

function entityTag(record) {
  return '"' + revision(record) + '"';
}

function hasAuthorization(req, token) {
  const received = Buffer.from(req.get('authorization') || '', 'utf8');
  const expected = Buffer.from('Bearer ' + token, 'utf8');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function allowedOrigin(origin, origins, token) {
  if (origins.has(origin)) return true;
  if (token) return false;
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === origin && LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function matchesConditional(req, saved) {
  const header = req.get('if-match');
  if (header) return header === entityTag(saved);
  if (req.body?.revision !== undefined) return req.body.revision === revision(saved);
  return typeof req.body?.lastUpdated === 'string' && req.body.lastUpdated === saved.lastUpdated;
}

function respondConflict(res, saved) {
  if (saved) res.setHeader('ETag', entityTag(saved));
  return res.status(409).json({
    error: 'This layout has changed. Open the latest revision before saving.',
    revision: revision(saved),
    lastUpdated: saved?.lastUpdated,
  });
}

async function readLayout(filename) {
  try {
    const status = await fs.lstat(filename);
    if (!status.isFile()) return null;
    if (status.size > MAX_LAYOUT_BYTES) throw new Error('Layout exceeds the supported size.');
    const record = JSON.parse((await fs.readFile(filename, 'utf8')).replace(/^\uFEFF/, ''));
    if (!isObject(record)) throw new Error('Layout must be a JSON object.');
    return record;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function writeLayout(filename, layout) {
  const json = JSON.stringify(layout) + '\n';
  if (Buffer.byteLength(json, 'utf8') > MAX_LAYOUT_BYTES) {
    throw Object.assign(new Error('Project exceeds the supported size.'), { status: 413 });
  }
  const temp = filename + '.' + randomUUID() + '.tmp';
  const handle = await fs.open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(json, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.rename(temp, filename);
  } finally {
    await fs.unlink(temp).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Failed to clean up a temporary layout file:', error.code);
    });
  }
}

function serializeRequests() {
  const pending = new Map();
  return async (id, operation) => {
    // Serialize aliases on a case-insensitive filesystem as well.
    const key = id.toLowerCase();
    const previous = pending.get(key) || Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    pending.set(key, current);
    try {
      return await current;
    } finally {
      if (pending.get(key) === current) pending.delete(key);
    }
  };
}

async function createApp({ layoutsDir = path.join(__dirname, 'data', 'layouts'), token, allowedOrigins = [] } = {}) {
  if (token !== undefined && (typeof token !== 'string' || !token.trim())) {
    throw new Error('PLANORA_API_TOKEN must contain a non-empty bearer token.');
  }
  await fs.mkdir(layoutsDir, { recursive: true, mode: 0o700 });
  const directory = await fs.realpath(layoutsDir);
  const origins = new Set(allowedOrigins);
  const serialize = serializeRequests();
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (!token && !LOCAL_HOSTS.has(req.hostname?.toLowerCase())) {
      return res.status(403).json({ error: 'The local layout service must be accessed through a loopback hostname.' });
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  app.use('/api/layouts', cors({
    origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigin(origin, origins, token))),
    methods: ['GET', 'POST', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'If-Match'],
    exposedHeaders: ['ETag'],
  }));
  app.use('/api/layouts', (req, res, next) => {
    const origin = req.get('origin');
    if (origin && !allowedOrigin(origin, origins, token)) {
      return res.status(403).json({ error: 'This origin is not allowed to access saved layouts.' });
    }
    if (token && !hasAuthorization(req, token)) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      return res.status(401).json({ error: 'Authorization is required.' });
    }
    return next();
  });
  app.use('/api/layouts', express.json({ limit: MAX_BODY_SIZE, inflate: false }));

  app.get('/api/layouts', async (_req, res) => {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const layouts = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const id = entry.name.slice(0, -5);
      const filename = layoutPath(directory, id);
      if (!filename) continue;
      try {
        const saved = await readLayout(filename);
        if (saved) layouts.push({ ...saved, id: saved.id || id });
      } catch {
        console.error('Skipped an unreadable local layout file:', entry.name);
      }
    }
    layouts.sort((a, b) => String(b.lastUpdated || b.updatedAt || '').localeCompare(String(a.lastUpdated || a.updatedAt || '')));
    res.json(layouts);
  });

  app.get('/api/layouts/:id', async (req, res) => {
    const filename = layoutPath(directory, req.params.id);
    if (!filename) return res.status(400).json({ error: 'Invalid layout identifier.' });
    const saved = await readLayout(filename);
    if (!saved) return res.status(404).json({ error: 'Layout not found.' });
    res.setHeader('ETag', entityTag(saved));
    return res.json(saved);
  });

  app.post('/api/layouts', async (req, res) => {
    const validation = validateLayout(req.body);
    if (validation) return res.status(400).json({ error: validation });
    const layoutId = req.body.id ?? randomUUID();
    const filename = layoutPath(directory, layoutId);
    return serialize(layoutId, async () => {
      const saved = await readLayout(filename);
      if (saved && !matchesConditional(req, saved)) return respondConflict(res, saved);
      if (!saved && (req.get('if-match') || (req.body.revision ?? 0) > 0)) return respondConflict(res, saved);
      const lastUpdated = new Date(Math.max(Date.now(), Date.parse(saved?.lastUpdated) + 1 || 0)).toISOString();
      const layout = {
        ...req.body,
        id: layoutId,
        name: req.body.name.trim(),
        revision: revision(saved) + 1,
        updatedAt: lastUpdated,
        lastUpdated,
      };
      await writeLayout(filename, layout);
      res.setHeader('ETag', entityTag(layout));
      return res.json({ message: 'Layout saved.', layout });
    });
  });

  app.delete('/api/layouts/:id', async (req, res) => {
    const id = req.params.id;
    const filename = layoutPath(directory, id);
    if (!filename) return res.status(400).json({ error: 'Invalid layout identifier.' });
    return serialize(id, async () => {
      const saved = await readLayout(filename);
      if (!saved) return res.json({ message: 'Layout deleted.', id });
      if (token && !req.get('if-match')) {
        return res.status(428).json({ error: 'Include the saved layout revision to delete it.' });
      }
      if (req.get('if-match') && !matchesConditional(req, saved)) return respondConflict(res, saved);
      await fs.unlink(filename);
      return res.json({ message: 'Layout deleted.', id });
    });
  });

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 400) return res.status(400).json({ error: 'The request body or URL is invalid.' });
    if (error.status === 413) return res.status(413).json({ error: 'The project exceeds the 10 MB limit.' });
    if (error.status === 415) return res.status(415).json({ error: 'Unsupported request encoding.' });
    console.error('Legacy layout storage error:', error.code || error.name);
    return res.status(500).json({ error: 'Layout storage is unavailable. Existing files have been kept.' });
  });

  return app;
}

async function start() {
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  const host = process.env.PLANORA_HOST || DEFAULT_HOST;
  const token = process.env.PLANORA_API_TOKEN;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a valid TCP port.');
  if (!LOCAL_HOSTS.has(host) && !token?.trim()) {
    throw new Error('A non-loopback PLANORA_HOST requires PLANORA_API_TOKEN.');
  }
  const allowedOrigins = (process.env.PLANORA_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean);
  const app = await createApp({ token, allowedOrigins });
  app.listen(port, host, (error) => {
    if (error) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    console.log('Planora legacy layout service listening on ' + host + ':' + port + '.');
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { createApp };
