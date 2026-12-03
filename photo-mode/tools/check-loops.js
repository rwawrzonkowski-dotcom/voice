#!/usr/bin/env node
/* Loop check for DIBS Stickers reaction moves.
   For every character and every move it renders the first picture of the loop and the picture after the last one (the loop wraps), plus the
   last picture and the first, and compares them pixel by pixel. Two things must hold:
     1. first == last+1 (difference 0): the loop starts and ends on the same pose, emote, blink and position;
     2. the step from the last picture to the first is no bigger than the biggest step inside the loop (no jump at the seam).
   Usage: python3 -m http.server 8000   (from the repo root, in another terminal)
          node photo-mode/tools/check-loops.js [url] [size]
   Needs playwright (require('playwright')). Exit code 1 if anything fails. */
'use strict';
var pw = require('playwright');
var url = process.argv[2] || 'http://localhost:8000/photo-mode/stickers.html';
var SIZE = parseInt(process.argv[3] || '160', 10);
(async function () {
  var browser = await pw.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  var errs = [];
  page.on('console', function (m) { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', function (e) { errs.push(String(e)); });
  await page.goto(url);
  await page.waitForFunction(function () { return window.SKUI && window.SKUI.ready; });
  var res = await page.evaluate(async function (SIZE) {
    var U = window.SKUI, out = [], kinds = DP.PUPPET_LIST, moves = SK.MOVES.map(function (m) { return m.id; });
    U.set('mode', 'reaction'); U.state.bg.reaction = 'none'; U.state.emote = ''; U.state.eyes = 'auto';
    var cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    function grab(f) { U.renderAt(cv, SIZE, SIZE, f / SK.FPS + 0.001, null); return ctx.getImageData(0, 0, SIZE, SIZE).data; }
    function diff(a, b) { var n = 0, i; for (i = 0; i < a.length; i += 4) { if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 24) n++; } return n; }
    for (var ki = 0; ki < kinds.length; ki++) {
      U.set('kind', kinds[ki]); await U.refreshLook(); await new Promise(function (r) { setTimeout(r, 120); });
      for (var mi = 0; mi < moves.length; mi++) {
        U.set('move', moves[mi]);
        var n = SK.moveFrames(moves[mi]), first = grab(0), wrap = grab(n), last = grab(n - 1), maxStep = 0, prev = first, f, d;
        for (f = 1; f < n; f++) { var cur = grab(f); d = diff(prev, cur); if (d > maxStep) maxStep = d; prev = cur; }
        var seam = diff(last, first), same = diff(first, wrap);
        out.push({ kind: kinds[ki], move: moves[mi], frames: n, same: same, seam: seam, maxStep: maxStep, ok: same === 0 && seam <= Math.max(maxStep * 1.25, SIZE * 0.4) });
      }
    }
    return out;
  }, SIZE);
  // the check-in clips: every answer starts and ends on the same title card, so the loop joins; same two tests
  var res2 = await page.evaluate(async function (SIZE) {
    var U = window.SKUI, out = [], cases = [], i;
    var W = SIZE, H = Math.round(SIZE * 16 / 9);
    U.set('mode', 'checkin'); U.state.ciShape = 'tall'; U.state.bg.checkin = 'classroom'; U.state.eyes = 'auto';
    await U.refreshLook(); await new Promise(function (r) { setTimeout(r, 150); });
    [1, 3, 6, 0].forEach(function (d) { cases.push({ part: 'day', dow: d }); });
    [0, 5, 11].forEach(function (m) { cases.push({ part: 'month', month: m }); });
    cases.push({ part: 'year', year: '2026' }); cases.push({ part: 'year', year: '1999' });
    SK.CI_WEATHER.forEach(function (w) { cases.push({ part: 'weather', weather: w[0] }); });
    [['95', 'F'], ['72', 'F'], ['50', 'F'], ['20', 'F'], ['30', 'C']].forEach(function (t) { cases.push({ part: 'temp', temp: t[0], unit: t[1] }); });
    cases.push({ part: 'attend', name: '' }); cases.push({ part: 'attend', name: 'Sam' });
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    function grab(f) { U.renderAt(cv, W, H, f / SK.FPS + 0.001, null); return ctx.getImageData(0, 0, W, H).data; }
    function diff(a, b) { var n = 0, k; for (k = 0; k < a.length; k += 4) { if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) + Math.abs(a[k + 3] - b[k + 3]) > 24) n++; } return n; }
    for (i = 0; i < cases.length; i++) {
      var c = cases[i], k2;
      U.state.ci = Object.assign(SK.ciDefaults(new Date()), c);
      var n = Math.round(U.duration() * SK.FPS), first = grab(0), wrap = grab(n), last = grab(n - 1), maxStep = 0, prev = first, f, d;
      for (f = 1; f < n; f++) { var cur = grab(f); d = diff(prev, cur); if (d > maxStep) maxStep = d; prev = cur; }
      var seam = diff(last, first), same = diff(first, wrap), label = c.part + (c.weather ? ' ' + c.weather : (c.temp ? ' ' + c.temp + c.unit : (c.dow !== undefined ? ' day ' + c.dow : (c.month !== undefined ? ' month ' + c.month : (c.year ? ' ' + c.year : (c.name !== undefined ? ' name "' + c.name + '"' : ''))))));
      out.push({ kind: 'check-in', move: label, frames: n, same: same, seam: seam, maxStep: maxStep, ok: same === 0 && seam <= Math.max(maxStep * 1.25, W * H * 0.0025) });
    }
    return out;
  }, SIZE);
  res = res.concat(res2);
  await browser.close();
  if (process.argv.indexOf('--verbose') > 0) res.slice().sort(function (a, b) { return b.seam / (b.maxStep || 1) - a.seam / (a.maxStep || 1); }).slice(0, 12).forEach(function (r) { console.log(r.kind, r.move, 'seam', r.seam, 'max step', r.maxStep); });
  var bad = res.filter(function (r) { return !r.ok; });
  res.forEach(function (r) { if (!r.ok) console.log('FAIL', r.kind, r.move, 'first-vs-last+1 differing pixels', r.same, 'seam step', r.seam, 'biggest step inside', r.maxStep); });
  console.log(res.length + ' loops checked, ' + bad.length + ' failed, ' + errs.length + ' console errors');
  if (errs.length) console.log(errs.join('\n'));
  process.exit(bad.length || errs.length ? 1 : 0);
})();
