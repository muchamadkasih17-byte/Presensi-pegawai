const CACHE_VERSION = 'nawasena-shell-v11';
const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/WhatsApp_Image_2026-12-16_at_19.00.51_651a56ad.jpeg'
];

// Domain eksternal (Spreadsheet, Apps Script, Drive, Maps) TIDAK BOLEH di-cache
const NEVER_CACHE_HOSTS = [
  'script.google.com',
  'script.googleusercontent.com',
  'docs.google.com',
  'sheets.googleapis.com',
  'drive.google.com',
  'drive.usercontent.google.com',
  'googleusercontent.com',
  'maps.google.com',
  'maps.googleapis.com'
];

function shouldBypassCache(url, request) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  const host = url.hostname.toLowerCase();
  for (let i = 0; i < NEVER_CACHE_HOSTS.length; i++) {
    const blocked = NEVER_CACHE_HOSTS[i];
    if (host === blocked || host.endsWith('.' + blocked)) return true;
  }
  if (url.pathname === '/sw.js') return true;
  if (url.pathname.startsWith('/api/')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // Jangan pernah intercept atau cache request ke Spreadsheet / Drive / Apps Script / non-GET
  if (shouldBypassCache(url, req)) {
    return;
  }

  // Navigasi HTML: network-first agar versi baru langsung dipakai saat online,
  // jatuh ke cache app shell saat offline.
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put('/index.html', copy).catch(() => {});
            });
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Aset statis app shell (manifest, ikon, logo): stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(req, copy).catch(() => {});
            });
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
