/* DIBS Puppet Studio: shows. A show is scenes, a scene is shots, a shot is a set, one or two puppets, a framing, a script line and a note.
   This file holds the data, the places it is kept (IndexedDB in this browser, and the .dibsshow file), the pictures (shot thumbnails and the storyboard sheet)
   and the export (numbered MP4 clips, the storyboard PNG and shot-list.txt in one zip). pp-showui.js is the Show tab on top of it. Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP, SH = PP.show = {};
  var FRAMES = ['wide', 'medium', 'close'];

  /* ---------- the data ---------- */
  function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }
  SH.newShot = function (set, cast) {
    return { id: PP.uid(), name: '', set: PP.cloneSet(set || PP.newSet('')), setName: (set && set.name) || '', cast: (cast || [{ kind: 'dibs', color: 0 }]).map(function (c) { return { kind: c.kind, color: c.color || 0 }; }), framing: 'wide', script: '', note: '', takes: [], star: '' };
  };
  SH.newShow = function (name, aspect) {
    var s = { v: 1, name: name || 'My show', aspect: aspect === '16:9' ? '16:9' : '9:16', scenes: [{ id: PP.uid(), name: 'Scene 1', shots: [] }] };
    return s;
  };
  SH.shotList = function (show) { var l = []; show.scenes.forEach(function (sc, i) { sc.shots.forEach(function (sh, j) { l.push({ scene: sc, shot: sh, si: i, hi: j }); }); }); return l; };
  SH.find = function (show, id) { var l = SH.shotList(show), i; for (i = 0; i < l.length; i++) if (l[i].shot.id === id) return l[i]; return null; };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  SH.number = function (e) { return pad2(e.si + 1) + '-' + pad2(e.hi + 1); };
  /* a short name for file names: the shot's own name, else the first words of the script, else "shot" */
  SH.shortName = function (shot) {
    var t = (shot.name || '').trim() || (shot.script || '').trim().split(/\s+/).slice(0, 3).join(' ') || 'shot';
    t = t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'shot';
    return t;
  };
  /* make anything read from storage or a file into a safe show */
  SH.clean = function (o) {
    var s = SH.newShow(clip(o && o.name, 60) || 'My show', o && o.aspect);
    s.scenes = [];
    ((o && o.scenes) || []).slice(0, 40).forEach(function (sc) {
      var ns = { id: clip(sc.id, 24) || PP.uid(), name: clip(sc.name, 60), shots: [] };
      (sc.shots || []).slice(0, 80).forEach(function (sh) {
        var set = PP.cleanSet(sh.set || {}), cast = (sh.cast || []).filter(function (c) { return c && window.DP && window.DP.PUPPETS[c.kind]; }).slice(0, 2).map(function (c) { return { kind: c.kind, color: +c.color || 0 }; });
        if (!cast.length) cast = [{ kind: 'dibs', color: 0 }];
        var n = { id: clip(sh.id, 24) || PP.uid(), name: clip(sh.name, 40), set: set, setName: clip(sh.setName, 60), cast: cast, framing: FRAMES.indexOf(sh.framing) >= 0 ? sh.framing : 'wide', script: clip(sh.script, 600), note: clip(sh.note, 200), takes: [], star: '' };
        (sh.takes || []).slice(0, 30).forEach(function (t) { if (t && t.id) n.takes.push({ id: clip(t.id, 24), n: +t.n || 0, at: +t.at || 0, voice: !!t.voice }); });
        if (sh.star && n.takes.some(function (t) { return t.id === sh.star; })) n.star = sh.star;
        ns.shots.push(n);
      });
      s.scenes.push(ns);
    });
    if (!s.scenes.length) s.scenes.push({ id: PP.uid(), name: 'Scene 1', shots: [] });
    return s;
  };

  /* ---------- kept in this browser: shows (small) and takes (one take file each, can be big) ---------- */
  var DB = 'dibs-puppet-shows';
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser cannot keep shows here.'));
      var rq; try { rq = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore('shows', { keyPath: 'name' }); rq.result.createObjectStore('takes', { keyPath: 'id' }); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('indexedDB failed')); };
    });
  }
  function run(store, mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(store, mode), st = tx.objectStore(store), out = fn(st);
        tx.oncomplete = function () { db.close(); res(out && out.result !== undefined ? out.result : undefined); };
        tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('indexedDB failed')); };
      });
    });
  }
  /* a copy that can be stored: the sets without their picture caches */
  function plain(show) {
    var o = JSON.parse(JSON.stringify(show, function (k, v) { return k === 'set' ? undefined : v; }));
    o.scenes.forEach(function (sc, i) { sc.shots.forEach(function (sh, j) { sh.set = PP.cloneSet(show.scenes[i].shots[j].set); }); });
    return o;
  }
  var memo = {};   // decoded takes by id
  SH.store = {
    list: function () { return run('shows', 'readonly', function (st) { return st.getAll(); }).then(function (all) { return (all || []).map(function (o) { var n = 0, t = 0; (o.scenes || []).forEach(function (sc) { (sc.shots || []).forEach(function (sh) { n++; t += (sh.takes || []).length; }); }); return { name: o.name, shots: n, takes: t, saved: o.saved || 0 }; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }); }, function () { return []; }); },
    get: function (name) { return run('shows', 'readonly', function (st) { return st.get(name); }).then(function (o) { if (!o) throw new Error('That show is not saved here.'); return SH.clean(o); }); },
    put: function (show) { var o = plain(show); o.saved = Date.now(); return run('shows', 'readwrite', function (st) { return st.put(o); }); },
    del: function (name) {
      return SH.store.get(name).then(function (s) { return Promise.all(SH.shotList(s).reduce(function (a, e) { return a.concat(e.shot.takes.map(function (t) { return SH.store.delTake(t.id); })); }, [])); }, function () {}).then(function () { return run('shows', 'readwrite', function (st) { return st.delete(name); }); });
    },
    putTake: function (id, take) { return PP.takeFile(take).then(function (blob) { memo[id] = take; return run('takes', 'readwrite', function (st) { return st.put({ id: id, blob: blob, at: Date.now() }); }); }); },
    putTakeBlob: function (id, blob) { delete memo[id]; return run('takes', 'readwrite', function (st) { return st.put({ id: id, blob: blob, at: Date.now() }); }); },
    getTakeBlob: function (id) { return run('takes', 'readonly', function (st) { return st.get(id); }).then(function (o) { if (!o) throw new Error('That take is not saved here.'); return o.blob; }); },
    getTake: function (id) {
      if (memo[id]) return Promise.resolve(memo[id]);
      return SH.store.getTakeBlob(id).then(function (b) { return PP.readTake(b); }).then(function (t) { memo[id] = t; return t; });
    },
    delTake: function (id) { delete memo[id]; return run('takes', 'readwrite', function (st) { return st.delete(id); }).then(function () {}, function () {}); }
  };

  /* ---------- the .dibsshow file: one zip with show.json, a set folder for each shot and a take file for each take ---------- */
  SH.file = function (show) {
    var z = SK.zipBuilder(), meta = plain(show), list = SH.shotList(show);
    meta.format = 'dibs-puppet-show'; meta.saved = new Date().toISOString();
    meta.scenes.forEach(function (sc) { sc.shots.forEach(function (sh) { delete sh.set; }); });
    var p = z.add('show.json', JSON.stringify(meta));
    list.forEach(function (e) { p = p.then(function () { return PP.packSet(z, e.shot.set, 'sets/' + e.shot.id + '/'); }); });
    list.forEach(function (e) { e.shot.takes.forEach(function (t) { p = p.then(function () { return SH.store.getTakeBlob(t.id); }).then(function (b) { return z.add('takes/' + t.id + '.dibstake', b); }); }); });
    return p.then(function () { return z.finish(); });
  };
  /* -> { show, takes: { id: Blob } } */
  SH.readFile = function (blob) {
    return SK.readZip(blob).then(function (files) {
      if (!files['show.json']) throw new Error('This is not a Puppet Studio show.');
      var meta;
      try { meta = JSON.parse(new TextDecoder().decode(files['show.json'])); } catch (e) { throw new Error('This show file is damaged.'); }
      if (meta.format !== 'dibs-puppet-show') throw new Error('This is not a Puppet Studio show.');
      (meta.scenes || []).forEach(function (sc) { (sc.shots || []).forEach(function (sh) { sh.set = PP.unpackSet(files, 'sets/' + sh.id + '/') || PP.newSet(''); }); });
      var show = SH.clean(meta), takes = {};
      SH.shotList(show).forEach(function (e) {
        e.shot.takes = e.shot.takes.filter(function (t) { var u = files['takes/' + t.id + '.dibstake']; if (!u) return false; takes[t.id] = new Blob([u], { type: 'application/zip' }); return true; });
        if (e.shot.star && !e.shot.takes.some(function (t) { return t.id === e.shot.star; })) e.shot.star = '';
      });
      return { show: show, takes: takes };
    });
  };

  /* ---------- pictures ---------- */
  /* the puppets standing in a shot, resting: one in the middle, two a little apart */
  SH.restSlots = function (shot) {
    return shot.cast.map(function (c, i) {
      var sl = PP.newSlot(c.kind, c.color || 0);
      if (shot.cast.length > 1) { sl.ps.x = i ? 0.45 : -0.45; sl.ps.face = i ? -1 : sl.ps.face; }
      return sl;
    });
  };
  SH.sizeOf = function (show) { return PP.sizeFor(show.aspect); };
  /* one picture of a shot: its set, its cast at rest, at its framing. cv gets the size w by h. */
  SH.still = function (shot, cv, w, h) {
    cv.width = w; cv.height = h;
    var slots = SH.restSlots(shot).map(function (s) { return { kind: s.kind, color: s.color, ps: s.ps }; });
    return Promise.all([PP.loadLooks(shot.cast), PP.ready(shot.set)]).then(function () {
      var live = PP.fast; PP.fast = false;
      try { PP.drawFrame(cv.getContext('2d'), w, h, { t: 0, slots: slots }, null, { set: shot.set, framing: shot.framing, solid: true }); } finally { PP.fast = live; }
      return cv;
    });
  };
  SH.thumbUrl = function (show, shot, w) {
    var sz = SH.sizeOf(show), h = Math.round(w * sz.h / sz.w), cv = document.createElement('canvas');
    return SH.still(shot, cv, w, h).then(function () { return cv.toDataURL('image/png'); });
  };

  function wrap(c, text, maxW) {
    var out = [], paras = String(text || '').split(/\n/), i, j, words, cur, t;
    for (i = 0; i < paras.length; i++) {
      words = paras[i].split(/\s+/).filter(Boolean); cur = '';
      for (j = 0; j < words.length; j++) { t = cur ? cur + ' ' + words[j] : words[j]; if (cur && c.measureText(t).width > maxW) { out.push(cur); cur = words[j]; } else cur = t; }
      out.push(cur);
    }
    return out;
  }
  var INK = '#2a2350', PAGE = '#fbf6ea', FONT = 'Lexend, "Atkinson Hyperlegible", system-ui, sans-serif';
  /* the storyboard sheet: a grid of shot pictures with the scene and shot number, the script and the note. Resolves a canvas. */
  SH.sheet = function (show) {
    var list = SH.shotList(show), tall = show.aspect === '9:16', cols = tall ? 4 : 3, tw = tall ? 330 : 480, th = tall ? 587 : 270, gap = 28, M = 48, cw = tw, textH = 150, rowH = th + textH + gap;
    var rows = Math.max(1, Math.ceil(list.length / cols)), W = M * 2 + cols * tw + (cols - 1) * gap, head = 150, H = head + rows * rowH + M - gap + 20;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var c = cv.getContext('2d'), i = 0;
    c.fillStyle = PAGE; c.fillRect(0, 0, W, H);
    c.fillStyle = INK; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = '700 44px ' + FONT; c.fillText(show.name, M, M + 40);
    c.font = '400 22px ' + FONT; c.fillStyle = '#4a4466'; c.fillText(list.length + ' shots in ' + show.scenes.length + ' scenes, ' + (tall ? 'vertical 9 by 16' : 'wide 16 by 9'), M, M + 76);
    function next() {
      if (i >= list.length) return cv;
      var e = list[i], col = i % cols, row = Math.floor(i / cols), x = M + col * (tw + gap), y = head + row * rowH, tc = document.createElement('canvas');
      i++;
      return SH.still(e.shot, tc, tw, th).then(function () {
        c.fillStyle = 'rgba(42,35,80,0.35)'; c.fillRect(x + 6, y + 6, tw, th);
        c.drawImage(tc, x, y); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(x, y, tw, th);
        c.fillStyle = INK; c.font = '700 26px ' + FONT; c.fillText('Scene ' + (e.si + 1) + ', shot ' + (e.hi + 1), x, y + th + 36);
        c.font = '400 18px ' + FONT; c.fillStyle = '#4a4466';
        var meta = FRAMES[FRAMES.indexOf(e.shot.framing)] + ', ' + e.shot.cast.map(function (k) { return window.DP.PUPPETS[k.kind].name; }).join(' and ') + (e.shot.setName ? ', ' + e.shot.setName : '');
        meta = meta.charAt(0).toUpperCase() + meta.slice(1); while (meta.length > 8 && c.measureText(meta).width > cw) meta = meta.slice(0, -2).replace(/[ ,]+$/, '') + '...';
        c.fillText(meta, x, y + th + 62);
        c.fillStyle = INK; c.font = '700 21px ' + FONT;
        var lines = wrap(c, e.shot.script, cw).slice(0, 3), k;
        for (k = 0; k < lines.length; k++) c.fillText(lines[k], x, y + th + 92 + k * 26);
        if (e.shot.note) { c.font = '400 17px ' + FONT; c.fillStyle = '#4a4466'; c.fillText(wrap(c, e.shot.note, cw)[0], x, y + th + 92 + Math.max(1, lines.length) * 26 + 6); }
        return next();
      });
    }
    return Promise.resolve(next());
  };
  SH.sheetBlob = function (show) { return SH.sheet(show).then(function (cv) { return new Promise(function (res) { cv.toBlob(res, 'image/png'); }); }); };

  /* the printable page: the same sheet as HTML, with a Print button that is hidden on paper */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  SH.printHtml = function (show, forFile) {
    var list = SH.shotList(show), tall = show.aspect === '9:16', jobs = list.map(function (e) { return SH.thumbUrl(show, e.shot, tall ? 360 : 520); });
    return Promise.all(jobs).then(function (urls) {
      var h = '<h1>' + esc(show.name) + '</h1><p class="meta">' + list.length + ' shots in ' + show.scenes.length + ' scenes</p><div class="grid ' + (tall ? 'tall' : 'wide') + '">';
      list.forEach(function (e, i) {
        h += '<figure><img alt="Scene ' + (e.si + 1) + ', shot ' + (e.hi + 1) + '" src="' + urls[i] + '"><figcaption><b>Scene ' + (e.si + 1) + ', shot ' + (e.hi + 1) + '</b>' + (e.shot.name ? ' ' + esc(e.shot.name) : '') + '<br><span class="meta">' + esc(FRAMES[FRAMES.indexOf(e.shot.framing)]) + ', ' + esc(e.shot.cast.map(function (k) { return window.DP.PUPPETS[k.kind].name; }).join(' and ')) + (e.shot.setName ? ', ' + esc(e.shot.setName) : '') + '</span>' +
          (e.shot.script ? '<br><span class="line">' + esc(e.shot.script).replace(/\n/g, '<br>') + '</span>' : '') + (e.shot.note ? '<br><span class="meta">' + esc(e.shot.note) + '</span>' : '') + '</figcaption></figure>';
      });
      h += '</div>';
      if (!forFile) return h;
      var css = 'body{margin:0;padding:24px;background:#fbf6ea;color:#2a2350;font:16px Lexend,"Atkinson Hyperlegible",system-ui,sans-serif}h1{font-size:28px;margin:0 0 4px}.meta{color:#4a4466;font-size:14px}.grid{display:grid;gap:20px;margin-top:16px}.grid.tall{grid-template-columns:repeat(4,1fr)}.grid.wide{grid-template-columns:repeat(3,1fr)}figure{margin:0;break-inside:avoid}img{width:100%;display:block;border:3px solid #2a2350;box-shadow:5px 5px 0 #2a2350}figcaption{margin-top:8px;font-size:15px}.line{font-weight:700}button{min-height:44px;padding:0 16px;font:700 15px Lexend,system-ui,sans-serif;background:#fffdf8;border:3px solid #2a2350;border-radius:10px;box-shadow:3px 3px 0 #2a2350;cursor:pointer;margin-bottom:16px}@media print{button{display:none}body{padding:0;background:#fff}}@page{margin:12mm}';
      return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc(show.name) + ' storyboard</title><style>' + css + '</style></head><body><button type="button" onclick="window.print()">Print</button>' + h + '</body></html>';
    });
  };

  /* ---------- shot-list.txt ---------- */
  SH.shotListText = function (show, items, missing) {
    var sz = SH.sizeOf(show), L = [];
    L.push(show.name, '', 'Shot list for ' + show.name + ', exported from DIBS Puppet Studio.', 'Every clip is an MP4 at ' + sz.w + ' by ' + sz.h + ' (' + show.aspect + '), 30 frames a second, with the voice recorded in the take.', '');
    L.push('THE CLIPS, IN ORDER', '');
    items.forEach(function (it) {
      var e = it.e, sh = e.shot;
      L.push(it.file, '  Scene ' + (e.si + 1) + (e.scene.name ? ' (' + e.scene.name + ')' : '') + ', shot ' + (e.hi + 1) + ', ' + sh.framing + ', ' + sh.cast.map(function (k) { return window.DP.PUPPETS[k.kind].name; }).join(' and ') + (sh.setName ? ', set ' + sh.setName : '') + ', ' + (it.secs ? it.secs.toFixed(1) + ' seconds' : ''));
      if (it.wav) L.push('  Sound: this browser cannot put sound into an MP4, so the voice is the .wav with the same name. Put it under the clip in your editor.');
      if (sh.script) L.push('  Script: ' + sh.script.replace(/\n/g, ' / '));
      if (sh.note) L.push('  Note: ' + sh.note);
    });
    if (missing.length) { L.push('', 'SHOTS WITHOUT A STARRED TAKE (not in this zip)', ''); missing.forEach(function (e) { L.push('  Scene ' + (e.si + 1) + ', shot ' + (e.hi + 1) + (e.shot.script ? ': ' + e.shot.script.replace(/\n/g, ' / ') : '')); }); }
    L.push('', 'storyboard.png is the picture sheet of every shot with its script line.', '');
    L.push('HOW TO PUT THEM TOGETHER', '',
      'The file names start with the scene and shot number (01-01, 01-02, 02-01 and so on), so any list sorted by name is already in the right order.', '',
      'iMovie (Mac, iPhone and iPad)',
      '  1. Make a new Movie project. On a Mac: File, Import Media, pick all the MP4 files in this folder and press Import Selected.',
      '  2. Click the first clip in the media browser, press Command A to select all of them, and drag them to the timeline together. They land in name order.',
      '  3. On iPhone or iPad: save the clips to Photos first, then in iMovie tap the plus button, choose Movie, pick the clips in order and tap Create Movie.',
      '  4. Add music, titles and transitions last. Share, then choose the shape you posted from.', '',
      'CapCut (phone and computer)',
      '  1. Make a new project and tap Add (or Import). Pick the clips one by one in the order of their numbers: the order you tap is the order they land.',
      '  2. On a computer you can drag all the files into the media bin and then drag them onto the timeline in name order.',
      '  3. The project shape follows the first clip (' + show.aspect + '). Keep it the same for every clip.',
      '  4. Add sound, captions and effects, then export at 1080p and 30 fps.', '',
      'Other editors: import the MP4 files and sort the bin by name. Nothing needs re-timing: all clips are 30 frames a second.', '');
    return L.join('\n');
  };

  /* ---------- the export ---------- */
  /* Makes the zip. o = { onProgress(0..1, text), isCancelled() }. Resolves { blob, items, missing }. */
  SH.exportZip = function (show, o) {
    o = o || {};
    var list = SH.shotList(show), items = [], missing = [], z = SK.zipBuilder(), todo = [];
    list.forEach(function (e) { if (e.shot.star && e.shot.takes.some(function (t) { return t.id === e.shot.star; })) todo.push(e); else missing.push(e); });
    if (!todo.length) return Promise.reject(Object.assign(new Error('No shot has a starred take yet. Record a take, then star the best one.'), { code: 'empty' }));
    var i = 0;
    function cancelled() { return o.isCancelled && o.isCancelled(); }
    function step() {
      if (i >= todo.length) return Promise.resolve();
      var e = todo[i], idx = i; i++;
      if (cancelled()) { var ce = new Error('cancelled'); ce.code = 'cancelled'; return Promise.reject(ce); }
      var label = 'Clip ' + (idx + 1) + ' of ' + todo.length + ', scene ' + (e.si + 1) + ' shot ' + (e.hi + 1);
      if (o.onProgress) o.onProgress(idx / todo.length, label);
      return SH.store.getTake(e.shot.star).then(function (take) {
        return PP.decodeVoice(take.voice, take.n).then(function (audio) {
          return PP.exportMp4(take, { aspect: show.aspect, framing: e.shot.framing, audio: audio, isCancelled: o.isCancelled, onProgress: function (p) { if (o.onProgress) o.onProgress((idx + p) / todo.length, label); } });
        }).then(function (r) {
          var file = SH.number(e) + '-' + SH.shortName(e.shot) + '.mp4';
          items.push({ e: e, file: file, secs: take.n / PP.FPS, bytes: r.blob.size, audio: !!r.audio, wav: !!(audio && !r.audio) });
          var wp = audio && !r.audio ? z.add(file.replace(/\.mp4$/, '.wav'), PP.wavBlob(audio)) : Promise.resolve();
          return wp.then(function () { return z.add(file, r.blob); });
        });
      }).then(step);
    }
    return step().then(function () { if (o.onProgress) o.onProgress(0.97, 'The storyboard sheet'); return SH.sheetBlob(show); }).then(function (png) {
      return z.add('storyboard.png', png);
    }).then(function () { return z.add('shot-list.txt', SH.shotListText(show, items, missing)); }).then(function () {
      if (o.onProgress) o.onProgress(1, '');
      return { blob: z.finish(), items: items, missing: missing };
    });
  };
})();
