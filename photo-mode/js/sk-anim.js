/* DIBS Stickers: the moves and the phrase timeline.
   Everything is a pure function of the time: frameAt / phraseState give the same picture for the same t, so a preview,
   a GIF and a video of the same settings match. Poses step on twos (12 pictures a second) like the movie maker. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var DP = window.DP, A = window.DIBS_ASSETS;
  var FPS = 12, PI = Math.PI;
  SK.FPS = FPS;

  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function outBack(x) { x = Math.max(0, Math.min(1, x)); var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  /* 0 -> 1 -> hold -> 0 over u in 0..1 */
  function hump(u, a, b, c, d) { return u < a ? 0 : u < b ? smooth((u - a) / (b - a)) : u < c ? 1 : u < d ? 1 - smooth((u - c) / (d - c)) : 0; }
  SK.ease = smooth;


  /* ---------- the eyes ----------
     eye state = {open 0..1.3, topTilt deg (inner corner down is +), bottomLift 0..1, pupilDX/DY -1..1 on screen, pupilScale, spin turns or null, shape, blink}.
     A blink takes 3 pictures (half, shut, half) at a fixed place in each loop, so loops join cleanly. A still is never mid blink. */
  function eyeNew() { return { open: 1, topTilt: 0, bottomLift: 0, pupilDX: null, pupilDY: 0, pupilScale: 1, spin: null, shape: 'normal', blink: true }; }
  var EYE_PRESETS = {
    open: {},
    happy: { shape: 'happy', blink: false },
    squint: { open: 0.5, topTilt: 30, bottomLift: 0.6, pupilDX: 0, pupilDY: 0.25, pupilScale: 0.85 },
    sad: { open: 0.7, topTilt: -24, pupilDX: 0, pupilDY: 0.75, pupilScale: 1.05 },
    sleepy: { open: 0.38, topTilt: -6, pupilDX: 0, pupilDY: 0.45, blink: false },
    wide: { open: 1.3, pupilDX: 0, pupilScale: 0.55 },
    hearts: { shape: 'heart', pupilDX: 0 },
    spiral: { shape: 'spiral', spin: 0.08, blink: false },
    up: { pupilDX: 0, pupilDY: -0.9 },
    left: { pupilDX: -0.9, pupilDY: 0 },
    right: { pupilDX: 0.9, pupilDY: 0 }
  };
  SK.EYE_CHOICES = [['auto', 'Auto'], ['open', 'Open'], ['happy', 'Happy ^ ^'], ['squint', 'Squint'], ['sad', 'Sad'], ['sleepy', 'Sleepy'], ['wide', 'Wide'], ['hearts', 'Hearts'], ['spiral', 'Spiral'], ['up', 'Look up'], ['left', 'Look left'], ['right', 'Look right']];
  /* what a chosen emote does to the eyes when the choice is Auto */
  SK.EMOTE_EYES = { heart: 'hearts', hearts: 'hearts', exclaim: 'wide', question: 'up', note: 'happy', sweat: 'wide', zzz: 'sleepy', steam: 'squint', idea: 'up', laugh: 'happy', tears: 'sad', shiver: 'sad' };
  function eyePreset(id) {
    var e = eyeNew(), p = EYE_PRESETS[id] || {}, k;
    for (k in p) e[k] = p[k];
    return e;
  }
  /* 0.45, 0, 0.45 around the frame the blink starts on; 1 everywhere else */
  function blinkFactor(fi, n, phase) {
    var d = (((fi - Math.round(phase * n)) % n) + n) % n;
    return d === 0 ? 0.45 : d === 1 ? 0 : d === 2 ? 0.45 : 1;
  }
  function finishEyes(e, s, bf) {
    if (e.pupilDX === null || e.pupilDX === undefined) e.pupilDX = (s.pose.look || 0) * 0.7;
    if (bf !== undefined && e.blink && e.shape !== 'happy' && e.shape !== 'x') e.open *= bf;
    return e;
  }
  SK.eyePreset = eyePreset;

  function base() { return { pose: { head: 0, wingA: 0, wingB: 0, lean: 0, bend: 0, hop: 0, look: 0 }, move: 'none', dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, jit: 0, emote: null, confetti: null }; }
  function pop(id, u, from, s) { return { id: id, k: outBack((u - from) / 0.18), s: s || 1 }; }

  /* id, name, seconds, the emote it likes, the headroom (units) it needs, f(u, frame) -> scene */
  var MOVES = [
    { id: 'wave', name: 'Wave', dur: 1.5, lift: 0, f: function (u, s) { var w = Math.sin(u * PI * 4); s.pose.wingB = 135 + 24 * w; s.pose.head = 6 + 4 * w; } },
    { id: 'joy', name: 'Hop for joy', dur: 1.5, lift: 22, blink: 0.9, eyes: function (u, fi, n, e) { if (Math.abs(Math.sin(u * PI * 2)) > 0.6) e.shape = 'happy'; else e.pupilDY = -0.3; }, f: function (u, s) { var h = Math.abs(Math.sin(u * PI * 2)); s.pose.hop = 0.55 * h; s.pose.wingA = 45 * h + 8; s.pose.wingB = 45 * h + 8; if (h < 0.12) { s.sx = 1.05; s.sy = 0.94; } } },
    { id: 'shrug', name: 'Shrug', dur: 1.8, lift: 0, blink: 0.9, eyes: function (u, fi, n, e) { var w = hump(u, 0.1, 0.3, 0.7, 0.9); e.open = 1 - 0.25 * w; e.pupilDX = 0.6 * w; e.pupilDY = -0.7 * w; }, f: function (u, s) { var w = hump(u, 0.1, 0.3, 0.7, 0.9); s.pose.wingA = 62 * w; s.pose.wingB = 62 * w; s.pose.head = 10 * w; s.dy = 1.5 * w; } },
    { id: 'peek', name: 'Peek in', dur: 2.2, lift: 0, blink: 0.75, f: function (u, s) { var p = hump(u, 0.05, 0.3, 0.7, 0.95); s.dy = -(1 - p) * 80; s.pose.lean = 14 * p; s.pose.head = 24 * p; s.pose.look = p > 0.5 ? 1 : 0; s.pose.wingB = 8 * p; } },
    { id: 'dance', name: 'Dance bounce', dur: 1.0, lift: 12, blink: 0.55, eyes: function (u, fi, n, e) { if (Math.abs(Math.sin(u * PI * 2)) > 0.85) e.shape = 'happy'; }, f: function (u, s) { var a = Math.sin(u * PI * 2), h = Math.abs(Math.sin(u * PI * 2)); s.pose.hop = 0.3 * h; s.pose.lean = 9 * a; s.pose.head = -8 * a; s.pose.wingA = 40 + 32 * a; s.pose.wingB = 40 - 32 * a; } },
    { id: 'spin', name: 'Spin', dur: 1.5, lift: 12, eyes: function (u, fi, n, e, s) { if (Math.abs(s.sx) < 0.55) e.open = 0.05; }, noBlink: true, f: function (u, s) { var p = smooth((u - 0.12) / 0.76), a = p * PI * 2; s.sx = Math.cos(a) || 0.001; s.pose.hop = 0.35 * Math.sin(PI * Math.max(0, Math.min(1, (u - 0.12) / 0.76))); s.pose.wingA = 30; s.pose.wingB = 30; if (u < 0.12 || u > 0.88) { s.sy = 0.96; } } },
    { id: 'think', name: 'Thinking', dur: 2.0, lift: 0, emote: 'question', blink: 0.8, eyes: function (u, fi, n, e) { e.pupilDX = -0.85; e.pupilDY = -0.8; e.open = 0.92; }, f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.head = 18 + 3 * w; s.pose.look = -1; s.pose.lean = 3; s.pose.wingB = 20 + 10 * w; s.emote = pop('question', u, 0.05); } },
    { id: 'love', name: 'Love', dur: 1.6, lift: 0, emote: 'heart', blink: 0.8, eyes: function (u, fi, n, e) { e.shape = 'heart'; e.pupilDX = 0; e.pupilScale = 1 + 0.12 * Math.sin(u * PI * 4); }, f: function (u, s) { var w = Math.sin(u * PI * 4); s.pose.head = 8; s.pose.bend = 8; s.pose.wingA = 14 + 8 * w; s.pose.wingB = 14 + 8 * w; var e = pop('heart', u, 0.02, 1); e.k *= 1 + 0.12 * w; s.emote = e; } },
    { id: 'mad', name: 'Mad', dur: 1.2, lift: 0, emote: 'steam', blink: 0.55, eyes: function (u, fi, n, e) { var p = EYE_PRESETS.squint, k; for (k in p) e[k] = p[k]; e.pupilScale = 0.8; }, f: function (u, s, f) { s.jit = (f % 2) ? 1 : -1; s.pose.bend = 8; s.pose.head = -3; s.pose.wingA = 18; s.pose.wingB = 18; s.pose.lean = 2 * ((f % 2) ? 1 : -1); s.emote = pop('steam', u, 0.02); } },
    { id: 'sad', name: 'Sad', dur: 2.2, lift: 0, emote: 'tears', blink: 0.5, eyes: function (u, fi, n, e) { var p = EYE_PRESETS.sad, k; for (k in p) e[k] = p[k]; e.open = 0.7 - 0.05 * Math.sin(u * PI * 2); }, f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.bend = 11 + 2 * w; s.pose.head = -14; s.dy = -4; s.sy = 0.96 + 0.01 * w; s.emote = pop('tears', u, 0.02); } },
    { id: 'yes', name: 'Yes', dur: 1.2, lift: 4, blink: 0.4, eyes: function (u, fi, n, e, s) { e.pupilDY = 0.5 * s.pose.bend / 16; }, f: function (u, s) { var n = Math.max(0, Math.sin(u * PI * 4)); s.pose.bend = 16 * n; s.pose.head = 5 * n; s.pose.hop = 0.06 * n; } },
    { id: 'no', name: 'No', dur: 1.2, lift: 0, f: function (u, s) { var w = Math.sin(u * PI * 4); s.pose.look = w > 0.15 ? 1 : (w < -0.15 ? -1 : 0); s.pose.head = -14 * w; s.pose.wingA = 22; s.pose.wingB = 22; } },
    { id: 'thanks', name: 'Thank you', dur: 2.0, lift: 0, blink: 0.02, eyes: function (u, fi, n, e, s) { var b = s.pose.bend / 36; e.open = b > 0.35 ? 0 : (b > 0.08 ? 0.4 : 1); e.pupilDY = 0.3 * b; }, f: function (u, s) { var b = hump(u, 0.1, 0.35, 0.6, 0.85); s.pose.bend = 36 * b; s.pose.head = -8 * b; s.pose.wingA = 22 * b; s.pose.wingB = 22 * b; s.dy = -2 * b; } },
    { id: 'sleepy', name: 'Sleepy', dur: 2.4, lift: 0, emote: 'zzz', noBlink: true, eyes: function (u, fi, n, e) { var o; if (u < 0.7) o = 0.65 * (1 - smooth(u / 0.7)); else if (u < 0.88) o = 0; else if (u < 0.94) o = 1.1; else o = 1.1 - 0.45 * smooth((u - 0.94) / 0.06); e.open = o; e.topTilt = -8 * (1 - Math.min(1, o)); e.pupilDX = 0; e.pupilDY = o > 1 ? -0.2 : 0.4; e.pupilScale = o > 1 ? 0.8 : 1; }, f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.lean = 6 * w; s.pose.head = -20 - 3 * w; s.pose.bend = 8; s.sy = 0.97 + 0.015 * w; s.emote = pop('zzz', u, 0.02); } },
    { id: 'laugh', name: 'Laugh', dur: 1.0, lift: 10, emote: 'laugh', noBlink: true, eyes: function (u, fi, n, e) { if (Math.abs(Math.sin(u * PI * 3)) > 0.3) e.shape = 'happy'; else { e.open = 0.55; e.bottomLift = 0.5; } }, f: function (u, s) { var h = Math.abs(Math.sin(u * PI * 3)); s.pose.hop = 0.2 * h; s.pose.head = 10 * Math.sin(u * PI * 6); s.pose.wingA = 30 * h; s.pose.wingB = 30 * h; s.emote = pop('laugh', u, 0.02); } },
    { id: 'celebrate', name: 'Celebrate', dur: 1.8, lift: 22, blink: 0.95, eyes: function (u, fi, n, e) { if (Math.abs(Math.sin(u * PI * 2)) > 0.5) e.shape = 'happy'; else { e.open = 1.2; e.pupilDY = -0.4; e.pupilScale = 0.8; } }, f: function (u, s) { var h = Math.abs(Math.sin(u * PI * 2)); s.pose.hop = 0.5 * h; var w = Math.sin(u * PI * 8); s.pose.wingA = 120 + 24 * w; s.pose.wingB = 120 - 24 * w; s.confetti = u; if (h < 0.1) { s.sx = 1.04; s.sy = 0.95; } } },
    { id: 'confused', name: 'Confused', dur: 1.8, lift: 0, emote: 'question', noBlink: true, eyes: function (u, fi, n, e) { e.spin = u * 2; e.open = 0.95; e.pupilScale = 0.95; }, f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.head = 16 * w; s.pose.lean = 3 * w; s.pose.wingA = 24 + 10 * Math.sin(u * PI * 4); s.pose.wingB = 30 - 10 * Math.sin(u * PI * 4); s.emote = pop('question', u, 0.03); } },
    { id: 'surprised', name: 'Surprised', dur: 1.5, lift: 12, emote: 'exclaim', blink: 0.85, eyes: function (u, fi, n, e) { e.open = 1.3; e.pupilDX = (fi % 2) ? 0.1 : -0.1; e.pupilScale = 0.5; }, f: function (u, s, f) { var j = hump(u, 0, 0.12, 0.2, 0.34); s.pose.hop = 0.4 * Math.sin(Math.PI * Math.min(1, u / 0.3)) * (u < 0.3 ? 1 : 0); s.pose.wingA = 70 * hump(u, 0, 0.14, 0.8, 0.95); s.pose.wingB = 70 * hump(u, 0, 0.14, 0.8, 0.95); s.pose.head = -4 * j; s.pose.bend = -6 * hump(u, 0.05, 0.2, 0.8, 0.95); s.jit = (u > 0.3 && u < 0.85) ? ((f % 2) ? 0.5 : -0.5) : 0; s.emote = pop('exclaim', u, 0.02); } }
  ];
  SK.MOVES = MOVES;
  SK.moveInfo = function (id) { for (var i = 0; i < MOVES.length; i++) if (MOVES[i].id === id) return MOVES[i]; return MOVES[0]; };
  /* every emote a move may bring, so they can be loaded once */
  SK.moveEmotes = function () { var o = []; MOVES.forEach(function (m) { if (m.emote && o.indexOf(m.emote) < 0) o.push(m.emote); }); return o; };

  /* The scene at time t for a move. userEmote (an id) wins over the move's own. Time steps on twos. */
  SK.frameAt = function (moveId, t, userEmote, eyeChoice) {
    var mv = SK.moveInfo(moveId), n = SK.moveFrames(moveId), f = Math.floor(t * FPS + 1e-6), u = (f % n) / n;
    var s = base();
    mv.f(u, s, f);
    var fi = f % n, e;
    if (eyeChoice && eyeChoice !== 'auto' && EYE_PRESETS[eyeChoice]) {
      e = eyePreset(eyeChoice);
      if (e.spin !== null) e.spin = u * 2;
    } else { e = eyeNew(); if (mv.eyes) mv.eyes(u, fi, n, e, s); }
    s.eyes = finishEyes(e, s, mv.noBlink ? undefined : blinkFactor(fi, n, mv.blink === undefined ? 0.6 : mv.blink));
    if (userEmote) { var ei = DP.emoteInfo(userEmote); s.emote = { id: userEmote, k: outBack(u / 0.18 + 0.0001) }; if (ei && ei.move && ei.move !== 'none') s.move = ei.move; }
    return s;
  };
  SK.moveFrames = function (moveId) { return Math.round(SK.moveInfo(moveId).dur * FPS); };

  /* a still: poses chosen by hand */
  SK.stillScene = function (pose, userEmote, eyeChoice) {
    var s = base(), k;
    for (k in pose) s.pose[k] = pose[k];
    var ec = (!eyeChoice || eyeChoice === 'auto') ? (SK.EMOTE_EYES[userEmote] || 'open') : eyeChoice;
    s.eyes = finishEyes(eyePreset(ec), s);
    if (userEmote) { s.emote = { id: userEmote, k: 1, s: 1 }; var ei = DP.emoteInfo(userEmote); if (ei && ei.move && ei.move !== 'none') s.move = ei.move; }
    return s;
  };

  /* ---------- the phrase ---------- */
  var FILLERS = ['you', 'stop', 'help', 'go', 'eat', 'drink', 'good', 'finished', 'yes', 'no', 'all', 'like', 'get', 'look'];
  var boardIdx = null;
  function boardMap() {
    if (boardIdx) return boardIdx;
    boardIdx = {};
    (window.VOICE_BOARD || []).forEach(function (r, i) { var k = String(r[0]).toLowerCase(); if (!(k in boardIdx)) boardIdx[k] = i; });
    return boardIdx;
  }
  function symbolFor(label, file) {
    var base = String(file || '').replace(/\.svg$/, '');
    if (base && A.symbols[base]) return base;
    var k = String(label).toLowerCase();
    if (A.symbols[k]) return k;
    return null;
  }
  /* returns [{raw, board: row or -1, sym, type, label}] */
  SK.parsePhrase = function (text) {
    var bm = boardMap(), B = window.VOICE_BOARD || [];
    var words = String(text || '').toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 14);
    return words.map(function (w) {
      var bi = (w in bm) ? bm[w] : -1;
      if (bi >= 0) { var r = B[bi]; return { raw: w, board: bi, label: r[0], type: r[2], sym: symbolFor(r[0], r[4]), matched: true }; }
      var sym = symbolFor(w, '');
      return { raw: w, board: -1, label: w, type: 'category', sym: sym, matched: !!sym, symbolOnly: !!sym };
    });
  };
  /* tiles for the board and the order the words are tapped. size: 'small' (12 tiles) or 'full' (the whole board) */
  SK.buildPhrase = function (text, size) {
    var B = window.VOICE_BOARD || [], words = SK.parsePhrase(text), tiles = [], i;
    var keyOf = {}, extra = [], onBoard = {};
    words.forEach(function (w) { if (w.board >= 0) onBoard[w.board] = true; else if (!(w.raw in keyOf)) { keyOf[w.raw] = -1; extra.push(w); } });
    var uniq = Object.keys(onBoard).length + extra.length;
    var full = size === 'full' || uniq > 12;
    if (full) {
      B.forEach(function (r, bi) { tiles.push({ label: r[0], type: r[2], sym: symbolFor(r[0], r[4]), board: bi }); });
    } else {
      var picks = Object.keys(onBoard).map(Number);
      for (i = 0; i < FILLERS.length && picks.length + extra.length < 12; i++) {
        var fi = boardMap()[FILLERS[i]];
        if (fi !== undefined && !onBoard[fi]) { onBoard[fi] = true; picks.push(fi); }
      }
      picks.sort(function (a, b) { return a - b; });
      picks.forEach(function (bi) { var r = B[bi]; tiles.push({ label: r[0], type: r[2], sym: symbolFor(r[0], r[4]), board: bi }); });
    }
    extra.forEach(function (w) { tiles.push({ label: w.raw, type: 'category', sym: w.sym, board: -1 }); });
    var seq = words.map(function (w) {
      for (var j = 0; j < tiles.length; j++) if (w.board >= 0 ? tiles[j].board === w.board : (tiles[j].board < 0 && tiles[j].label === w.raw)) return j;
      return 0;
    });
    return { words: words, tiles: tiles, seq: seq, full: full, unmatched: words.filter(function (w) { return !w.matched; }).map(function (w) { return w.raw; }), text: String(text || '').trim() };
  };
  SK.loadPhraseArt = function (model) {
    return Promise.all(model.tiles.map(function (t) { return t.sym ? SK.symbolImage(t.sym).catch(function () {}) : null; }));
  };

  var INTRO = 0.5, PER = 11 / 12, SETTLE = 4 / 12, HOLD = 1.5;
  SK.phraseDuration = function (model) { return INTRO + PER * model.seq.length + SETTLE + HOLD; };

  /* geometry for a frame of W x H */
  SK.phraseLayout = function (W, H, model) {
    var sc = W / 480, m = W * 0.03, portrait = H > W * 1.2, n = model.tiles.length;
    var tabletH = portrait ? Math.min(H * 0.62, W * 1.12) : H * 0.64;
    var T = { x: m, y: m + (portrait ? H * 0.015 : 0), w: W - 2 * m, h: tabletH, r: W * 0.04 };
    var b = W * 0.022;
    var S = { x: T.x + b, y: T.y + b, w: T.w - 2 * b, h: T.h - b * 2.6, r: W * 0.025 };
    var pad = b * 0.6;
    var B = { x: S.x + pad, y: S.y + pad, w: S.w - 2 * pad, h: Math.min(S.h * 0.17, W * 0.15), r: W * 0.02 };
    var gx = S.x + pad, gy = B.y + B.h + pad * 1.2, gw = S.w - 2 * pad, gh = S.y + S.h - pad - gy;
    var cols = model.full ? (portrait ? 5 : 9) : (portrait ? 3 : 4);
    if (n > cols * (model.full ? 9 : 4)) cols = Math.ceil(n / (model.full ? 5 : 4));
    var rows = Math.ceil(n / cols), g = W * 0.012;
    var tw = (gw - (cols - 1) * g) / cols, th = (gh - (rows - 1) * g) / rows;
    th = Math.min(th, tw * 1.2); tw = Math.min(tw, th * 1.3);
    var usedW = cols * tw + (cols - 1) * g, usedH = rows * th + (rows - 1) * g;
    var ox = gx + (gw - usedW) / 2, oy = gy + Math.min(0, 0) + (gh - usedH) / 3;
    var tiles = [], i;
    for (i = 0; i < n; i++) tiles.push({ x: ox + (i % cols) * (tw + g), y: oy + Math.floor(i / cols) * (th + g), w: tw, h: th });
    var below = H - (T.y + T.h) - m * 0.6;
    var charN = Math.min(below / 0.86, W * 0.55);
    var L = { sc: sc, tablet: T, screen: S, bar: B, tiles: tiles, charN: charN, charTop: H - m * 0.3 - charN, portrait: portrait, W: W, H: H };
    L.chipSlot = function (i, count) {
      var ch = B.h * 0.84, gap = ch * 0.12, w = Math.min(ch * 0.95, (B.w - pad * 2 - gap * (count - 1)) / Math.max(1, count));
      var h = Math.min(ch, w * 1.1);
      return { x: B.x + pad + i * (w + gap), y: B.y + (B.h - h) / 2, w: w, h: h };
    };
    return L;
  };

  /* the state of the whole picture at time t. o: {bubble: bool} */
  SK.phraseState = function (model, L, t, o) {
    var n = model.seq.length, dur = SK.phraseDuration(model);
    var f = Math.floor(t * FPS + 1e-6); t = (f / FPS) % dur;
    var N = L.charN, minX = N * 0.32, maxX = L.W - N * 0.32, homeX = Math.max(minX, Math.min(maxX, L.W * 0.28));
    var press = [], chips = [], ring = null, i, s;
    var charX = homeX, pose = { head: 0, wingA: 0, wingB: 0, lean: 0, bend: 0, hop: 0, look: 0 }, sc = base(), ey = eyeNew();
    function tx(idx) { var tl = L.tiles[idx]; return Math.max(minX, Math.min(maxX, tl.x + tl.w / 2)); }
    var prevX = homeX, te = INTRO + PER * n;
    for (i = 0; i < n; i++) {
      var t0 = INTRO + PER * i, idx = model.seq[i], x1 = tx(idx);
      s = t - t0;
      if (s >= 0 && s < PER + 0.0001 || (s >= PER && i === n - 1)) {
        if (s < 0.4) {
          var p = smooth(s / 0.4);
          charX = prevX + (x1 - prevX) * p;
          var walking = Math.abs(x1 - prevX) > 2;
          if (walking) { pose.hop = 0.18 * Math.abs(Math.sin(s / 0.4 * PI * 2)); pose.lean = 6 * Math.sin(s / 0.4 * PI * 4); }
          pose.look = x1 >= prevX ? 1 : -1;
          ey.pupilDX = walking ? pose.look * 0.9 : 0; ey.pupilDY = -0.35;
        } else {
          charX = x1; pose.look = 0; ey.pupilDX = 0; ey.pupilDY = -0.85;
          var ptw = smooth((s - 0.4) / 0.12);
          pose.wingB = 150 * ptw; pose.wingA = 0; pose.head = -6 * ptw;
          if (s > 0.75) { var back = smooth((s - 0.75) / 0.15); pose.wingB = 150 * (1 - back); pose.head = -6 * (1 - back); }
        }
      }
      if (t >= t0 + 0.4) prevX = x1; else if (t < t0) { /* not yet */ }
      // press and ring
      var pr = 0;
      if (s >= 0.45 && s < 0.85) pr = s < 0.5 ? (s - 0.45) / 0.05 : (s < 0.75 ? 1 : 1 - (s - 0.75) / 0.1);
      press[idx] = Math.max(press[idx] || 0, Math.max(0, Math.min(1, pr)));
      if (s >= 0.45 && s < 0.75) ring = { tile: idx, k: (s - 0.45) / 0.3 };
      if (s >= 0.5) chips.push({ tile: idx, slot: i, fly: Math.min(1, (s - 0.5) / 0.35) });
    }
    if (t >= INTRO + PER * n - 0.0001) {
      // the end: stay under the last tile, then a happy hop
      var q = t - te;
      charX = prevX + (homeX - prevX) * smooth(q / 0.5);
      var happy = smooth((q - 0.2) / 0.1);
      var h = Math.abs(Math.sin(Math.max(0, q - 0.2) * PI * 2.2));
      pose.hop = 0.5 * h * happy; pose.wingA = 45 * happy; pose.wingB = 45 * happy; pose.look = 0;
      if (q < 0.45 && q > 0) { pose.hop = 0.12 * Math.abs(Math.sin(q / 0.5 * PI * 2)); pose.look = homeX > prevX ? 1 : -1; }
    }
    sc.pose = pose;
    if (t >= te + 0.2) { ey.shape = 'happy'; ey.pupilDY = 0; } 
    sc.eyes = finishEyes(ey, sc, (f % 32 >= 10 && f % 32 <= 12) ? [0.45, 0, 0.45][f % 32 - 10] : 1);
    var lit = t >= te + 0.15;
    return { L: L, tiles: model.tiles, press: press, chips: chips, ring: ring, nWords: n, charX: charX, scene: sc, lit: lit, bubble: (o && o.bubble && lit) ? model.text : null };
  };
})();
