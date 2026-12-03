/* DIBS Stickers: the 2D cardboard renderer.
   Draws the photo mode characters, emotes, costumes, tiles and a tablet as flat paper cutouts on a plain canvas.
   A character is composed first (every part, the eyes, the brads, what it wears and holds), then it gets ONE white die-cut and ONE
   corrugated cardboard edge, offset down and to the right like a card lit from the top left, with a hard offset paper shadow.
   No 3D, no blur, no glow. Everything here is a pure function of the scene it is given. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var DP = window.DP, A = window.DIBS_ASSETS;
  var M = 28, D2R = Math.PI / 180;
  var INK = '#2a2350', CARD = '#c99a63', CARD_DARK = '#8f6a40', CARD_BACK = '#e6dcc4', PAPER = '#fffdf8', CREAM = '#fbf6ea';
  var FONT = 'Lexend, "Atkinson Hyperlegible", system-ui, sans-serif';
  SK.INK = INK; SK.FONT = FONT; SK.CARD = CARD;
  SK.TYPE_COLORS = { people: '#fff3a8', action: '#c9edc2', describing: '#c6e0f7', place: '#c6e0f7', question: '#e0d0f3', social: '#f9cddd', category: '#fddcb2' };

  /* One ink weight scale for everything in a frame, in units of the art (the characters are drawn with a 3 unit outline,
     2 to 2.4 unit details and 1.4 unit fine lines). u = pixels per art unit in this frame. */
  SK.inkScale = function (u) { return { fine: 1.4 * u, mid: 2 * u, heavy: 3 * u, drop: 1.25 * u }; };

  /* ---------- small canvas helpers ---------- */
  var pool = {};
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function work(key, w, h) {
    var c = pool[key];
    if (!c) c = pool[key] = document.createElement('canvas');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else { var x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); }
    return c;
  }
  SK.workCanvas = work;
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  SK.roundRect = rr;
  function stripes(c, w, h, step, lw, color) {
    c.save(); c.strokeStyle = color; c.lineWidth = lw;
    for (var k = -h; k < w + h; k += step) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); }
    c.restore();
  }
  function lerp(a, b, k) { return a + (b - a) * k; }

  /* ---------- cutouts: the drawing and a flat card back ---------- */
  function makeCut(prep) {
    var cw = prep.cw, ch = prep.ch, art = prep.art, k, a, rad = 14;
    var ring = mk(cw, ch), b = ring.getContext('2d');
    for (k = 0; k < 24; k++) { a = k / 24 * 6.2832; b.drawImage(art, Math.cos(a) * rad, Math.sin(a) * rad); }
    b.globalCompositeOperation = 'source-in'; b.fillStyle = INK; b.fillRect(0, 0, cw, ch);
    var flat = mk(cw, ch), g = flat.getContext('2d');
    g.drawImage(art, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = CARD_BACK; g.fillRect(0, 0, cw, ch);
    b.globalCompositeOperation = 'source-over'; b.drawImage(flat, 0, 0);
    return { art: art, back: ring, cw: cw, ch: ch, aspect: prep.aspect };
  }
  var cutCache = {};
  SK.cut = function (svg, square) {
    var key = (square ? 's:' : 'n:') + svg;
    if (!cutCache[key]) cutCache[key] = DP.prepArt(svg, square ? { square: true } : {}).then(makeCut);
    return cutCache[key];
  };
  /* Draw a cutout whose art box (the drawing without its margin) is w x h, centered on x,y in the current units. o.rot degrees, o.back shows the card back. */
  function drawCut(ctx, cut, x, y, w, h, o) {
    o = o || {};
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot * D2R);
    ctx.scale(w / (cut.cw - 2 * M), h / (cut.ch - 2 * M));
    ctx.drawImage(o.back ? cut.back : cut.art, -cut.cw / 2, -cut.ch / 2);
    ctx.restore();
  }
  SK.drawCut = drawCut;

  /* ---------- loading what a sticker needs ---------- */
  var symImgs = {}, symLoading = {};
  SK.symbolImage = function (name) {
    if (symImgs[name]) return Promise.resolve(symImgs[name]);
    if (!A.symbols[name]) return Promise.reject(new Error('no symbol ' + name));
    if (!symLoading[name]) symLoading[name] = DP.svgToImage(A.symbols[name], 160, 160).then(function (im) { symImgs[name] = im; return im; });
    return symLoading[name];
  };
  SK.symbolReady = function (name) { return symImgs[name] || null; };

  /* sel = {kind, color, emote, hat, neck, hold: {t:'costume'|'symbol', id}, pointer}  ->  promise of a look */
  SK.loadLook = function (sel) {
    var def = DP.PUPPETS[sel.kind], ci = sel.color || 0;
    if (def.colors && ci >= def.colors.length) ci = 0;
    var svgs = def.make(ci);
    var look = { sel: sel, kind: sel.kind, def: def, parts: {}, emote: null, hat: null, neck: null, hold: null, pointer: null, lid: lidColorFor(sel, def, svgs), plans: {} };
    var jobs = def.parts.map(function (id) { return SK.cut(svgs[id], true).then(function (c) { look.parts[id] = c; }); });
    function opt(svg, square, key) { return SK.cut(svg, square).then(function (c) { look[key] = c; }, function () { look[key] = null; }); }
    if (sel.emote) { var ei = DP.emoteInfo(sel.emote); if (ei) jobs.push(opt(ei.svg, true, 'emote')); }
    if (sel.hat && A.costumes[sel.hat]) jobs.push(opt(A.costumes[sel.hat], false, 'hat'));
    if (sel.neck && A.costumes[sel.neck]) jobs.push(opt(A.costumes[sel.neck], false, 'neck'));
    if (sel.pointer && A.costumes.stick) jobs.push(opt(A.costumes.stick, false, 'pointer'));
    if (sel.hold) {
      if (sel.hold.t === 'costume' && A.costumes[sel.hold.id]) jobs.push(opt(A.costumes[sel.hold.id], false, 'hold'));
      else if (sel.hold.t === 'symbol' && A.symbols[sel.hold.id]) jobs.push(opt(A.symbols[sel.hold.id], false, 'hold'));
    }
    return Promise.all(jobs).then(function () { return look; });
  };
  /* an emote that comes and goes during a move (a move's own emote): load once, ask for it by id */
  var emoteCuts = {};
  SK.emoteCut = function (id) { return emoteCuts[id] || null; };
  SK.preloadEmotes = function (ids) {
    return Promise.all(ids.map(function (id) {
      var ei = DP.emoteInfo(id); if (!ei) return null;
      return SK.cut(ei.svg, true).then(function (c) { emoteCuts[id] = c; });
    }));
  };

  /* ---------- the pose, in 2D ---------- */
  function withMove(pose, move) {
    var e = {}, k;
    for (k in pose) e[k] = pose[k];
    e.dy = 0; e.sx = 1; e.sy = 1; e.jit = pose.jit || 0;
    if (move === 'bounce') { e.hop = Math.max(e.hop, 0.5); e.wingA = Math.max(e.wingA, 38); e.wingB = Math.max(e.wingB, 38); e.sx = 1.05; e.sy = 0.95; }
    else if (move === 'tilt') { e.head += 20; e.lean += 4; }
    else if (move === 'lean') { e.bend += 16; e.head += 6; }
    else if (move === 'shiver') { e.jit = e.jit || 1; e.head += 3; e.lean += 2; e.wingA = Math.max(e.wingA, 14); e.wingB = Math.max(e.wingB, 14); }
    else if (move === 'slump') { e.bend += 9; e.head -= 12; e.dy = -0.06; e.wingA = 0; e.wingB = 0; e.sy = 0.96; }
    return e;
  }
  SK.withMove = withMove;
  SK.normPose = function (def, p) {
    var o = { head: p.head || 0, wingA: p.wingA || 0, wingB: p.wingB || 0, lean: p.lean || 0, bend: p.bend || 0, hop: p.hop || 0, look: p.look || 0, jit: p.jit || 0 };
    if (def.wings === 1) { o.wingA = Math.max(o.wingA, o.wingB); o.wingB = 0; }
    else if (def.wings === 0) { o.wingA = 0; o.wingB = 0; }
    return o;
  };

  /* Put the drawing transform of one part on ctx. Units are the 100 x 100 art of the puppet. */
  function partXform(ctx, id, def, pose, order) {
    var pv = def.pivots[id], sg = def.wingSign, x = pv[0], y = pv[1], j = pose.jit ? (pose.jit > 0 ? 1 : -1) : 0;
    if (id === 'head') {
      var lookX = def.side ? (pose.look < 0 ? -2 : 0) : pose.look * 3;
      x += lookX + (j ? 1.2 * j : 0); y -= pose.dy * 100;
    } else if (j) x += ((order % 2) ? 1.4 : -1.4) * j;
    ctx.translate(x, y);
    if (id === 'head') { ctx.rotate(pose.head * D2R); if (def.side && pose.look > 0) ctx.scale(-1, 1); }
    else if (id === 'wingA') ctx.rotate(-(sg.A || 1) * pose.wingA * D2R);
    else if (id === 'wingB') ctx.rotate(-(sg.B || 1) * pose.wingB * D2R);
    else if (id === 'tail') ctx.rotate(-pose.hop * 10 * D2R);
    else if (id === 'legs') ctx.scale(1, 1 + pose.hop * 0.15);
    ctx.translate(-pv[0], -pv[1]);
  }
  /* the transform of the whole body: base point at lay.cx, lay.by; lay.u pixels to one art unit */
  function bodyXform(ctx, def, pose, sc, lay) {
    ctx.translate(lay.cx, lay.by);
    ctx.scale(lay.u, lay.u);
    if (sc.dx || sc.dy) ctx.translate(sc.dx || 0, -(sc.dy || 0));
    if (sc.rot) ctx.rotate(sc.rot * D2R);
    ctx.scale(sc.sx === undefined ? 1 : sc.sx, sc.sy === undefined ? 1 : sc.sy);
    ctx.translate(0, -pose.hop * 32);
    ctx.rotate(pose.lean * D2R);
    ctx.scale(pose.sx, pose.sy * Math.cos(Math.min(80, Math.abs(pose.bend)) * D2R));
    ctx.translate(-50, -def.base);
  }
  function scenePose(look, sc) {
    var pose = withMove(SK.normPose(look.def, sc.pose || {}), sc.move || 'none');
    pose.jit = sc.jit || pose.jit;
    return pose;
  }
  /* where the right hand is, in pixels from the base point, with the body at rest height (hop 0). Used to place the pointer. */
  var scratch = null;
  SK.handOffset = function (look, pose, side) {
    if (!scratch) scratch = mk(4, 4).getContext('2d');
    var def = look.def, an = def.anchors[side < 0 ? 'handL' : 'handR'], c = scratch, p = withMove(SK.normPose(def, pose), 'none');
    p.hop = 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.save();
    bodyXform(c, def, p, { sx: 1, sy: 1 }, { cx: 0, by: 0, u: 1 });
    if (an.part !== 'body') { var order = 0, i; for (i = 0; i < def.parts.length; i++) { if (def.parts[i] === an.part) break; if (def.parts[i] !== 'head') order++; } partXform(c, an.part, def, p, order); }
    var m = c.getTransform(); c.restore();
    return { x: m.a * an.x + m.c * an.y + m.e, y: m.b * an.x + m.d * an.y + m.f };
  };

  /* ---------- the eye rig (2D stickers only) ----------
     Each head's eyes are redrawn over the head art, inside the head's transform, so they follow the turn, the look and the flip.
     Coordinates are the head part's 100 x 100 art. x,y = eye center, R = ring radius (the paper eye is a disc with an ink ring),
     fill = the eye color, white = a cream eye-white under the colored iris, pr = pupil radius, pb = where the pupil rests, gl = glint [r, dx, dy],
     inner = which way the nose side is (+1 right, -1 left), rest = how much of the eye the head's own brow already covers (Wacker),
     iris = the colored disc on the eye-white, lid = the lid paper, lidLine = the lid edge line (ink on a light head, cream on a dark one). */
  var EINK = '#3d3a4f', EPUP = '#211d2b', EWHITE = '#fbf3dc';
  function pairEyes(o) { var a = {}, b = {}, k; for (k in o) { a[k] = o[k]; b[k] = o[k]; } a.x = o.x; b.x = 100 - o.x; a.inner = 1; b.inner = -1; return [a, b]; }
  var EYE_DEFS = {
    dibs: { eyes: pairEyes({ x: 39.6, y: 30.7, R: 7.28, fill: '#f2903f', ring: 2, pr: 3.64, gl: [1.2, -1, -1.2] }) },
    pigeon: null,
    wacker: { eyes: [{ x: 39, y: 26, R: 9, fill: '#f2c230', white: EWHITE, iris: { r: 6.9, fill: '#f2c230', sw: 0 }, ink: '#2a2350', ring: 2, pr: 4.2, pb: [-1.2, 1.2], gl: [1.5, -1.4, -1.4], inner: -1, rest: 0.39, restTilt: 6, lid: '#56627e', lidLine: '#2a2350', noScale: true }] },
    chance: { eyes: pairEyes({ x: 40, y: 23, R: 5.6, fill: '#f2c94c', white: EWHITE, iris: { r: 4.4, fill: '#f2c94c', sw: 0 }, ring: 2, pr: 2.5, gl: [1, -1, -1.2] }) },
    hiram: { eyes: pairEyes({ x: 38, y: 38, R: 5.4, fill: '#7a4e2a', white: EWHITE, iris: { r: 4.2, fill: '#7a4e2a', sw: 0 }, ring: 2, pr: 2.4, gl: [1, -1, -1.2] }) },
    ivy: { eyes: [{ x: 38, y: 18, R: 3.9, fill: '#ffffff', white: '#ffffff', iris: { r: 2.7, fill: '#3b3340', sw: 0 }, ring: 1.4, pr: 1.9, pb: [-0.3, 0], gl: [0.7, -0.6, -0.8], inner: -1, lid: '#5a4f48', lidLine: '#f4ead0' }] },
    monty: { eyes: [{ x: 41, y: 37, R: 4.6, fill: '#59536f', white: EWHITE, iris: { r: 3.4, fill: '#59536f', sw: 0 }, ring: 2, pr: 2, gl: [1, -1, -1.2], inner: -1 }] },
    sue: { eyes: [{ x: 40, y: 23, R: 8.6, fill: '#f2903f', white: EWHITE, iris: { r: 5.6, fill: '#f2903f', sw: 2 }, ring: 2, pr: 2.8, gl: [1, -1, -1.2], inner: -1, lid: '#efe4cc', lidLine: '#2a2350', noScale: true }] }
  };
  EYE_DEFS.pigeon = EYE_DEFS.dibs;
  SK.EYE_DEFS = EYE_DEFS;
  /* the color of the head around the eyes: the lid paper */
  function lidColorFor(sel, def, svgs) {
    var ci = sel.color || 0;
    if (def.colors && ci >= def.colors.length) ci = 0;
    if (sel.kind === 'dibs' || sel.kind === 'pigeon') return def.colors[ci].c[2];
    var m = String(svgs.head || '').match(/class="body" fill="(#[0-9a-fA-F]{6})"/g);
    if (m && m.length) return m[m.length - 1].match(/#[0-9a-fA-F]{6}/)[0];
    return '#d9a46b';
  }
  function eyeCircle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); }
  function eyeHeart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * 0.95);
    c.bezierCurveTo(x - s * 1.45, y - s * 0.05, x - s * 0.95, y - s * 1.1, x, y - s * 0.35);
    c.bezierCurveTo(x + s * 0.95, y - s * 1.1, x + s * 1.45, y - s * 0.05, x, y + s * 0.95); c.closePath();
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function mergeEye(E, side) {
    var o = {}, k, s = side && E[side];
    for (k in E) if (k !== 'L' && k !== 'R') o[k] = E[k];
    if (s) for (k in s) o[k] = s[k];
    return o;
  }
  /* one eye. E = {open, topTilt, bottomLift, pupilDX, pupilDY, pupilScale, spin, shape, brow}. flip = the head is mirrored on screen. */
  function drawEye(ctx, d, E, lid, flip) {
    var open0 = E.open === undefined ? 1 : E.open, K = (!d.noScale && open0 > 1.02 && (E.shape || 'normal') === 'normal') ? 1 + Math.min(0.3, open0 - 1) * 0.5 : 1;
    var x = d.x, y = d.y, R = d.R * K, pr0 = d.pr * K, ink = d.ink || EINK, shape = E.shape || 'normal', lidC = d.lid || lid, lineC = d.lidLine || ink;
    var open = E.open === undefined ? 1 : E.open, ca = clamp01(1 - open), D2 = Math.PI / 180;
    var happy = shape === 'happy', cross = shape === 'x', shut = happy || cross;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the eye itself: a cream eye-white, then the colored iris
    ctx.fillStyle = d.white || d.fill; eyeCircle(ctx, x, y, R); ctx.fill();
    var ir = R;
    if (d.iris) {
      ir = d.iris.r * (K > 1 ? K : 1); ctx.fillStyle = d.iris.fill; eyeCircle(ctx, x, y, ir); ctx.fill();
      if (d.iris.sw) { ctx.strokeStyle = ink; ctx.lineWidth = d.iris.sw; ctx.stroke(); }
    }
    if (!shut) {
      var ps = E.pupilScale === undefined ? 1 : E.pupilScale, pr = pr0 * ps, pb = d.pb || [0, 0];
      var mvr = Math.max(0.3, ir - pr0 * Math.min(1, ps + 0.2) - 0.7);
      var dxs = (E.pupilDX || 0) * (flip ? -1 : 1), dys = E.pupilDY || 0, px, py;
      if (E.spin !== null && E.spin !== undefined) {
        var an = E.spin * 6.2832; px = x + Math.cos(an) * mvr * 0.95; py = y + Math.sin(an) * mvr * 0.95;
      } else { px = x + pb[0] + dxs * mvr; py = y + pb[1] + dys * mvr; }
      var vx = px - x, vy = py - y, vl = Math.sqrt(vx * vx + vy * vy), lim = Math.max(0.3, ir - pr - 0.5);
      if (vl > lim) { px = x + vx / vl * lim; py = y + vy / vl * lim; }
      if (shape === 'spiral') {
        var rot = (E.spin || 0) * 6.2832, N = 40, k, a, rr2;
        ctx.strokeStyle = EPUP; ctx.lineWidth = Math.max(0.9, ir * 0.17); ctx.beginPath();
        for (k = 0; k <= N; k++) { a = rot + k / N * 6.2832 * 2.3; rr2 = 0.12 * ir + k / N * ir * 0.78; if (k) ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); else ctx.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
        ctx.stroke();
      } else if (shape === 'heart') {
        eyeHeart(ctx, px, py + ir * 0.04, ir * 0.62 * Math.max(0.6, ps)); ctx.fillStyle = '#e6457a'; ctx.strokeStyle = EPUP; ctx.lineWidth = Math.max(0.8, ir * 0.12); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = EPUP; eyeCircle(ctx, px, py, pr); ctx.fill();
        if (d.gl && ps > 0.5) { ctx.fillStyle = '#ffffff'; eyeCircle(ctx, px + d.gl[1] * ps, py + d.gl[2] * ps, d.gl[0] * Math.max(0.7, ps)); ctx.fill(); }
      }
    }
    // the lids: flat paper laid inside the ring, with a thick line along each lid edge
    ctx.save();
    eyeCircle(ctx, x, y, R - 0.1); ctx.clip();
    var c0 = d.rest || 0, c, tilt = ((E.topTilt || 0) + (d.restTilt || 0) * (1 - ca)) * D2, inner = d.inner || 1;
    if (shut) { ca = 1; open = 0; }
    if (open >= 1) c = c0 * (1 - clamp01((open - 1) / 0.3)); else c = c0 + (0.62 - c0) * ca;
    var lw = Math.min(R * 0.46, Math.max(1.6, R * 0.34)), ext = R + 2, top = y - R - 3, bot = y + R + 3, ye, yl, yr, dep, cy1;
    if (c > 0.015) {
      ye = y - R + 2 * R * c; var tn = Math.tan(Math.max(-1.2, Math.min(1.2, tilt)));
      yl = ye + (-1 * inner) * ext * tn; yr = ye + (1 * inner) * ext * tn;     // left end is the inner end when inner is -1
      dep = R * 0.25 * ca; cy1 = (yl + yr) / 2 + 2 * dep;
      ctx.fillStyle = lidC; ctx.beginPath(); ctx.moveTo(x - ext, top); ctx.lineTo(x - ext, yl); ctx.quadraticCurveTo(x, cy1, x + ext, yr); ctx.lineTo(x + ext, top); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = lineC; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - ext, yl); ctx.quadraticCurveTo(x, cy1, x + ext, yr); ctx.stroke();
    }
    var bl = clamp01(E.bottomLift || 0) * 0.42, b = bl * (1 - ca) + 0.38 * ca;
    if (b > 0.01) {
      ye = y + R - 2 * R * b; dep = R * 0.25 * (-1 + 2 * ca); cy1 = ye + 2 * dep;
      ctx.fillStyle = lidC; ctx.beginPath(); ctx.moveTo(x - ext, bot); ctx.lineTo(x - ext, ye); ctx.quadraticCurveTo(x, cy1, x + ext, ye); ctx.lineTo(x + ext, bot); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = lineC; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - ext, ye); ctx.quadraticCurveTo(x, cy1, x + ext, ye); ctx.stroke();
    }
    if (shut) {
      ctx.fillStyle = lidC; eyeCircle(ctx, x, y, R + 1); ctx.fill();
      ctx.strokeStyle = lineC; ctx.lineWidth = Math.max(1.9, R * 0.36);
      if (happy) { ctx.beginPath(); ctx.moveTo(x - R * 0.62, y + R * 0.32); ctx.quadraticCurveTo(x, y - R * 0.95, x + R * 0.62, y + R * 0.32); ctx.stroke(); }
      else { var q = R * 0.38; ctx.lineWidth = Math.max(1.6, R * 0.28); ctx.beginPath(); ctx.moveTo(x - q, y - q); ctx.lineTo(x + q, y + q); ctx.moveTo(x + q, y - q); ctx.lineTo(x - q, y + q); ctx.stroke(); }
    }
    ctx.restore();
    if (d.ring) { ctx.strokeStyle = ink; ctx.lineWidth = d.ring; eyeCircle(ctx, x, y, R); ctx.stroke(); }
    // a brow, drawn above the ring: lift raises it, tilt (inner end down is +) angles it
    if (E.brow) {
      var bw = Math.max(1.8, R * 0.3), bt = Math.tan((E.brow.tilt || 0) * D2), bx = R * 1.05, byc = y - R - bw * 1.1 - (E.brow.lift || 0) * R * 0.75;
      ctx.strokeStyle = d.browInk || ink; ctx.lineWidth = bw;
      ctx.beginPath(); ctx.moveTo(x - bx, byc + inner * bx * bt * -1); ctx.quadraticCurveTo(x, byc - R * 0.32 - (E.brow.lift > 0.5 ? R * 0.15 : 0), x + bx, byc + inner * bx * bt); ctx.stroke();
    }
    ctx.restore();
  }
  function drawEyes(ctx, look, E, flip) {
    var set = EYE_DEFS[look.kind];
    if (!set || !E) return;
    set.eyes.forEach(function (d, i) {
      var side = set.eyes.length === 1 ? 'R' : (i === 0 ? 'L' : 'R');
      drawEye(ctx, d, mergeEye(E, side), look.lid, flip);
    });
  }
  SK.drawEyes = drawEyes;

  function brad(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(42,35,80,0.35)'; ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.35, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#d9a83a'; ctx.strokeStyle = '#7a5a14'; ctx.lineWidth = r * 0.28;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f3d777'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 6.2832); ctx.fill();
  }

  /* ---------- the whole character ---------- */
  var PTR = { tip: [66, 6], shaft: [46, 80], len: 76.66, scale: 1.1 };   // the photo mode stick: where its far end, its other end and its length sit in its 100 unit art
  var PTR_ANG = Math.atan2(PTR.shaft[1] - PTR.tip[1], PTR.shaft[0] - PTR.tip[0]);
  function lerpAng(a, b, k) { var d = b - a; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return a + d * k; }

  /* Draw the whole character. lay = {cx, by, u}: the base point (50, base) lands at cx, by and one art unit is u pixels.
     sc = scene {pose, move, dx, dy, rot, sx, sy, eyes, emote: {id, k, s, x, y}, aim: {x, y, k}}. st = {brads}.
     Only the art is drawn here; the die-cut and the edge are added to the whole thing afterwards. */
  function drawChar(ctx, look, sc, lay, st) {
    var def = look.def, pose = scenePose(look, sc), back = (sc.sx !== undefined && sc.sx < 0);
    var base = ctx.getTransform(), handPx = null, i, id;
    ctx.save();
    bodyXform(ctx, def, pose, sc, lay);
    var order = 0, order2 = {}, k2 = 0;
    def.parts.forEach(function (pid) { order2[pid] = pid === 'head' ? 0 : k2++; });
    for (i = 0; i < def.parts.length; i++) {
      id = def.parts[i];
      if (!look.parts[id]) continue;
      ctx.save();
      partXform(ctx, id, def, pose, id === 'head' ? 0 : order++);
      drawCut(ctx, look.parts[id], 50, 50, 100, 100, { back: back });
      if (id === 'head' && !back && sc.eyes) SK.drawEyes(ctx, look, sc.eyes, !!def.side && pose.look > 0);
      if (id === 'head' && !back && sc.mouth && SK.drawMouth) SK.drawMouth(ctx, look, sc.mouth, !!def.side && pose.look > 0);
      if (id === 'head' && !back && sc.glasses && SK.drawGlasses) SK.drawGlasses(ctx, look, sc.glasses);
      ctx.restore();
    }
    if (!back) {
      if (st && st.brads && def.brads) def.brads.forEach(function (b) { brad(ctx, b[0], b[1], 2.1); });
      // worn and held things ride on the part that carries their anchor
      var place = function (slot, cut, w, h, ref, ox, oy) {
        var an = def.anchors[slot]; if (!an || !cut) return;
        ctx.save();
        if (an.part !== 'body' && look.parts[an.part]) partXform(ctx, an.part, def, pose, order2[an.part]);
        drawCut(ctx, cut, an.x + (50 - ref[0]) / 100 * w + (ox || 0), an.y - (ref[1] - 50) / 100 * h + (oy || 0), w, h);
        ctx.restore();
      };
      var cs, an;
      if (look.neck) { cs = DP.costumeInfo(look.sel.neck); an = def.anchors.neck; var wn = 100 * an.w / cs.refW; place('neck', look.neck, wn, wn / look.neck.aspect * 1, cs.ref); }
      if (look.hat) { cs = DP.costumeInfo(look.sel.hat); an = def.anchors.head; var wh = 100 * an.w / cs.refW; place('head', look.hat, wh, wh / look.hat.aspect, cs.ref); }
      if (look.hold) {
        var hs = look.sel.hold, hw, hh, ref = [50, 50];
        if (hs.t === 'costume') { cs = DP.costumeInfo(hs.id); hw = 100 * (cs.hand || 0.5); hh = hw / look.hold.aspect; ref = cs.ref; }
        else { var box = 50; hw = look.hold.aspect >= 1 ? box : box * look.hold.aspect; hh = look.hold.aspect >= 1 ? box / look.hold.aspect : box; }
        place('handR', look.hold, hw, hh, ref);
      }
      if (sc.aim && look.pointer) {
        var ha = def.anchors[sc.aim.side < 0 ? 'handL' : 'handR'];
        ctx.save();
        if (ha.part !== 'body' && look.parts[ha.part]) partXform(ctx, ha.part, def, pose, order2[ha.part]);
        var m = ctx.getTransform(); ctx.restore();
        handPx = { x: m.a * ha.x + m.c * ha.y + m.e, y: m.b * ha.x + m.d * ha.y + m.f };
      }
      // the emote, above the head. It stays in the picture the whole time and bobs.
      var em = sc.emote, ecut = em ? (em.id === (look.sel.emote || '') && look.emote ? look.emote : SK.emoteCut(em.id)) : null;
      if (em && ecut && em.k > 0.01) {
        var sz = 34 * (em.s || 1) * em.k, ht = def.headTop;
        drawCut(ctx, ecut, ht[0] + (em.x || 0) * 55, ht[1] - 4.7 - sz / 2 - (em.y || 0), sz, sz);
      }
    }
    ctx.restore();
    if (handPx && sc.aim.long) sc.handOut = handPx;
    else if (handPx) drawPointer(ctx, look, sc.aim, handPx, lay.u * Math.hypot(base.a, base.b), sc.aim.side < 0);
  }
  SK.drawChar = drawChar;

  /* The paper pointer: the photo mode stick, held in the hand and swung so that its far end lands on aim (canvas pixels).
     aim.k 0 = resting beside the character, 1 = the tip is on the target. The hand slides along the stick. */
  function drawPointer(ctx, look, aim, hand, upx, mirror) {
    var s = PTR.scale * upx, Lp = PTR.len * s, k = aim.k === undefined ? 0 : aim.k;
    var dx = aim.x - hand.x, dy = aim.y - hand.y, dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var a0 = (mirror ? -118 : -62) * D2R, f0 = Lp * 0.5, a1 = Math.atan2(dy, dx), f1 = Math.min(dist, Lp * 0.97);
    var ang = lerpAng(a0, a1, k), f = lerp(f0, f1, k);
    var tx = hand.x + Math.cos(ang) * f, ty = hand.y + Math.sin(ang) * f;
    var w = 100 * s;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(tx, ty);
    ctx.rotate(Math.atan2(-Math.sin(ang), -Math.cos(ang)) - (mirror ? Math.PI - PTR_ANG : PTR_ANG));
    if (mirror) ctx.scale(-1, 1);
    ctx.translate(-(PTR.tip[0] - 50) / 100 * w, -(PTR.tip[1] - 50) / 100 * w);
    drawCut(ctx, look.pointer, 0, 0, w, w);
    ctx.restore();
    return { x: tx, y: ty };
  }

  /* paper confetti: phase 0..1 loops seamlessly */
  var CONF = ['#fff3a8', '#c9edc2', '#c6e0f7', '#e0d0f3', '#f9cddd', '#fddcb2'];
  function confetti(ctx, W, H, phase) {
    var n = 26, i, N = Math.min(W, H);
    for (i = 0; i < n; i++) {
      var s1 = ((i * 97) % 101) / 101, s2 = ((i * 53) % 89) / 89, s3 = ((i * 31) % 43) / 43;
      var y = ((s2 + phase) % 1) * H * 1.15 - H * 0.08, x = s1 * W + Math.sin((phase + s3) * 6.2832 * 2) * N * 0.03;
      var sz = N * (0.026 + s3 * 0.02), r = (phase * 360 * (i % 2 ? 1 : -1) + i * 40) * D2R;
      ctx.save(); ctx.translate(x, y); ctx.rotate(r);
      ctx.fillStyle = CONF[i % CONF.length]; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, N * 0.006);
      ctx.fillRect(-sz / 2, -sz * 0.3, sz, sz * 0.6); ctx.strokeRect(-sz / 2, -sz * 0.3, sz, sz * 0.6);
      ctx.restore();
    }
  }

  /* ---------- speech bubble and caption strip (drawn in the same units as the character) ---------- */
  function wrapLines(ctx, text, maxW) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], cur = '', i;
    for (i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = words[i]; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  /* A speech bubble that fits the text in a box no wider than maxW, tail tip at (tipX, tipY), bubble bottom a tail's height above that. u = pixels per art unit. */
  function bubbleBox(text, u, maxW, tipX, tipY, fsMax) {
    var c = work('measure', 8, 8).getContext('2d'), fs = (fsMax || 12) * u, pad = 6 * u, lines, i, widest;
    for (;;) {
      c.font = '700 ' + fs + 'px ' + FONT;
      lines = wrapLines(c, text, maxW - 2 * pad); widest = 0;
      for (i = 0; i < lines.length; i++) widest = Math.max(widest, c.measureText(lines[i]).width);
      if (lines.length <= 3 || fs < 7 * u) break;
      fs *= 0.9;
    }
    var w = widest + 2 * pad, h = lines.length * fs * 1.22 + 2 * pad, tail = 8 * u;
    return { x: tipX - w * 0.38, y: tipY - tail - h, w: w, h: h, lines: lines, fs: fs, tipX: tipX, tipY: tipY, tail: tail, r: Math.min(10 * u, h * 0.3), pad: pad };
  }
  SK.bubbleBox = bubbleBox;
  /* wt = ink weights for this frame. The outline is drawn outward so the paper inside stays the same size. */
  function drawBubble(ctx, b, wt) {
    var tx0 = Math.max(b.x + b.r * 1.2, Math.min(b.x + b.w - b.r * 1.6, b.tipX - b.tail * 0.5)), tw = b.tail * 0.95;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function tailPath() { ctx.beginPath(); ctx.moveTo(tx0, b.y + b.h - 1); ctx.lineTo(b.tipX, b.tipY); ctx.lineTo(tx0 + tw, b.y + b.h - 1); ctx.closePath(); }
    ctx.strokeStyle = INK; ctx.lineWidth = wt.heavy * 2;
    rr(ctx, b.x, b.y, b.w, b.h, b.r); ctx.stroke(); tailPath(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; rr(ctx, b.x, b.y, b.w, b.h, b.r); ctx.fill(); tailPath(); ctx.fill();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + b.fs + 'px ' + FONT;
    for (var i = 0; i < b.lines.length; i++) ctx.fillText(b.lines[i], b.x + b.w / 2, b.y + b.pad + b.fs * 0.61 + i * b.fs * 1.22);
    ctx.restore();
  }
  SK.drawBubble = drawBubble;
  /* the caption strip, in three styles: 'label' a paper label, 'sign' an L station sign (a dark panel with a red flag star badge),
     'tape' a strip of torn masking tape. Each is flat paper with a hard edge. */
  SK.CAPTION_STYLES = [['label', 'Paper label'], ['sign', 'L station sign'], ['tape', 'Torn tape strip']];
  function captionBox(text, u, cx, yTop, style) {
    style = style || 'label';
    var c = work('measure', 8, 8).getContext('2d'), fs = 11.5 * u, h = (style === 'sign' ? 21 : 19) * u, maxW = 125 * u, extra = style === 'sign' ? h * 0.9 : 0;
    c.font = '700 ' + fs + 'px ' + FONT;
    while (c.measureText(text).width > maxW - 12 * u - extra && fs > 6 * u) { fs *= 0.92; c.font = '700 ' + fs + 'px ' + FONT; }
    var tw = c.measureText(text).width, w = Math.max(34 * u, tw + 14 * u + extra + (style === 'tape' ? 8 * u : 0));
    return { x: cx - w / 2, y: yTop, w: w, h: h, fs: fs, text: text, r: h * 0.22, style: style, u: u, tx: extra / 2 };
  }
  function drawCaption(ctx, b, wt, brads) {
    var st = b.style || 'label';
    ctx.save();
    ctx.lineJoin = 'round';
    if (st === 'sign') {
      var cxm = b.x, r0 = b.h * 0.3;
      ctx.fillStyle = 'rgba(42,35,80,0.35)'; rr(ctx, b.x + wt.drop, b.y + wt.drop, b.w, b.h, b.h * 0.16); ctx.fill();
      ctx.fillStyle = '#1e3a6e'; ctx.strokeStyle = INK; ctx.lineWidth = wt.mid; rr(ctx, b.x, b.y, b.w, b.h, b.h * 0.16); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fffdf8'; ctx.lineWidth = Math.max(1, wt.fine * 0.8); rr(ctx, b.x + b.h * 0.1, b.y + b.h * 0.1, b.w - b.h * 0.2, b.h * 0.8, b.h * 0.1); ctx.stroke();
      var bcx = b.x + b.h * 0.62, bcy = b.y + b.h / 2;
      ctx.fillStyle = '#fffdf8'; ctx.beginPath(); ctx.arc(bcx, bcy, r0 * 1.15, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#e4002b'; ctx.beginPath();
      for (var i = 0; i < 12; i++) { var a = i / 12 * 6.2832 - 1.5708, rv = i % 2 ? r0 * 0.5 : r0 * 1.0; ctx.lineTo(bcx + Math.cos(a) * rv, bcy + Math.sin(a) * rv); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fffdf8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + b.fs + 'px ' + FONT;
      ctx.fillText(b.text, b.x + b.h * 1.2 + (b.w - b.h * 1.2) / 2, b.y + b.h * 0.54);
    } else if (st === 'tape') {
      var tooth = b.h * 0.12, n = 5, y0 = b.y, y1 = b.y + b.h, x0 = b.x, x1 = b.x + b.w, k;
      var path = function (dx, dy) {
        ctx.beginPath(); ctx.moveTo(x0 + dx, y0 + dy);
        ctx.lineTo(x1 + dx, y0 + dy);
        for (k = 1; k <= n; k++) ctx.lineTo(x1 + dx - (k % 2 ? tooth : 0), y0 + dy + b.h * k / (n + 1));
        ctx.lineTo(x1 + dx, y1 + dy); ctx.lineTo(x0 + dx, y1 + dy);
        for (k = n; k >= 1; k--) ctx.lineTo(x0 + dx + (k % 2 ? 0 : tooth), y0 + dy + b.h * k / (n + 1));
        ctx.closePath();
      };
      ctx.fillStyle = 'rgba(42,35,80,0.30)'; path(wt.drop, wt.drop); ctx.fill();
      ctx.fillStyle = '#f2dc9a'; path(0, 0); ctx.fill();
      ctx.save(); path(0, 0); ctx.clip();
      ctx.strokeStyle = '#e4c670'; ctx.lineWidth = Math.max(1, b.h * 0.05);
      for (k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x0, y0 + b.h * k / 4); ctx.lineTo(x1, y0 + b.h * k / 4); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = wt.fine; path(0, 0); ctx.stroke();
      ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + b.fs + 'px ' + FONT;
      ctx.fillText(b.text, b.x + b.w / 2, b.y + b.h * 0.54);
    } else {
      ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = wt.mid;
      rr(ctx, b.x, b.y, b.w, b.h, b.r); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + b.fs + 'px ' + FONT;
      ctx.fillText(b.text, b.x + b.w / 2, b.y + b.h * 0.54);
      if (brads) { brad(ctx, b.x + b.h * 0.24, b.y + b.h / 2, b.h * 0.07); brad(ctx, b.x + b.w - b.h * 0.24, b.y + b.h / 2, b.h * 0.07); }
    }
    ctx.restore();
  }

  /* ---------- fitting: where the whole composed sticker goes in the frame ----------
     The character is laid out once, at a fixed size (U0 pixels to an art unit, base point at 0,0). The smallest box around every
     picture of the loop (poses, moves, emote, bubble, caption) is found, then one scale and one offset put that box in the middle of the
     frame, with the outline, the cardboard edge and the shadow counted in, so nothing is ever cut off and nothing jumps between pictures. */
  var U0 = 10, FILL = 0.85;
  var SCR = { w: 250, h: 320, k: 0.125, ox: 125, oy: 250 };
  var scrCv = null;
  function sceneBounds(look, scenes) {
    if (!scrCv) { scrCv = mk(SCR.w, SCR.h); scrCv.getContext('2d', { willReadFrequently: true }); }
    var c = scrCv.getContext('2d'), i, s;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, SCR.w, SCR.h);
    for (i = 0; i < scenes.length; i++) {
      s = {}; for (var k in scenes[i]) s[k] = scenes[i][k]; s.eyes = null; s.confetti = null; s.aim = null;
      c.setTransform(SCR.k, 0, 0, SCR.k, SCR.ox, SCR.oy);
      drawChar(c, look, s, { cx: 0, by: 0, u: U0 }, { brads: false });
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    var d = c.getImageData(0, 0, SCR.w, SCR.h).data, x0 = SCR.w, y0 = SCR.h, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < SCR.h; y++) for (x = 0; x < SCR.w; x++) if (d[(y * SCR.w + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { x0: -500, y0: -1000, x1: 500, y1: 100 };
    var g = 1.6;   // a pixel and a bit of safety
    return { x0: (x0 - g - SCR.ox) / SCR.k, y0: (y0 - g - SCR.oy) / SCR.k, x1: (x1 + 1 + g - SCR.ox) / SCR.k, y1: (y1 + 1 + g - SCR.oy) / SCR.k };
  }
  /* scenes = the pictures of one loop. o = {caption, bubble}. Returns the plan, kept on the look under key. */
  SK.planFor = function (look, key, scenes, o) {
    if (look.plans[key]) return look.plans[key];
    var keys = Object.keys(look.plans); if (keys.length > 24) delete look.plans[keys[0]];
    var cb = sceneBounds(look, typeof scenes === 'function' ? scenes() : scenes), P = { u0: U0, cb: cb, bubble: null, caption: null };
    var x0 = cb.x0, y0 = cb.y0, x1 = cb.x1, y1 = cb.y1, wt = SK.inkScale(U0);
    if (o && o.bubble) {
      var ht = look.def.headTop, tipX = (ht[0] - 50) * U0 * 0.6;
      P.bubble = bubbleBox(o.bubble, U0, 128 * U0, tipX, cb.y0 - 0.6 * U0, 12);
      x0 = Math.min(x0, P.bubble.x - wt.heavy); x1 = Math.max(x1, P.bubble.x + P.bubble.w + wt.heavy); y0 = Math.min(y0, P.bubble.y - wt.heavy);
    }
    if (o && o.caption) {
      P.caption = captionBox(o.caption, U0, 0, Math.max(cb.y1, 0) + 3 * U0, o.captionStyle);
      x0 = Math.min(x0, P.caption.x - wt.mid); x1 = Math.max(x1, P.caption.x + P.caption.w + wt.mid); y1 = Math.max(y1, P.caption.y + P.caption.h + wt.mid);
    }
    P.box = { x0: x0, y0: y0, x1: x1, y1: y1 };
    look.plans[key] = P;
    return P;
  };
  /* the die-cut, the edge and the shadow, in pixels of the final frame */
  function padsFor(N, st) {
    var r = st.outline === 'thick' ? N * 0.028 : (st.outline === 'thin' ? N * 0.012 : 0);
    var ed = st.edge === 'cardboard' ? Math.max(3, N * 0.022) : 0;
    var sh = st.shadow ? Math.max(2, N * 0.012) : 0;
    return { r: r, ed: ed, sh: sh, l: r, t: r, rt: r + ed + sh, b: r + ed + sh };
  }
  SK.padsFor = padsFor;
  SK.fit = function (plan, W, H, st) {
    var p = padsFor(Math.min(W, H), st), bx = plan.box, bw = bx.x1 - bx.x0, bh = bx.y1 - bx.y0;
    var k = Math.min((W * FILL - p.l - p.rt) / bw, (H * FILL - p.t - p.b) / bh);
    var tw = bw * k + p.l + p.rt, th = bh * k + p.t + p.b;
    return { k: k, ox: (W - tw) / 2 + p.l - bx.x0 * k, oy: (H - th) / 2 + p.t - bx.y0 * k, pads: p };
  };

  /* ---------- the die-cut ---------- */
  function dilate(src, r, out) {
    var c = out.getContext('2d'), W = out.width, H = out.height, k, a, n = Math.max(12, Math.min(30, Math.ceil(r * 2.4)));
    if (r > 0.5) {
      for (var ring = 0; ring < 2; ring++) {
        var rad = ring ? r * 0.6 : r;
        for (k = 0; k < n; k++) { a = k / n * 6.2832; c.drawImage(src, Math.cos(a) * rad, Math.sin(a) * rad); }
      }
    }
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  }
  /* the shape pushed n pixels down and to the right, solid all the way (a card's thickness) */
  function extrude(dst, mask, n) {
    var c = dst.getContext('2d');
    for (var t = Math.ceil(n); t >= 1; t--) c.drawImage(mask, t, t);
  }
  /* the paper shadow and the cardboard edge under a white mask, drawn onto context c (W x H). p = {ed, sh} in pixels */
  function paperLayers(c, mask, W, H, p) {
    if (!(p.sh > 0 || p.ed > 0)) return;
    var tint = work('tint' + W + 'x' + H, W, H), t = tint.getContext('2d');
    if (p.sh > 0) {
      extrude(tint, mask, p.ed + p.sh);
      t.globalCompositeOperation = 'source-in'; t.fillStyle = 'rgba(42,35,80,0.30)'; t.fillRect(0, 0, W, H);
      c.drawImage(tint, 0, 0);
      t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H);
    }
    if (p.ed > 0) {
      // a thin dark rim for a crisp edge, then the card with its flutes
      extrude(tint, mask, p.ed + 1.2);
      t.globalCompositeOperation = 'source-in'; t.fillStyle = CARD_DARK; t.fillRect(0, 0, W, H);
      c.drawImage(tint, 0, 0);
      t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H);
      extrude(tint, mask, p.ed);
      t.globalCompositeOperation = 'source-in'; t.fillStyle = CARD; t.fillRect(0, 0, W, H);
      t.globalCompositeOperation = 'source-atop';
      stripes(t, W, H, Math.max(3, p.ed * 0.62), Math.max(1.2, p.ed * 0.2), CARD_DARK);
      t.globalCompositeOperation = 'source-over';
      c.drawImage(tint, 0, 0);
    }
  }
  /* comp = the loose pieces on a W x H canvas. Adds the die-cut, the cardboard edge and the paper shadow. Returns the work canvas. */
  function finish(comp, W, H, st, p) {
    var out = work('out' + W + 'x' + H, W, H), c = out.getContext('2d');
    var mask = work('mask' + W + 'x' + H, W, H);
    dilate(comp, p.r, mask);
    paperLayers(c, mask, W, H, p);
    if (p.r > 0) c.drawImage(mask, 0, 0);
    c.drawImage(comp, 0, 0);
    return out;
  }
  SK.finishLayer = finish;
  SK.paperLayers = paperLayers;

  /* One picture of a sticker or a move as a W x H layer: the composed character, caption and bubble, then the die-cut.
     o = {plan, caption, bubble}; st = {outline, edge, shadow}. */
  SK.renderLayer = function (W, H, look, sc, st, o) {
    var plan = o.plan, fit = SK.fit(plan, W, H, st);
    var comp = work('comp' + W + 'x' + H, W, H), c = comp.getContext('2d');
    if (sc.confetti !== undefined && sc.confetti !== null) confetti(c, W, H, sc.confetti);
    c.setTransform(fit.k, 0, 0, fit.k, fit.ox, fit.oy);
    drawChar(c, look, sc, { cx: 0, by: 0, u: plan.u0 }, { brads: st.edge === 'cardboard' });
    var wt = SK.inkScale(plan.u0);
    if (plan.bubble) drawBubble(c, plan.bubble, wt);
    if (plan.caption) drawCaption(c, plan.caption, wt, st.edge === 'cardboard');
    c.setTransform(1, 0, 0, 1, 0, 0);
    return finish(comp, W, H, st, fit.pads);
  };
  /* A frame of a sticker or a reaction: backdrop, then the layer. */
  SK.drawReactionFrame = function (cv, W, H, look, sc, st, o) {
    var ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    SK.drawBackdrop(ctx, W, H, st.backdrop);
    ctx.drawImage(SK.renderLayer(W, H, look, sc, st, o), 0, 0);
  };

  /* ---------- backdrops: flat cut paper ---------- */
  SK.BACKDROPS = [
    { id: 'none', name: 'Transparent' }, { id: 'cream', name: 'Cream paper' }, { id: 'cardboard', name: 'Cardboard' }, { id: 'sky', name: 'Sky' }, { id: 'chicago', name: 'Chicago flag' },
    { id: 'people', name: 'Yellow', c: SK.TYPE_COLORS.people }, { id: 'action', name: 'Green', c: SK.TYPE_COLORS.action }, { id: 'describing', name: 'Blue', c: SK.TYPE_COLORS.describing },
    { id: 'question', name: 'Purple', c: SK.TYPE_COLORS.question }, { id: 'social', name: 'Pink', c: SK.TYPE_COLORS.social }, { id: 'category', name: 'Peach', c: SK.TYPE_COLORS.category }
  ];
  function star6(c, cx, cy, R) {
    c.beginPath();
    for (var i = 0; i < 12; i++) { var a = i / 12 * 6.2832 - 1.5708, r = i % 2 ? R * 0.56 : R; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    c.closePath(); c.fill();
  }
  SK.drawBackdrop = function (ctx, W, H, id) {
    if (!id || id === 'none') { ctx.clearRect(0, 0, W, H); return; }
    var i;
    if (id === 'cream') { ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H); return; }
    if (id === 'cardboard') {
      ctx.fillStyle = '#c9a070'; ctx.fillRect(0, 0, W, H);
      var step = Math.max(8, Math.min(W, H) * 0.03);
      for (var y = 0; y < H; y += step) { ctx.fillStyle = '#dcb582'; ctx.fillRect(0, y, W, step * 0.45); ctx.fillStyle = '#b3835a'; ctx.fillRect(0, y + step * 0.45, W, step * 0.2); }
      return;
    }
    if (id === 'sky') {
      ctx.fillStyle = '#8ccbe9'; ctx.fillRect(0, 0, W, H);
      var cl = function (x, y, s) {
        ctx.fillStyle = 'rgba(42,35,80,0.22)';
        [[0, 0, 1], [0.8, 0.2, 0.75], [-0.8, 0.25, 0.7], [0.3, -0.4, 0.8]].forEach(function (p) { ctx.beginPath(); ctx.arc(x + p[0] * s + s * 0.1, y + p[1] * s + s * 0.1, p[2] * s, 0, 6.2832); ctx.fill(); });
        ctx.fillStyle = '#ffffff';
        [[0, 0, 1], [0.8, 0.2, 0.75], [-0.8, 0.25, 0.7], [0.3, -0.4, 0.8]].forEach(function (p) { ctx.beginPath(); ctx.arc(x + p[0] * s, y + p[1] * s, p[2] * s, 0, 6.2832); ctx.fill(); });
      };
      var m = Math.min(W, H);
      cl(W * 0.22, H * 0.16, m * 0.09); cl(W * 0.8, H * 0.3, m * 0.07);
      return;
    }
    if (id === 'chicago') {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#8ccbe9'; ctx.fillRect(0, H / 6, W, H / 6); ctx.fillRect(0, H * 4 / 6, W, H / 6);
      ctx.fillStyle = '#e4002b';
      var r = Math.min(W, H) * 0.075;
      for (i = 0; i < 4; i++) star6(ctx, W * (0.2 + i * 0.2), H / 2, r);
      return;
    }
    for (i = 0; i < SK.BACKDROPS.length; i++) if (SK.BACKDROPS[i].id === id && SK.BACKDROPS[i].c) { ctx.fillStyle = SK.BACKDROPS[i].c; ctx.fillRect(0, 0, W, H); return; }
    ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);
  };

  /* ---------- the phrase scene: a cardboard tablet showing a VOICE board ---------- */
  function tileText(ctx, text, cx, y, maxW, px) {
    ctx.font = '700 ' + px + 'px ' + FONT;
    while (px > 6 && ctx.measureText(text).width > maxW) { px -= 1; ctx.font = '700 ' + px + 'px ' + FONT; }
    ctx.fillText(text, cx, y);
  }
  /* one tile. press 0..1 (1 = pressed in: it drops, loses its shadow and the outline gets heavier). */
  function drawTile(ctx, tl, x, y, w, h, press, wt, flat) {
    var d = Math.min(wt.drop, w * 0.06), rad = w * 0.12, p = press;
    var lw = p >= 0.5 ? Math.min(wt.heavy, w * 0.085) : Math.min(wt.mid, w * 0.06);
    if (!flat && p < 0.5) {
      ctx.fillStyle = 'rgba(42,35,80,0.35)'; rr(ctx, x + d, y + d, w, h, rad); ctx.fill();
      ctx.fillStyle = CARD; rr(ctx, x + d * 0.5, y + d * 0.5, w, h, rad); ctx.fill();
    }
    x += p * d; y += p * d;
    ctx.fillStyle = SK.TYPE_COLORS[tl.type] || '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round';
    rr(ctx, x, y, w, h, rad); ctx.fill(); ctx.stroke();
    var img = tl.im || (tl.sym ? SK.symbolReady(tl.sym) : null), labelH = h * 0.26;
    if (img) {
      var s = Math.min(w * 0.7, h * 0.62);
      ctx.drawImage(img, x + (w - s) / 2, y + h * 0.07, s, s);
    }
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var lab = String(tl.label);
    if (img) tileText(ctx, lab, x + w / 2, y + h - labelH * 0.55, w * 0.9, Math.max(7, w * 0.22));
    else tileText(ctx, lab, x + w / 2, y + h / 2, w * 0.86, Math.max(9, w * 0.3));
  }
  /* the speaker button at the end of the sentence bar. press 0..1. */
  function drawSpeaker(ctx, R, press, wt) {
    var d = Math.min(wt.drop, R.w * 0.07), p = press, x = R.x, y = R.y, w = R.w, h = R.h, rad = w * 0.2;
    if (p < 0.5) {
      ctx.fillStyle = 'rgba(42,35,80,0.35)'; rr(ctx, x + d, y + d, w, h, rad); ctx.fill();
      ctx.fillStyle = CARD; rr(ctx, x + d * 0.5, y + d * 0.5, w, h, rad); ctx.fill();
    }
    x += p * d; y += p * d;
    ctx.fillStyle = SK.TYPE_COLORS.question; ctx.strokeStyle = INK; ctx.lineWidth = p >= 0.5 ? Math.min(wt.heavy, w * 0.09) : Math.min(wt.mid, w * 0.07); ctx.lineJoin = 'round';
    rr(ctx, x, y, w, h, rad); ctx.fill(); ctx.stroke();
    // a flat speaker: a box and a cone
    var cx = x + w * 0.46, cy = y + h / 2, s = Math.min(w, h) * 0.3;
    ctx.fillStyle = INK; ctx.beginPath();
    ctx.moveTo(cx - s * 1.0, cy - s * 0.45); ctx.lineTo(cx - s * 0.35, cy - s * 0.45); ctx.lineTo(cx + s * 0.45, cy - s * 1.05); ctx.lineTo(cx + s * 0.45, cy + s * 1.05); ctx.lineTo(cx - s * 0.35, cy + s * 0.45); ctx.lineTo(cx - s * 1.0, cy + s * 0.45); ctx.closePath(); ctx.fill();
  }
  /* small flat paper sound lines: n of them (0..3, a fraction fades the last in), arcs around (cx, cy) opening to the right */
  function drawSound(ctx, cx, cy, r0, step, n, wt) {
    for (var i = 0; i < 3; i++) {
      var k = Math.max(0, Math.min(1, n - i)); if (k <= 0) continue;
      var r = r0 + i * step, a = 0.62 - i * 0.06;
      ctx.save(); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, r, -a, a);
      ctx.strokeStyle = INK; ctx.lineWidth = wt.mid * 1.9 * (0.55 + 0.45 * k); ctx.stroke();
      ctx.strokeStyle = '#fff3a8'; ctx.lineWidth = wt.mid * 0.7 * (0.55 + 0.45 * k); ctx.stroke();
      ctx.restore();
    }
  }

  /* The character composed on a small canvas, then one die-cut and one cardboard edge, placed at base point (cx, by) with u pixels to an art unit.
     sc.aim with long: true gets a long paper pointer that is die-cut on its own, so a pointer across the whole frame costs nothing extra. */
  SK.drawModel = function (ctx, W, H, look, sc, cx, by, u, st) {
    var N = Math.min(W, H), cp = padsFor(N, { outline: 'thin', edge: st.edge, shadow: false });
    var rx0 = cx - 82 * u - cp.l, rx1 = cx + 88 * u + cp.rt, ry0 = by - 150 * u - cp.t, ry1 = Math.min(H, by + 6 * u + cp.b), hand = null, ox = 0, oy = 0;
    if (sc.aim && !sc.aim.long) { rx0 = Math.min(rx0, sc.aim.x - 14 * u); rx1 = Math.max(rx1, sc.aim.x + 14 * u); ry0 = Math.min(ry0, sc.aim.y - 14 * u); }
    rx0 = Math.max(0, Math.floor(rx0)); ry0 = Math.max(0, Math.floor(ry0)); rx1 = Math.min(W, Math.ceil(rx1)); ox = rx0; oy = ry0;
    var rw = rx1 - rx0, rh = Math.ceil(ry1 - ry0);
    if (rw > 4 && rh > 4) {
      var comp = work('pc' + rw + 'x' + rh, rw, rh), c = comp.getContext('2d'), s2 = {}, kk;
      for (kk in sc) s2[kk] = sc[kk];
      if (sc.aim) s2.aim = { x: sc.aim.x - rx0, y: sc.aim.y - ry0, k: sc.aim.k, side: sc.aim.side, long: sc.aim.long };
      c.setTransform(1, 0, 0, 1, -rx0, -ry0);
      drawChar(c, look, s2, { cx: cx, by: by, u: u }, { brads: st.edge === 'cardboard' });
      c.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(finish(comp, rw, rh, st, cp), rx0, ry0);
      hand = s2.handOut;
    }
    if (hand && sc.aim && sc.aim.long) drawLongPointer(ctx, sc.aim, { x: hand.x + ox, y: hand.y + oy }, u, sc.aim.side < 0, N, st);
  };
  /* a teacher's paper pointer: a long thin stick with a white edge, a cardboard edge and a red tip. aim.k 0 = held up beside the character, 1 = the tip is on the target. */
  function drawLongPointer(ctx, aim, hand, u, mirror, N, st) {
    var k = aim.k === undefined ? 0 : aim.k, dx = aim.x - hand.x, dy = aim.y - hand.y, dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var a0 = (mirror ? -118 : -62) * D2R, a1 = Math.atan2(dy, dx), ang = lerpAng(a0, a1, k), len = lerp(70 * u, dist, k);
    var ux = Math.cos(ang), uy = Math.sin(ang), bx = hand.x - ux * 16 * u, by2 = hand.y - uy * 16 * u, tx = hand.x + ux * len, ty = hand.y + uy * len;
    var ed = st.edge === 'cardboard' ? Math.max(2, N * 0.012) : 0, wd = 3.2 * u, o1 = Math.max(wd * 0.6, N * 0.006), o2 = Math.max(1.2, wd * 0.28);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function line(w, col, ox, oy) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(bx + ox, by2 + oy); ctx.lineTo(tx + ox, ty + oy); ctx.stroke(); }
    if (st.shadow) line(wd + o1 * 2, 'rgba(42,35,80,0.30)', ed + N * 0.012, ed + N * 0.012);
    if (ed) { line(wd + o1 * 2, CARD_DARK, ed, ed); line(wd + o1 * 2 - 1.2, CARD, ed, ed); }
    line(wd + o1 * 2, '#ffffff', 0, 0);
    line(wd + o2 * 2, INK, 0, 0);
    line(wd, '#e6c58f', 0, 0);
    ctx.fillStyle = '#e4002b'; ctx.strokeStyle = INK; ctx.lineWidth = o2;
    ctx.beginPath(); ctx.arc(tx, ty, wd * 0.95, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  var tabMask = null;
  /* P comes from SK.phraseState. Draws everything for one frame. */
  SK.drawPhrase = function (cv, W, H, look, P, st) {
    var ctx = cv.getContext('2d'), L = P.L, wt = L.wt, N = Math.min(W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    SK.drawBackdrop(ctx, W, H, st.backdrop);
    var T = L.tablet, S = L.screen, i;
    // the tablet: one cardboard edge and shadow under the dark bezel, like the characters
    var pads = { ed: st.edge === 'cardboard' ? Math.max(3, N * 0.018) : 0, sh: st.shadow ? Math.max(2, N * 0.012) : 0 };
    if (pads.ed > 0 || pads.sh > 0) {
      var tm = work('tabmask' + W + 'x' + H, W, H), tc = tm.getContext('2d');
      tc.fillStyle = '#fff'; rr(tc, T.x, T.y, T.w, T.h, T.r); tc.fill();
      paperLayers(ctx, tm, W, H, pads);
    }
    ctx.fillStyle = INK; rr(ctx, T.x, T.y, T.w, T.h, T.r); ctx.fill();
    ctx.fillStyle = PAPER; rr(ctx, S.x, S.y, S.w, S.h, S.r); ctx.fill();
    if (st.edge === 'cardboard') brad(ctx, T.x + T.w / 2, T.y + T.h - (T.h - (S.y - T.y) - S.h) / 2, Math.min(3.2 * L.u, (T.h - (S.y - T.y) - S.h) * 0.3));
    // sentence bar (flashes when the sentence is finished) and the speaker button
    var B = L.bar;
    ctx.fillStyle = P.flash ? '#fff3a8' : '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = P.flash ? wt.heavy : wt.mid; ctx.lineJoin = 'round';
    rr(ctx, B.x, B.y, B.w, B.h, B.r); ctx.fill(); ctx.stroke();
    drawSpeaker(ctx, L.speaker, P.speakPress || 0, wt);
    if (P.sound > 0) drawSound(ctx, L.speaker.x + L.speaker.w + L.u * 1.5, L.speaker.y + L.speaker.h / 2, L.u * 6, L.u * 5.6, P.sound, wt);
    // tiles
    for (i = 0; i < L.tiles.length; i++) {
      var tl = L.tiles[i], pr = P.press[i] || 0;
      drawTile(ctx, P.tiles[i], tl.x, tl.y, tl.w, tl.h, pr, wt);
      if (P.ring && P.ring.tile === i) {
        ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, wt.mid * (1.6 - 0.9 * P.ring.k));
        ctx.beginPath(); ctx.arc(tl.x + tl.w / 2 + wt.drop, tl.y + tl.h / 2 + wt.drop, tl.w * (0.5 + 0.3 * P.ring.k), 0, 6.2832); ctx.stroke();
      }
    }
    // chips in the sentence bar and the ones in flight
    for (i = 0; i < P.chips.length; i++) {
      var ch = P.chips[i], slot = L.chipSlot(ch.slot, P.nWords);
      var x = slot.x, y = slot.y, w = slot.w, h = slot.h;
      if (ch.fly < 1) {
        var from = L.tiles[ch.tile], k = ch.fly, e = k * k * (3 - 2 * k);
        x = from.x + (slot.x - from.x) * e; y = from.y + (slot.y - from.y) * e - Math.sin(k * Math.PI) * H * 0.1;
        w = from.w + (slot.w - from.w) * e; h = from.h + (slot.h - from.h) * e;
      }
      drawTile(ctx, P.tiles[ch.tile], x, y, w, h, 0, wt, true);
    }
    // the model: composed, then one die-cut and one edge, like the stickers
    if (look) SK.drawModel(ctx, W, H, look, P.scene, P.charX, L.baseY, L.u, st);
    // the phrase in a speech bubble when asked: it pops out of the character's head
    if (P.bubble && P.bubbleK > 0.01) {
      var bu = L.u * 0.86, ht = look ? look.def.headTop : [50, 8], tipX = P.charX + (ht[0] - 50) * L.u * 0.6, tipY = L.baseY - (look ? look.def.base - ht[1] : 90) * L.u - L.u * 6;
      var bb = bubbleBox(P.bubble, bu, Math.min(W * 0.62, W - 2 * L.m), tipX, tipY, 12);
      var sh2 = Math.min(0, W - L.m - (bb.x + bb.w)) + Math.max(0, L.m - bb.x);
      bb.x += sh2;
      var bk = P.bubbleK;
      ctx.save(); ctx.translate(tipX, tipY); ctx.scale(bk, bk); ctx.translate(-tipX, -tipY);
      drawBubble(ctx, bb, SK.inkScale(bu));
      ctx.restore();
    }
  };
})();
