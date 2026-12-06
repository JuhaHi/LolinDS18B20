const CACHE_NAME = 'templogger-v4';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json'
];

// 1. Asennus: tallenna perusrunko välimuistiin ja ota uusi SW heti käyttöön
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

// 2. Aktivointi: poista vanhat välimuistiversiot ja ota välilehdet hallintaan
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// 3. Pyyntöjen käsittely
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Älä koskaan välimuistita tai kaappaa Supabase- tai non-GET-pyyntöjä
  if (event.request.method !== 'GET' || url.hostname.endsWith('supabase.co')) {
    return;
  }

  // HTML-navigoinneille Network-First: hae aina uusin index.html verkosta,
  // ja käytä välimuistia vain jos netti on poikki
  if (event.request.mode === 'navigate' || url.pathname.endsWith('index.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return networkResponse;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Muille tiedostoille (CDN-kirjastot, ikonit): Cache-First + taustapäivitys
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      });
    })
  );
});
