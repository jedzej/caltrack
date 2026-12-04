// CalTrack service worker: cache the app shell for offline use; updates via the (tiny) worker file itself.
const CACHE = 'caltrack-44b1cb8d892d';
const SHELL = ['./caltrack.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => {
  // cache: 'reload' skips the browser HTTP cache (GitHub Pages allows 10 min), so a new version installs its own files
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('caltrack-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Google, CDN: straight to network
  if (req.mode === 'navigate') {
    // cache first: the app opens instantly (and offline). New versions come through the light update check instead:
    // the page calls registration.update(), which fetches only this small file; its CACHE name is a hash of the app,
    // so any change installs a new worker, which downloads the new app once and takes over (the page then reloads).
    e.respondWith(caches.match('./caltrack.html').then(hit => hit || fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./caltrack.html', copy)); return r; })));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
