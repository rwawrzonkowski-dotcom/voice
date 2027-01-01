/* DIBS Daily Dance: one frame of the video. The word card is drawn on the wall, so wings and heads pass in front of it; then the dancers,
   then the confetti at the end. Everything is a pure function of the state and the frame number (30 a second), so the preview and the saved video match.
   st = { word: { label, sym, img, type }, slots (8 move ids), sig, bpm, leader: { kind, color }, bk: { on, n, echo, kinds }, wall }.
   DD.prepare(st) loads what st needs; DD.drawFrame(ctx, W, H, st, i) draws frame i. The layout is set out on 1080 x 1920 and scaled to W.
   All words stay inside x 90 to 930 and y 220 to 1480, clear of TikTok's own buttons. Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP, DP = window.DP, DD = window.DD, DN = PP.dance;
  var INK = '#2a2350', PAPER = '#fffdf8', PI = Math.PI;
  var CARD = { x: 160, y: 230, w: 760, h: 600 }, CX = CARD.x + CARD.w / 2, CY = CARD.y + CARD.h / 2, WORD_W = 660;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function outBack(x) { x = clamp(x, 0, 1) - 1; return 1 + x * x * (2.7 * x + 1.7); }
  function rnd(i) { var v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

  /* ---------- the picture on the card ---------- */
  var pics = {};
  function picKey(w) { return w.img ? 'i:' + w.img.length + ':' + w.img.slice(-40) : (w.sym && window.DIBS_ASSETS.symbols[w.sym] ? 's:' + w.sym : ''); }
  DD.picture = function (w) {
    var k = picKey(w), e;
    if (!k) return Promise.resolve(null);
    if (!(e = pics[k])) {
      e = pics[k] = { im: null };
      e.p = (w.img ? DP.loadImage(w.img) : DP.svgToImage(window.DIBS_ASSETS.symbols[w.sym], 540, 540)).then(function (im) { e.im = im; return im; }, function () { return null; });
    }
    return e.p;
  };
  function picOf(w) { var e = pics[picKey(w)]; return e ? e.im : null; }
  function fonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([document.fonts.load('700 100px Lexend'), document.fonts.load('400 100px Lexend')]).catch(function () {});
  }
  DD.kinds = function (st) {
    var l = [{ kind: st.leader.kind, color: st.leader.color }], j;
    if (st.bk.on) for (j = 0; j < st.bk.n; j++) l.push({ kind: st.bk.kinds[j].kind, color: st.bk.kinds[j].color });
    return l;
  };
  DD.prepare = function (st) { return Promise.all([PP.loadLooks(DD.kinds(st)), DD.picture(st.word), fonts()]); };

  /* ---------- flat paper shapes ---------- */
  function cut(c, path, fill, lw, drop) {
    if (drop) { c.save(); c.translate(drop, drop); path(); c.fillStyle = 'rgba(42,35,80,0.30)'; c.fill(); c.restore(); }
    path(); c.fillStyle = fill; c.fill();
    if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  }
  function box(c, x, y, w, h, r) { return function () { SK.roundRect(c, x, y, w, h, r); }; }
  function star(c, x, y, rx, ry, n, inner, turn) {
    return function () {
      var i, a, k;
      c.beginPath();
      for (i = 0; i < n * 2; i++) { a = turn + i * PI / n; k = i % 2 ? inner : 1; if (i) c.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); else c.moveTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); }
      c.closePath();
    };
  }
  function font(c, px) { c.font = '700 ' + px + 'px Lexend, system-ui, sans-serif'; }

  /* ---------- the word, as big as it fits: one line, or two when one would be small ---------- */
  function fitWord(c, text, maxH) {
    font(c, 100);
    var one = Math.min(Math.min(180, maxH), WORD_W / c.measureText(text).width * 100);
    if (one >= 96 || text.length < 9) return { lines: [text], size: one };
    var mid = text.length / 2, cutAt = -1, i, a, b, two;
    for (i = 1; i < text.length - 1; i++) if (text[i] === ' ' && (cutAt < 0 || Math.abs(i - mid) < Math.abs(cutAt - mid))) cutAt = i;
    if (cutAt < 0) { a = text.slice(0, Math.ceil(mid)) + '-'; b = text.slice(Math.ceil(mid)); } else { a = text.slice(0, cutAt); b = text.slice(cutAt + 1); }
    two = Math.min(104, maxH / 2.1, WORD_W / Math.max(c.measureText(a).width, c.measureText(b).width) * 100);
    return two > one ? { lines: [a, b], size: two } : { lines: [text], size: one };
  }

  /* ---------- the card and what moves it ---------- */
  function eventAt(events, tb) {
    var ev = null, i, e;
    for (i = 0; i < events.length; i++) { e = events[i]; if (e.b <= tb + 1e-9 && tb < e.b + e.n - 1e-9) ev = e; }
    return ev;
  }
  /* how big the card is, how far it leans, how far down it still has to drop, and how open the burst behind it is */
  function motion(tb, st, events) {
    var f = tb - Math.floor(tb), kick = Math.pow(Math.max(0, 1 - f * 2), 2), m = { s: 1 + 0.016 * kick, rot: 0, dy: -44 * (1 - outBack(tb / 0.8)), burst: 0, turn: 0 };
    var ev = eventAt(events, tb);
    if (ev && ev.m === st.sig) {
      var s = tb - ev.b, still = st.sig === 'freeze';      // a freeze pops once and then holds, like the dancers
      var pop = still ? Math.pow(Math.max(0, 1 - s * 1.6), 2) : Math.pow(Math.max(0, 1 - f * 1.6), 2), out = ev.hold ? 1 : sm((ev.n - s) / 0.25);
      m.s = 1 + 0.05 * pop + (still ? 0 : 0.016 * kick);
      m.rot = (still ? 2 : 2.4 * (Math.floor(s) % 2 ? -1 : 1)) * out * sm(s / 0.15);
      m.burst = outBack(s / 0.35) * out * (1 + 0.05 * pop);
      m.turn = still ? 0 : Math.floor(s) * 0.13;
    }
    return m;
  }
  function drawCard(c, W, st, tb, events) {
    var k = W / 1080, w = st.word, m = motion(tb, st, events), color = SK.TYPE_COLORS[w.type] || SK.TYPE_COLORS.category;
    var text = String(w.label || '').toUpperCase(), im = picOf(w), fit, i, y;
    c.save(); c.setTransform(k, 0, 0, k, 0, 0);
    c.translate(CX, CY + m.dy);
    if (m.burst > 0.01) {
      var other = w.type === 'people' || w.type === 'category' || !w.type ? SK.TYPE_COLORS.describing : SK.TYPE_COLORS.people;
      cut(c, star(c, 0, 0, 500 * m.burst, 420 * m.burst, 16, 0.82, m.turn - PI / 2), other, 8, 14);
    }
    c.rotate(m.rot * PI / 180); c.scale(m.s, m.s); c.translate(-CX, -CY);
    cut(c, box(c, CARD.x, CARD.y, CARD.w, CARD.h, 36), color, 10, 18);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK;
    font(c, 46); c.fillText('WORD OF THE DAY', CX, CARD.y + 62);
    if (im) {
      cut(c, box(c, CX - 145, CARD.y + 106, 290, 290, 24), PAPER, 7, 9);
      var iw = im.naturalWidth || im.width || 1, ih = im.naturalHeight || im.height || 1, z = Math.min(256 / iw, 256 / ih);
      c.drawImage(im, CX - iw * z / 2, CARD.y + 251 - ih * z / 2, iw * z, ih * z);
      fit = fitWord(c, text, 180); y = CARD.y + 498;
    } else { fit = fitWord(c, text, 260); y = CARD.y + 345; }
    font(c, fit.size); c.fillStyle = INK;
    for (i = 0; i < fit.lines.length; i++) c.fillText(fit.lines[i], CX, y + (i - (fit.lines.length - 1) / 2) * fit.size * 1.04 + fit.size * 0.04);
    c.restore();
    if (tb >= 24) {      // the strip under the word
      var p = outBack((tb - 24) / 0.4);
      c.save(); c.setTransform(k, 0, 0, k, 0, 0); c.translate(CX, 898); c.rotate(-2 * PI / 180); c.scale(p, p);
      cut(c, box(c, -310, -54, 620, 108, 16), PAPER, 8, 12);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; font(c, 62); c.fillText('Now you try it!', 0, 3);
      c.restore();
    }
  }

  /* paper confetti from beat 30: it falls and comes to rest at the top, the sides and the floor, clear of the card and the dancers' faces */
  var CONF = ['#fff3a8', '#c9edc2', '#c6e0f7', '#e0d0f3', '#f9cddd', '#fddcb2'];
  function drawConfetti(c, W, tb) {
    if (tb < 30) return;
    var k = W / 1080, i, p, x, y, xe, ye, zone;
    c.save(); c.setTransform(k, 0, 0, k, 0, 0);
    for (i = 0; i < 72; i++) {
      p = clamp((tb - 30 - rnd(i * 5 + 1) * 0.4) / 1.3, 0, 1); if (p <= 0) continue;
      zone = i % 4;
      if (zone === 0) { xe = 40 + rnd(i * 5 + 2) * 1000; ye = 40 + rnd(i * 5 + 3) * 150; }
      else if (zone === 1) { xe = 40 + rnd(i * 5 + 2) * 1000; ye = 1650 + rnd(i * 5 + 3) * 230; }
      else { xe = (zone === 2 ? 22 : 972) + rnd(i * 5 + 2) * 86; ye = 220 + rnd(i * 5 + 3) * 1380; }
      x = xe + Math.sin(p * 9 + i) * 26 * (1 - p); y = -60 + (ye + 60) * (1 - Math.pow(1 - p, 2));
      c.save(); c.translate(x, y); c.rotate(rnd(i * 5 + 4) * 6.28 + p * (4 + i % 5));
      if (i % 3 === 0) cut(c, function () { c.beginPath(); c.moveTo(0, -20); c.lineTo(19, 14); c.lineTo(-19, 14); c.closePath(); }, CONF[i % CONF.length], 4, 0);
      else cut(c, box(c, -13, -21, 26, 42, 4), CONF[i % CONF.length], 4, 0);
      c.restore();
    }
    c.restore();
  }

  /* ---------- the dancers ---------- */
  /* wide eyes in a freeze, happy eyes with the arms up at the very end */
  function face(ev) {
    var id = ev && ev.m === 'freeze' ? 'wide' : (ev && ev.hold && ev.m === 'arms' ? 'happy' : '');
    if (!id) return null;
    return function (sc) { var e = SK.eyePreset(id); e.pupilDX = 0; sc.eyes = e; };
  }
  function blink(t, k) { var b = (t * 0.43 + k) % 1.35; return b < 0.09 ? Math.sin(b / 0.09 * PI) : 0; }
  function dancers(st, t, D) {
    var P = 60 / D.bpm, ps = PP.newState(), ev = eventAt(D.events, t / P), out, j, bp, b, tt;
    ps.z = DN.LEADER_Z; ps.face = -1;
    if (!ev || ev.m !== 'freeze') ps.lid = blink(t, 0.5);
    out = [{ kind: st.leader.kind, color: st.leader.color, ps: DN.overlay(ps, t, D), mod: face(ev) }];
    if (st.bk.on) for (j = 0; j < st.bk.n; j++) {
      bp = DN.BACKUP_POS[st.bk.n === 1 ? 1 : j];
      b = DN.backupState(t, D, bp.x, bp.z, j);
      b.x = bp.x + (b.x - bp.x) * 0.3;      // the sides of the picture are close, so the backups travel less
      tt = D.echo ? t - P : t;
      out.push({ kind: st.bk.kinds[j].kind, color: st.bk.kinds[j].color, ps: b, mod: face(eventAt(D.events, tt / P)) });
    }
    return out;
  }

  var sets = {};
  function setFor(wall) { return sets[wall] || (sets[wall] = { wall: wall, floor: 'none', floorY: 0.74, props: [], pics: {} }); }

  DD.drawFrame = function (ctx, W, H, st, i) {
    var t = i / PP.FPS, tb = t * st.bpm / 60, D = { bpm: st.bpm, events: DD.events(st.slots, st.sig), echo: !!st.bk.echo };
    PP.drawFrame(ctx, W, H, { t: t, slots: dancers(st, t, D) }, null, { set: setFor(st.wall), afterWall: function (c) { drawCard(c, W, st, tb, D.events); } });
    drawConfetti(ctx, W, tb);
  };
})();
