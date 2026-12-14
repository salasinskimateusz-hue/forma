// Service worker: powłoka aplikacji działa offline; dane z Apps Script zawsze idą do sieci
// (ostatnia odpowiedź jest zapisana przez aplikację w localStorage).
const CACHE = 'forma-v16';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/util.js', './js/calc.js', './js/charts.js','./js/explore.js', './js/volume.js', './js/measurements.js', './js/data.js', './js/demo.js', './js/store.js', './js/icons.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './js/training.js', './js/progress.js', './js/training-charts.js', './js/body-history.js', './js/review.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('forma-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;
  // Sieć najpierw (świeży kod po aktualizacji), pamięć podręczna, gdy brak sieci.
  e.respondWith(
    fetch(req, url.origin === location.origin ? {cache:'no-cache'} : {}).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
