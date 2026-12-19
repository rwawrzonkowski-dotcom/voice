/* DIBS Movie Maker has moved into Episodes. This page only lets you take your old saved movies with you.
   It reads the Movie Maker's own saved data in this browser (database "dibs-photo-mode": stores "movies", "recipes", and the
   sound files "mmaudio-..." kept in "auto") and downloads it as one JSON file. It never writes or deletes anything. Plain ES5. */
(function () {
  'use strict';
  var DB = 'dibs-photo-mode';
  var btn = document.getElementById('dlBtn'), msg = document.getElementById('dlMsg');

  function say(t) { msg.textContent = t; }

  /* open the database only if it already exists. No version number means "whatever is there"; if the browser starts to make a new one, stop it. */
  function open() {
    return new Promise(function (res) {
      if (!window.indexedDB) return res(null);
      var rq;
      try { rq = indexedDB.open(DB); } catch (e) { return res(null); }
      rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) {} };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = rq.onblocked = function () { res(null); };
    });
  }
  function all(db, name) {
    return new Promise(function (res) {
      if (!db.objectStoreNames.contains(name)) return res([]);
      try {
        var r = db.transaction(name).objectStore(name).getAll();
        r.onsuccess = function () { res(r.result || []); };
        r.onerror = function () { res([]); };
      } catch (e) { res([]); }
    });
  }
  function readAll() {
    return open().then(function (db) {
      if (!db) return null;
      return Promise.all([all(db, 'movies'), all(db, 'recipes'), all(db, 'auto')]).then(function (a) {
        db.close();
        var audio = a[2].filter(function (r) { return r && typeof r.id === 'string' && r.id.indexOf('mmaudio-') === 0; });
        return { movies: a[0], recipes: a[1], audio: audio };
      });
    });
  }
  function save(data) {
    var out = { file: 'dibs-movie-maker-backup', made: new Date().toISOString(), movies: data.movies, recipes: data.recipes, sounds: data.audio };
    var blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
    var a = document.createElement('a'), d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    a.href = URL.createObjectURL(blob);
    a.download = 'dibs-saved-movies-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    return blob.size;
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  btn.addEventListener('click', function () {
    btn.disabled = true; say('Looking for your saved movies...');
    readAll().then(function (data) {
      btn.disabled = false;
      if (!data || (!data.movies.length && !data.recipes.length)) { say('No saved movies on this device.'); return; }
      var size = save(data);
      say('Done. Saved ' + plural(data.movies.length, 'movie') + ' and ' + plural(data.recipes.length, 'recipe') + ' (' + Math.max(1, Math.round(size / 1024)) + ' KB). Look in your Downloads or Files.');
    }, function () { btn.disabled = false; say('Sorry, this browser would not let me read your saved movies.'); });
  });
})();
