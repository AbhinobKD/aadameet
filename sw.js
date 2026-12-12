/* AADAmeet service worker. One worker, two jobs:
     1. js/stream-sw.js  answers the video player's range requests under /__aadastream/ (live streaming).
     2. this file        keeps the app installable and able to start offline.
   Updating the app: just push to GitHub. App files are fetched from the network first (revalidated), so users get new code on the next
   open and nobody is stuck on an old copy. Only change VERSION when you add, rename or remove a file in PRECACHE. */
importScripts('js/stream-sw.js');          /* must stay first: it registers the /__aadastream/ fetch handler */

const VERSION = 'v2';
const SHELL = 'aadameet-shell-' + VERSION;
const RUNTIME = 'aadameet-runtime';         /* the MQTT library from its CDN */
const PRECACHE = [
  './',
  'index.html',
  'css/styles.css',
  'js/prefs.js',
  'js/haptics.js',
  'js/ui.js',
  'js/stickers.js',
  'js/groups.js',
  'js/home.js',
  'js/settings.js',
  'js/app.js',
  'js/register-sw.js',
  'js/vendor/mqtt.min.js',
  'js/stream-sw.js',
  'fonts/onest-latin-wght-normal.woff2',
  'fonts/onest-latin-ext-wght-normal.woff2',
  'fonts/bricolage-grotesque-latin-wght-normal.woff2',
  'fonts/jetbrains-mono-latin-500-normal.woff2',
  'fonts/jetbrains-mono-latin-700-normal.woff2',
  'fonts/material-icons-round.woff2',
  'manifest.webmanifest',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];
const CDN_HOSTS = new Set(['cdn.jsdelivr.net']);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== RUNTIME).map(k => caches.delete(k)))));
});

/* the cache key for a same-origin page: "/repo/" and "/repo/?x=1" are the same document */
const keyOf = u => { const p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname; return new Request(u.origin + p); };

async function networkFirst(req, u) {
  const cache = await caches.open(SHELL), key = keyOf(u);
  try {
    const res = await fetch(req.url, { cache: 'no-cache' });
    if (res.ok && res.type === 'basic') cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    if (req.mode === 'navigate') { const home = await cache.match(new Request(new URL('index.html', self.registration.scope).href)); if (home) return home; }
    throw err;
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(RUNTIME), hit = await cache.match(req);
  const fresh = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await fresh) || Response.error();
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const u = new URL(req.url);
  if (u.pathname.includes('/__aadastream/')) return;          /* the stream helper answers these */
  if (u.origin === self.location.origin) return e.respondWith(networkFirst(req, u));
  if (CDN_HOSTS.has(u.hostname)) return e.respondWith(staleWhileRevalidate(req));
});
