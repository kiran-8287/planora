const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('./server');

async function serverFixture(t, options) {
  const root = await fs.realpath(os.tmpdir());
  const layoutsDir = await fs.mkdtemp(path.join(root, 'planora-backend-test-'));
  t.after(async () => {
    const owned = await fs.realpath(layoutsDir);
    assert.equal(path.dirname(owned), root);
    assert.match(path.basename(owned), /^planora-backend-test-/);
    await fs.rm(owned, { recursive: true });
  });
  const app = await createApp({ ...options, layoutsDir });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return 'http://127.0.0.1:' + server.address().port + '/api/layouts';
}

function send(url, method, body, headers) {
  return fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test('normal local layout CRUD preserves previous formats and serializes simultaneous edits', async (t) => {
  const endpoint = await serverFixture(t);
  assert.deepEqual(await (await fetch(endpoint)).json(), []);

  const first = await send(endpoint, 'POST', { name: 'First legacy layout', items: [], roomWidth: 800 });
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('etag'), '"1"');
  const { layout } = await first.json();
  const location = endpoint + '/' + layout.id;
  assert.equal((await (await fetch(location)).json()).roomWidth, 800);

  const results = await Promise.all([
    send(endpoint, 'POST', { ...layout, name: 'Edit A' }),
    send(endpoint, 'POST', { ...layout, name: 'Edit B' }),
  ]);
  assert.deepEqual(results.map((response) => response.status).sort(), [200, 409]);
  const latest = await fetch(location);
  assert.equal(latest.headers.get('etag'), '"2"');
  assert.equal((await latest.json()).revision, 2);

  const removed = await send(location, 'DELETE', undefined, { 'If-Match': '"2"' });
  assert.equal(removed.status, 200);
  assert.equal((await fetch(location)).status, 404);
});

test('hosted mode requires authorization and uses a revision for deletion', async (t) => {
  const token = 'temporary-test-only-token';
  const authorization = { Authorization: 'Bearer ' + token };
  const endpoint = await serverFixture(t, { token, allowedOrigins: ['https://planner.example'] });

  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal((await fetch(endpoint, { headers: { ...authorization, Origin: 'https://elsewhere.example' } })).status, 403);
  assert.equal((await fetch(endpoint, { headers: { ...authorization, Origin: 'https://planner.example' } })).headers.get('access-control-allow-origin'), 'https://planner.example');
  const invalid = await send(endpoint, 'POST', { id: 'Invalid layout name', name: 'Test', items: [] }, authorization);
  assert.equal(invalid.status, 400);

  const created = await send(endpoint, 'POST', { name: 'Hosted fixture', items: [] }, authorization);
  assert.equal(created.status, 200);
  const { layout } = await created.json();
  const location = endpoint + '/' + layout.id;
  assert.equal((await send(location, 'DELETE', undefined, authorization)).status, 428);
  assert.equal((await send(location, 'DELETE', undefined, { ...authorization, 'If-Match': created.headers.get('etag') })).status, 200);
});
