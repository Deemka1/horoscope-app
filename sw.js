const CACHE_NAME = 'astro-shell-v59';
const BASE_URL = new URL('./', self.location);
const CORE_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './styles.css?v=2026.12.10.4',
  './redesign.css?v=2026.12.10.2',
  './design-system.css?v=2026.12.10.4',
  './app.js?v=2026.12.10.3',
  './pwa-install.js?v=1',
  './manifest.webmanifest',
  './icon.svg',
  './horoscope.json?v=2026.12.06.1',
  './monthly_forecasts.json?v=2026.12.06.1'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS.map(path => new URL(path, BASE_URL).toString()));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('astro-shell-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_URL.pathname)) return;

  if (request.mode === 'navigate') {
    const indexUrl = new URL('./index.html', BASE_URL).toString();
    const indexPath = new URL(indexUrl).pathname;
    const isHomeNavigation = url.pathname === BASE_URL.pathname || url.pathname === indexPath;

    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        // Only the actual app entry point may update the cached index document.
        // Topic landing pages must never replace the offline home screen.
        if (response && response.ok && isHomeNavigation) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(indexUrl, response.clone());
        }
        return response;
      } catch (error) {
        return (await caches.match(indexUrl)) ||
          (await caches.match(new URL('./offline.html', BASE_URL).toString())) ||
          new Response('Нет подключения к интернету.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  const isAppAsset = /\.(?:js|css|json|svg|webmanifest)$/.test(url.pathname);
  if (!isAppAsset) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
