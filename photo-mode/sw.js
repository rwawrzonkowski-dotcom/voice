/* DIBS Photo Mode: offline cache. Registered only when the page is served over http or https.
   Pages are fetched from the network first and the cache is the offline fallback. Bump CACHE whenever the FILES list changes. */
var CACHE = 'dibs-photo-mode-v26';
var FILES = [
  './',
  'index.html',
  'stickers.html',
  'stickers.webmanifest',
  'css/stickers.css',
  'js/sk-render.js',
  'js/sk-backdrops.js',
  'js/sk-anim.js',
  'js/sk-ci-art.js',
  'js/sk-checkin.js',
  'js/sk-seg.js',
  'js/sk-segui.js',
  'js/sk-gif.js',
  'js/sk-zip.js',
  'js/sk-mp4.js',
  'js/sk-ui.js',
  'memes.html',
  'memes.webmanifest',
  'css/memes.css',
  'js/mm-art.js',
  'js/mm-templates.js',
  'js/mm-ui.js',
  'puppet.html',
  'puppet.webmanifest',
  'css/puppet.css',
  'js/pp-mouth.js',
  'js/pp-rig.js',
  'js/pp-props.js',
  'js/pp-set.js',
  'js/pp-setui.js',
  'js/pp-chicago.js',
  'js/pp-dance.js',
  'js/pp-danceui.js',
  'js/pp-export.js',
  'js/pp-show.js',
  'js/pp-showui.js',
  'js/pp-ui.js',
  'js/ep-psd.js',
  'js/ep-script.js',
  'js/ep-export.js',
  'js/ep-core.js',
  'js/ep-audio.js',
  'js/ep-assets.js',
  'js/ep-run.js',
  'js/ep-live.js',
  'js/ep-out.js',
  'js/ep-timeline.js',
  'js/ep-ui.js',
  'js/ep-ui-ep.js',
  'js/ep-ui-shot.js',
  'js/ep-ui-sound.js',
  'js/ep-ui-pocket.js',
  'js/ep-ui-out.js',
  'js/ep-boot.js',
  'episode.html',
  'css/episode.css',
  '../js/board-data.js',
  'movie.html',
  'manifest.webmanifest',
  'css/photo.css',
  'css/movie.css',
  'js/assets.js',
  'js/store.js',
  'js/extras.js',
  'js/craft.js',
  'js/puppets.js',
  'js/sets.js',
  'js/dof.js',
  'js/controls.js',
  'js/stickers.js',
  'js/app.js',
  'js/edit.js',
  'js/ui.js',
  'js/movie-showcase.js',
  'js/movie.js',
  'js/movie-actions.js',
  'js/movie-ui.js',
  'js/movie-templates.js',
  'js/movie-quick.js',
  'js/movie-edit.js',
  'vendor/three.min.js',
  '../fonts/lexend-latin-400-normal.woff2',
  '../fonts/lexend-latin-700-normal.woff2',
  '../fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  '../fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  '../img/icons/icon-192.png',
  '../img/icons/icon-512.png',
  '../img/icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('dibs-photo-mode-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // network first, so a new version shows on the next load; the saved copy is used when offline
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (res) {
    if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); });
  }));
});
