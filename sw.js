// Lyra offline cache: the app opens instantly and album covers you've seen load from the phone.
const SHELL = 'lyra-shell-v3', ART = 'lyra-art-v1', FONTS = 'lyra-fonts-v1';
const SHELL_FILES = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'cover-sp1der.jpg', 'cover-smurk-atl-pluto.jpg'];
const ART_MAX = 1500;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => ![SHELL, ART, FONTS].includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const trim = async () => {
  const c = await caches.open(ART); const keys = await c.keys();
  for (let i = 0; i < keys.length - ART_MAX; i++) await c.delete(keys[i]);
};

// Cache first: covers and fonts never change for a given URL.
const cacheFirst = async (req, name) => {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) { c.put(req, res.clone()); if (name === ART && Math.random() < .05) trim(); }
  return res;
};

// Network first for the app itself, so updates arrive, with the saved copy when offline or slow.
const networkFirst = async req => {
  const c = await caches.open(SHELL);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3500))]);
    if (res && res.ok) c.put(req, res.clone());
    return res;
  } catch (err) {
    return (await c.match(req)) || (await c.match('index.html')) || Response.error();
  }
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (/(^|\.)mzstatic\.com$/.test(u.hostname) && req.mode !== 'cors') { e.respondWith(cacheFirst(req, ART).catch(() => fetch(req))); return; }
  if (u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com') { e.respondWith(cacheFirst(req, FONTS).catch(() => fetch(req))); return; }
  if (u.origin === self.location.origin && !u.pathname.endsWith('token.js')) { e.respondWith(networkFirst(req)); return; }
});
