// Service worker: makes Mindcase installable and fully playable offline.
//
// On install it stores every file the app needs (scripts, styles, icons and
// all the Lineup portraits) in one versioned cache. Pages are then served
// from that cache first, so the app opens instantly with no connection.
//
// Releasing an update: change VERSION (any new string). The browser sees
// sw.js changed, stores the new files under the new name, switches over and
// deletes the old cache; open pages show a "reload" note. If you add, rename
// or remove a file, update APP_FILES too (tests/pwa.test.mjs checks it).

const VERSION = '2026-12-18.4';
const CACHE = `mindcase-${VERSION}`;

const APP_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/storage.js',
  'js/games/cardCount.js',
  'js/games/digitSpan.js',
  'js/games/gridSequence.js',
  'js/games/index.js',
  'js/games/lineup.js',
  'js/games/plates.js',
  'js/games/names.js',
  'js/games/smalltalk.js',
  'js/games/sceneChange.js',
  'js/games/witness.js',
  'js/lib/countdown.js',
  'js/lib/daily.js',
  'js/lib/history.js',
  'js/lib/hud.js',
  'js/lib/marks.js',
  'js/lib/photos.js',
  'js/lib/prefs.js',
  'js/lib/pwa.js',
  'js/lib/qr.js',
  'js/lib/review.js',
  'js/lib/presets.js',
  'js/lib/backup.js',
  'js/lib/quiz.js',
  'js/lib/random.js',
  'js/lib/settings.js',
  'js/lib/share.js',
  'js/lib/shareSheet.js',
  'js/lib/smiley.js',
  'js/lib/sound.js',
  'js/lib/staircase.js',
  'js/lib/ui.js',
  'js/pages/daily.js',
  'js/pages/home.js',
  'js/pages/howto.js',
  'js/pages/play.js',
  'js/pages/profile.js',
  'js/pages/settings.js',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/favicon-32.png',
];

// Lineup portraits: assets/faces/01.jpg … 102.jpg (about 2 MB in all).
const FACE_COUNT = 102;
const FACE_FILES = Array.from({ length: FACE_COUNT }, (_, i) => `assets/faces/${String(i + 1).padStart(2, '0')}.jpg`);

// Resolve against the worker's own folder, so the app works at a domain root
// or under a project path such as https://name.github.io/mindcase/.
const url = (file) => new URL(file, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // cache: 'reload' skips the HTTP cache, so a new version never stores
      // a stale copy of a file the browser fetched earlier.
      await cache.addAll([...APP_FILES, ...FACE_FILES].map((f) => new Request(url(f), { cache: 'reload' })));
      // Everything the app runs is loaded at start-up, so switching an open
      // page to the new worker is safe; it keeps its old scripts until reload.
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith('mindcase-') && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const target = new URL(request.url);
  if (target.origin !== self.location.origin) return; // never touch other sites

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Opening the app (or any #/route, which the browser asks for as the
      // page itself) always gets the stored index.html.
      if (request.mode === 'navigate') {
        return (await cache.match(url('index.html'))) ?? fetch(request);
      }
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      // Not stored (a file added without updating APP_FILES): fetch it and
      // keep a copy so it works offline next time.
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') cache.put(request, response.clone());
      return response;
    })()
  );
});
