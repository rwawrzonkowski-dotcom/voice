/* DIBS Episodes: the Episode tab (scenes and shots: add, rename, move, delete, drag to reorder) and the Save tab (episodes kept in this browser,
   the .dibsep file, and bringing in old shows). Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, UI = EP.ui, S = EP.S, PP = window.PP, esc = EP.esc;
  var dragId = '';

  /* ---------- the changes ---------- */
  function sceneOf(id) { var r = null; S.ep.scenes.forEach(function (sc) { if (sc.id === id) r = sc; }); return r; }
  function addShot(sceneId, source) {
    EP.edit(function (ep) {
      var sc = sceneOf(sceneId) || ep.scenes[ep.scenes.length - 1], prev = sc.shots[sc.shots.length - 1] || (EP.shotList(ep).slice(-1)[0] || {}).shot;
      var n = EP.newShot({ source: source || 'script', set: prev ? prev.set : null, cast: prev ? prev.cast : null, script: source === 'board' ? '' : (prev ? '' : EP.script.EXAMPLE) });
      if (source === 'board') n.dur = 4;
      sc.shots.push(n); S.sel = n.id;
    });
    UI.setTab('shot');
  }
  function dupShot(id) {
    EP.edit(function (ep) {
      ep.scenes.forEach(function (sc) {
        var i = sc.shots.map(function (s) { return s.id; }).indexOf(id); if (i < 0) return;
        var c = EP.deep(sc.shots[i]); c.id = EP.uid(); c.set = PP.cloneSet(sc.shots[i].set); c.voice.forEach(function (v) { v.id = EP.uid(); }); c.overlays.forEach(function (o) { o.id = EP.uid(); });
        sc.shots.splice(i + 1, 0, c); S.sel = c.id;
      });
    });
  }
  function moveShot(id, dir) {
    EP.edit(function (ep) {
      var l = EP.shotList(ep), at = -1; l.forEach(function (e, i) { if (e.shot.id === id) at = i; });
      var to = at + dir; if (at < 0 || to < 0 || to >= l.length) return;
      var a = l[at], b = l[to];
      a.scene.shots.splice(a.hi, 1);
      var bi = b.scene.shots.indexOf(b.shot); b.scene.shots.splice(dir > 0 ? bi + 1 : bi, 0, a.shot);
    });
  }
  function delShot(id) {
    var e = EP.findShot(id); if (!e) return;
    UI.ask('Delete this shot?', 'Shot ' + (e.si + 1) + '.' + (e.hi + 1) + ' and its takes will be removed. You can undo this with Ctrl Z.', 'Delete').then(function (ok) {
      if (!ok) return;
      EP.edit(function (ep) { ep.scenes.forEach(function (sc) { sc.shots = sc.shots.filter(function (s) { return s.id !== id; }); }); if (S.sel === id) { var l = EP.shotList(ep); S.sel = l.length ? l[0].shot.id : ''; } });
    });
  }
  function moveScene(id, dir) {
    EP.edit(function (ep) { var i = ep.scenes.map(function (s) { return s.id; }).indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= ep.scenes.length) return; var t = ep.scenes[i]; ep.scenes[i] = ep.scenes[j]; ep.scenes[j] = t; });
  }
  function delScene(id) {
    var sc = sceneOf(id); if (!sc) return;
    if (S.ep.scenes.length < 2) { UI.say('An episode needs at least one scene.', true); return; }
    UI.ask('Delete this scene?', sc.shots.length ? 'Its ' + sc.shots.length + ' shots will be removed too. You can undo this with Ctrl Z.' : 'It has no shots.', 'Delete').then(function (ok) {
      if (!ok) return;
      EP.edit(function (ep) { ep.scenes = ep.scenes.filter(function (s) { return s.id !== id; }); if (!EP.findShot(S.sel)) { var l = EP.shotList(ep); S.sel = l.length ? l[0].shot.id : ''; } });
    });
  }
  /* drag a shot row before another row, or onto a scene card (to the end of it) */
  function dropShot(id, beforeId, sceneId) {
    EP.edit(function (ep) {
      var moving = null;
      ep.scenes.forEach(function (sc) { var i = sc.shots.map(function (s) { return s.id; }).indexOf(id); if (i >= 0) moving = sc.shots.splice(i, 1)[0]; });
      if (!moving) return;
      if (beforeId) { ep.scenes.forEach(function (sc) { var j = sc.shots.map(function (s) { return s.id; }).indexOf(beforeId); if (j >= 0) sc.shots.splice(j, 0, moving); }); }
      else { var t = sceneOf(sceneId) || ep.scenes[0]; t.shots.push(moving); }
    });
  }

  /* ---------- the Episode tab ---------- */
  function shotRow(e) {
    var sh = e.shot, rt = EP.run.peek(sh), url = EP.run.thumb(sh, 128), tall = S.ep.aspect === '9:16';
    var who = sh.source === 'board' ? 'Storyboard picture' : sh.cast.map(function (c) { return UI.kindName(c.kind); }).join(', ');
    var src = { script: 'Script', live: 'Live', board: 'Storyboard' }[sh.source];
    return '<div class="shrow' + (tall ? ' tall' : '') + '" draggable="true" data-shot="' + sh.id + '" role="button" tabindex="0" aria-current="' + (S.sel === sh.id) + '" data-a="pick" data-id="' + sh.id + '">' +
      '<span class="grab" aria-hidden="true">&#9776;</span>' + (url ? '<img alt="" src="' + url + '">' : '<img alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==">') +
      '<span class="tx"><b>' + (e.si + 1) + '.' + (e.hi + 1) + ' ' + esc(sh.name || (sh.source === 'script' ? (sh.script.split('\n').filter(function (q) { return q.trim() && q.trim().charAt(0) !== '#'; })[0] || 'New shot') : src + ' shot')) + '</b><span class="meta">' + src + ', ' + esc(who) + ', ' + EP.fmt(sh.dur) + (sh.dur < 60 ? ' (' + sh.dur.toFixed(1) + ' s)' : '') + (sh.transition !== 'cut' ? ', ' + sh.transition + ' next' : '') + '</span></span>' +
      '<span class="mini"><button type="button" class="btn" data-a="shup" data-id="' + sh.id + '" aria-label="Move this shot earlier">&uarr;</button><button type="button" class="btn" data-a="shdn" data-id="' + sh.id + '" aria-label="Move this shot later">&darr;</button>' +
      '<button type="button" class="btn" data-a="shdup" data-id="' + sh.id + '" aria-label="Copy this shot">+1</button><button type="button" class="btn" data-a="shdel" data-id="' + sh.id + '" aria-label="Delete this shot">&times;</button></span></div>';
    void rt;
  }
  UI.panels.episode = {
    render: function () {
      var ep = S.ep, lay = EP.layout(), h = '';
      h += '<h3>Your episode</h3><div class="fgrid"><span>Name</span><input class="field sm" data-f="epname" value="' + esc(ep.name) + '" maxlength="60" aria-label="Episode name">' +
        '<span>Shape</span><div class="chips" style="margin:0"><button type="button" class="chip" data-a="aspect" data-v="16:9" aria-pressed="' + (ep.aspect === '16:9') + '">Wide 16:9</button><button type="button" class="chip" data-a="aspect" data-v="9:16" aria-pressed="' + (ep.aspect === '9:16') + '">Tall 9:16</button></div></div>';
      h += '<p class="okline">' + EP.shotList(ep).length + (EP.shotList(ep).length === 1 ? ' shot' : ' shots') + ' in ' + ep.scenes.length + (ep.scenes.length === 1 ? ' scene' : ' scenes') + ', ' + EP.fmt(lay.total) + ' long. Click a shot to work on it. Drag a shot by its handle to put it somewhere else.</p>';
      ep.scenes.forEach(function (sc, i) {
        h += '<div class="scn" data-scene="' + sc.id + '"><div class="scnhead"><input class="field" data-f="scname" data-id="' + sc.id + '" value="' + esc(sc.name) + '" maxlength="60" aria-label="Scene ' + (i + 1) + ' name">' +
          '<button type="button" class="btn" data-a="scplay" data-id="' + sc.id + '" aria-label="Play this scene">Play</button><button type="button" class="btn" data-a="scup" data-id="' + sc.id + '" aria-label="Move scene earlier">&uarr;</button><button type="button" class="btn" data-a="scdn" data-id="' + sc.id + '" aria-label="Move scene later">&darr;</button><button type="button" class="btn" data-a="scdel" data-id="' + sc.id + '" aria-label="Delete scene">&times;</button></div>';
        if (!sc.shots.length) h += '<p class="help">No shots in this scene yet.</p>';
        sc.shots.forEach(function (sh, j) { h += shotRow({ shot: sh, si: i, hi: j }); });
        h += '<div class="row" style="margin-top:6px"><button type="button" class="btn small" data-a="addshot" data-id="' + sc.id + '" data-v="script">Add script shot</button><button type="button" class="btn small" data-a="addshot" data-id="' + sc.id + '" data-v="live">Add live shot</button><button type="button" class="btn small" data-a="addshot" data-id="' + sc.id + '" data-v="board">Add storyboard shot</button></div></div>';
      });
      h += '<button type="button" class="btn" data-a="addscene">Add a scene</button>';
      return h;
    },
    act: function (a, el) {
      var id = el.getAttribute('data-id'), v = el.getAttribute('data-v');
      if (a === 'pick') UI.selectShot(id, true);
      else if (a === 'shup') moveShot(id, -1); else if (a === 'shdn') moveShot(id, 1); else if (a === 'shdup') dupShot(id); else if (a === 'shdel') delShot(id);
      else if (a === 'scplay') { var its = EP.layout().items.filter(function (x) { return x.scene.id === id; }); if (its.length) UI.playRange(its[0].start, its[its.length - 1].start + its[its.length - 1].dur); }
      else if (a === 'scup') moveScene(id, -1); else if (a === 'scdn') moveScene(id, 1); else if (a === 'scdel') delScene(id);
      else if (a === 'addshot') addShot(id, v);
      else if (a === 'addscene') EP.edit(function (ep) { ep.scenes.push({ id: EP.uid(), name: 'Scene ' + (ep.scenes.length + 1), shots: [] }); });
      else if (a === 'aspect') { if (v !== S.ep.aspect) EP.edit(function (ep) { ep.aspect = v; EP.run.invalidateAll(); }); }
    },
    field: function (f, el) {
      if (f === 'epname') EP.edit(function (ep) { ep.name = el.value.slice(0, 60) || 'My episode'; }, 'quiet');
      else if (f === 'scname') { var sc = sceneOf(el.getAttribute('data-id')); if (sc) EP.edit(function () { sc.name = el.value.slice(0, 60); }, 'quiet'); }
    },
    after: function () {
      var p = UI.$('panel');
      if (p._dnd) return; p._dnd = true;
      p.addEventListener('dragstart', function (e) { var r = e.target.closest && e.target.closest('.shrow'); if (!r) return; dragId = r.getAttribute('data-shot'); try { e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
      p.addEventListener('dragover', function (e) { if (!dragId) return; var r = e.target.closest('.shrow, .scn'); if (!r) return; e.preventDefault(); Array.prototype.forEach.call(p.querySelectorAll('.drop'), function (d) { d.classList.remove('drop'); }); r.classList.add('drop'); });
      p.addEventListener('drop', function (e) {
        if (!dragId) return; var r = e.target.closest('.shrow, .scn'); if (!r) return; e.preventDefault();
        var id = dragId; dragId = '';
        if (r.classList.contains('shrow')) { var b = r.getAttribute('data-shot'); if (b !== id) dropShot(id, b, ''); } else dropShot(id, '', r.getAttribute('data-scene'));
      });
      p.addEventListener('dragend', function () { dragId = ''; Array.prototype.forEach.call(p.querySelectorAll('.drop'), function (d) { d.classList.remove('drop'); }); });
    }
  };
  UI.dropShot = dropShot;

  /* ---------- the Save tab ---------- */
  var lists = { eps: null, shows: null }, busy = false;
  function loadLists() { return Promise.all([EP.store.list(), EP.listOldShows()]).then(function (r) { lists.eps = r[0]; lists.shows = r[1]; }); }
  function confirmLeave() {
    return S.changed && EP.shotList().length ? UI.ask('Leave this episode?', 'It has changes that are not saved. Save first, or they are lost.', 'Leave without saving') : Promise.resolve(true);
  }
  function openEp(r) { UI.pause(); EP.open(r.ep, r.blobs); UI.setTab('episode'); UI.say('Opened "' + r.ep.name + '".'); }
  UI.newEpisode = function (aspect) {
    return confirmLeave().then(function (ok) {
      if (!ok) return; var ep = EP.newEpisode('My episode', aspect), set = PP.STARTERS[0].build();
      var sh = EP.newShot({ source: 'script', set: set, cast: [{ kind: 'dibs', color: 0 }, { kind: 'wacker', color: 0 }], script: EP.script.EXAMPLE }); sh.setName = set.name;
      ep.scenes[0].shots.push(sh); UI.pause(); EP.open(ep, {}); UI.setTab('episode');
    });
  };
  UI.panels.save = {
    render: function () {
      var ep = S.ep, h = '<h3>This episode</h3><p class="okline">"' + esc(ep.name) + '" ' + (ep.saved ? 'was last saved ' + new Date(ep.saved).toLocaleString() + '.' : 'has not been saved yet.') + (S.changed ? ' It has changes that are not saved.' : '') + '</p>';
      h += '<div class="row"><button type="button" class="btn primary" data-a="save">Save in this browser</button><button type="button" class="btn" data-a="file">Save a project file (.dibsep)</button></div>' +
        '<p class="help">Saved episodes stay in this browser. The project file holds everything (shots, takes, voices, music and pictures) so you can keep a copy or move it to another computer.</p>';
      h += '<h3>Start another</h3><div class="row"><button type="button" class="btn" data-a="new" data-v="16:9">New wide episode</button><button type="button" class="btn" data-a="new" data-v="9:16">New tall episode</button></div>';
      h += '<h3>Saved in this browser</h3>';
      if (lists.eps === null) h += '<p class="help">Looking...</p>';
      else if (!lists.eps.length) h += '<p class="help">Nothing saved yet.</p>';
      else lists.eps.forEach(function (o) {
        h += '<div class="mrow' + (o.id === ep.id ? ' sel' : '') + '"><span class="nm">' + esc(o.name) + '</span><span class="help">' + o.shots + ' shots, ' + EP.fmt(o.secs) + '</span>' +
          '<button type="button" class="btn small" data-a="open" data-id="' + o.id + '">Open</button><button type="button" class="btn small" data-a="dup" data-id="' + o.id + '">Copy</button><button type="button" class="btn small" data-a="del" data-id="' + o.id + '">Delete</button></div>';
      });
      h += '<h3>Bring something in</h3><div class="row"><button type="button" class="btn" data-a="impep">Open a project file (.dibsep)</button><button type="button" class="btn" data-a="impshow">Open a Puppet Studio show (.dibsshow)</button></div>';
      if (lists.shows && lists.shows.length) {
        h += '<p class="help">Shows already kept by Puppet Studio in this browser:</p>';
        lists.shows.forEach(function (o) { h += '<div class="mrow"><span class="nm">' + esc(o.name) + '</span><span class="help">' + o.shots + ' shots, ' + o.takes + ' takes</span><button type="button" class="btn small" data-a="oldshow" data-id="' + esc(o.name) + '">Bring in</button></div>'; });
      }
      return h;
    },
    after: function () { if (S.tab === 'save' && lists.eps === null && !busy) { busy = true; loadLists().then(function () { busy = false; if (S.tab === 'save') UI.refreshPanel(true); }, function () { busy = false; lists.eps = []; lists.shows = []; }); } },
    act: function (a, el) {
      var id = el.getAttribute('data-id'), v = el.getAttribute('data-v');
      if (a === 'save') UI.save().then(function () { lists.eps = null; UI.refreshPanel(true); });
      else if (a === 'file') EP.projectFile().then(function (b) { EP.download(b, EP.slug(S.ep.name) + '.dibsep'); UI.say('Project file made: ' + EP.bytesText(b.size) + '.'); }, function (e) { UI.say('Could not make the file: ' + (e && e.message || e), true); });
      else if (a === 'new') UI.newEpisode(v);
      else if (a === 'open') confirmLeave().then(function (ok) { if (ok) EP.store.get(id).then(openEp, function (e) { UI.say(e.message, true); }); });
      else if (a === 'dup') EP.duplicate(id).then(function (e) { lists.eps = null; UI.say('Made a copy: "' + e.name + '".'); UI.refreshPanel(true); }, function (e) { UI.say(e.message, true); });
      else if (a === 'del') UI.ask('Delete this episode?', 'It is removed from this browser for good. A project file you saved is not touched.', 'Delete').then(function (ok) { if (ok) EP.store.del(id).then(function () { lists.eps = null; UI.refreshPanel(true); }); });
      else if (a === 'impep') UI.pickFile('fProject', function (fl) { confirmLeave().then(function (ok) { if (ok) EP.readProject(fl[0]).then(function (r) { openEp(r); S.changed = true; }, function (e) { UI.say(e.message, true); }); }); });
      else if (a === 'impshow') UI.pickFile('fShow', function (fl) { confirmLeave().then(function (ok) { if (ok) EP.importShowFile(fl[0]).then(function (r) { openEp(r); S.dirty = {}; Object.keys(r.blobs).forEach(function (k) { S.dirty[k] = true; }); S.changed = true; }, function (e) { UI.say(e.message, true); }); }); });
      else if (a === 'oldshow') confirmLeave().then(function (ok) { if (ok) EP.importOldShow(id).then(function (r) { openEp(r); Object.keys(r.blobs).forEach(function (k) { S.dirty[k] = true; }); S.changed = true; }, function (e) { UI.say(e.message, true); }); });
    },
    field: function () {}
  };
  EP.on(function (w) { if (w === 'saved') lists.eps = null; });
})();
