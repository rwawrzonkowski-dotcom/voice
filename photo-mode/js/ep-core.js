/* DIBS Episode Engine: the episode itself. The data (episode, scenes, shots, clips, effects), undo, where it is kept (IndexedDB in this browser),
   the .dibsep project file (a zip) and the importers for old .dibsshow files and the Show data already kept by Puppet Studio.
   Plain ES5 in an IIFE. Nothing is fetched.

   episode = { v: 1, id, name, aspect '16:9'|'9:16', scenes: [{ id, name, shots: [shot] }], tracks: { music: [clip], sfx: [clip] }, assets: { id: asset }, saved }
   shot    = { id, name, source 'script'|'live'|'board', set, setName, cast: [{ kind, color }] (up to 4), framing, script, note, dur (seconds, kept up to date),
               tail (seconds of hold after the last script line), trimIn, trimOut (live shots, seconds cut from the start and the end of the take),
               board (asset id, for a storyboard shot), voice: [{ id, asset, name, line (script line number or 0), offset (seconds, when line is 0), dur, vol }],
               overlays: [{ id, asset, blend, opacity, start, end (0 = to the end of the shot), x, y, scale, loop }],
               transition 'cut'|'fade'|'paper wipe' (into the NEXT shot), takes: [{ id, n, at, voice, who (-1 whole cast or a cast number) }], star (take id), over: { castNumber: take id } }
   clip    = { id, asset, name, start (seconds in the episode), vol 0..1, fadeIn, fadeOut, dur (0 = the whole file) }
   asset   = { id, kind 'backdrop'|'floor'|'prop'|'fx'|'board'|'image'|'audio'|'take', name, mime, w, h, frames, cols, fw, fh, durs, layer, size }
   The bytes of every asset (and every take file) live in EP.S.blobs[id] while the episode is open. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {};
  var PP = window.PP, SK = window.SK;
  var MAX_SECS = 1200, WARN_SECS = 900, SOFT_MIN = 120;
  EP.LIMITS = { max: MAX_SECS, warn: WARN_SECS, min: SOFT_MIN, castMax: 4 };
  var S = EP.S = { ep: null, blobs: {}, dirty: {}, sel: '', tab: 'episode', T: 0, playing: false, changed: false, listeners: [] };
  var FRAMES = ['wide', 'medium', 'close'], BLENDS = ['normal', 'screen', 'multiply', 'add'], TRANS = ['cut', 'fade', 'paper wipe'];
  EP.BLENDS = BLENDS; EP.TRANS = TRANS;

  function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }
  function num(v, d, a, b) { v = +v; if (!isFinite(v)) v = d; return v < a ? a : v > b ? b : v; }
  EP.uid = function () { return PP.uid(); };
  EP.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  EP.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  EP.fmt = function (sec) { sec = Math.max(0, Math.floor(sec + 1e-6)); return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60); };
  EP.bytesText = function (n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  EP.on = function (fn) { S.listeners.push(fn); };
  EP.emit = function (what) { S.listeners.slice().forEach(function (fn) { try { fn(what); } catch (e) { if (window.console) console.error(e); } }); };

  /* ---------- making things ---------- */
  EP.newShot = function (o) {
    o = o || {};
    var set = o.set ? PP.cloneSet(o.set) : PP.newSet('');
    return { id: EP.uid(), name: o.name || '', source: o.source || 'script', set: set, setName: set.name || '', cast: (o.cast || [{ kind: 'dibs', color: 0 }]).slice(0, 4).map(function (c) { return { kind: c.kind, color: c.color || 0 }; }),
      framing: 'wide', script: o.script || '', note: '', dur: o.dur || 3, tail: 0.6, trimIn: 0, trimOut: 0, board: '', voice: [], overlays: [], transition: 'cut', takes: [], star: '', over: {} };
  };
  EP.newEpisode = function (name, aspect) {
    var sc = { id: EP.uid(), name: 'Scene 1', shots: [] };
    return { v: 1, id: EP.uid(), name: name || 'My episode', aspect: aspect === '9:16' ? '9:16' : '16:9', scenes: [sc], tracks: { music: [], sfx: [] }, assets: {}, saved: 0 };
  };
  EP.shotList = function (ep) { var l = []; (ep || S.ep).scenes.forEach(function (sc, i) { sc.shots.forEach(function (sh, j) { l.push({ scene: sc, shot: sh, si: i, hi: j }); }); }); return l; };
  EP.findShot = function (id, ep) { var l = EP.shotList(ep), i; for (i = 0; i < l.length; i++) if (l[i].shot.id === id) return l[i]; return null; };
  EP.curShot = function () { return S.sel ? (EP.findShot(S.sel) || null) : null; };
  /* the same data, copied, with the long picture strings shared (so 50 undo steps stay small) */
  function deep(v) {
    if (v === null || typeof v !== 'object') return v;
    var o, k, i;
    if (Array.isArray(v)) { o = new Array(v.length); for (i = 0; i < v.length; i++) o[i] = deep(v[i]); return o; }
    o = {}; for (k in v) { if (k.charAt(0) === '_') continue; o[k] = deep(v[k]); }
    return o;
  }
  EP.deep = deep;

  /* ---------- making anything read from storage or a file into a safe episode ---------- */
  EP.clean = function (o) {
    var ep = EP.newEpisode(clip(o && o.name, 60) || 'My episode', o && o.aspect);
    ep.id = clip(o && o.id, 24) || ep.id; ep.saved = +(o && o.saved) || 0; ep.scenes = [];
    var DPP = window.DP && window.DP.PUPPETS || {};
    ((o && o.scenes) || []).slice(0, 80).forEach(function (sc) {
      var ns = { id: clip(sc.id, 24) || EP.uid(), name: clip(sc.name, 60), shots: [] };
      (sc.shots || []).slice(0, 200).forEach(function (sh) {
        var n = EP.newShot({ source: ['script', 'live', 'board'].indexOf(sh.source) >= 0 ? sh.source : 'script', set: PP.cleanSet(sh.set || {}) });
        n.id = clip(sh.id, 24) || n.id; n.name = clip(sh.name, 40); n.setName = clip(sh.setName, 60);
        n.cast = (sh.cast || []).filter(function (c) { return c && DPP[c.kind]; }).slice(0, 4).map(function (c) { return { kind: c.kind, color: +c.color || 0 }; });
        if (!n.cast.length) n.cast = [{ kind: 'dibs', color: 0 }];
        n.framing = FRAMES.indexOf(sh.framing) >= 0 ? sh.framing : 'wide';
        n.script = clip(sh.script, 20000); n.note = clip(sh.note, 300); n.dur = num(sh.dur, 3, 0.2, MAX_SECS); n.tail = num(sh.tail, 0.6, 0, 30);
        n.trimIn = num(sh.trimIn, 0, 0, MAX_SECS); n.trimOut = num(sh.trimOut, 0, 0, MAX_SECS); n.board = clip(sh.board, 24);
        n.transition = TRANS.indexOf(sh.transition) >= 0 ? sh.transition : 'cut';
        (sh.voice || []).slice(0, 60).forEach(function (v) { if (v && v.asset) n.voice.push({ id: clip(v.id, 24) || EP.uid(), asset: clip(v.asset, 24), name: clip(v.name, 40), line: Math.round(num(v.line, 0, 0, 9999)), offset: num(v.offset, 0, 0, MAX_SECS), dur: num(v.dur, 0, 0, MAX_SECS), vol: num(v.vol, 1, 0, 1.5) }); });
        (sh.overlays || []).slice(0, 30).forEach(function (v) { if (v && v.asset) n.overlays.push({ id: clip(v.id, 24) || EP.uid(), asset: clip(v.asset, 24), blend: BLENDS.indexOf(v.blend) >= 0 ? v.blend : 'normal', opacity: num(v.opacity, 1, 0, 1), start: num(v.start, 0, 0, MAX_SECS), end: num(v.end, 0, 0, MAX_SECS), x: num(v.x, 0.5, -1, 2), y: num(v.y, 0.5, -1, 2), scale: num(v.scale, 1, 0.05, 8), loop: v.loop !== false }); });
        (sh.takes || []).slice(0, 40).forEach(function (t) { if (t && t.id) n.takes.push({ id: clip(t.id, 24), n: +t.n || 0, at: +t.at || 0, voice: !!t.voice, who: t.who === undefined ? -1 : Math.round(num(t.who, -1, -1, 3)) }); });
        if (sh.star && n.takes.some(function (t) { return t.id === sh.star; })) n.star = sh.star;
        for (var k in (sh.over || {})) if (n.takes.some(function (t) { return t.id === sh.over[k]; }) && +k >= 0 && +k < 4) n.over[k] = sh.over[k];
        ns.shots.push(n);
      });
      ep.scenes.push(ns);
    });
    if (!ep.scenes.length) ep.scenes.push({ id: EP.uid(), name: 'Scene 1', shots: [] });
    ['music', 'sfx'].forEach(function (tk) {
      ((o && o.tracks && o.tracks[tk]) || []).slice(0, 200).forEach(function (c) { if (c && c.asset) ep.tracks[tk].push({ id: clip(c.id, 24) || EP.uid(), asset: clip(c.asset, 24), name: clip(c.name, 40), start: num(c.start, 0, 0, MAX_SECS), vol: num(c.vol, 0.8, 0, 1.5), fadeIn: num(c.fadeIn, 0, 0, 60), fadeOut: num(c.fadeOut, 0, 0, 60), dur: num(c.dur, 0, 0, MAX_SECS) }); });
    });
    for (var id in ((o && o.assets) || {})) {
      var a = o.assets[id]; if (!a) continue;
      ep.assets[clip(id, 24)] = { id: clip(id, 24), kind: ['backdrop', 'floor', 'prop', 'fx', 'board', 'image', 'audio', 'take'].indexOf(a.kind) >= 0 ? a.kind : 'image', name: clip(a.name, 60), mime: clip(a.mime, 40), w: +a.w || 0, h: +a.h || 0, frames: Math.max(1, +a.frames || 1), cols: Math.max(1, +a.cols || 1), fw: +a.fw || +a.w || 0, fh: +a.fh || +a.h || 0, durs: (a.durs || []).slice(0, 400).map(function (d) { return +d || 100; }), layer: ['back', 'middle', 'front'].indexOf(a.layer) >= 0 ? a.layer : 'middle', size: +a.size || 0, dur: +a.dur || 0 };
    }
    return ep;
  };

  /* ---------- the length ---------- */
  /* where every shot starts: [{ shot, scene, si, hi, start, dur }] and the total */
  EP.layout = function (ep) {
    ep = ep || S.ep; var t = 0, items = [];
    EP.shotList(ep).forEach(function (e) { var d = Math.max(0.2, e.shot.dur || 0.2); items.push({ shot: e.shot, scene: e.scene, si: e.si, hi: e.hi, start: t, dur: d }); t += d; });
    return { items: items, total: t };
  };
  EP.lengthNote = function (total) {
    if (total > MAX_SECS) return { level: 'bad', text: 'This is past 20 minutes. The video can only be 20 minutes, so the end will be cut off.' };
    if (total > WARN_SECS) return { level: 'warn', text: 'This is longer than 15 minutes. It can still be made, but long videos take a long time.' };
    if (total > 0 && total < SOFT_MIN) return { level: 'note', text: 'Short so far. Most episodes run 2 to 15 minutes.' };
    return { level: 'ok', text: '' };
  };

  /* ---------- changing it, with undo ---------- */
  var undoList = [], redoList = [];
  EP.checkpoint = function () {
    if (!S.ep) return;
    undoList.push(deep(S.ep)); if (undoList.length > 50) undoList.shift();
    redoList.length = 0; S.changed = true;
  };
  function swapTo(snap) {
    var keepSel = S.sel; S.ep = snap; S.changed = true;
    if (!EP.findShot(keepSel)) { var l = EP.shotList(); S.sel = l.length ? l[0].shot.id : ''; }
    EP.run && EP.run.invalidateAll && EP.run.invalidateAll();
    EP.emit('replace');
  }
  EP.undo = function () { if (!undoList.length) return false; redoList.push(deep(S.ep)); swapTo(undoList.pop()); return true; };
  EP.redo = function () { if (!redoList.length) return false; undoList.push(deep(S.ep)); swapTo(redoList.pop()); return true; };
  EP.canUndo = function () { return undoList.length > 0; };
  EP.canRedo = function () { return redoList.length > 0; };
  EP.clearUndo = function () { undoList.length = 0; redoList.length = 0; };
  /* every change goes through here: a checkpoint, the change, then the screen is told */
  EP.edit = function (fn, what) { EP.checkpoint(); fn(S.ep); S.changed = true; if (EP.run && EP.run.changed) EP.run.changed(); EP.emit(what || 'edit'); };

  /* ---------- the bytes ---------- */
  EP.putBlob = function (id, blob) { S.blobs[id] = blob; S.dirty[id] = true; };
  EP.refs = function (ep) {
    var r = {}; ep = ep || S.ep;
    EP.shotList(ep).forEach(function (e) {
      var s = e.shot; if (s.board) r[s.board] = 1;
      s.voice.forEach(function (v) { r[v.asset] = 1; }); s.overlays.forEach(function (o) { r[o.asset] = 1; }); s.takes.forEach(function (t) { r[t.id] = 1; });
    });
    ep.tracks.music.concat(ep.tracks.sfx).forEach(function (c) { r[c.asset] = 1; });
    return r;
  };
  /* assets nobody uses are still kept when they are in the library (backdrops, props, effects); audio and takes go when nothing refers to them */
  EP.keptIds = function (ep) {
    var r = EP.refs(ep), k; ep = ep || S.ep;
    for (k in ep.assets) if (['backdrop', 'floor', 'prop', 'fx', 'board', 'image'].indexOf(ep.assets[k].kind) >= 0) r[k] = 1;
    return r;
  };

  /* ---------- kept in this browser ---------- */
  var DB = 'dibs-episodes';
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser cannot keep episodes here.'));
      var rq; try { rq = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore('episodes', { keyPath: 'id' }); var b = rq.result.createObjectStore('blobs', { keyPath: 'key' }); b.createIndex('ep', 'ep'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('indexedDB failed')); };
    });
  }
  function run(stores, mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(stores, mode), out = fn(tx);
        tx.oncomplete = function () { db.close(); res(out && out.result !== undefined ? out.result : undefined); };
        tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('indexedDB failed')); };
      });
    });
  }
  function plain(ep) { var o = deep(ep); EP.shotList(o).forEach(function (e, i) { e.shot.set = PP.cloneSet(EP.shotList(ep)[i].shot.set); }); return o; }
  EP.store = {
    list: function () {
      return run('episodes', 'readonly', function (tx) { return tx.objectStore('episodes').getAll(); }).then(function (all) {
        return (all || []).map(function (o) { var n = 0, secs = 0; (o.scenes || []).forEach(function (sc) { (sc.shots || []).forEach(function (sh) { n++; secs += +sh.dur || 0; }); }); return { id: o.id, name: o.name, shots: n, secs: secs, saved: o.saved || 0 }; }).sort(function (a, b) { return b.saved - a.saved; });
      }, function () { return []; });
    },
    /* -> { ep, blobs } */
    get: function (id) {
      return run(['episodes', 'blobs'], 'readonly', function (tx) {
        var out = { ep: null, blobs: [] }, a = tx.objectStore('episodes').get(id), b = tx.objectStore('blobs').index('ep').getAll(id);
        a.onsuccess = function () { out.ep = a.result; }; b.onsuccess = function () { out.blobs = b.result || []; };
        return { get result() { return out; } };
      }).then(function (o) {
        if (!o || !o.ep) throw new Error('That episode is not saved here.');
        var m = {}; o.blobs.forEach(function (r) { m[r.key.slice(id.length + 1)] = r.blob; });
        return { ep: EP.clean(o.ep), blobs: m };
      });
    },
    /* saves the episode and only the bytes that changed; takes out bytes nobody uses */
    put: function (ep, blobs, dirty) {
      var o = plain(ep); o.saved = Date.now(); var keep = EP.keptIds(ep);
      return run(['episodes', 'blobs'], 'readwrite', function (tx) {
        tx.objectStore('episodes').put(o);
        var bs = tx.objectStore('blobs'), k;
        for (k in dirty) if (blobs[k] && keep[k]) bs.put({ key: ep.id + '|' + k, ep: ep.id, blob: blobs[k] });
        var cur = bs.index('ep').getAllKeys(ep.id);
        cur.onsuccess = function () { (cur.result || []).forEach(function (key) { if (!keep[key.slice(ep.id.length + 1)]) bs.delete(key); }); };
      }).then(function () { ep.saved = o.saved; return o.saved; });
    },
    del: function (id) {
      return run(['episodes', 'blobs'], 'readwrite', function (tx) {
        tx.objectStore('episodes').delete(id);
        var bs = tx.objectStore('blobs'), cur = bs.index('ep').getAllKeys(id);
        cur.onsuccess = function () { (cur.result || []).forEach(function (k) { bs.delete(k); }); };
      });
    }
  };
  EP.save = function () {
    if (!S.ep) return Promise.reject(new Error('Nothing to save.'));
    var ep = S.ep, dirty = S.dirty; S.dirty = {};
    return EP.store.put(ep, S.blobs, dirty).then(function (at) { S.changed = false; EP.emit('saved'); return at; }, function (e) { var k; for (k in dirty) S.dirty[k] = true; throw e; });
  };

  /* ---------- opening ---------- */
  EP.open = function (ep, blobs) {
    S.ep = ep; S.blobs = blobs || {}; S.dirty = {}; S.T = 0; S.playing = false; S.changed = false; EP.clearUndo();
    var l = EP.shotList(ep); S.sel = l.length ? l[0].shot.id : '';
    if (EP.run && EP.run.invalidateAll) EP.run.invalidateAll();
    EP.emit('open');
  };
  EP.openSaved = function (id) { return EP.store.get(id).then(function (r) { EP.open(r.ep, r.blobs); return r.ep; }); };
  EP.duplicate = function (id) {
    return EP.store.get(id).then(function (r) {
      var ep = r.ep; ep.id = EP.uid(); ep.name = clip(ep.name + ' copy', 60);
      var d = {}; for (var k in r.blobs) d[k] = true;
      return EP.store.put(ep, r.blobs, d).then(function () { return ep; });
    });
  };

  /* ---------- the .dibsep file: episode.json, a set folder for every shot, and the bytes of every asset and take ---------- */
  var EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/webm': 'webm', 'application/zip': 'dibstake' };
  EP.projectFile = function (ep, blobs) {
    ep = ep || S.ep; blobs = blobs || S.blobs;
    var z = SK.zipBuilder(), meta = plain(ep), keep = EP.keptIds(ep), list = EP.shotList(ep), p, files = {};
    meta.format = 'dibs-episode'; meta.saved = new Date().toISOString();
    meta.scenes.forEach(function (sc) { sc.shots.forEach(function (sh) { delete sh.set; }); });
    meta.files = files;
    Object.keys(keep).forEach(function (id) { var b = blobs[id]; if (b) files[id] = { file: 'blobs/' + id + '.' + (EXT[b.type] || 'bin'), mime: b.type || '' }; });
    p = z.add('episode.json', JSON.stringify(meta));
    list.forEach(function (e) { p = p.then(function () { return PP.packSet(z, e.shot.set, 'sets/' + e.shot.id + '/'); }); });
    Object.keys(files).forEach(function (id) { p = p.then(function () { return z.add(files[id].file, blobs[id]); }); });
    return p.then(function () { return z.finish(); });
  };
  /* -> { ep, blobs } from a .dibsep file */
  EP.readProject = function (blob) {
    return SK.readZip(blob).then(function (files) {
      if (!files['episode.json']) throw new Error('This is not an episode file.');
      var meta;
      try { meta = JSON.parse(new TextDecoder().decode(files['episode.json'])); } catch (e) { throw new Error('This episode file is damaged.'); }
      if (meta.format !== 'dibs-episode') throw new Error('This is not an episode file.');
      ((meta.scenes || [])).forEach(function (sc) { (sc.shots || []).forEach(function (sh) { try { sh.set = PP.unpackSet(files, 'sets/' + sh.id + '/') || PP.newSet(''); } catch (e) { sh.set = PP.newSet(''); } }); });
      var ep = EP.clean(meta), blobs = {}, id;
      for (id in (meta.files || {})) { var f = meta.files[id], u = files[f.file]; if (u) blobs[id] = new Blob([u], { type: f.mime || 'application/octet-stream' }); }
      ep.id = EP.uid();   // an imported file is always a new episode, never over an old one
      return { ep: ep, blobs: blobs };
    });
  };

  /* ---------- old Puppet Studio shows ---------- */
  /* a show { scenes, shots with takes } and its take files -> an episode. Every shot becomes a live shot that plays its starred take. */
  EP.fromShow = function (show, takeBlobs) {
    var ep = EP.newEpisode(show.name, show.aspect), blobs = {};
    ep.scenes = show.scenes.map(function (sc) {
      return { id: EP.uid(), name: sc.name, shots: sc.shots.map(function (sh) {
        var n = EP.newShot({ source: 'live', set: sh.set, cast: sh.cast, name: sh.name });
        n.framing = sh.framing; n.note = [sh.script, sh.note].filter(Boolean).join(' / ').slice(0, 300); n.setName = sh.setName || '';
        (sh.takes || []).forEach(function (t) {
          var b = takeBlobs[t.id]; if (!b) return;
          var id = EP.uid(); blobs[id] = b; n.takes.push({ id: id, n: t.n, at: t.at, voice: !!t.voice, who: -1 });
          if (sh.star === t.id) n.star = id;
        });
        var st = n.takes.filter(function (t) { return t.id === n.star; })[0]; n.dur = st && st.n ? st.n / 30 : 3;
        return n;
      }) };
    });
    return { ep: ep, blobs: blobs };
  };
  EP.importShowFile = function (blob) { return PP.show.readFile(blob).then(function (r) { return EP.fromShow(r.show, r.takes); }); };
  EP.listOldShows = function () { return PP.show.store.list(); };
  EP.importOldShow = function (name) {
    return PP.show.store.get(name).then(function (show) {
      var ids = [], takes = {};
      PP.show.shotList(show).forEach(function (e) { e.shot.takes.forEach(function (t) { ids.push(t.id); }); });
      return ids.reduce(function (p, id) { return p.then(function () { return PP.show.store.getTakeBlob(id).then(function (b) { takes[id] = b; }, function () {}); }); }, Promise.resolve()).then(function () { return EP.fromShow(show, takes); });
    });
  };

  /* ---------- a file for the person ---------- */
  EP.download = function (blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 20000);
  };
  EP.slug = function (s) { return String(s || 'episode').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'episode'; };
})();
