// TypingFlow v2 - Service Worker
const CACHE_NAME = 'typingflow-v2.1';

const LOCAL_ASSETS = [
  './',
  './index.html',
  './script.js',
  './style.css',
  './manifest.json',
];

const CDN_ASSETS = [
  'https://cdn.tailwindcss.com',
  'https://unpkg.com/lucide@latest/dist/umd/lucide.js',
  'https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js',
  'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js',
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Space+Grotesk:wght@400;500;600;700&display=swap',
];

// Install: cache local files first, then best-effort CDN
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await cache.addAll(LOCAL_ASSETS);
      const cdnPromises = CDN_ASSETS.map(url =>
        fetch(url, { mode: 'cors' })
          .then(res => { if (res.ok) cache.put(url, res); })
          .catch(() => {})
      );
      await Promise.allSettled(cdnPromises);
    })
  );
  self.skipWaiting();
});

// Activate: delete old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch: cache-first for everything (offline support)
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(event.request);

      // Always try network to update cache (stale-while-revalidate)
      const networkPromise = fetch(event.request, { mode: 'cors' })
        .then(res => {
          if (res && res.ok) cache.put(event.request, res.clone());
          return res;
        })
        .catch(() => null);

      // If cached, return immediately + update in background
      if (cached) {
        networkPromise.catch(() => {}); // background update
        return cached;
      }

      // Not cached: wait for network
      const networkRes = await networkPromise;
      if (networkRes) return networkRes;

      // Both failed: fallback
      if (event.request.destination === 'document') {
        return cache.match('./index.html');
      }
      return new Response('Offline - resource not cached', { status: 503 });
    })
  );
});
