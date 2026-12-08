/* DIBS Puppet Studio: the Show tab. Scenes and shots, the teleprompter, takes for each shot, the storyboard, the export and the show window.
   pp-ui.js calls PP.showui.init with a few hooks. The data and the files are in pp-show.js. Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, PP = window.PP, SH = PP.show, U = PP.showui = {};
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var H = null, show = null, sel = '', savedName = '', list = null, saveT = 0, thumbs = {}, thumbBusy = false, sets = null, drag = '', status = '';
  var FR = ['wide', 'medium', 'close'];

  U.init = function (host) {
    H = host;
    $('panel').addEventListener('click', onClick);
    $('panel').addEventListener('input', onInput);
    $('panel').addEventListener('change', onChange);
    $('panel').addEventListener('dragstart', function (e) { var r = e.target.closest && e.target.closest('[data-shot]'); if (!r || H.panel() !== 'show') return; drag = r.getAttribute('data-shot'); try { e.dataTransfer.setData('text/plain', drag); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
    $('panel').addEventListener('dragover', function (e) { if (drag && e.target.closest && e.target.closest('[data-shot],[data-scenebox]')) e.preventDefault(); });
    $('panel').addEventListener('drop', function (e) {
      if (!drag) return; e.preventDefault();
      var r = e.target.closest('[data-shot]'), sc = e.target.closest('[data-scenebox]');
      if (r) moveBefore(drag, r.getAttribute('data-shot')); else if (sc) moveToScene(drag, sc.getAttribute('data-scenebox'));
      drag = '';
    });
    $('showImport').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) importFile(f); });
    $('pvPrint').addEventListener('click', function () { window.print(); });
    $('pvClose').addEventListener('click', function () { $('printView').hidden = true; });
    document.addEventListener('fullscreenchange', function () { H.layoutStage(); H.renderBar(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('printView').hidden) $('printView').hidden = true; });
    SH.store.list().then(function (l) { list = l; if (H.panel() === 'show') H.renderPanel(); });
  };

  /* ---------- what pp-ui asks ---------- */
  function shot() { var e = show && sel ? SH.find(show, sel) : null; return e ? e.shot : null; }
  U.open = function () { return !!show; };
  U.activeId = function () { return show && shot() ? sel : ''; };
  U.active = shot;
  /* the framing for the stage, the show window and every picture of the stage; none while the Set tab edits the stage */
  U.framing = function (takeShotId) {
    if (!show || H.panel() === 'set') return 'wide';
    var e = takeShotId ? SH.find(show, takeShotId) : (sel ? SH.find(show, sel) : null);
    return e ? e.shot.framing : 'wide';
  };
  U.fullscreen = function () { return document.fullscreenElement === $('stage'); };
  var holdAt = 0;
  /* every frame: the teleprompter, and holding View to leave the show window */
  U.tick = function () {
    var sh = shot(), m = H.mode(), want = !!(sh && sh.script && (m === 'count' || m === 'rec')), t = $('tele');
    if (want) { if (t.hidden || t._for !== sh.id + sh.script) { t.textContent = sh.script; t._for = sh.id + sh.script; t.hidden = false; } }
    else if (!t.hidden) { t.hidden = true; t._for = ''; }
    if (U.fullscreen()) {
      var p = H.pads()[0];
      if (p && p.held && p.held.backdrop) { if (!holdAt) holdAt = performance.now(); else if (performance.now() - holdAt > 900) { holdAt = 0; try { document.exitFullscreen(); } catch (e) {} } } else holdAt = 0;
    } else holdAt = 0;
  };

  /* ---------- keeping ---------- */
  function dirty() {
    clearTimeout(saveT);
    saveT = setTimeout(save, 600);
  }
  function save() {
    if (!show || !show.name) return Promise.resolve();
    var name = show.name, old = savedName;
    return SH.store.put(show).then(function () {
      savedName = name;
      if (old && old !== name) return SH.store.list().then(function (l) { return l; }).then(function () { return deleteRecord(old); });
    }).then(function () { return SH.store.list(); }).then(function (l) { list = l; }, function (e) { H.say('Could not keep the show in this browser: ' + (e && e.message || e), true); });
  }
  function deleteRecord(name) { /* only the show record, never its takes (they moved with the show) */ return new Promise(function (res) { var rq = indexedDB.open('dibs-puppet-shows', 1); rq.onsuccess = function () { var db = rq.result, tx = db.transaction('shows', 'readwrite'); tx.objectStore('shows').delete(name); tx.oncomplete = function () { db.close(); res(); }; tx.onerror = function () { db.close(); res(); }; }; rq.onerror = function () { res(); }; }); }

  /* ---------- the stage follows the shot ---------- */
  function load(sh) {
    H.applyStage(sh.set, sh.cast, show.aspect);
  }
  function select(id, force) {
    if (!show) return;
    if (H.mode() !== 'live') { if (H.mode() === 'review') { H.leaveReview(); } else return H.toast('Finish recording first.'); }
    var e = SH.find(show, id); if (!e) return;
    sel = id; load(e.shot); H.renderPanel(); void force;
  }
  U.stageChanged = function () { var sh = shot(); if (!sh || H.mode() !== 'live') return; sh.set = PP.cloneSet(H.getSet()); sh.setName = sh.setName || ''; dirty(); thumbsDirty(); };
  U.castChanged = function () {
    var sh = shot(); if (!sh || H.mode() !== 'live') return;
    sh.cast = H.getSlots().filter(function (s) { return s; }).map(function (s) { return { kind: s.kind, color: s.color || 0 }; });
    dirty(); thumbsDirty(); if (H.panel() === 'show') H.renderPanel();
  };
  U.aspectChanged = function (a) { if (!show || show.aspect === a) return; show.aspect = a; dirty(); thumbsDirty(); if (H.panel() === 'show') H.renderPanel(); };

  /* ---------- takes ---------- */
  U.keepTake = function (take) {
    var sh = shot(); if (!sh || !take) return;
    var id = PP.uid(), name = show.name;
    H.say('Keeping the take.');
    take._stored = true;
    SH.store.putTake(id, take).then(function () {
      sh.takes.push({ id: id, n: take.n, at: Date.now(), voice: !!take.voice });
      if (!sh.star) sh.star = id;
      take._id = id;
      return save();
    }).then(function () {
      H.say('Take ' + sh.takes.length + ' kept for scene ' + SH.number(SH.find(show, sel)) + (sh.takes.length === 1 ? ' and starred.' : '. Star it if it is the best one.'));
      H.leaveReview(); select(sel, true);
    }, function (e) { H.say('Could not keep the take here: ' + (e && e.message || e), true); void name; });
  };
  function playTake(id) {
    var sh = shot(); if (!sh) return;
    if (H.mode() === 'rec' || H.mode() === 'count') return H.toast('Finish recording first.');
    SH.store.getTake(id).then(function (t) { t._shot = sh.id; t._stored = true; t._id = id; H.reviewTake(t); }, function (e) { H.say(e && e.message || 'Could not open that take.', true); });
  }

  /* ---------- the shots ---------- */
  function addShot(sceneId) {
    var sc = show.scenes.filter(function (s) { return s.id === sceneId; })[0] || show.scenes[show.scenes.length - 1], prev = sc.shots[sc.shots.length - 1] || shot();
    var n = SH.newShot(prev ? prev.set : H.getSet(), prev ? prev.cast : H.getSlots().filter(Boolean).map(function (s) { return { kind: s.kind, color: s.color }; }));
    n.setName = prev ? prev.setName : ''; n.framing = prev ? 'wide' : 'wide';
    sc.shots.push(n); dirty(); thumbsDirty(); select(n.id);
  }
  function indexOf(id) { var l = SH.shotList(show), i; for (i = 0; i < l.length; i++) if (l[i].shot.id === id) return l[i]; return null; }
  function remove(id) { var e = indexOf(id); if (!e) return; e.scene.shots.splice(e.hi, 1); (e.shot.takes || []).forEach(function (t) { SH.store.delTake(t.id); }); }
  function moveShot(id, dir) {
    var e = indexOf(id); if (!e) return;
    var sc = show.scenes, si = e.si, hi = e.hi, sh = e.shot;
    if (dir < 0) { if (hi > 0) { e.scene.shots.splice(hi, 1); e.scene.shots.splice(hi - 1, 0, sh); } else if (si > 0) { e.scene.shots.splice(hi, 1); sc[si - 1].shots.push(sh); } else return; }
    else { if (hi < e.scene.shots.length - 1) { e.scene.shots.splice(hi, 1); e.scene.shots.splice(hi + 1, 0, sh); } else if (si < sc.length - 1) { e.scene.shots.splice(hi, 1); sc[si + 1].shots.unshift(sh); } else return; }
    dirty(); H.renderPanel();
  }
  function moveBefore(id, targetId) {
    if (id === targetId) return;
    var a = indexOf(id), b = indexOf(targetId); if (!a || !b) return;
    a.scene.shots.splice(a.hi, 1);
    b = indexOf(targetId); b.scene.shots.splice(b.hi, 0, a.shot);
    dirty(); H.renderPanel();
  }
  function moveToScene(id, sceneId) {
    var a = indexOf(id), sc = show.scenes.filter(function (s) { return s.id === sceneId; })[0]; if (!a || !sc) return;
    a.scene.shots.splice(a.hi, 1); sc.shots.push(a.shot); dirty(); H.renderPanel();
  }
  function duplicate(id) {
    var e = indexOf(id); if (!e) return;
    var c = JSON.parse(JSON.stringify(e.shot, function (k, v) { return k === 'set' ? undefined : v; }));
    c.id = PP.uid(); c.set = PP.cloneSet(e.shot.set); c.takes = []; c.star = ''; c.name = e.shot.name ? e.shot.name + ' copy' : '';
    e.scene.shots.splice(e.hi + 1, 0, c); dirty(); thumbsDirty(); select(c.id);
  }

  /* ---------- the picture of each shot in the list ---------- */
  function sigOf(sh) { var s = sh.set; return JSON.stringify([s.wall, s.floor, s.floorY, s.wallPic ? s.wallPic.length : 0, s.props.map(function (p) { return [p.kind, p.x, p.y, p.scale, p.flip, p.layer]; }), sh.cast, sh.framing, show.aspect]); }
  function thumbsDirty() { setTimeout(fillThumbs, 250); }
  function fillThumbs() {
    if (!show || thumbBusy || H.panel() !== 'show') return;
    var l = SH.shotList(show), todo = null, i;
    for (i = 0; i < l.length; i++) { var t = thumbs[l[i].shot.id]; if (!t || t.sig !== sigOf(l[i].shot)) { todo = l[i].shot; break; } }
    if (!todo) return;
    thumbBusy = true; var sg = sigOf(todo);
    SH.thumbUrl(show, todo, 120).then(function (url) {
      thumbs[todo.id] = { sig: sg, url: url };
      var im = document.querySelector('img[data-thumb="' + todo.id + '"]'); if (im) im.src = url;
    }, function () { thumbs[todo.id] = { sig: sg, url: '' }; }).then(function () { thumbBusy = false; fillThumbs(); });
  }

  /* ---------- the panel ---------- */
  function kindOptions(cur, none) {
    return (none ? '<option value=""' + (cur ? '' : ' selected') + '>No second puppet</option>' : '') + DP.PUPPET_LIST.map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(DP.PUPPETS[k].name) + '</option>'; }).join('');
  }
  function castText(sh) { return sh.cast.map(function (k) { return DP.PUPPETS[k.kind].name; }).join(' and '); }
  function rowHtml(e) {
    var sh = e.shot, on = sh.id === sel, t = thumbs[sh.id], star = sh.star ? 'starred take' : (sh.takes.length ? sh.takes.length + ' takes, none starred' : 'no take yet');
    return '<div class="shotrow" role="button" tabindex="0" draggable="true" data-shot="' + sh.id + '" aria-pressed="' + on + '"><img alt="" data-thumb="' + sh.id + '" width="48" height="' + (show.aspect === '9:16' ? 85 : 27) + '" src="' + (t && t.url ? t.url : 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '"><span class="shtext"><b data-lab="' + sh.id + '">' + SH.number(e) + (sh.name ? ' ' + esc(sh.name) : '') + '</b><span class="meta">' + esc(sh.framing) + ', ' + esc(castText(sh)) + ', ' + star + '</span><span class="line" data-line="' + sh.id + '">' + esc(sh.script.slice(0, 70)) + '</span></span></div>';
  }
  function noShowHtml() {
    var h = '<p class="help">A show is scenes, and each scene is shots. Every shot has its own set, one or two puppets, a framing and a script line. Record takes for each shot, star the best, and export the whole show as numbered clips for iMovie or CapCut.</p>';
    h += '<label class="lab" for="shNew">Name for a new show</label><div class="exrow"><input type="text" id="shNew" class="field" maxlength="40" placeholder="Like Morning show" autocomplete="off" style="flex:1 1 180px;width:auto"><button type="button" class="btn primary" data-w="new">New show</button></div>';
    h += '<div class="exgrp"><h3>Saved in this browser</h3>';
    if (list === null) h += '<p class="help">Looking.</p>';
    else if (!list.length) h += '<p class="help">No saved shows yet. A show is kept here by its name as you work.</p>';
    else h += list.map(function (s) { return '<div class="exrow"><button type="button" class="btn" data-w="load" data-name="' + esc(s.name) + '">' + esc(s.name) + '</button><span class="help">' + s.shots + ' shots, ' + s.takes + ' takes</span><button type="button" class="btn small" data-w="del" data-name="' + esc(s.name) + '">Delete</button></div>'; }).join('');
    h += '<div class="exrow"><button type="button" class="btn" data-w="import">Open a .dibsshow file</button></div></div>';
    return h;
  }
  U.panelHtml = function () {
    if (!show) return noShowHtml();
    var h = '', sh = shot(), l = SH.shotList(show), inFs = false;
    h += '<div class="exrow"><input type="text" id="shName" class="field" maxlength="40" aria-label="Show name" value="' + esc(show.name) + '" autocomplete="off" style="flex:1 1 180px;width:auto"><button type="button" class="btn small" data-w="close">Close show</button></div>';
    h += '<div class="grp" role="group" aria-label="Show shape" style="justify-content:flex-start"><button type="button" class="chip" data-w="asp" data-v="9:16" aria-pressed="' + (show.aspect === '9:16') + '">Vertical 9:16 for TikTok</button><button type="button" class="chip" data-w="asp" data-v="16:9" aria-pressed="' + (show.aspect === '16:9') + '">Wide 16:9</button></div>';
    h += '<h3>Shots</h3>';
    show.scenes.forEach(function (sc, si) {
      h += '<div class="scenebox" data-scenebox="' + sc.id + '"><div class="exrow scenehead"><input type="text" class="field" data-scn="' + sc.id + '" maxlength="40" aria-label="Scene ' + (si + 1) + ' name" value="' + esc(sc.name) + '" placeholder="Scene ' + (si + 1) + '" style="flex:1 1 120px;width:auto"><button type="button" class="btn small" data-w="addshot" data-id="' + sc.id + '">Add shot</button>' + (show.scenes.length > 1 ? '<button type="button" class="btn small" data-w="delscene" data-id="' + sc.id + '">Delete scene</button>' : '') + '</div>';
      h += sc.shots.length ? sc.shots.map(function (s, hi) { return rowHtml({ shot: s, si: si, hi: hi, scene: sc }); }).join('') : '<p class="help">No shots in this scene yet.</p>';
      h += '</div>';
    });
    h += '<div class="exrow"><button type="button" class="btn" data-w="addscene">Add scene</button></div>';
    if (sh) {
      var e = SH.find(show, sel), saved = sets || [];
      h += '<div class="exgrp shotedit"><h3>Shot ' + SH.number(e) + '</h3>';
      h += '<label class="lab" for="shNm">Short name (used in the file name)</label><input type="text" id="shNm" class="field" data-f="name" maxlength="40" value="' + esc(sh.name) + '" placeholder="Like hello" autocomplete="off">';
      h += '<label class="lab" for="shScript">Script, shown large above the stage while you record</label><textarea id="shScript" class="field" data-f="script" rows="3" maxlength="600" placeholder="What the puppets say in this shot">' + esc(sh.script) + '</textarea>';
      h += '<label class="lab" for="shNote">Note: how long, what happens</label><input type="text" id="shNote" class="field" data-f="note" maxlength="200" value="' + esc(sh.note) + '" placeholder="Like about 6 seconds, Dibs waves" autocomplete="off">';
      h += '<h3>Framing</h3><div class="grp" role="group" aria-label="Framing" style="justify-content:flex-start">' + FR.map(function (f) { return '<button type="button" class="chip" data-w="fr" data-v="' + f + '" aria-pressed="' + (sh.framing === f) + '">' + PP.FRAMINGS[f].name + '</button>'; }).join('') + '</div>';
      h += '<p class="help">' + ({ wide: 'Wide is the whole stage.', medium: 'Medium is a closer crop of the middle of the stage.', close: 'Close follows the lead puppet and keeps its head in the middle.' }[sh.framing]) + ' Exports use the same crop. The Set tab shows the whole stage while you edit.</p>';
      h += '<h3>Puppets</h3><div class="exrow"><select id="shC1" class="field" data-cast="0" aria-label="Puppet 1" style="width:auto;flex:1 1 130px">' + kindOptions(sh.cast[0].kind, false) + '</select><select id="shC2" class="field" data-cast="1" aria-label="Puppet 2" style="width:auto;flex:1 1 130px">' + kindOptions(sh.cast[1] ? sh.cast[1].kind : '', true) + '</select></div><p class="help">Colors and the second player are in the Puppets tab.</p>';
      h += '<h3>Set</h3><div class="exrow"><select id="shSet" class="field" aria-label="Copy a set into this shot" style="width:auto;flex:1 1 200px"><option value="">' + esc(sh.setName ? 'This shot has: ' + sh.setName : 'This shot has its own set') + '</option>' + (e.hi > 0 || e.si > 0 ? '<option value="prev">Copy from the shot before</option>' : '') + PP.STARTERS.map(function (s, i) { return '<option value="st:' + i + '">Starter: ' + esc(s.name) + '</option>'; }).join('') + saved.map(function (s) { return '<option value="n:' + esc(s.name) + '">Saved: ' + esc(s.name) + '</option>'; }).join('') + '</select></div><p class="help">Copying makes this shot its own set. Change walls, floors and props in the Set tab.</p>';
      h += '<div class="exrow"><button type="button" class="btn small" data-w="up">Move up</button><button type="button" class="btn small" data-w="down">Move down</button><button type="button" class="btn small" data-w="dup">Duplicate</button><button type="button" class="btn small" data-w="rm">Delete shot</button></div>';
      h += '<h3>Takes for this shot</h3>';
      if (!sh.takes.length) h += '<p class="help">Press Record (or the Menu button) to record this shot. ' + (sh.script ? 'The script shows large above the stage.' : 'Write a script above to see it while you record.') + '</p>';
      sh.takes.forEach(function (t, i) {
        h += '<div class="exrow take"><b>Take ' + (i + 1) + '</b><span class="help">' + (t.n / PP.FPS).toFixed(1) + ' s' + (t.voice ? ', with voice' : ', no voice') + '</span><button type="button" class="chip" data-w="star" data-id="' + t.id + '" aria-pressed="' + (sh.star === t.id) + '">' + (sh.star === t.id ? 'Starred' : 'Star') + '</button><button type="button" class="btn small" data-w="play" data-id="' + t.id + '">Play</button><button type="button" class="btn small" data-w="deltake" data-id="' + t.id + '">Delete</button></div>';
      });
      h += '</div>';
    } else if (l.length) h += '<p class="help">Pick a shot to put its set and puppets on the stage.</p>';
    h += '<div class="exgrp"><h3>Storyboard and export</h3>';
    h += '<div class="exrow"><button type="button" class="btn primary" data-w="export"' + (l.length ? '' : ' disabled') + '>Export show (.zip)</button><span class="help">Numbered MP4 clips of the starred takes, the storyboard and shot-list.txt.</span></div>';
    h += '<div class="exrow"><button type="button" class="btn" data-w="sheet"' + (l.length ? '' : ' disabled') + '>Storyboard (PNG)</button><button type="button" class="btn" data-w="print"' + (l.length ? '' : ' disabled') + '>Print view</button><button type="button" class="btn" data-w="html"' + (l.length ? '' : ' disabled') + '>Printable page (.html)</button></div>';
    h += '<div class="exrow"><button type="button" class="btn" data-w="window">Show window</button><span class="help">A clean full screen stage to share in Zoom or Meet. Esc leaves, or hold View on the controller.</span></div>';
    h += '<div class="exrow"><button type="button" class="btn" data-w="file">Save show file (.dibsshow)</button><button type="button" class="btn" data-w="import">Open a .dibsshow file</button></div>';
    h += '<p class="help" id="shStatus">' + esc(status || 'Kept in this browser by its name as you work.') + '</p></div>';
    return h;
  };
  U.afterRender = function () {
    if (!show) return;
    fillThumbs();
    if (!sets) PP.sets.list().then(function (l) { sets = l; if (H.panel() === 'show') { var s = $('shSet'); if (s && !s.querySelector('[value^="n:"]')) H.renderPanel(); } }, function () { sets = []; });
  };
  function setStatus(t) { status = t; var s = $('shStatus'); if (s) s.textContent = t; }

  /* ---------- clicks and typing ---------- */
  function onClick(e) {
    if (H.panel() !== 'show') return;
    var row = e.target.closest('[data-shot]');
    if (row && !e.target.closest('button')) return select(row.getAttribute('data-shot'));
    var b = e.target.closest('button[data-w]'); if (!b) return;
    var w = b.getAttribute('data-w'), id = b.getAttribute('data-id'), v = b.getAttribute('data-v'), sh = shot();
    if (w === 'new') return newShow($('shNew').value);
    if (w === 'load') return openShow(b.getAttribute('data-name'));
    if (w === 'del') { var nm = b.getAttribute('data-name'); if (window.confirm && !window.confirm('Delete the show ' + nm + ' and its takes?')) return; return SH.store.del(nm).then(function () { return SH.store.list(); }).then(function (l) { list = l; H.renderPanel(); }); }
    if (w === 'import') return $('showImport').click();
    if (!show) return;
    if (w === 'close') { return save().then(function () { show = null; sel = ''; thumbs = {}; H.renderPanel(); }); }
    if (w === 'asp') { H.setAspect(v); show.aspect = v; dirty(); thumbsDirty(); return H.renderPanel(); }
    if (w === 'addscene') { show.scenes.push({ id: PP.uid(), name: 'Scene ' + (show.scenes.length + 1), shots: [] }); dirty(); return H.renderPanel(); }
    if (w === 'delscene') { var sc = show.scenes.filter(function (s) { return s.id === id; })[0]; if (!sc) return; if (sc.shots.length && window.confirm && !window.confirm('Delete this scene and its ' + sc.shots.length + ' shots?')) return; sc.shots.forEach(function (s) { if (s.id === sel) sel = ''; s.takes.forEach(function (t) { SH.store.delTake(t.id); }); }); show.scenes = show.scenes.filter(function (s) { return s !== sc; }); dirty(); return H.renderPanel(); }
    if (w === 'addshot') return addShot(id);
    if (w === 'export') return exportShow();
    if (w === 'sheet') return sheetPng();
    if (w === 'print') return printView();
    if (w === 'html') return printFile();
    if (w === 'window') return showWindow();
    if (w === 'file') return fileOut();
    if (!sh) return;
    if (w === 'fr') { sh.framing = v; dirty(); thumbsDirty(); return H.renderPanel(); }
    if (w === 'up') return moveShot(sel, -1);
    if (w === 'down') return moveShot(sel, 1);
    if (w === 'dup') return duplicate(sel);
    if (w === 'rm') { if (window.confirm && !window.confirm('Delete this shot and its takes?')) return; remove(sel); sel = ''; dirty(); return H.renderPanel(); }
    if (w === 'star') { sh.star = sh.star === id ? '' : id; dirty(); return H.renderPanel(); }
    if (w === 'play') return playTake(id);
    if (w === 'deltake') { sh.takes = sh.takes.filter(function (t) { return t.id !== id; }); if (sh.star === id) sh.star = sh.takes.length ? sh.takes[sh.takes.length - 1].id : ''; SH.store.delTake(id); dirty(); return H.renderPanel(); }
  }
  function onInput(e) {
    if (H.panel() !== 'show' || !show) return;
    var t = e.target, sh = shot();
    if (t.id === 'shName') { show.name = t.value.slice(0, 40); dirty(); return; }
    if (t.getAttribute && t.getAttribute('data-scn')) { show.scenes.forEach(function (s) { if (s.id === t.getAttribute('data-scn')) s.name = t.value; }); dirty(); return; }
    var f = t.getAttribute && t.getAttribute('data-f');
    if (f && sh) {
      sh[f] = t.value; dirty();
      var lab = document.querySelector('[data-lab="' + sh.id + '"]'), ln = document.querySelector('[data-line="' + sh.id + '"]'), en = SH.find(show, sh.id);
      if (lab) lab.textContent = SH.number(en) + (sh.name ? ' ' + sh.name : '');
      if (ln) ln.textContent = sh.script.slice(0, 70);
    }
  }
  function onChange(e) {
    if (H.panel() !== 'show' || !show) return;
    var t = e.target, sh = shot();
    if (t.id === 'shNew') return;
    if (t.id === 'shName') { var nm = t.value.trim().slice(0, 40) || 'My show'; show.name = nm; return dirty(); }
    if (!sh) return;
    if (t.getAttribute('data-cast') !== null) {
      var i = parseInt(t.getAttribute('data-cast'), 10), c1 = $('shC1').value, c2 = $('shC2').value, old = sh.cast;
      sh.cast = [{ kind: c1, color: old[0] && old[0].kind === c1 ? old[0].color : 0 }];
      if (c2) sh.cast.push({ kind: c2, color: old[1] && old[1].kind === c2 ? old[1].color : 0 });
      void i; dirty(); thumbsDirty(); load(sh); return H.renderPanel();
    }
    if (t.id === 'shSet') {
      var v = t.value; if (!v) return;
      var done = function (s, name) { sh.set = PP.cloneSet(s); sh.set.name = name; sh.setName = name; dirty(); thumbsDirty(); load(sh); H.renderPanel(); };
      if (v === 'prev') { var l = SH.shotList(show), k; for (k = 0; k < l.length; k++) if (l[k].shot.id === sh.id) break; if (k > 0) done(l[k - 1].shot.set, l[k - 1].shot.setName || 'Previous shot'); }
      else if (v.indexOf('st:') === 0) { var st = PP.STARTERS[parseInt(v.slice(3), 10)]; done(st.build(), st.name); }
      else if (v.indexOf('n:') === 0) { var nmv = v.slice(2); PP.sets.get(nmv).then(function (s) { done(s, nmv); }, function (er) { H.say(er.message, true); }); }
    }
  }

  /* ---------- shows ---------- */
  function newShow(name) {
    name = String(name || '').trim().slice(0, 40) || 'My show';
    var s = SH.newShow(name, H.S.aspect), cur = H.getSet(), sl = H.getSlots().filter(Boolean).map(function (x) { return { kind: x.kind, color: x.color }; });
    show = s; savedName = ''; thumbs = {}; sel = '';
    var n = SH.newShot(cur, sl); n.setName = cur.name || ''; s.scenes[0].shots.push(n);
    save(); select(n.id);
  }
  function openShow(name) {
    return SH.store.get(name).then(function (s) {
      show = s; savedName = s.name; thumbs = {}; sel = '';
      var first = SH.shotList(s)[0]; if (first) select(first.shot.id); else H.renderPanel();
      H.setAspect(s.aspect, true);
    }, function (e) { H.say(e && e.message || 'Could not open that show.', true); });
  }
  U.openShow = openShow;
  function importFile(f) {
    setStatus('Opening the show file.');
    SH.readFile(f).then(function (r) {
      var s = r.show, base = s.name, n = 1;
      return SH.store.list().then(function (l) {
        var names = l.map(function (x) { return x.name; });
        while (names.indexOf(s.name) >= 0) { n++; s.name = (base + ' ' + n).slice(0, 40); }
        var ids = Object.keys(r.takes);
        return ids.reduce(function (p, id) { return p.then(function () { return SH.store.putTakeBlob(id, r.takes[id]); }); }, Promise.resolve());
      }).then(function () { return SH.store.put(s); }).then(function () { return openShow(s.name); }).then(function () { return SH.store.list(); }).then(function (l) { list = l; setStatus('Opened ' + s.name + '.'); H.say('Opened the show ' + s.name + '.'); H.renderPanel(); });
    }, function (e) { H.say(e && e.message || 'Could not open that file.', true); });
  }
  function fileOut() {
    setStatus('Making the show file.');
    SH.file(show).then(function (b) { H.showResult({ blob: b, type: 'application/zip', name: SH.shortName({ name: show.name }), ext: 'dibsshow', kind: 'file', info: show.name + ', ' + (b.size / 1048576).toFixed(1) + ' MB, show file', help: 'Keep this file. Open a .dibsshow file in the Show tab brings back every scene, shot, set and take.' }); setStatus(''); }, function (e) { H.say('Could not make the show file: ' + (e && e.message || e), true); });
  }
  function sheetPng() {
    setStatus('Drawing the storyboard.');
    SH.sheetBlob(show).then(function (b) { H.showResult({ blob: b, type: 'image/png', name: SH.shortName({ name: show.name }) + '-storyboard', ext: 'png', kind: 'image', info: show.name + ' storyboard, ' + (b.size / 1024 | 0) + ' KB, PNG', help: 'A picture of every shot with its scene and shot number and script line.' }); setStatus(''); }, function (e) { H.say('Could not draw the storyboard: ' + (e && e.message || e), true); });
  }
  function printView() {
    setStatus('Drawing the storyboard.');
    SH.printHtml(show, false).then(function (h) { $('pvBody').innerHTML = h; $('printView').hidden = false; $('pvPrint').focus(); setStatus(''); }, function (e) { H.say('Could not draw the storyboard: ' + (e && e.message || e), true); });
  }
  function printFile() {
    SH.printHtml(show, true).then(function (h) { var b = new Blob([h], { type: 'text/html' }); H.showResult({ blob: b, type: 'text/html', name: SH.shortName({ name: show.name }) + '-storyboard', ext: 'html', kind: 'file', info: show.name + ' printable storyboard, ' + (b.size / 1024 | 0) + ' KB, HTML', help: 'Open this file in a browser and press Print.' }); }, function (e) { H.say('Could not make the page: ' + (e && e.message || e), true); });
  }
  function exportShow() {
    if (!H.startJob()) return;
    H.showProgress('Making your show', 'Starred takes, one clip each. Keep this page open.');
    save().then(function () {
      return SH.exportZip(show, { onProgress: function (p, text) { H.setProgress(p, text); }, isCancelled: function () { return H.cancelled(); } });
    }).then(function (r) {
      H.endJob();
      H.showResult({ blob: r.blob, type: 'application/zip', name: SH.shortName({ name: show.name }) + '-show', ext: 'zip', kind: 'file', info: r.items.length + ' clips, storyboard.png and shot-list.txt, ' + (r.blob.size / 1048576).toFixed(1) + ' MB, ZIP', help: (r.missing.length ? r.missing.length + ' shot' + (r.missing.length === 1 ? ' has' : 's have') + ' no starred take and ' + (r.missing.length === 1 ? 'is' : 'are') + ' not in the zip. ' : '') + 'Unzip it and import the clips in name order. shot-list.txt says how for iMovie and CapCut.' });
      PP.lastShowExport = r;
    }, function (e) {
      H.endJob();
      if (e && e.code === 'cancelled') return H.say('Cancelled.');
      if (e && e.code === 'unsupported') return H.say('This browser cannot make MP4 video here.', true);
      H.say(e && e.code === 'empty' ? e.message : 'Could not make the show: ' + (e && e.message || e), true);
    });
  }
  function showWindow() {
    var st = $('stage');
    if (!st.requestFullscreen) return H.say('This browser cannot go full screen here.', true);
    if (H.mode() === 'review') H.leaveReview();
    st.requestFullscreen().then(function () { H.toast('Show window. Esc leaves.'); }, function (e) { H.say('Full screen was blocked: ' + (e && e.message || e), true); });
  }
})();
