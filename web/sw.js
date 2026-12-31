/* Service worker: red primero (siempre la versión más nueva); si no hay conexión, usa lo último que se vio.
   Solo guarda archivos propios del sitio. Las llamadas a Supabase (otro dominio) nunca pasan por la caché. */
const CACHE = 'honorarios-v1';
const SHELL = ['./app/', './css/styles.css', './css/landing.css', './js/tema.js', './js/captcha.js', './js/calc.js', './js/finanzas.js', './js/dinero.js', './js/landing.js', './js/cfdi.js', './js/recurrente.js', './js/respaldo.js', './js/anual.js', './js/store.js', './js/app.js', './js/actions.js', './vendor/supabase.js', './fonts/instrument-sans-latin-wght-normal.woff2', './icons/icon.svg', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./app/') : Response.error())))
  );
});
