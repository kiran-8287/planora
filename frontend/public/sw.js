const SCOPE = new URL(self.registration.scope);
const ASSETS = new URL('assets/', SCOPE);
const CACHE_PREFIX = 'planora-shell-' + SCOPE.pathname + '-';
const CACHE_NAME = CACHE_PREFIX + '1';
let navigationVersion = 0;

function builtAsset(url) {
  return url.origin === ASSETS.origin && url.pathname.startsWith(ASSETS.pathname);
}

async function retainShell(response, version = navigationVersion) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return;
  const markup = await response.clone().text();
  const urls = [...new Set(
    Array.from(markup.matchAll(/(?:src|href)=["']([^"']+)["']/gi), (match) => new URL(match[1], SCOPE))
      .filter(builtAsset)
      .map((url) => url.href),
  )];
  if (!urls.length) return;
  const cache = await caches.open(CACHE_NAME);
  const missing = [];
  for (const url of urls) {
    if (!(await cache.match(url))) missing.push(url);
  }
  if (missing.length) await cache.addAll(missing);
  if (version === navigationVersion) await cache.put(SCOPE.href, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(fetch(SCOPE.href, { cache: 'reload' }).then(retainShell));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
    await Promise.all(previous.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function builtFile(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin) return;
  if (builtAsset(url)) {
    event.respondWith(builtFile(request));
    return;
  }
  const isAppRoute = url.pathname === SCOPE.pathname || url.pathname === SCOPE.pathname + 'index.html';
  if (request.mode !== 'navigate' || !isAppRoute) return;
  const version = ++navigationVersion;
  const networkResponse = fetch(request);
  event.waitUntil(networkResponse.then((response) => retainShell(response.clone(), version)).catch(() => {}));
  event.respondWith(networkResponse.catch(async () => {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(SCOPE.href)) || new Response('Open Planora online once to use it offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    });
  }));
});
