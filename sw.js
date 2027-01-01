// Bump VERSION on every release so old caches are dropped.
const PREFIX = 'wynox-';
const VERSION = 'v15';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/i18n.js', 'js/assets.js', 'js/blocks.js', 'js/world.js', 'js/textures.js', 'js/gl.js', 'js/audio.js',
  'js/intro.js', 'js/entities.js', 'js/minigames.js', 'js/tech.js', 'js/store.js', 'js/ui.js', 'js/game.js',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable.png',
  ...['parkour1', 'parkour2', 'parkour3', 'dropper1', 'dropper2', 'dropper3', 'tntrun', 'boatrace', 'spleef', 'escape1', 'escape2', 'herd', 'defense', 'treasure', 'speedbuild', 'minetycoon', 'farmtycoon'].map(g => `assets/covers/${g}.webp`)
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // github.io shares one origin across repos: only touch this game's caches
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first, so a new push shows up right away; cache when offline.
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if (res.ok) e.waitUntil(cache.put(request, res.clone()));
      return res;
    } catch {
      return (await cache.match(request, { ignoreSearch: true })) || (request.mode === 'navigate' ? cache.match('index.html') : Response.error());
    }
  })());
});
