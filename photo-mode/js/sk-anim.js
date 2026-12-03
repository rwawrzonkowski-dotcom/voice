/* DIBS Stickers: the moves and the phrase timeline.
   Everything is a pure function of the time: frameAt / phraseState give the same picture for the same t, so a preview,
   a GIF and a video of the same settings match. Poses step on twos (12 pictures a second) like the movie maker, with eased timing:
   a small crouch before a hop, squash and stretch on landing, and the head and wings trailing a beat behind the body. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var DP = window.DP, A = window.DIBS_ASSETS;
  var FPS = 12, PI = Math.PI;
  SK.FPS = FPS;

  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function outBack(x) { x = Math.max(0, Math.min(1, x)); var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  /* 0 -> 1 -> hold -> 0 over u in 0..1 */
  function hump(u, a, b, c, d) { return u < a ? 0 : u < b ? smooth((u - a) / (b - a)) : u < c ? 1 : u < d ? 1 - smooth((u - c) / (d - c)) : 0; }
  /* keyframes: rows [x, v1, v2, ...] sorted by x, eased between rows; returns the interpolated row */
  function rows(x, T) {
    if (x <= T[0][0]) return T[0];
    for (var i = 0; i < T.length - 1; i++) {
      if (x <= T[i + 1][0]) {
        var a = T[i], b = T[i + 1], k = smooth((x - a[0]) / (b[0] - a[0])), r = [x], j;
        for (j = 1; j < a.length; j++) r.push(lerp(a[j], b[j], k));
        return r;
      }
    }
    return T[T.length - 1];
  }
  SK.ease = smooth;

  /* One hop, as c runs 0..1: crouch (anticipation), stretch on the way up, the top, the way down, squash on landing, recover.
     Rows are [c, height 0..1, scaleY, scaleX, bend]. */
  var HOP = [[0, 0, 1, 1, 0], [0.11, 0, 0.9, 1.07, 7], [0.22, 0.25, 1.08, 0.95, 0], [0.40, 0.95, 1.03, 0.98, 0], [0.55, 1, 1, 1, 0], [0.70, 0.4, 1.02, 0.98, 0], [0.80, 0, 0.88, 1.09, 3], [0.90, 0, 1.03, 0.98, 0], [1, 0, 1, 1, 0]];
  function hopAt(c) { var r = rows(c - Math.floor(c), HOP); return { h: r[1], sy: r[2], sx: r[3], bend: r[4] }; }
  /* put a hop on the scene; returns the height now, a frame ago, and how fast it is changing (for the head and wings to trail behind) */
  function applyHop(s, c, amp) {
    var a = hopAt(c), b = hopAt(c - 0.11);
    s.pose.hop = amp * a.h; s.sx *= a.sx; s.sy *= a.sy; s.pose.bend += a.bend;
    return { h: a.h, hp: b.h, dh: a.h - b.h };
  }

  /* ---------- the eyes ----------
     eye state = {open 0..1.3, topTilt deg (inner corner down is +), bottomLift 0..1, pupilDX/DY -1..1 on screen, pupilScale, spin turns or null, shape, brow, blink,
     L, R}. L and R override the same fields for the left or the right eye on screen (a one eyed side view uses R), so a wink, a raised brow or
     lids that do not match are possible. A blink takes 3 pictures (half, shut, half) at a fixed place in each loop, so loops join cleanly. A still is never mid blink. */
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
    wink: { pupilDX: 0, R: { shape: 'happy' }, blink: false },
    up: { pupilDX: 0, pupilDY: -0.9 },
    left: { pupilDX: -0.9, pupilDY: 0 },
    right: { pupilDX: 0.9, pupilDY: 0 }
  };
  SK.EYE_CHOICES = [['auto', 'Auto'], ['open', 'Open'], ['happy', 'Happy ^ ^'], ['wink', 'Wink'], ['squint', 'Squint'], ['sad', 'Sad'], ['sleepy', 'Sleepy'], ['wide', 'Wide'], ['hearts', 'Hearts'], ['spiral', 'Spiral'], ['up', 'Look up'], ['left', 'Look left'], ['right', 'Look right']];
  /* what a chosen emote does to the eyes when the choice is Auto */
  SK.EMOTE_EYES = { heart: 'hearts', hearts: 'hearts', exclaim: 'wide', question: 'up', note: 'happy', sweat: 'wide', zzz: 'sleepy', steam: 'squint', idea: 'up', laugh: 'happy', tears: 'sad', shiver: 'sad' };
  function eyePreset(id) {
    var e = eyeNew(), p = EYE_PRESETS[id] || {}, k;
    for (k in p) e[k] = (k === 'L' || k === 'R') ? JSON.parse(JSON.stringify(p[k])) : p[k];
    return e;
  }
  /* 0.45, 0, 0.45 around the frame the blink starts on; 1 everywhere else */
  function blinkFactor(fi, n, phase) {
    var d = (((fi - Math.round(phase * n)) % n) + n) % n;
    return d === 0 ? 0.45 : d === 1 ? 0 : d === 2 ? 0.45 : 1;
  }
  function finishEyes(e, s, bf) {
    if (e.pupilDX === null || e.pupilDX === undefined) e.pupilDX = (s.pose.look || 0) * 0.7;
    if (bf !== undefined && e.blink) {
      if (e.shape !== 'happy' && e.shape !== 'x') e.open *= bf;
      ['L', 'R'].forEach(function (sd) { if (e[sd] && e[sd].open !== undefined && (e[sd].shape || e.shape) !== 'happy') e[sd].open *= bf; });
    }
    return e;
  }
  SK.eyePreset = eyePreset;

  function base() { return { pose: { head: 0, wingA: 0, wingB: 0, lean: 0, bend: 0, hop: 0, look: 0 }, move: 'none', dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, jit: 0, emote: null, confetti: null }; }
  /* an emote that stays in the picture the whole loop and bobs and pulses a little, in whole cycles so the loop joins.
     popT (seconds) is only given for the first loop of a video, where it pops in once. */
  function emoteFor(id, u, dur, popT) {
    var cyc = Math.max(1, Math.round(dur / 0.85)), ph = u * cyc * 2 * PI;
    return { id: id, k: popT === undefined ? 1 : outBack(popT / 0.22), s: 1 + 0.055 * Math.sin(ph), y: 1.7 * Math.sin(ph + 1.3) };
  }
  /* the slow breath of a character standing still: rise and fall, in whole cycles. b runs 0..1..0 */
  function breathOf(u, cycles) { return 0.5 - 0.5 * Math.cos(u * cycles * 2 * PI); }
  function addBreath(s, b) { s.dy += 0.9 * b; s.sy *= 1 + 0.011 * b; }

  /* id, name, seconds, the emote it likes, f(u, scene, frame) -> fills the scene. u runs 0..1 over the loop and every move
     is built so that u = 0 and u = 1 are the same picture. */
  var MOVES = [
    { id: 'wave', name: 'Wave', dur: 1.5, f: function (u, s) { var w = Math.sin(u * PI * 4); s.pose.wingB = 135 + 24 * w; s.pose.head = 6 + 4 * Math.sin(u * PI * 4 - 1.0); s.pose.lean = 2 * Math.sin(u * PI * 4 - 1.5); } },
    { id: 'joy', name: 'Hop for joy', dur: 1.5, blink: 0.9, eyes: function (u, fi, n, e) { if (hopAt((u * 2) % 1).h > 0.55) e.shape = 'happy'; else e.pupilDY = -0.3; },
      f: function (u, s) { var a = applyHop(s, (u * 2) % 1, 0.6); s.pose.wingA = 6 + 52 * a.hp; s.pose.wingB = 6 + 52 * a.hp; s.pose.head = -14 * a.dh; } },
    { id: 'shrug', name: 'Shrug', dur: 1.8, blink: 0.9, eyes: function (u, fi, n, e) { var w = clamp(rows(u, SHRUG)[1], 0, 1); e.open = 1 - 0.25 * w; e.pupilDX = 0.6 * w; e.pupilDY = -0.7 * w; },
      f: function (u, s) { var r = rows(u, SHRUG), w = r[1], hd = rows(u - 0.05 < 0 ? 0 : u - 0.05, SHRUG)[1]; s.pose.wingA = 62 * w; s.pose.wingB = 62 * w; s.pose.head = 10 * hd; s.dy = 1.5 * w; } },
    { id: 'peek', name: 'Peek in', dur: 2.2, blink: 0.75, f: function (u, s) { var p = rows(u, PEEK)[1]; s.dy = -(1 - p) * 80; s.pose.lean = 14 * clamp(p, 0, 1); s.pose.head = 24 * clamp(rows(u > 0.04 ? u - 0.04 : 0, PEEK)[1], 0, 1.05); s.pose.look = p > 0.5 ? 1 : 0; s.pose.wingB = 8 * clamp(p, 0, 1); } },
    { id: 'dance', name: 'Dance bounce', dur: 1.0, blink: 0.55, eyes: function (u, fi, n, e) { if (hopAt((u * 2) % 1).h > 0.8) e.shape = 'happy'; },
      f: function (u, s) { var a = Math.sin(u * PI * 2), b = Math.sin(u * PI * 2 - 0.7), h = applyHop(s, (u * 2) % 1, 0.34); s.pose.lean = 9 * a; s.pose.head = -8 * b; s.pose.wingA = 40 + 32 * b; s.pose.wingB = 40 - 32 * b; } },
    { id: 'spin', name: 'Spin', dur: 1.5, eyes: function (u, fi, n, e, s) { if (Math.abs(s.sx) < 0.55) e.open = 0.05; }, noBlink: true,
      f: function (u, s) {
        var q = rows(u, SPIN), p = smooth((u - 0.14) / 0.7), a = p * PI * 2;
        s.sx = (Math.cos(a) || 0.001) * (Math.abs(Math.cos(a)) > 0.99 ? q[3] : 1); s.sy = q[2]; s.pose.bend = q[4];
        s.pose.hop = 0.35 * Math.sin(PI * clamp((u - 0.14) / 0.7, 0, 1)); s.pose.wingA = 30; s.pose.wingB = 30;
      } },
    { id: 'think', name: 'Thinking', dur: 2.0, emote: 'question', blink: 0.8, eyes: function (u, fi, n, e) { e.pupilDX = -0.85; e.pupilDY = -0.8; e.open = 0.92; },
      f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.head = 18 + 3 * w; s.pose.look = -1; s.pose.lean = 3; s.pose.wingB = 20 + 10 * Math.sin(u * PI * 2 - 0.8); } },
    { id: 'love', name: 'Love', dur: 1.6, emote: 'heart', blink: 0.8, eyes: function (u, fi, n, e) { e.shape = 'heart'; e.pupilDX = 0; e.pupilScale = 1 + 0.12 * Math.sin(u * PI * 4); },
      f: function (u, s) { var w = Math.sin(u * PI * 4); s.pose.head = 8; s.pose.bend = 8; s.pose.wingA = 14 + 8 * Math.sin(u * PI * 4 - 0.8); s.pose.wingB = 14 + 8 * Math.sin(u * PI * 4 - 0.8); } },
    { id: 'mad', name: 'Mad', dur: 1.2, emote: 'steam', blink: 0.55, eyes: function (u, fi, n, e) { var p = EYE_PRESETS.squint, k; for (k in p) e[k] = p[k]; e.pupilScale = 0.8; },
      f: function (u, s, f) { var j = (f % 2) ? 1 : -1; s.jit = j; s.pose.bend = 8; s.pose.head = -3; s.pose.wingA = 18; s.pose.wingB = 18; s.pose.lean = 2 * j; } },
    { id: 'sad', name: 'Sad', dur: 2.2, emote: 'tears', blink: 0.5, eyes: function (u, fi, n, e) { var p = EYE_PRESETS.sad, k; for (k in p) e[k] = p[k]; e.open = 0.7 - 0.05 * Math.sin(u * PI * 2); },
      f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.bend = 11 + 2 * w; s.pose.head = -14 + 1.5 * Math.sin(u * PI * 2 - 0.8); s.dy = -4; s.sy = 0.96 + 0.01 * w; } },
    { id: 'yes', name: 'Yes', dur: 1.2, blink: 0.4, eyes: function (u, fi, n, e, s) { e.pupilDY = 0.5 * s.pose.bend / 16; },
      f: function (u, s) { var c = (u * 2) % 1, r = rows(c, NOD); s.pose.bend = r[1]; s.pose.head = rows(c > 0.1 ? c - 0.1 : 0, NOD)[1] * 0.35; s.pose.hop = 0.06 * clamp(r[2], 0, 1); } },
    { id: 'no', name: 'No', dur: 1.2, f: function (u, s) { var w = Math.sin(u * PI * 4); s.pose.look = w > 0.15 ? 1 : (w < -0.15 ? -1 : 0); s.pose.head = -14 * Math.sin(u * PI * 4 - 0.5); s.pose.wingA = 22; s.pose.wingB = 22; } },
    { id: 'thanks', name: 'Thank you', dur: 2.0, blink: 0.02, eyes: function (u, fi, n, e, s) { var b = s.pose.bend / 36; e.open = b > 0.35 ? 0 : (b > 0.08 ? 0.4 : 1); e.pupilDY = 0.3 * b; },
      f: function (u, s) { var b = rows(u, BOW); s.pose.bend = b[1]; s.pose.head = b[2]; var w = clamp(b[1] / 36, 0, 1); s.pose.wingA = 22 * w; s.pose.wingB = 22 * w; s.dy = -2 * w; } },
    { id: 'sleepy', name: 'Sleepy', dur: 2.4, emote: 'zzz', noBlink: true, eyes: function (u, fi, n, e) { var o; if (u < 0.7) o = 0.65 * (1 - smooth(u / 0.7)); else if (u < 0.88) o = 0; else if (u < 0.94) o = 1.1; else o = 1.1 - 0.45 * smooth((u - 0.94) / 0.06); e.open = o; e.topTilt = -8 * (1 - Math.min(1, o)); e.pupilDX = 0; e.pupilDY = o > 1 ? -0.2 : 0.4; e.pupilScale = o > 1 ? 0.8 : 1; },
      f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.lean = 6 * w; s.pose.head = -20 - 3 * Math.sin(u * PI * 2 - 0.9); s.pose.bend = 8; s.sy = 0.97 + 0.015 * w; } },
    { id: 'laugh', name: 'Laugh', dur: 1.0, emote: 'laugh', noBlink: true, eyes: function (u, fi, n, e) { if (hopAt((u * 3) % 1).h > 0.3 || Math.abs(Math.sin(u * PI * 3)) > 0.3) e.shape = 'happy'; else { e.open = 0.55; e.bottomLift = 0.5; } },
      f: function (u, s) { var a = applyHop(s, (u * 3) % 1, 0.22); s.pose.head = 10 * Math.sin(u * PI * 6 - 0.6); s.pose.wingA = 8 + 34 * a.hp; s.pose.wingB = 8 + 34 * a.hp; } },
    { id: 'celebrate', name: 'Celebrate', dur: 1.8, blink: 0.95, eyes: function (u, fi, n, e) { if (hopAt((u * 2) % 1).h > 0.45) e.shape = 'happy'; else { e.open = 1.2; e.pupilDY = -0.4; e.pupilScale = 0.8; } },
      f: function (u, s) { var a = applyHop(s, (u * 2) % 1, 0.55), w = Math.sin(u * PI * 8 - 0.5); s.pose.wingA = 112 + 12 * a.hp + 20 * w; s.pose.wingB = 112 + 12 * a.hp - 20 * w; s.pose.head = -10 * a.dh; s.confetti = u; } },
    { id: 'confused', name: 'Confused', dur: 1.8, emote: 'question', blink: 0.6,
      eyes: function (u, fi, n, e) {
        var a = Math.sin(u * PI * 2);
        e.pupilDX = 0.55 * a; e.pupilDY = -0.5; e.pupilScale = 0.95;
        e.L = { open: 0.74, topTilt: 16, bottomLift: 0.25, brow: { lift: -0.25, tilt: 16 } };
        e.R = { open: 1.14, brow: { lift: 0.95, tilt: -8 } };
      },
      f: function (u, s) { var w = Math.sin(u * PI * 2); s.pose.head = 16 * w; s.pose.lean = 3 * w; s.pose.wingA = 24 + 10 * Math.sin(u * PI * 4); s.pose.wingB = 30 - 10 * Math.sin(u * PI * 4); } },
    { id: 'wink', name: 'Wink', dur: 1.5, blink: 0.85,
      eyes: function (u, fi, n, e) { var w = rows(u, WINK)[1]; e.pupilDX = 0; e.pupilDY = 0; if (w > 0.5) e.R = { shape: 'happy' }; if (w > 0.3) e.L = { brow: { lift: 0.5, tilt: 0 } }; },
      f: function (u, s) { var r = rows(u, WINK), w = r[1]; s.pose.head = 11 * w; s.pose.lean = 4 * w; s.pose.bend += 3 * w; s.pose.hop = 0.12 * r[2]; s.pose.wingB = 20 * w; s.sy *= 1 - 0.05 * r[3]; } },
    { id: 'surprised', name: 'Surprised', dur: 1.5, emote: 'exclaim', blink: 0.85, eyes: function (u, fi, n, e) { e.open = 1.3; e.pupilDX = (fi % 2) ? 0.1 : -0.1; e.pupilScale = 0.5; },
      f: function (u, s, f) { var r = rows(u, SURP); s.pose.hop = 0.5 * r[1]; s.sy *= r[2]; s.sx *= r[3]; s.pose.wingA = r[4]; s.pose.wingB = r[4]; s.pose.bend = r[5]; s.pose.head = r[6]; s.jit = (u > 0.4 && u < 0.84) ? ((f % 2) ? 0.5 : -0.5) : 0; } }
  ];
  /* keyframe tables for the moves above, as [u, ...] rows */
  var SHRUG = [[0, 0], [0.08, -0.06], [0.22, 1.08], [0.3, 1], [0.7, 1], [0.84, -0.06], [0.92, 0], [1, 0]];
  var PEEK = [[0, 0], [0.04, 0], [0.13, 0.75], [0.22, 1.07], [0.3, 1], [0.7, 1], [0.76, 1.04], [0.95, 0], [1, 0]];
  var NOD = [[0, 0, 0], [0.14, -4, 0], [0.4, 17, 1], [0.55, 14, 0.5], [0.8, 2, 0], [1, 0, 0]];
  var BOW = [[0, 0, 0], [0.08, 0, 0], [0.16, -7, 3], [0.22, -7, 3], [0.38, 40, -10], [0.46, 36, -8], [0.62, 36, -8], [0.82, -3, 2], [0.9, 0, 0], [1, 0, 0]];
  var SPIN = [[0, 1, 1, 1, 0], [0.07, 1, 0.9, 1.06, 6], [0.14, 1, 1.05, 0.96, 0], [0.5, 1, 1, 1, 0], [0.84, 1, 1, 1, 0], [0.9, 1, 0.9, 1.08, 4], [0.96, 1, 1.03, 0.98, 0], [1, 1, 1, 1, 0]];
  var WINK = [[0, 0, 0, 0], [0.1, 0, 0, 1], [0.2, 0.6, 0.5, 0], [0.3, 1, 1, 0], [0.5, 1, 0.7, 0], [0.62, 0.2, 0, 0], [0.7, 0, 0, 0], [1, 0, 0, 0]];
  var SURP = [[0, 0, 1, 1, 0, 0, 0], [0.07, 0, 0.9, 1.07, 0, 0, 0], [0.14, 0.55, 1.08, 0.94, 40, 0, -2], [0.22, 0.6, 1.02, 0.98, 70, -6, -4], [0.32, 0, 0.88, 1.1, 70, -6, -4], [0.38, 0, 1.02, 0.99, 70, -6, -4], [0.45, 0, 1, 1, 70, -6, -4], [0.82, 0, 1, 1, 70, -6, -4], [0.93, 0, 1, 1, 10, 0, 0], [1, 0, 1, 1, 0, 0, 0]];
  SK.MOVES = MOVES;
  SK.moveInfo = function (id) { for (var i = 0; i < MOVES.length; i++) if (MOVES[i].id === id) return MOVES[i]; return MOVES[0]; };
  /* every emote a move may bring, so they can be loaded once */
  SK.moveEmotes = function () { var o = []; MOVES.forEach(function (m) { if (m.emote && o.indexOf(m.emote) < 0) o.push(m.emote); }); return o; };

  /* The scene at time t for a move. userEmote (an id) wins over the move's own. Time steps on twos.
     opt.popT = seconds since the start of a video: in its first loop the emote pops in once. */
  SK.frameAt = function (moveId, t, userEmote, eyeChoice, opt) {
    var mv = SK.moveInfo(moveId), n = SK.moveFrames(moveId), f = Math.floor(t * FPS + 1e-6), fi = ((f % n) + n) % n, u = fi / n;
    var s = base();
    mv.f(u, s, fi);
    addBreath(s, breathOf(u, Math.max(1, Math.round(mv.dur / 2))));
    var e;
    if (eyeChoice && eyeChoice !== 'auto' && EYE_PRESETS[eyeChoice]) {
      e = eyePreset(eyeChoice);
      if (e.spin !== null) e.spin = u * 2;
    } else { e = eyeNew(); if (mv.eyes) mv.eyes(u, fi, n, e, s); }
    s.eyes = finishEyes(e, s, mv.noBlink ? undefined : blinkFactor(fi, n, mv.blink === undefined ? 0.6 : mv.blink));
    var eid = userEmote || mv.emote;
    if (eid) {
      s.emote = emoteFor(eid, u, mv.dur, opt && opt.popT !== undefined ? opt.popT : undefined);
      if (userEmote) { var ei = DP.emoteInfo(userEmote); if (ei && ei.move && ei.move !== 'none') s.move = ei.move; }
    }
    return s;
  };
  SK.moveFrames = function (moveId) { return Math.round(SK.moveInfo(moveId).dur * FPS); };

  /* a still: poses chosen by hand. anim = a picture number to breathe at (the preview only); leave it out for the saved file, which stays still. */
  SK.STILL_FRAMES = 24;
  SK.stillScene = function (pose, userEmote, eyeChoice, anim) {
    var s = base(), k;
    for (k in pose) s.pose[k] = pose[k];
    var ec = (!eyeChoice || eyeChoice === 'auto') ? (SK.EMOTE_EYES[userEmote] || 'open') : eyeChoice;
    s.eyes = finishEyes(eyePreset(ec), s);
    var u = anim === undefined || anim === null ? 0 : (anim % SK.STILL_FRAMES) / SK.STILL_FRAMES;
    if (anim !== undefined && anim !== null) addBreath(s, breathOf(u, 1));
    if (userEmote) {
      s.emote = { id: userEmote, k: 1, s: 1, y: 0 };
      if (anim !== undefined && anim !== null) { s.emote.s = 1 + 0.05 * Math.sin(u * 2 * PI * 2); s.emote.y = 1.6 * Math.sin(u * 2 * PI * 2 + 1.3); }
      var ei = DP.emoteInfo(userEmote); if (ei && ei.move && ei.move !== 'none') s.move = ei.move;
    }
    return s;
  };
  /* every picture of the breathing loop, for the fit */
  SK.stillLoop = function (pose, userEmote) { var o = [], i; for (i = 0; i < SK.STILL_FRAMES; i += 6) o.push(SK.stillScene(pose, userEmote, 'open', i)); o.push(SK.stillScene(pose, userEmote, 'open')); return o; };
  SK.moveLoop = function (moveId, userEmote) { var n = SK.moveFrames(moveId), o = [], i; for (i = 0; i < n; i++) o.push(SK.frameAt(moveId, i / FPS + 0.001, userEmote, 'open')); return o; };

  /* ---------- the phrase ----------
     ex = {picked: [word, ...], custom: [word, ...]} comes from the page: the words added from the picker and the typed word tiles.
     A word = {key, label, type, sym, board, img, custom}. */
  var FILLERS = ['you', 'stop', 'help', 'go', 'eat', 'drink', 'good', 'finished', 'yes', 'no', 'all', 'like', 'get', 'look', 'what', 'where', 'it', 'that', 'some', 'do'];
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
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ').trim(); }
  /* every word the picker offers: the 45 board words, then the app symbols that are not already a board word. custom = the typed word tiles. */
  SK.wordCatalog = function () {
    var B = window.VOICE_BOARD || [], out = [], seenSym = {};
    B.forEach(function (r, bi) { var sym = symbolFor(r[0], r[4]); if (sym) seenSym[sym] = 1; out.push({ key: 'b:' + bi, label: r[0], type: r[2], sym: sym, board: bi }); });
    Object.keys(A.symbols).sort().forEach(function (n) { if (!seenSym[n]) out.push({ key: 's:' + n, label: n.replace(/-/g, ' '), type: 'category', sym: n, board: -1 }); });
    return out;
  };
  SK.wordByKey = function (key, custom) {
    var k = String(key), i;
    if (k.indexOf('b:') === 0) { var r = (window.VOICE_BOARD || [])[parseInt(k.slice(2), 10)]; return r ? { key: k, label: r[0], type: r[2], sym: symbolFor(r[0], r[4]), board: parseInt(k.slice(2), 10) } : null; }
    if (k.indexOf('s:') === 0) { var n = k.slice(2); return A.symbols[n] ? { key: k, label: n.replace(/-/g, ' '), type: 'category', sym: n, board: -1 } : null; }
    if (k.indexOf('c:') === 0) { for (i = 0; i < (custom || []).length; i++) if ('c:' + custom[i].id === k) return { key: k, label: custom[i].label, type: custom[i].type || 'category', sym: null, board: -1, img: custom[i].img || '', custom: custom[i].id }; }
    return null;
  };
  function customWord(c) { return { key: 'c:' + c.id, label: c.label, type: c.type || 'category', sym: null, board: -1, img: c.img || '', custom: c.id }; }
  /* returns [{raw, board: row or -1, sym, type, label, custom, img, matched}]. Words that make up a name of two or three words (living room) stay together. */
  SK.parsePhrase = function (text, ex) {
    var bm = boardMap(), B = window.VOICE_BOARD || [], cust = (ex && ex.custom) || [], words = norm(text).split(' ').filter(Boolean).slice(0, 24), out = [], i = 0, n, k;
    function custAt(str) { for (var q = 0; q < cust.length; q++) if (norm(cust[q].label) === str) return cust[q]; return null; }
    while (i < words.length && out.length < 14) {
      var hit = null;
      for (n = Math.min(3, words.length - i); n >= 1 && !hit; n--) {
        var seg = words.slice(i, i + n).join(' '), c = custAt(seg), hy = seg.replace(/ /g, '-');
        if (c) hit = { n: n, w: { raw: seg, board: -1, label: c.label, type: c.type || 'category', sym: null, img: c.img || '', custom: c.id, matched: true } };
        else if (n === 1 && (seg in bm)) { var bi = bm[seg], r = B[bi]; hit = { n: 1, w: { raw: seg, board: bi, label: r[0], type: r[2], sym: symbolFor(r[0], r[4]), matched: true } }; }
        else if (A.symbols[hy]) hit = { n: n, w: { raw: seg, board: -1, label: seg, type: 'category', sym: hy, matched: true, symbolOnly: true } };
      }
      if (!hit) hit = { n: 1, w: { raw: words[i], board: -1, label: words[i], type: 'category', sym: null, matched: false } };
      out.push(hit.w); i += hit.n;
    }
    return out;
  };
  function tileOfWord(w) {
    if (w.custom) return { key: 'c:' + w.custom, label: w.label, type: w.type, sym: null, board: -1, img: w.img, custom: w.custom };
    if (w.board >= 0) return { key: 'b:' + w.board, label: w.label, type: w.type, sym: w.sym, board: w.board };
    if (w.sym) return { key: 's:' + w.sym, label: w.label, type: 'category', sym: w.sym, board: -1 };
    return { key: 'u:' + w.raw, label: w.raw, type: 'category', sym: null, board: -1 };
  }
  var CAPS = { small: 12, medium: 24 };
  /* Tiles for the board and the order the words are tapped. size: small (12), medium (24), full (the 45 words) or mine (only the picked and typed words).
     The words of the phrase are always on the board, and so are the words picked in the picker. A board that is too small for them grows to the next size. */
  SK.buildPhrase = function (text, size, ex) {
    var B = window.VOICE_BOARD || [], words = SK.parsePhrase(text, ex), tiles = [], by = {}, i, pk = (ex && ex.picked) || [], cu = (ex && ex.custom) || [];
    function add(t) { if (!t || by[t.key]) return false; by[t.key] = true; tiles.push(t); return true; }
    var must = [];
    words.forEach(function (w) { must.push(tileOfWord(w)); });
    pk.forEach(function (w) { must.push({ key: w.key, label: w.label, type: w.type, sym: w.sym, board: w.board === undefined ? -1 : w.board, img: w.img, custom: w.custom }); });
    var uniq = {}, nMust = 0; must.forEach(function (t) { if (!uniq[t.key]) { uniq[t.key] = 1; nMust++; } });
    var sz = size === 'full' || size === 'mine' || size === 'medium' ? size : 'small';
    if (sz === 'small' && nMust > 12) sz = 'medium';
    if (sz === 'medium' && nMust > 24) sz = 'full';
    if (sz === 'mine') {
      cu.forEach(function (c) { add(customWord(c)); });
    } else if (sz === 'full') {
      B.forEach(function (r, bi) { add({ key: 'b:' + bi, label: r[0], type: r[2], sym: symbolFor(r[0], r[4]), board: bi }); });
      cu.forEach(function (c) { add(customWord(c)); });
    }
    must.forEach(function (t) { add(t); });
    if (sz === 'small' || sz === 'medium') {
      var cap = CAPS[sz], j;
      for (j = 0; j < FILLERS.length && tiles.length < cap; j++) { var fi = boardMap()[FILLERS[j]]; if (fi !== undefined) add({ key: 'b:' + fi, label: B[fi][0], type: B[fi][2], sym: symbolFor(B[fi][0], B[fi][4]), board: fi }); }
      for (j = 0; j < B.length && tiles.length < cap; j++) add({ key: 'b:' + j, label: B[j][0], type: B[j][2], sym: symbolFor(B[j][0], B[j][4]), board: j });
    }
    // board order: the board words in their places, then everything else in the order it came
    var order = {}; tiles.forEach(function (t, k) { order[t.key] = k; });
    tiles.sort(function (a, b) { var ab = a.board >= 0, bb = b.board >= 0; if (ab && bb) return a.board - b.board; if (ab) return -1; if (bb) return 1; return order[a.key] - order[b.key]; });
    var seq = words.map(function (w) { var k = tileOfWord(w).key; for (var q = 0; q < tiles.length; q++) if (tiles[q].key === k) return q; return 0; });
    return { words: words, tiles: tiles, seq: seq, size: sz, full: sz === 'full', unmatched: words.filter(function (w) { return !w.matched; }).map(function (w) { return w.raw; }), text: String(text || '').trim() };
  };
  var imgCache = {};
  function imageOf(url) {
    if (!imgCache[url]) imgCache[url] = new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = url; });
    return imgCache[url];
  }
  SK.loadPhraseArt = function (model) {
    return Promise.all(model.tiles.map(function (t) {
      if (t.img) return imageOf(t.img).then(function (im) { t.im = im; });
      return t.sym ? SK.symbolImage(t.sym).catch(function () {}) : null;
    }));
  };
  SK.imageOf = imageOf;


  /* ---------- the phrase timeline ----------
     Intro (the character stands by the board), then one beat of 11 pictures for each word: step to the tile, crouch, hop, and the tip of the
     paper pointer lands on the tile at the instant it presses in; then the end: the sentence bar flashes, paper sound lines come out of the
     speaker button, the character gives a proud bounce, and the speech bubble pops out. */
  var D2R = PI / 180;
  var INTRO = 0.5, PER = 11 / 12, END = 10 / 12, HOLD = 1.5;
  SK.phraseDuration = function (model) { return INTRO + PER * model.seq.length + END + HOLD; };

  /* Geometry for a frame of W x H. A tall frame puts the tablet at the top, as big as the tiles need, and the character stands in the strip
     below it, so no tile is covered. A square or wide frame puts the tablet on the left and the character in the column beside it.
     The character points with a long paper pointer that reaches every tile from where it stands. */
  SK.phraseLayout = function (W, H, model) {
    var portrait = H > W * 1.2, n = model.tiles.length, m = W * 0.03, b = W * 0.022, pad = b * 0.6, g = W * 0.012;
    var barH = W * (portrait ? 0.17 : 0.15), tabW = portrait ? W - 2 * m : W * 0.68 - m;
    var gw = tabW - 2 * b - 2 * pad, top = b + pad + barH + pad * 1.2, tailH = pad + b * 1.6;
    var maxH = portrait ? H * 0.64 : H - 2 * m, cols = 3, tw, th, rows;
    for (; cols <= 14; cols++) {
      tw = (gw - (cols - 1) * g) / cols; rows = Math.ceil(n / cols); th = tw * 1.1;
      if (top + rows * th + (rows - 1) * g + tailH <= maxH) break;
    }
    tw = (gw - (cols - 1) * g) / cols; rows = Math.ceil(n / cols);
    th = Math.min(tw * (portrait ? 1.3 : 1.25), (maxH - top - tailH - (rows - 1) * g) / rows);
    var tabH = top + rows * th + (rows - 1) * g + tailH;
    var T = { x: m, y: m, w: tabW, h: tabH, r: W * 0.04 };
    var S = { x: T.x + b, y: T.y + b, w: T.w - 2 * b, h: T.h - b * 2.6, r: W * 0.025 };
    var B = { x: S.x + pad, y: S.y + pad, w: S.w - 2 * pad, h: barH, r: W * 0.025 };
    var spW = barH * 0.74, gut = barH * 0.4;
    var speaker = { x: B.x + B.w - pad * 0.8 - gut - spW, y: B.y + (B.h - spW) / 2, w: spW, h: spW };
    var usedW = cols * tw + (cols - 1) * g, ox = S.x + pad + (gw - usedW) / 2, oy = B.y + B.h + pad * 1.2;
    var tiles = [], i, u, baseY, homeX, track = portrait;
    for (i = 0; i < n; i++) tiles.push({ x: ox + (i % cols) * (tw + g), y: oy + Math.floor(i / cols) * (th + g), w: tw, h: th });
    if (portrait) {
      var zoneH = H - (T.y + T.h) - m * 0.6;
      u = Math.max(0.6, Math.min(zoneH / 112, W * 0.0062));
      baseY = H - m * 0.5 - u * 1.5; homeX = W * 0.5;
    } else {
      var zoneW = W - (T.x + T.w) - m * 0.4;
      u = Math.max(0.6, Math.min((zoneW + W * 0.02) / 92, H * 0.0052));
      baseY = H - m * 0.5 - u * 1.5; homeX = T.x + T.w + zoneW / 2 + W * 0.005;
    }
    var L = { sc: W / 480, u: u, wt: SK.inkScale(u), m: m, tablet: T, screen: S, bar: B, speaker: speaker, tiles: tiles, baseY: baseY, portrait: portrait, W: W, H: H, minX: 34 * u, maxX: W - 34 * u, homeX: homeX, track: track, st: {} };
    L.chipSlot = function (i, count) {
      var ch = B.h * 0.84, gap = ch * 0.1, avail = speaker.x - pad * 0.8 - (B.x + pad);
      var w = Math.min(ch * 0.95, (avail - gap * (count - 1)) / Math.max(1, count)), h = Math.min(ch, w * 1.1);
      return { x: B.x + pad + i * (w + gap), y: B.y + (B.h - h) / 2, w: w, h: h };
    };
    return L;
  };

  /* the pose the character takes while pointing */
  function contactPose(def, side) {
    var p = { head: -5, wingA: 0, wingB: 0, lean: 3, bend: 0, hop: 0, look: side };
    if (def.wings === 2) { if (side < 0) { p.wingA = 75; p.wingB = 18; } else { p.wingB = 75; p.wingA = 18; } } else if (def.wings === 1 && side > 0) p.wingA = 75;
    return p;
  }
  /* where the character stands for each tap and which hand it points with. In a tall frame it slides along the strip under the tile; in a wide one it stays put. */
  function stances(model, L, look) {
    var key = look ? look.kind : '-';
    if (L.st[key] && L.st[key].model === model) return L.st[key].list;
    var list = model.seq.map(function (idx) {
      var tl = L.tiles[idx], Tx = tl.x + tl.w / 2, Ty = tl.y + tl.h * 0.78, cx = L.track ? clamp(Tx, L.minX, L.maxX) : L.homeX;
      var side = Tx < cx - 1 ? -1 : (Tx > cx + 1 ? 1 : (Tx < L.W * 0.5 ? -1 : 1));
      return { cx: cx, hop: 0.3, tx: Tx, ty: Ty, side: side };
    });
    L.st[key] = { model: model, list: list };
    return list;
  }
  SK.contactPose = contactPose;

  var B_STEP = [0.12, 0.18, 0], B_JUMP = [0, 0, 0, 0, 0.5, 0.92, 1, 0.85, 0.3, 0, 0];
  var B_SY = [1, 1, 0.97, 0.9, 1.07, 1.03, 1, 1, 1.02, 0.88, 1.02], B_SX = [1, 1, 1.02, 1.07, 0.95, 0.98, 1, 1, 0.98, 1.09, 0.99];
  var B_BEND = [0, 0, 0, 7, 0, 0, 0, 0, 0, 3, 0], B_K = [0, 0, 0, 0.25, 0.6, 0.9, 1, 1, 0.7, 0.3, 0], B_WING = [0, 0, 0, 0.3, 0.6, 0.85, 1, 1, 0.85, 0.4, 0.1];
  var E_CX = [0.35, 0.8, 1], E_HOP = [0.12, 0.15, 0], E_SY = [1, 1, 0.97, 0.9, 1.07, 1.04, 1, 0.97, 0.88, 1.03, 1], E_SX = [1, 1, 1.02, 1.07, 0.95, 0.97, 1, 1.03, 1.09, 0.98, 1];
  var E_HOPJ = [0, 0, 0, 0, 0.3, 0.55, 0.3, 0, 0, 0, 0], E_BEND = [0, 0, 0, 7, 0, 0, 0, 3, 3, 0, 0], E_WING = [0, 0, 0, 0, 45, 70, 60, 30, 10, 0, 0];
  var E_FLASH = [0, 0, 1, 0, 1, 0], E_SPEAK = [0, 0, 1, 1, 0.5, 0], E_SOUND = [0, 0, 1, 2, 3, 2.3, 1.2, 0.4];

  /* the state of the whole picture at time t. o: {bubble: bool, look: the look, pointer used when it has one} */
  SK.phraseState = function (model, L, t, o) {
    var n = model.seq.length, total = Math.round(SK.phraseDuration(model) * FPS);
    var f = Math.floor(t * FPS + 1e-6) % total, look = o && o.look, st = stances(model, L, look), def = look && look.def;
    var homeX = L.homeX;
    var press = [], chips = [], ring = null, i;
    var pose = { head: 0, wingA: 0, wingB: 0, lean: 0, bend: 0, hop: 0, look: 0 }, sc = base(), ey = eyeNew();
    var cx = homeX, sx = 1, sy = 1, k = 0, aimTo = null, flash = 0, speakPress = 0, sound = 0, bubbleK = 0, idle = true, happy = false;
    var fb = f - Math.round(INTRO * FPS), BEAT = 11;
    function wings(wf, side) {
      var ang = 75 * wf;
      if (def && def.wings === 1) { if (side > 0) pose.wingA = ang; } else if (def && def.wings === 0) { /* no wings */ } else if (side < 0) { pose.wingA = ang; pose.wingB = 0.24 * ang; } else { pose.wingB = ang; pose.wingA = 0.24 * ang; }
    }
    var cur = fb < 0 ? -1 : Math.floor(fb / BEAT);
    if (cur >= 0 && cur < n) {
      idle = false;
      var fr = fb - cur * BEAT, S = st[cur], prevX = cur ? st[cur - 1].cx : homeX, x1 = S.cx, trav = Math.abs(x1 - prevX) > 2;
      cx = fr === 0 ? prevX + (x1 - prevX) * 0.3 : fr === 1 ? prevX + (x1 - prevX) * 0.7 : x1;
      pose.hop = (fr < 3 ? (trav ? B_STEP[fr] : 0) : B_JUMP[fr] * S.hop);
      sy = B_SY[fr]; sx = B_SX[fr]; pose.bend = B_BEND[fr]; k = B_K[fr];
      if (!trav && fr < 3) { sy = 1; sx = 1; }
      var wf = B_WING[fr];
      wings(wf, S.side); pose.lean = 3 * wf * S.side; pose.head = -5 * wf;
      pose.look = S.side;
      ey.pupilDX = pose.look * 0.9; ey.pupilDY = -0.7;
      aimTo = { x: S.tx, y: S.ty, side: S.side, long: true };
      // the tile presses in at the moment of contact
      var pr = fr === 6 || fr === 7 ? 1 : (fr === 8 ? 0.5 : 0);
      press[model.seq[cur]] = pr;
      if (fr >= 6 && fr <= 8) ring = { tile: model.seq[cur], k: (fr - 6) / 3 };
    } else if (cur >= n) {
      var q = fb - n * BEAT, lastX = n ? st[n - 1].cx : homeX;
      idle = q >= 10;
      cx = q < 3 ? lastX + (homeX - lastX) * E_CX[q] : homeX;
      pose.hop = q < 3 ? E_HOP[Math.min(q, 2)] * (Math.abs(homeX - lastX) > 2 ? 1 : 0) + 0 : (q < 11 ? E_HOPJ[q] * 0.8 : 0);
      sy = q < 11 ? E_SY[q] : 1; sx = q < 11 ? E_SX[q] : 1; pose.bend = q < 11 ? E_BEND[q] : 0;
      var ew = q < 11 ? E_WING[q] : 0;
      if (def && def.wings === 1) pose.wingA = ew; else if (!def || def.wings !== 0) { pose.wingB = ew; pose.wingA = ew; }
      pose.head = -3 * (ew / 70);
      pose.look = q < 3 ? (homeX > lastX ? 1 : -1) * (Math.abs(homeX - lastX) > 2 ? 1 : 0) : 0;
      flash = q < 6 ? E_FLASH[q] : 1; speakPress = q < 6 ? E_SPEAK[q] : 0; sound = q < 8 ? E_SOUND[q] : 0;
      happy = q >= 2;
      bubbleK = q < 8 ? 0 : (q === 8 ? 0.72 : (q === 9 ? 1.1 : 1));
      aimTo = { x: homeX, y: L.baseY - 60 * L.u, long: true };
    }
    // the words already tapped: a chip in the sentence bar, flying in right after the tile presses
    var done = cur < 0 ? 0 : Math.min(cur + (cur < n && fb - cur * BEAT >= 7 ? 1 : 0), n);
    for (i = 0; i < done; i++) {
      var fly = (i === cur) ? Math.min(1, (fb - i * BEAT - 6) / 4) : 1;
      chips.push({ tile: model.seq[i], slot: i, fly: fly });
    }
    if (idle) { var b = breathOf(f % 24 / 24, 1); sc.dy += 0.9 * b; sy *= 1 + 0.011 * b; }
    sc.pose = pose; sc.sx = sx; sc.sy = sy;
    if (happy) { ey.shape = 'happy'; ey.pupilDY = 0; ey.pupilDX = 0; }
    sc.eyes = finishEyes(ey, sc, (f % 32 >= 10 && f % 32 <= 12) ? [0.45, 0, 0.45][f % 32 - 10] : 1);
    sc.aim = aimTo ? { x: aimTo.x, y: aimTo.y, k: k, side: aimTo.side || 1, long: !!aimTo.long } : null;
    return { L: L, tiles: model.tiles, press: press, chips: chips, ring: ring, nWords: n, charX: cx, scene: sc, flash: flash, speakPress: speakPress, sound: sound, bubbleK: bubbleK, bubble: (o && o.bubble && bubbleK > 0) ? model.text : null };
  };
  /* helpers the check-in module reuses */
  SK.A = { smooth: smooth, outBack: outBack, lerp: lerp, clamp: clamp, rows: rows, hopAt: hopAt, applyHop: applyHop, eyeNew: eyeNew, eyePreset: eyePreset, finishEyes: finishEyes, breathOf: breathOf, base: base,
    B_STEP: B_STEP, B_JUMP: B_JUMP, B_SY: B_SY, B_SX: B_SX, B_BEND: B_BEND, B_K: B_K, B_WING: B_WING, FPS: FPS };
})();
