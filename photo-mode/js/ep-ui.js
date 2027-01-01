/* DIBS Episodes: the page itself. The stage, the play bar, the keys, the tabs, small helpers the other ep-ui files use.
   Plain ES5 in an IIFE. Nothing is fetched. The panels register themselves with EP.ui.panels[name] = { render() -> html, act(name, el, ev), field(name, el, ev), after() }. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, PP = window.PP, S = EP.S;
  var UI = EP.ui = { panels: {}, fxSel: null };
  var TABS = [['episode', 'Episode'], ['shot', 'Shot'], ['sound', 'Sound'], ['pocket', 'Pocket'], ['export', 'Export'], ['save', 'Save']];
  var esc = EP.esc, fmt = EP.fmt;
  function $(id) { return document.getElementById(id); }
  UI.$ = $; UI.esc = esc;

  /* ---------- small helpers ---------- */
  var toastT = 0;
  UI.toast = function (msg, ms) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, ms || 3200); };
  UI.say = function (msg, warn) { var m = $('msg'); m.textContent = msg || ''; m.className = 'msg' + (warn ? ' warn' : ''); };
  UI.ask = function (title, text, yes) {
    return new Promise(function (res) {
      $('askTitle').textContent = title; $('askText').textContent = text || ''; $('askYes').textContent = yes || 'Yes'; $('askModal').hidden = false;
      function done(v) { $('askModal').hidden = true; $('askYes').onclick = $('askNo').onclick = null; res(v); }
      $('askYes').onclick = function () { done(true); }; $('askNo').onclick = function () { done(false); }; $('askNo').focus();
    });
  };
  UI.pickFile = function (inputId, cb) { var f = $(inputId); f.value = ''; f.onchange = function () { var fl = Array.prototype.slice.call(f.files || []); if (fl.length) cb(fl); }; f.click(); };
  UI.shotLabel = function (e) { return 'Shot ' + (e.si + 1) + '.' + (e.hi + 1) + (e.shot.name ? ' ' + e.shot.name : ''); };
  UI.kindName = function (k) { return window.DP.PUPPETS[k] ? window.DP.PUPPETS[k].name : k; };

  /* ---------- the stage ---------- */
  var cv, cx, PW = 960, PH = 540, drawQueued = false;
  UI.size = function () { return { w: PW, h: PH }; };
  function sizeStage() {
    var tall = S.ep && S.ep.aspect === '9:16', st = $('stage'), left = document.querySelector('.left'), avail = Math.max(160, left.clientWidth - 8);
    PW = tall ? 540 : 960; PH = tall ? 960 : 540;
    if (cv.width !== PW || cv.height !== PH) { cv.width = PW; cv.height = PH; }
    var maxH = DIBSShell.on() ? Math.max(150, DIBSShell.maxStage(200)) : Math.max(220, window.innerHeight * (window.innerWidth >= 900 ? 0.52 : 0.42)), w = Math.min(avail, maxH * PW / PH), h = w * PH / PW;
    st.style.width = Math.round(w) + 'px'; st.style.height = Math.round(h) + 'px';
    UI.placeFx();
  }
  UI.redraw = function () {
    if (drawQueued) return; drawQueued = true;
    requestAnimationFrame(function () { drawQueued = false; if (S.playing || EP.live.active()) return; paint(); });
  };
  function paint() {
    if (!S.ep) return;
    try { EP.run.drawEpisode(cx, PW, PH, S.T); } catch (e) { if (window.console) console.error(e); }
    UI.placeFx();
  }
  UI.paintNow = paint;

  /* ---------- time and playing ---------- */
  var play = { t0: 0, wall0: 0, list: null, raf: 0, lastIdx: -1, endAt: 0 };
  function total() { return EP.layout().total; }
  function updateClock() {
    var tot = total(), t = Math.min(S.T, tot);
    $('tm').textContent = fmt(t) + ' / ' + fmt(tot);
    var sc = $('scrub'); if (!sc.dataset.drag) sc.value = tot > 0 ? Math.round(t / tot * 1000) : 0;
    EP.timeline.setHead(S.T);
    var n = EP.lengthNote(tot), ln = $('lenNote');
    ln.textContent = n.text; ln.className = 'lennote ' + (n.level === 'warn' || n.level === 'bad' ? n.level : '');
  }
  UI.updateClock = updateClock;
  UI.seek = function (T, noScroll) {
    var tot = total(); S.T = Math.max(0, Math.min(tot, T));
    if (S.playing) { play.t0 = S.T; play.wall0 = performance.now(); if (play.list) EP.audio.play(play.list, S.T); }
    else UI.redraw();
    updateClock(); if (!noScroll) EP.timeline.reveal(S.T);
  };
  UI.selectShot = function (id, seek) {
    S.sel = id;
    if (seek) { var it = EP.layout().items.filter(function (x) { return x.shot.id === id; })[0]; if (it) UI.seek(it.start); }
    EP.timeline.render(); UI.refreshPanel(); UI.redraw();
  };
  UI.play = function () {
    if (EP.live.active()) return;
    if (S.playing) return UI.pause();
    var tot = total(); if (tot <= 0) { UI.say('Add a shot first.', true); return; }
    if (S.T >= tot - 0.05) S.T = 0;
    UI.say('');
    EP.run.prepareAll().then(function () { return EP.audio.ready(EP.audio.sources(S.ep)); }).then(function (list) {
      play.list = list; S.playing = true; play.t0 = S.T; play.wall0 = performance.now() + 60; play.lastIdx = -1;
      EP.audio.play(list, S.T);
      $('bPlay').textContent = 'Pause'; $('bPlay').setAttribute('aria-label', 'Pause');
      play.raf = requestAnimationFrame(loop);
    });
  };
  UI.pause = function () {
    if (!S.playing) return;
    S.playing = false; play.endAt = 0; cancelAnimationFrame(play.raf); EP.audio.stop();
    $('bPlay').textContent = 'Play'; $('bPlay').setAttribute('aria-label', 'Play');
    updateClock(); UI.redraw();
  };
  function loop(now) {
    if (!S.playing) return;
    var tot = play.endAt || total(), T = play.t0 + Math.max(0, (now - play.wall0) / 1000);
    if (T >= tot) { S.T = tot; paint(); UI.pause(); S.T = tot; updateClock(); return; }
    S.T = T;
    var idx = Math.floor(T * 30);
    if (idx !== play.lastIdx) { play.lastIdx = idx; paint(); }
    updateClock();
    play.raf = requestAnimationFrame(loop);
  }
  UI.playRange = function (a, b) { UI.pause(); S.T = a; UI.play(); play.endAt = b; };
  UI.stepFrames = function (n) { UI.pause(); UI.seek(Math.round(S.T * 30 + n) / 30); };

  /* ---------- effects: drag one on the stage ---------- */
  UI.placeFx = function () {
    var h = $('fxhandle'), sel = UI.fxSel, cur = EP.curShot();
    if (!sel || !cur || cur.shot.id !== sel.shot || S.tab !== 'shot' || EP.live.active()) { h.hidden = true; return; }
    var ov = cur.shot.overlays.filter(function (o) { return o.id === sel.ov; })[0], rec = ov && EP.assets.get(ov.asset);
    if (!ov || !rec) { h.hidden = true; return; }
    var k = Math.min(PW / rec.w, PH / rec.h) * ov.scale, w = rec.w * k / PW, hh = rec.h * k / PH;
    h.hidden = false; h.style.left = ((ov.x - w / 2) * 100) + '%'; h.style.top = ((ov.y - hh / 2) * 100) + '%'; h.style.width = (w * 100) + '%'; h.style.height = (hh * 100) + '%';
  };
  function bindFx() {
    var h = $('fxhandle'), drag = null;
    h.addEventListener('pointerdown', function (e) {
      var cur = EP.curShot(), sel = UI.fxSel; if (!cur || !sel) return;
      var ov = cur.shot.overlays.filter(function (o) { return o.id === sel.ov; })[0]; if (!ov) return;
      var r = $('stage').getBoundingClientRect(), hr = h.getBoundingClientRect(), corner = e.clientX > hr.right - 22 && e.clientY > hr.bottom - 22;
      EP.checkpoint();
      drag = { ov: ov, x: e.clientX, y: e.clientY, ox: ov.x, oy: ov.y, os: ov.scale, corner: corner, r: r, cx: hr.left + hr.width / 2, cy: hr.top + hr.height / 2, d0: Math.hypot(e.clientX - (hr.left + hr.width / 2), e.clientY - (hr.top + hr.height / 2)) };
      h.setPointerCapture(e.pointerId); e.preventDefault();
    });
    h.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (drag.corner) { var d = Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy); drag.ov.scale = EP.clamp(drag.os * d / Math.max(8, drag.d0), 0.05, 8); }
      else { drag.ov.x = EP.clamp(drag.ox + (e.clientX - drag.x) / drag.r.width, -0.5, 1.5); drag.ov.y = EP.clamp(drag.oy + (e.clientY - drag.y) / drag.r.height, -0.5, 1.5); }
      S.changed = true; EP.run.changed(); paint();
    });
    function end() { if (!drag) return; drag = null; EP.emit('edit'); }
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  }

  /* ---------- the tabs and the panel ---------- */
  UI.setTab = function (name) {
    if (EP.live.active() && name !== 'shot') EP.live.stop();
    S.tab = name; renderTabs(); UI.refreshPanel(true); UI.placeFx();
    document.body.classList.toggle('tl-tab', name === 'timeline');
    if (name === 'timeline') EP.timeline.render();
  };
  function renderTabs() {
    var list = TABS.slice(); if (DIBSShell.on()) list.splice(2, 0, ['timeline', 'Timeline']);
    $('panelTabs').innerHTML = list.map(function (t) { return '<button type="button" class="chip" role="tab" data-tab="' + t[0] + '" aria-pressed="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('');
  }
  UI.refreshPanel = function (force) {
    var p = $('panel'), ae = document.activeElement;
    if (!force && ae && p.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && ae.type !== 'range' && ae.type !== 'checkbox') { var pl = UI.panels[S.tab]; if (pl && pl.after) pl.after(); return; }
    var pn = UI.panels[S.tab], sy = p.scrollTop;
    p.innerHTML = pn && S.ep ? pn.render() : '';
    p.scrollTop = sy;
    if (pn && pn.after) pn.after();
  };
  function bindPanel() {
    var p = $('panel');
    p.addEventListener('click', function (e) {
      var el = e.target.closest('[data-a]'); if (!el || !p.contains(el) || el.disabled) return;
      var pn = UI.panels[S.tab]; if (pn && pn.act) pn.act(el.getAttribute('data-a'), el, e);
    });
    p.addEventListener('change', function (e) {
      var el = e.target.closest('[data-f]'); if (!el) return;
      var pn = UI.panels[S.tab]; if (pn && pn.field) pn.field(el.getAttribute('data-f'), el, e);
    });
    p.addEventListener('input', function (e) {
      var el = e.target.closest('[data-i]'); if (!el) return;
      var pn = UI.panels[S.tab]; if (pn && pn.input) pn.input(el.getAttribute('data-i'), el, e);
    });
    $('panelTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) UI.setTab(b.getAttribute('data-tab')); });
  }

  /* on a phone the timeline is its own tab and Undo and Redo move up beside Play */
  var placed = false;
  function place() {
    var phone = DIBSShell.on(); if (phone === placed) return; placed = phone;
    var tl = document.querySelector('.tlwrap'), undo = $('bUndo').parentNode;
    if (phone) { document.querySelector('.right').appendChild(tl); $('transport').appendChild(undo); }
    else {
      var left = document.querySelector('.left'); left.insertBefore(tl, $('msg')); tl.querySelector('.tlbar').appendChild(undo);
      if (S.tab === 'timeline') UI.setTab('episode'); else renderTabs();
    }
    if (phone) renderTabs();
  }

  /* ---------- keys ---------- */
  function typing(e) { var t = e.target; return t && (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }
  function bindKeys() {
    window.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey, k = e.key;
      if (mod && (k === 's' || k === 'S')) { e.preventDefault(); UI.save(); return; }
      if (typing(e)) return;
      if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) UI.redo(); else UI.undo(); return; }
      if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); UI.redo(); return; }
      if (mod || e.altKey || $('askModal').hidden === false) return;
      if (EP.live.active()) return;   // the keys belong to the puppets now
      if (e.code === 'Space') { e.preventDefault(); UI.play(); }
      else if (k === 'ArrowLeft') { e.preventDefault(); UI.stepFrames(e.shiftKey ? -30 : -1); }
      else if (k === 'ArrowRight') { e.preventDefault(); UI.stepFrames(e.shiftKey ? 30 : 1); }
    });
    window.addEventListener('keyup', function (e) { if (e.code === 'Space' && !typing(e) && !EP.live.active() && e.target && e.target.tagName === 'BUTTON') e.preventDefault(); });
  }
  UI.undo = function () { UI.pause(); if (EP.undo()) UI.toast('Undone'); else UI.toast('Nothing to undo'); };
  UI.redo = function () { UI.pause(); if (EP.redo()) UI.toast('Done again'); else UI.toast('Nothing to redo'); };
  UI.save = function () {
    if (!S.ep) return Promise.resolve();
    return EP.save().then(function () { UI.toast('Saved in this browser'); EP.emit('saved'); }, function (e) { UI.say('Could not save: ' + (e && e.message || e), true); });
  };

  /* ---------- the screen follows the data ---------- */
  EP.on(function (what) {
    if (what === 'open' || what === 'replace') { sizeStage(); EP.run.prepareAll().then(function () { EP.timeline.render(); updateClock(); UI.refreshPanel(); UI.redraw(); }); }
    if (what === 'edit' || what === 'assets') { sizeStage(); updateClock(); EP.timeline.render(); UI.refreshPanel(); UI.redraw(); }
    if (what === 'prepared' || what === 'thumb') { updateClock(); EP.timeline.render(); if (what === 'prepared') UI.redraw(); if (what === 'prepared' || S.tab === 'episode') UI.refreshPanel(); }
    $('bUndo').disabled = !EP.canUndo(); $('bRedo').disabled = !EP.canRedo();
  });

  /* ---------- starting up ---------- */
  UI.start = function () {
    cv = $('pv'); cx = cv.getContext('2d');
    PP.layerCache = PP.newLayerCache(120e6);   // the preview keeps each finished puppet while its numbers stay the same
    $('bPlay').addEventListener('click', function () { UI.play(); this.blur(); });
    $('bPrev').addEventListener('click', function () { UI.stepFrames(-1); this.blur(); });
    $('bNext').addEventListener('click', function () { UI.stepFrames(1); this.blur(); });
    var sc = $('scrub');
    sc.addEventListener('input', function () { sc.dataset.drag = '1'; UI.seek(sc.value / 1000 * total(), true); });
    sc.addEventListener('change', function () { delete sc.dataset.drag; });
    $('bUndo').addEventListener('click', UI.undo); $('bRedo').addEventListener('click', UI.redo);
    $('zIn').addEventListener('click', function () { EP.timeline.zoom(1.6); }); $('zOut').addEventListener('click', function () { EP.timeline.zoom(1 / 1.6); }); $('zFit').addEventListener('click', function () { EP.timeline.zoom(0); });
    DIBSShell.onLayout(function () { place(); sizeStage(); EP.timeline.render(); UI.redraw(); });
    window.addEventListener('beforeunload', function (e) { if (S.changed) { e.preventDefault(); e.returnValue = ''; } });
    bindPanel(); bindKeys(); bindFx(); place(); renderTabs();
    EP.timeline.init($('tl'));
    setInterval(function () { if (S.changed && S.ep && !S.playing && !EP.live.active() && EP.shotList().length) EP.save().then(function () { UI.say('Saved in this browser (automatic).'); }, function () {}); }, 30000);
  };
})();
