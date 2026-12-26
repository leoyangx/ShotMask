const CACHE_NAME = 'shotmask-v1-offline';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './tesseract/worker.min.js',
  './tesseract/lang/eng.traineddata.gz',
  './tesseract/core/tesseract-core-simd-lstm.wasm.js',
  './tesseract/core/tesseract-core-simd-lstm.wasm',
  './tesseract/core/tesseract-core-lstm.wasm.js',
  './tesseract/core/tesseract-core-lstm.wasm',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        PRECACHE_URLS.map((url) => cache.add(url).catch(() => null))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only handle same-origin requests; never proxy or leak external calls
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Stale-while-revalidate for HTML/JS/CSS, cache-first for heavy OCR/WASM files
        if (!url.pathname.includes('/tesseract/')) {
          fetch(request)
            .then((resp) => {
              if (resp && resp.ok) {
                caches.open(CACHE_NAME).then((c) => c.put(request, resp.clone()));
              }
            })
            .catch(() => {});
        }
        return cached;
      }

      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline', { status: 503 });
        });
    })
  );
});
