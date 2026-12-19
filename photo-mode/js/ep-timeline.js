/* DIBS Episodes: the timeline strip. One block for every shot (as wide as it is long, with scene separators and a small picture), a ruler,
   and lanes for voice, music and sound effects. Click a block to pick a shot, drag its edge to trim it, drag the ruler to scrub.
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, TL = EP.timeline = {};
  var S = EP.S, esc = EP.esc;
  var el = null, pps = 0, fitMode = true, drag = null, headEl = null, innerW = 0;
  var STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

  function fitPps(total) { return Math.max(1.5, (el.clientWidth - 6) / Math.max(total, 20)); }
  TL.pps = function () { return pps; };
  TL.init = function (e) {
    el = e;
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  TL.zoom = function (f) {
    if (!f) fitMode = true; else { fitMode = false; pps = Math.max(1.5, Math.min(240, pps * f)); }
    TL.render();
  };
  TL.reveal = function (T) {
    if (!el || fitMode) return;
    var x = T * pps;
    if (x < el.scrollLeft + 20 || x > el.scrollLeft + el.clientWidth - 20) el.scrollLeft = Math.max(0, x - el.clientWidth / 2);
  };
  TL.setHead = function (T) { if (headEl) headEl.style.left = (T * pps) + 'px'; };

  function blockHtml(it, lay) {
    var sh = it.shot, rt = EP.run.peek(sh), w = Math.max(10, it.dur * pps - 2), url = EP.run.thumb(sh, 160), sel = S.sel === sh.id;
    var trim = sh.source === 'live' || sh.source === 'script' || sh.source === 'board';
    var tr = sh.transition !== 'cut' && it.hi >= 0 ? '<span class="tr">' + (sh.transition === 'fade' ? 'fade' : 'wipe') + '</span>' : '';
    return '<div class="tlblk ' + sh.source + (sel ? ' sel' : '') + '" data-shot="' + sh.id + '" style="left:' + (it.start * pps + 1) + 'px;width:' + w + 'px' + (url ? ';background-image:url(' + url + ')' : '') + '" title="' + esc('Shot ' + (it.si + 1) + '.' + (it.hi + 1) + ' ' + (sh.name || '') + ', ' + it.dur.toFixed(1) + ' s') + '">' +
      '<span class="nm">' + (it.si + 1) + '.' + (it.hi + 1) + '</span>' + tr + (trim && sel && w > 40 ? (sh.source === 'live' && rt && rt.take ? '<span class="hd l" data-trim="l"></span>' : '') + '<span class="hd r" data-trim="r"></span>' : '') + '</div>';
  }
  TL.render = function () {
    if (!el || !S.ep) return;
    var lay = EP.layout(), tot = lay.total;
    if (fitMode) pps = fitPps(tot);
    innerW = Math.max(el.clientWidth - 4, Math.ceil(tot * pps) + 60);
    var step = STEPS[STEPS.length - 1], i;
    for (i = 0; i < STEPS.length; i++) if (STEPS[i] * pps >= 64) { step = STEPS[i]; break; }
    var h = '<div class="tlin" style="width:' + innerW + 'px"><div class="tlruler" data-ruler="1">', t;
    for (t = 0; t * pps < innerW; t += step) h += '<i style="left:' + (t * pps) + 'px">' + EP.fmt(t) + '</i>';
    h += '</div><div class="tlrow pic" data-ruler="1"><span class="lbl">Picture</span>';
    lay.items.forEach(function (it, n) { if (n > 0 && lay.items[n - 1].si !== it.si) h += '<i class="tlsep" style="left:' + (it.start * pps) + 'px"></i>'; h += blockHtml(it, lay); });
    h += '</div>';
    // voices
    h += '<div class="tlrow lane" data-lane="voice" data-ruler="1"><span class="lbl">Voice</span>';
    lay.items.forEach(function (it) { var rt = EP.run.peek(it.shot); if (!rt) return; rt.voices.forEach(function (v) { var len = Math.min(v.len, Math.max(0, it.dur - v.start)); if (len > 0.02) h += '<span class="tlclip voice" data-shot="' + it.shot.id + '" style="left:' + ((it.start + v.start) * pps) + 'px;width:' + Math.max(4, len * pps) + 'px">voice</span>'; }); });
    h += '</div>';
    ['music', 'sfx'].forEach(function (tk) {
      h += '<div class="tlrow lane" data-lane="' + tk + '" data-ruler="1"><span class="lbl">' + (tk === 'music' ? 'Music' : 'Effects') + '</span>';
      S.ep.tracks[tk].forEach(function (c) {
        var a = S.ep.assets[c.asset], len = c.dur > 0 ? c.dur : (a && a.dur ? a.dur : 4);
        h += '<span class="tlclip ' + tk + (S.clipSel === c.id ? ' sel' : '') + '" data-clip="' + c.id + '" data-track="' + tk + '" style="left:' + (c.start * pps) + 'px;width:' + Math.max(8, len * pps) + 'px" title="' + esc(c.name || '') + '">' + esc(c.name || tk) + '</span>';
      });
      h += '</div>';
    });
    h += '<i class="tlhead" id="tlhead" style="left:' + (S.T * pps) + 'px"></i></div>';
    var sl = el.scrollLeft; el.innerHTML = h; el.scrollLeft = sl; headEl = document.getElementById('tlhead');
  };

  function xOf(e) { var r = el.getBoundingClientRect(); return e.clientX - r.left + el.scrollLeft; }
  function down(e) {
    var hd = e.target.closest('[data-trim]'), blk = e.target.closest('.tlblk'), clip = e.target.closest('.tlclip[data-clip]'), vc = e.target.closest('.tlclip.voice');
    if (hd && blk) {
      var found = EP.findShot(blk.getAttribute('data-shot')); if (!found) return;
      var sh = found.shot, rt = EP.run.peek(sh);
      drag = { kind: 'trim', side: hd.getAttribute('data-trim'), shot: sh, rt: rt, x0: e.clientX, dur0: sh.dur, tail0: sh.tail, in0: sh.trimIn, out0: sh.trimOut, blk: blk, started: false };
    } else if (clip) {
      var tk = clip.getAttribute('data-track'), c = S.ep.tracks[tk].filter(function (q) { return q.id === clip.getAttribute('data-clip'); })[0]; if (!c) return;
      S.clipSel = c.id; EP.ui.setTab('sound');
      drag = { kind: 'clip', clip: c, el: clip, x0: e.clientX, start0: c.start, started: false };
    } else if (blk || vc) {
      var id = (blk || vc).getAttribute('data-shot'); EP.ui.selectShot(id, false); EP.ui.seek(xOf(e) / pps, true);
      drag = { kind: 'scrub' };
    } else if (e.target.closest('[data-ruler]')) { EP.ui.seek(xOf(e) / pps, true); drag = { kind: 'scrub' }; }
    else return;
    try { el.setPointerCapture(e.pointerId); } catch (x) {}
    e.preventDefault();
  }
  function move(e) {
    if (!drag) return;
    if (drag.kind === 'scrub') { EP.ui.seek(Math.max(0, xOf(e) / pps), true); return; }
    var dx = (e.clientX - drag.x0) / pps;
    if (!drag.started && Math.abs(e.clientX - drag.x0) < 3) return;
    if (!drag.started) { drag.started = true; EP.checkpoint(); }
    if (drag.kind === 'clip') { drag.clip.start = Math.max(0, Math.round((drag.start0 + dx) * 20) / 20); drag.el.style.left = (drag.clip.start * pps) + 'px'; S.changed = true; return; }
    var sh = drag.shot, rt = drag.rt;
    if (sh.source === 'script') { sh.tail = Math.max(0, Math.min(30, Math.round((drag.tail0 + dx) * 20) / 20)); sh.dur = Math.max(0.2, drag.dur0 + (sh.tail - drag.tail0)); }
    else if (sh.source === 'board') sh.dur = Math.max(0.5, Math.min(600, Math.round((drag.dur0 + dx) * 20) / 20));
    else if (sh.source === 'live' && rt && rt.take) {
      var full = rt.take.n / 30;
      if (drag.side === 'r') sh.trimOut = Math.max(0, Math.min(full - sh.trimIn - 0.3, Math.round((drag.out0 - dx) * 20) / 20));
      else sh.trimIn = Math.max(0, Math.min(full - sh.trimOut - 0.3, Math.round((drag.in0 + dx) * 20) / 20));
      sh.dur = Math.max(0.3, full - sh.trimIn - sh.trimOut);
    } else { sh.dur = Math.max(0.5, Math.round((drag.dur0 + dx) * 20) / 20); }
    S.changed = true; TL.render();
  }
  function up(e) {
    if (!drag) return; var d = drag; drag = null;
    try { el.releasePointerCapture(e.pointerId); } catch (x) {}
    if (d.kind === 'scrub') return;
    if (d.started) { EP.run.changed(); EP.emit('edit'); }
  }
})();
