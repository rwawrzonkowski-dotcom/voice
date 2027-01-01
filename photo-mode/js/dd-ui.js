/* DIBS Daily Dance: the page. The preview, the Word, Dance, Look and Post tabs, what is kept in this browser, and Save video.
   The words and choreography are in dd-build.js and the picture in dd-draw.js. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP, DP = window.DP, DD = window.DD, DN = PP.dance;
  var KEY = 'dibs-daily-dance', MIN_BPM = 60, MAX_BPM = 180;
  var WALLS = ['classroom', 'lline', 'skyline', 'chi-bean', 'chi-beach', 'chi-pier', 'chi-river', 'chi-fountain', 'chi-twoflat'];
  var WALL_NAMES = { classroom: 'Classroom', lline: 'City on the L', skyline: 'City', 'chi-bean': 'Bean park', 'chi-beach': 'Beach', 'chi-pier': 'Pier', 'chi-river': 'River', 'chi-fountain': 'Fountain', 'chi-twoflat': 'Two-flat' };
  var ALL_MOVES = DN.MOVES.concat(DN.WORD_MOVES);
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function niceDate(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- the words ---------- */
  var catalog = SK.wordCatalog(), byLabel = {};
  catalog.forEach(function (w) { var k = w.label.toLowerCase(); if (!byLabel[k]) byLabel[k] = w; });
  function infoOf(label) {
    var k = DD.key(label), c = byLabel[k];
    return { label: DD.spelling(label), sym: c && c.sym || '', type: c ? c.type : 'category', img: S.pics[k] || '' };
  }
  var symbolUrls = {};
  function symbolUrl(sym) {
    if (!symbolUrls[sym]) symbolUrls[sym] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.DIBS_ASSETS.symbols[sym].replace(/^<svg\b(?![^>]*xmlns)/, '<svg xmlns="http://www.w3.org/2000/svg"'));
    return symbolUrls[sym];
  }
  function picUrl(w) { return w.img || (w.sym ? symbolUrl(w.sym) : ''); }

  /* ---------- what is kept ---------- */
  function isKind(k) { return DP.PUPPET_LIST.indexOf(k) >= 0; }
  function who(o, dflt) {
    var kind = o && isKind(o.kind) ? o.kind : dflt, def = DP.PUPPETS[kind], c = o ? Math.round(+o.color) || 0 : 0;
    return { kind: kind, color: def.colors && c >= 0 && c < def.colors.length ? c : 0 };
  }
  function obj(o) { return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  function load() {
    var raw = {}, k, i;
    try { raw = obj(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
    var look = obj(raw.look), bk = obj(look.bk), kinds = Array.isArray(bk.kinds) ? bk.kinds : [];
    var s = {
      word: typeof raw.word === 'string' ? raw.word.slice(0, DD.MAX_WORD).trim() : '', seed: Math.round(+raw.seed) || 0,
      bpm: clamp(Math.round(+raw.bpm) || 112, MIN_BPM, MAX_BPM), click: raw.click === true, slots: {}, sig: {}, pics: {},
      look: { leader: who(look.leader, 'dibs'), wall: WALLS.indexOf(look.wall) >= 0 ? look.wall : '', bk: { on: bk.on !== false, n: bk.n === 1 ? 1 : 2, echo: bk.echo === true, kinds: [who(kinds[0], 'wacker'), who(kinds[1], 'pigeon')] } },
      used: []
    };
    for (k in obj(raw.slots)) {
      var o = obj(raw.slots[k]), out = {};
      for (i = 0; i < DD.STEPS; i++) if (DD.isMove(o[i])) out[i] = o[i];
      s.slots[k] = out;
    }
    for (k in obj(raw.sig)) if (DD.isMove(raw.sig[k])) s.sig[k] = raw.sig[k];
    for (k in obj(raw.pics)) if (typeof raw.pics[k] === 'string' && /^data:image\/(png|jpeg);base64,/.test(raw.pics[k])) s.pics[k] = raw.pics[k];
    (Array.isArray(raw.used) ? raw.used : []).forEach(function (u) { if (u && typeof u.w === 'string' && typeof u.d === 'string') s.used.push({ w: u.w.slice(0, DD.MAX_WORD), d: u.d.slice(0, 10) }); });
    return s;
  }
  var S = load();
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); return; } catch (e) {}
    var pics = S.pics, had = Object.keys(pics).length > 0;
    S.pics = {};
    try { localStorage.setItem(KEY, JSON.stringify(S)); if (had) say('Your picture is too large to keep for next time. Everything else is saved.', true); } catch (e2) { say('This browser is not letting the page save your choices.', true); }
    S.pics = pics;
  }
  function usedDate(word) { var k = DD.key(word), d = '', i; for (i = 0; i < S.used.length; i++) if (DD.key(S.used[i].w) === k) d = S.used[i].d; return d; }
  /* a new day starts on a new word */
  if (!S.word || (usedDate(S.word) && usedDate(S.word) < today())) S.word = DD.next(S.used);

  /* ---------- the dance as it is now ---------- */
  function sigNow() { return S.sig[DD.key(S.word)] || DD.sigFor(S.word); }
  function slotsNow() {
    var sig = sigNow(), out = DD.compose(S.word, S.seed, sig), over = S.slots[DD.key(S.word)] || {}, i;
    for (i = 0; i < DD.STEPS; i++) if (over[i]) out[i] = over[i];
    return out;
  }
  function wallNow() {
    if (S.look.wall) return S.look.wall;
    var i = DD.WORDS.indexOf(DD.spelling(S.word));
    return WALLS[(i >= 0 ? i : DD.hash(DD.key(S.word))) % WALLS.length];
  }
  var st = null;
  function makeState() {
    return { word: infoOf(S.word), slots: slotsNow(), sig: sigNow(), bpm: S.bpm, leader: S.look.leader, bk: S.look.bk, wall: wallNow() };
  }

  /* ---------- the preview ---------- */
  var pv = $('pv'), ctx = pv.getContext('2d'), stage = $('stage');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var playing = false, raf = 0, clock = 0, last = 0, drawn = -1, ready = false, seq = 0, step = -1, lastBeat = -1, ac = null;
  PP.fastMax = 1280;
  function say(msg, warn) { var m = $('msg'); m.textContent = msg || ''; m.className = 'msg' + (warn ? ' warn' : ''); }
  function beatSec() { return 60 / S.bpm; }
  function frameAt(t) { return Math.min(DD.frames(S.bpm) - 1, Math.max(0, Math.floor(t * 30 + 1e-6))); }
  function paint() {
    if (!ready) return;
    var i = frameAt(clock);
    drawn = i;
    try { DD.drawFrame(ctx, pv.width, pv.height, st, i); } catch (e) { say('The preview could not be drawn: ' + (e && e.message || e), true); stop(); }
  }
  function tick(now) {
    raf = 0;
    if (!playing) return;
    var dt = last ? Math.min((now - last) / 1000, 0.1) : 0; last = now;
    var a = step < 0 ? 0 : (8 + step * 2) * beatSec(), len = step < 0 ? DD.frames(S.bpm) / 30 : 2 * beatSec();
    if (ready) clock = a + (((clock - a + dt) % len) + len) % len;
    var beat = Math.floor(clock / beatSec() + 1e-6);
    if (beat !== lastBeat) { lastBeat = beat; if (S.click && ac && ready) DN.click(ac, ac.currentTime, beat % 8 === 0); }
    if (frameAt(clock) !== drawn) paint();
    raf = requestAnimationFrame(tick);
  }
  function showPlaying() { $('playBtn').textContent = playing ? 'Pause' : 'Play'; }
  function play() { playing = true; last = 0; lastBeat = -1; if (!raf) raf = requestAnimationFrame(tick); showPlaying(); }
  function stop() { playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; showPlaying(); }
  function audio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (!ac) ac = new AC(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
  }
  /* something about the dance changed: load what is new, then draw */
  function refresh() {
    var my = ++seq;
    st = makeState();
    drawn = -1;
    return DD.prepare(st).then(function () {
      if (my !== seq) return;
      ready = true; paint();
    }, function (e) { say('The puppets could not be drawn: ' + (e && e.message || e), true); });
  }
  function changed() { persist(); refresh(); render(); }

  function size() {
    var cw = stage.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2), h = Math.min(1280, Math.max(320, Math.round(cw * 16 / 9 * dpr))), w = Math.round(h * 9 / 16);
    if (pv.width !== w || pv.height !== h) { pv.width = w; pv.height = h; drawn = -1; paint(); }
  }
  function layout() {
    var left = document.querySelector('.left'), h;
    if (DIBSShell.on()) h = Math.max(200, DIBSShell.maxStage(230));
    else h = Math.max(320, window.innerHeight - stage.getBoundingClientRect().top - window.scrollY - 90);
    var w = Math.floor(Math.min(left.clientWidth - 10, h * 9 / 16, 405));
    stage.style.width = w + 'px'; stage.style.height = Math.round(w * 16 / 9) + 'px';
    size();
  }

  /* ---------- the tabs ---------- */
  var tab = 'word', panel = $('panel'), capEdit = null, tapper = DN.tapper(), wallThumbs = {}, charThumbs = {};
  function chip(k, label, on, extra) { return '<button type="button" class="chip" data-k="' + k + '"' + (on === null ? '' : ' aria-pressed="' + !!on + '"') + (extra || '') + '>' + label + '</button>'; }
  function moveOptions(sel, first) {
    return '<option value="">' + esc(first) + '</option>' + ALL_MOVES.map(function (m) { return '<option value="' + m.id + '"' + (m.id === sel ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
  }
  function suggestion() {
    var n = DD.next(S.used);
    return DD.key(n) === DD.key(S.word) ? DD.next(S.used.concat([{ w: n, d: today() }])) : n;
  }
  function wordPanel() {
    var w = infoOf(S.word), url = picUrl(w), d = usedDate(S.word), sig = sigNow(), next = suggestion();
    var h = '<div class="today" style="background:' + SK.TYPE_COLORS[w.type] + '">' + (url ? '<img alt="" src="' + url + '">' : '<span class="nopic"></span>') +
      '<div><b>' + esc(w.label) + '</b><span>Move: ' + esc(DN.moveName(sig)) + (d ? '. Used on ' + esc(niceDate(d)) : '') + '</span></div></div>';
    h += '<div class="row" style="margin-top:12px">' + chip('next', 'Next word: ' + esc(next), null) + '</div>';
    h += '<label class="lab" for="typed">Type any word</label><input id="typed" data-k="typed" class="field" type="text" maxlength="' + DD.MAX_WORD + '" autocomplete="off" value="' + esc(w.label) + '">';
    h += '<div class="row" style="margin-top:10px">' + chip('pic', w.img ? 'Change picture' : 'Add my own picture', null) + (w.img ? chip('nopic', 'Remove my picture', null) : '') + '</div>';
    h += '<h3>Board words</h3><div class="wgrid">' + DD.WORDS.map(function (label) {
      var x = infoOf(label), u = usedDate(label), src = picUrl(x);
      return '<button type="button" class="chip word" data-k="w:' + esc(label) + '" aria-pressed="' + (DD.key(label) === DD.key(S.word)) + '" style="--wc:' + SK.TYPE_COLORS[x.type] + ';border-bottom:8px solid ' + SK.TYPE_COLORS[x.type] + '"' +
        (u ? ' title="Used on ' + esc(niceDate(u)) + '"' : '') + '>' + (src ? '<img alt="" src="' + src + '">' : '') + esc(label) + (u ? '<small>Used</small>' : '') + '</button>';
    }).join('') + '</div>';
    return h;
  }
  function seconds() { return Math.round(DD.frames(S.bpm) / 30) + ' seconds long'; }
  function dancePanel() {
    var k = DD.key(S.word), sig = sigNow(), slots = slotsNow(), over = S.slots[k] || {};
    var h = '<label class="lab" for="bpm" style="margin-top:2px">Tempo in beats a minute</label><div class="tempo">' + chip('slower', '\u2212', null, ' aria-label="Slower"') +
      '<input id="bpm" data-k="bpm" class="field" type="number" inputmode="numeric" min="' + MIN_BPM + '" max="' + MAX_BPM + '" value="' + S.bpm + '">' + chip('faster', '+', null, ' aria-label="Faster"') + chip('tap', 'Tap tempo', null) + '</div>';
    h += '<p class="help" id="secs" style="margin-top:8px">' + seconds() + '</p>';
    h += '<div class="row">' + chip('click', 'Click: ' + (S.click ? 'on' : 'off'), S.click) + '</div><p class="help">The click plays in the preview only. It is never in the video.</p>';
    h += '<label class="lab" for="sigSel">The word\u2019s move</label><select id="sigSel" data-k="sig" class="field">' + moveOptions(S.sig[k] || '', 'Usual move: ' + DN.moveName(DD.sigFor(S.word))) + '</select>';
    h += '<h3>The eight steps</h3><ol class="steps">' + slots.map(function (m, i) {
      var isSig = DD.SIG_SLOTS.indexOf(i) >= 0 && m === sig;
      return '<li><button type="button" class="chip' + (isSig ? ' sig' : '') + '" data-k="s:' + i + '" aria-pressed="' + (step === i) + '">' + (i + 1) + '. ' + esc(DN.moveName(m)) + '<span>' + (isSig ? 'Word\u2019s move' : (over[i] ? 'Your pick' : '2 beats')) + '</span></button></li>';
    }).join('') + '</ol>';
    if (step >= 0) {
      h += '<div class="swap" role="group" aria-label="Change step ' + (step + 1) + '"><h3>Change step ' + (step + 1) + '</h3><div class="row">' +
        ALL_MOVES.map(function (m) { return chip('m:' + m.id, esc(m.name), slots[step] === m.id); }).join('') + '</div><div class="row" style="margin-top:10px">' +
        (over[step] ? chip('unswap', 'Undo my pick', null) : '') + chip('whole', 'Play the whole dance', null) + '</div></div>';
    } else h += '<p class="help" style="margin-top:8px">Tap a step to watch it and change it. Shuffle picks new steps.</p>';
    return h;
  }
  function charThumb(kind, color) {
    var k = kind + ':' + color;
    if (!charThumbs[k]) charThumbs[k] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(DP.charSvg(kind, color).replace(/^<svg\b(?![^>]*xmlns)/, '<svg xmlns="http://www.w3.org/2000/svg"'));
    return charThumbs[k];
  }
  function charOptions(sel) { return DP.PUPPET_LIST.map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(DP.PUPPETS[k].name) + '</option>'; }).join(''); }
  function lookPanel() {
    var L = S.look, bk = L.bk, def = DP.PUPPETS[L.leader.kind], j;
    var h = '<h3>Leader</h3><div class="who" role="group" aria-label="Leader">' + DP.PUPPET_LIST.map(function (k) {
      return chip('l:' + k, '<img alt="" src="' + charThumb(k, k === L.leader.kind ? L.leader.color : 0) + '">' + esc(DP.PUPPETS[k].name), k === L.leader.kind);
    }).join('') + '</div>';
    if (def.colors && def.colors.length) h += '<div class="row" role="group" aria-label="Color" style="margin-top:8px">' + def.colors.map(function (c, i) {
      return '<button type="button" class="chip sw" data-k="c:' + i + '" aria-pressed="' + (i === L.leader.color) + '" aria-label="' + esc(c.name) + '"><span class="swatch" style="background:' + (c.sw || '#b9bed1') + '"></span></button>';
    }).join('') + '</div>';
    h += '<h3>Backup dancers</h3><div class="row">' + chip('bk', 'Backup dancers: ' + (bk.on ? 'on' : 'off'), bk.on) + '</div>';
    if (bk.on) {
      h += '<div class="row" role="group" aria-label="How many">' + chip('n:1', 'One', bk.n === 1) + chip('n:2', 'Two', bk.n === 2) + '</div>';
      for (j = 0; j < bk.n; j++) h += '<label class="lab" for="bk' + j + '">' + (bk.n === 1 ? 'Who' : (j ? 'Right side' : 'Left side')) + '</label><select id="bk' + j + '" data-k="bk' + j + '" class="field">' + charOptions(bk.kinds[j].kind) + '</select>';
      h += '<div class="row" role="group" aria-label="Timing" style="margin-top:10px">' + chip('echo:0', 'In step', !bk.echo) + chip('echo:1', 'One beat later', bk.echo) + '</div>';
    }
    h += '<h3>Backdrop</h3><div class="walls" role="group" aria-label="Backdrop">' + WALLS.map(function (id) {
      if (!wallThumbs[id]) wallThumbs[id] = PP.thumbOf('wall', id, 108, 192);
      return chip('bd:' + id, '<img alt="" src="' + wallThumbs[id] + '">' + esc(WALL_NAMES[id]), id === wallNow());
    }).join('') + '</div><div class="row">' + chip('rotate', 'Change it every day', !L.wall) + '</div>';
    return h;
  }
  function captionNow() {
    var key = DD.key(S.word) + '|' + sigNow() + '|' + S.look.leader.kind;
    if (capEdit && capEdit.key === key) return capEdit.text;
    return DD.caption(infoOf(S.word).label, sigNow(), DP.PUPPETS[S.look.leader.kind].name);
  }
  function postPanel() {
    var h = '<ol class="post"><li>Tap Save video and keep the video.</li><li>In TikTok, add a sound near <b>' + S.bpm + ' BPM</b> and start it on its first beat.</li><li>Paste the caption.</li></ol>';
    h += '<label class="lab" for="caption">Caption</label><textarea id="caption" data-k="caption" class="field">' + esc(captionNow()) + '</textarea>';
    h += '<div class="row" style="margin-top:10px">' + chip('copy', 'Copy caption', null) + '</div><p class="help" id="copyMsg" role="status" aria-live="polite"></p>';
    h += '<h3>Used words</h3>';
    if (!S.used.length) return h + '<p class="help">A word is listed here after you save its video.</p>';
    h += '<ul class="usedlist">' + S.used.slice().reverse().map(function (u) { return '<li><b>' + esc(u.w) + '</b><span>' + esc(niceDate(u.d)) + '</span></li>'; }).join('') + '</ul>';
    return h + '<div class="row">' + chip('clear', 'Clear list', null) + '</div>';
  }
  /* draws the tab again and puts the keyboard focus back where it was */
  function render() {
    var a = document.activeElement, key = a && panel.contains(a) ? a.getAttribute('data-k') : null, top = panel.scrollTop, i, all;
    panel.innerHTML = tab === 'word' ? wordPanel() : (tab === 'dance' ? dancePanel() : (tab === 'look' ? lookPanel() : postPanel()));
    panel.setAttribute('aria-labelledby', 'tab-' + tab);
    panel.scrollTop = top;
    if (key === null) return;
    all = panel.querySelectorAll('[data-k]');
    for (i = 0; i < all.length; i++) if (all[i].getAttribute('data-k') === key) { all[i].focus({ preventScroll: true }); return; }
    var t = $('tab-' + tab); if (t) t.focus({ preventScroll: true });
  }

  function setWord(label) {
    label = DD.spelling(label);
    if (!label) return render();
    S.word = label; step = -1; clock = 0; say('');
    changed();
  }
  function setBpm(b) {
    var beat = clock / beatSec();
    S.bpm = clamp(Math.round(b) || S.bpm, MIN_BPM, MAX_BPM);
    clock = beat * beatSec();
    changed();
  }
  function pickStep(i) {
    step = step === i ? -1 : i;
    if (step >= 0) { clock = (8 + step * 2) * beatSec(); lastBeat = -1; drawn = -1; paint(); }
    render();
  }
  function swap(id) {
    var k = DD.key(S.word);
    if (!S.slots[k]) S.slots[k] = {};
    if (id) S.slots[k][step] = id; else delete S.slots[k][step];
    clock = (8 + step * 2) * beatSec();
    changed();
  }
  function onClick(e) {
    var b = e.target.closest('button[data-k]');
    if (!b) return;
    var key = b.getAttribute('data-k'), at = key.indexOf(':'), act = at < 0 ? key : key.slice(0, at), val = at < 0 ? '' : key.slice(at + 1), L = S.look;
    if (act === 'next') setWord(suggestion());
    else if (act === 'w') setWord(val);
    else if (act === 'pic') $('picFile').click();
    else if (act === 'nopic') { delete S.pics[DD.key(S.word)]; changed(); }
    else if (act === 'slower') setBpm(S.bpm - 1);
    else if (act === 'faster') setBpm(S.bpm + 1);
    else if (act === 'tap') { var got = tapper.tap(performance.now()); if (got) setBpm(got); else say('Keep tapping on the beat.'); }
    else if (act === 'click') { S.click = !S.click; if (S.click) audio(); persist(); render(); }
    else if (act === 's') pickStep(+val);
    else if (act === 'm') swap(val);
    else if (act === 'unswap') swap('');
    else if (act === 'whole') { step = -1; clock = 0; render(); play(); }
    else if (act === 'l') { L.leader = who({ kind: val }, 'dibs'); changed(); }
    else if (act === 'c') { L.leader = who({ kind: L.leader.kind, color: +val }, 'dibs'); changed(); }
    else if (act === 'bk') { L.bk.on = !L.bk.on; changed(); }
    else if (act === 'n') { L.bk.n = +val; changed(); }
    else if (act === 'echo') { L.bk.echo = val === '1'; changed(); }
    else if (act === 'bd') { L.wall = val; changed(); }
    else if (act === 'rotate') { L.wall = L.wall ? '' : wallNow(); changed(); }
    else if (act === 'copy') copy($('caption').value, $('copyMsg'), $('caption'));
    else if (act === 'clear') openModal('clearModal', 'clNo');
  }
  function onChange(e) {
    var t = e.target, key = t.getAttribute('data-k'), k = DD.key(S.word), m;
    if (key === 'typed') { if (t.value.trim() && t.value.trim() !== infoOf(S.word).label) setWord(t.value); else t.value = infoOf(S.word).label; }
    else if (key === 'bpm') setBpm(+t.value);
    else if (key === 'sig') { if (t.value) S.sig[k] = t.value; else delete S.sig[k]; changed(); }
    else if ((m = /^bk([01])$/.exec(key || ''))) { S.look.bk.kinds[+m[1]] = who({ kind: t.value }, 'wacker'); changed(); }
  }

  /* ---------- a picture of your own ---------- */
  function readPicture(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(url);
        var k = Math.min(1, 512 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, w, h);
        var out = cv.toDataURL('image/png');
        if (out.length > 300000) { c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); out = cv.toDataURL('image/jpeg', 0.86); }
        res(out);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That picture could not be opened.')); };
      im.src = url;
    });
  }

  /* ---------- copy, dialogs ---------- */
  function copy(text, out, box) {
    function done() { out.textContent = 'Caption copied.'; }
    function byHand() {
      var t = box;
      if (!t) { t = document.createElement('textarea'); t.value = text; t.className = 'field'; out.parentNode.appendChild(t); }
      t.focus(); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      if (!box) t.remove();
      out.textContent = ok ? 'Caption copied.' : 'Select the caption on the Post tab and copy it.';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, byHand); else byHand();
  }
  var app = document.querySelector('.app'), opener = null;
  function openModal(id, focusId) {
    if (!app.inert) opener = document.activeElement;
    app.inert = true; $(id).hidden = false; $(focusId).focus();
  }
  function closeModal(id) {
    $(id).hidden = true; app.inert = false;
    if (opener && document.contains(opener)) opener.focus(); else { var t = $('tab-' + tab); if (t) t.focus(); }
  }

  /* ---------- the video ---------- */
  var job = null, result = null, wasPlaying = false;
  function fileName(word) { return 'dibs-dance-' + (DD.key(word).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'word') + '-' + today() + '.mp4'; }
  function cannot() { say('This browser cannot make the video. Use Chrome, Edge or Safari 16.4 or newer.', true); }
  function markUsed(word) {
    var k = DD.key(word);
    S.used = S.used.filter(function (u) { return DD.key(u.w) !== k; });
    S.used.push({ w: word, d: today() });
    persist();
  }
  function canShare(file) { try { return !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } }
  function save() {
    if (job) return;
    if (!SK.mp4 || !SK.mp4.supported()) return cannot();
    var snap = JSON.parse(JSON.stringify(makeState())), caption = captionNow(), n = DD.frames(snap.bpm);
    var mine = job = { cancelled: false };
    wasPlaying = playing; stop(); say('');
    $('prBar').value = 0;
    openModal('progressModal', 'prCancel');
    DD.prepare(snap).then(function () {
      return SK.mp4.encode({
        width: 1080, height: 1920, frames: n,
        draw: function (i, c) { DD.drawFrame(c, 1080, 1920, snap, i); },
        onProgress: function (p) { $('prBar').value = Math.round(p * 100); },
        isCancelled: function () { return mine.cancelled; }
      });
    }).then(function (r) {
      if (mine.cancelled) { var c = new Error('cancelled'); c.code = 'cancelled'; throw c; }
      job = null; $('progressModal').hidden = true;
      markUsed(snap.word.label); render();
      showResult(r, snap, caption, n);
    }).catch(function (e) {
      job = null; closeModal('progressModal'); drawn = -1; paint(); if (wasPlaying) play();
      if (e && e.code === 'cancelled') return say('Cancelled.');
      if (e && e.code === 'unsupported') return cannot();
      say('Could not make the video: ' + (e && e.message || e), true);
    });
  }
  function showResult(r, snap, caption, n) {
    var name = fileName(snap.word.label), url = URL.createObjectURL(r.blob), file = null;
    try { file = new File([r.blob], name, { type: 'video/mp4' }); } catch (e) {}
    result = { url: url, file: file, caption: caption, blob: r.blob, name: name };
    $('resBox').innerHTML = '<video controls loop playsinline src="' + url + '"></video>';
    $('resInfo').textContent = name + ', ' + Math.round(n / 30) + ' seconds, ' + (r.blob.size / 1048576).toFixed(1) + ' MB. It has no music: add a sound near ' + snap.bpm + ' BPM in TikTok.';
    $('resMsg').textContent = '';
    var dl = $('resDownload'); dl.href = url; dl.setAttribute('download', name);
    $('resShare').hidden = !(file && canShare(file));
    openModal('resultModal', 'resClose');
  }
  function closeResult() {
    var v = $('resBox').querySelector('video'); if (v) v.pause();
    $('resBox').innerHTML = '';
    if (result) { var url = result.url; setTimeout(function () { URL.revokeObjectURL(url); }, 2000); result = null; }
    closeModal('resultModal'); drawn = -1; paint(); if (wasPlaying) play();
  }

  /* ---------- start ---------- */
  function showTab(name, focus) {
    tab = name; step = -1;
    Array.prototype.forEach.call($('panelTabs').children, function (b) { var on = b.getAttribute('data-tab') === name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    render(); panel.scrollTop = 0;
    if (focus) $('tab-' + name).focus();
  }
  function init() {
    $('panelTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) showTab(b.getAttribute('data-tab')); });
    $('panelTabs').addEventListener('keydown', function (e) {
      var names = ['word', 'dance', 'look', 'post'], i = names.indexOf(tab);
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); showTab(names[(i + (e.key === 'ArrowRight' ? 1 : 3)) % 4], true);
    });
    panel.addEventListener('click', onClick);
    /* picking a board word while something is typed: drop what is typed first, so the text box does not redraw the grid under the finger */
    panel.addEventListener('mousedown', function (e) { var b = e.target.closest('button[data-k]'); if (b && $('typed') && /^(w:|next$)/.test(b.getAttribute('data-k'))) $('typed').value = infoOf(S.word).label; });
    panel.addEventListener('change', onChange);
    panel.addEventListener('input', function (e) { if (e.target.id === 'caption') capEdit = { key: DD.key(S.word) + '|' + sigNow() + '|' + S.look.leader.kind, text: e.target.value }; });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.target.id === 'typed' || e.target.id === 'bpm')) { e.preventDefault(); onChange(e); } });
    $('playBtn').addEventListener('click', function () { if (playing) stop(); else { if (S.click) audio(); play(); } });
    $('shuffleBtn').addEventListener('click', function () {
      var before = slotsNow().join(), i;
      delete S.slots[DD.key(S.word)];
      for (i = 0; i < 20; i++) { S.seed++; if (slotsNow().join() !== before) break; }
      step = -1; clock = 8 * beatSec();      // straight to the new steps
      changed(); say('New steps.');
    });
    $('saveBtn').addEventListener('click', save);
    $('prCancel').addEventListener('click', function () { if (job) job.cancelled = true; });
    $('resClose').addEventListener('click', closeResult);
    $('resShare').addEventListener('click', function () { if (result && result.file && navigator.share) navigator.share({ files: [result.file], title: 'DIBS Daily Dance' }).catch(function () {}); });
    $('resCopy').addEventListener('click', function () { if (result) copy(result.caption, $('resMsg')); });
    $('clNo').addEventListener('click', function () { closeModal('clearModal'); });
    $('clYes').addEventListener('click', function () { S.used = []; persist(); render(); closeModal('clearModal'); });
    $('picFile').addEventListener('change', function () {
      var f = this.files && this.files[0], k = DD.key(S.word); this.value = ''; if (!f) return;
      readPicture(f).then(function (url) { S.pics[k] = url; say(''); changed(); }, function (e) { say(e.message, true); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('clearModal').hidden) closeModal('clearModal');
      else if (!$('resultModal').hidden) closeResult();
      else if (job) job.cancelled = true;
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
    st = makeState();
    showTab('word');
    DIBSShell.onLayout(layout); layout();
    refresh().then(function () { window.DDready = true; if (!reduced && !document.hidden) play(); });
  }
  init();

  /* handles for tests */
  window.DDUI = { state: function () { return st; }, kept: S, get playing() { return playing; }, get result() { return result; }, get step() { return step; }, seek: function (beat) { stop(); clock = beat * beatSec(); drawn = -1; paint(); } };

  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) window.addEventListener('load', function () {
    var hadSw = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadSw && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
})();
