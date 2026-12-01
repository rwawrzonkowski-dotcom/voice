/* DIBS Stickers: the 2D cardboard renderer.
   Draws the photo mode characters, emotes, costumes, tiles and a tablet as flat paper cutouts on a plain canvas:
   a brown corrugated cardboard edge under a white die-cut, then the drawing, brass brads, and a hard offset paper shadow.
   No 3D, no blur, no glow. Everything here is a pure function of the scene it is given. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var DP = window.DP, A = window.DIBS_ASSETS;
  var M = 28, D2R = Math.PI / 180;
  var INK = '#2a2350', CARD = '#b88a5a', CARD_DARK = '#8f6a40', CARD_BACK = '#e6dcc4', PAPER = '#fffdf8', CREAM = '#fbf6ea';
  var FONT = 'Lexend, "Atkinson Hyperlegible", system-ui, sans-serif';
  SK.INK = INK; SK.FONT = FONT;
  SK.TYPE_COLORS = { people: '#fff3a8', action: '#c9edc2', describing: '#c6e0f7', place: '#c6e0f7', question: '#e0d0f3', social: '#f9cddd', category: '#fddcb2' };

  /* ---------- small canvas helpers ---------- */
  var pool = {};
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function work(key, w, h) {
    var c = pool[key];
    if (!c) c = pool[key] = document.createElement('canvas');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext('2d').clearRect(0, 0, w, h);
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

  /* ---------- cutouts: art + white die-cut + cardboard edge + card back ---------- */
  function makeCut(prep) {
    var cw = prep.cw, ch = prep.ch;
    var edge = mk(cw, ch), e = edge.getContext('2d');
    e.drawImage(prep.sil, 0, 0);
    e.globalCompositeOperation = 'source-in'; e.fillStyle = CARD; e.fillRect(0, 0, cw, ch);
    e.globalCompositeOperation = 'source-atop'; stripes(e, cw, ch, 24, 8, CARD_DARK);
    var back = mk(cw, ch), b = back.getContext('2d');
    b.drawImage(prep.sil, 0, 0); b.globalCompositeOperation = 'source-in'; b.fillStyle = CARD_BACK; b.fillRect(0, 0, cw, ch);
    return { art: prep.art, sil: prep.sil, edge: edge, back: back, cw: cw, ch: ch, aspect: prep.aspect };
  }
  var cutCache = {};
  SK.cut = function (svg, square) {
    var key = (square ? 's:' : 'n:') + svg;
    if (!cutCache[key]) cutCache[key] = DP.prepArt(svg, square ? { square: true } : {}).then(makeCut);
    return cutCache[key];
  };
  /* Draw a cutout whose art box (the drawing without its margin) is w x h, centered on x,y in the current units.
     o.edge = px offset of the cardboard edge in output pixels (0 = flat), o.back = show the card back, o.rot degrees */
  function drawCut(ctx, cut, x, y, w, h, o) {
    o = o || {};
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot * D2R);
    ctx.scale(w / (cut.cw - 2 * M), h / (cut.ch - 2 * M));
    if (o.edge) {
      var m = ctx.getTransform();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, o.edge, o.edge);
      ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      ctx.drawImage(cut.edge, -cut.cw / 2, -cut.ch / 2);
      ctx.restore();
    }
    if (o.back) ctx.drawImage(cut.back, -cut.cw / 2, -cut.ch / 2);
    else { ctx.drawImage(cut.sil, -cut.cw / 2, -cut.ch / 2); ctx.drawImage(cut.art, -cut.cw / 2, -cut.ch / 2); }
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

  /* sel = {kind, color, emote, hat, neck, hold: {t:'costume'|'symbol', id}}  ->  promise of a look */
  SK.loadLook = function (sel) {
    var def = DP.PUPPETS[sel.kind], ci = sel.color || 0;
    if (def.colors && ci >= def.colors.length) ci = 0;
    var svgs = def.make(ci);
    var look = { sel: sel, kind: sel.kind, def: def, parts: {}, emote: null, hat: null, neck: null, hold: null, lid: lidColorFor(sel, def, svgs) };
    var jobs = def.parts.map(function (id) { return SK.cut(svgs[id], true).then(function (c) { look.parts[id] = c; }); });
    function opt(svg, square, key) { return SK.cut(svg, square).then(function (c) { look[key] = c; }, function () { look[key] = null; }); }
    if (sel.emote) { var ei = DP.emoteInfo(sel.emote); if (ei) jobs.push(opt(ei.svg, true, 'emote')); }
    if (sel.hat && A.costumes[sel.hat]) jobs.push(opt(A.costumes[sel.hat], false, 'hat'));
    if (sel.neck && A.costumes[sel.neck]) jobs.push(opt(A.costumes[sel.neck], false, 'neck'));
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

  /* ---------- the eye rig (2D stickers only) ----------
     Each head's eyes are redrawn over the head art, inside the head's transform, so they follow the turn, the look and the flip.
     Coordinates are the head part's 100 x 100 art. x,y = eye center, R = ring radius (the paper eye is a disc with an ink ring),
     fill = the eye color, pr = pupil radius, pb = where the pupil rests, gl = glint [r, dx, dy], inner = which way the nose side is (+1 right, -1 left),
     rest = how much of the eye the head's own brow already covers (Wacker), iris = a colored disc inside a dark socket (Sue). */
  var EINK = '#3d3a4f', EPUP = '#211d2b';
  function pairEyes(o) { var a = {}, b = {}, k; for (k in o) { a[k] = o[k]; b[k] = o[k]; } a.x = o.x; b.x = 100 - o.x; a.inner = 1; b.inner = -1; return [a, b]; }
  var EYE_DEFS = {
    dibs: { eyes: pairEyes({ x: 39.6, y: 30.7, R: 7.28, fill: '#f2903f', ring: 2, pr: 3.64, gl: [1.2, -1, -1.2] }) },
    pigeon: null,
    wacker: { eyes: [{ x: 39, y: 26, R: 9, fill: '#f2c230', ink: '#2a2350', ring: 2, pr: 4.8, pb: [-1.5, 1.5], gl: [1.6, -1.5, -1.5], inner: -1, rest: 0.39, restTilt: 6, lid: '#2f3850', noScale: true }] },
    chance: { eyes: pairEyes({ x: 40, y: 23, R: 5.6, fill: '#f2c94c', ring: 2, pr: 2.8, gl: [1, -1, -1.2] }) },
    hiram: { eyes: pairEyes({ x: 38, y: 38, R: 5.4, fill: '#7a4e2a', ring: 2, pr: 2.7, gl: [1, -1, -1.2] }) },
    ivy: { eyes: [{ x: 38, y: 18, R: 3.6, fill: '#ffffff', ring: 1.2, pr: 2, pb: [-0.4, 0], gl: [0.8, -0.6, -0.8], inner: -1, lid: '#2f2b33' }] },
    monty: { eyes: [{ x: 41, y: 37, R: 4.2, fill: '#59536f', ring: 2, pr: 2.1, gl: [1, -1, -1.2], inner: -1 }] },
    sue: { eyes: [{ x: 40, y: 23, R: 8.6, fill: '#3d3a4f', ring: 1.6, iris: { r: 5.6, fill: '#f2903f', sw: 2 }, pr: 2.8, gl: [1, -1, -1.2], inner: -1, lid: '#efe4cc', noScale: true }] }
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
  /* one eye. E = {open, topTilt, bottomLift, pupilDX, pupilDY, pupilScale, spin, shape}. flip = the head is mirrored on screen. */
  function drawEye(ctx, d, E, lid, flip) {
    var open0 = E.open === undefined ? 1 : E.open, K = (!d.noScale && open0 > 1.02 && (E.shape || 'normal') === 'normal') ? 1 + Math.min(0.3, open0 - 1) * 0.5 : 1;
    var x = d.x, y = d.y, R = d.R * K, pr0 = d.pr * K, ink = d.ink || EINK, shape = E.shape || 'normal', lidC = d.lid || lid;
    var open = E.open === undefined ? 1 : E.open, ca = clamp01(1 - open), D2 = Math.PI / 180;
    var happy = shape === 'happy', cross = shape === 'x', shut = happy || cross;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the eye itself
    ctx.fillStyle = d.fill; eyeCircle(ctx, x, y, R); ctx.fill();
    var ir = R;
    if (d.iris) { ir = d.iris.r; ctx.fillStyle = d.iris.fill; ctx.strokeStyle = ink; ctx.lineWidth = d.iris.sw; eyeCircle(ctx, x, y, ir); ctx.fill(); ctx.stroke(); }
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
        var rot = (E.spin || 0) * 6.2832, N = 40, k, a, rr;
        ctx.strokeStyle = EPUP; ctx.lineWidth = Math.max(0.9, ir * 0.17); ctx.beginPath();
        for (k = 0; k <= N; k++) { a = rot + k / N * 6.2832 * 2.3; rr = 0.12 * ir + k / N * ir * 0.78; if (k) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        ctx.stroke();
      } else if (shape === 'heart') {
        eyeHeart(ctx, px, py + ir * 0.04, ir * 0.62 * Math.max(0.6, ps)); ctx.fillStyle = '#e6457a'; ctx.strokeStyle = EPUP; ctx.lineWidth = Math.max(0.8, ir * 0.12); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = EPUP; eyeCircle(ctx, px, py, pr); ctx.fill();
        if (d.gl && ps > 0.5) { ctx.fillStyle = '#ffffff'; eyeCircle(ctx, px + d.gl[1] * ps, py + d.gl[2] * ps, d.gl[0] * Math.max(0.7, ps)); ctx.fill(); }
      }
    }
    // the lids: flat paper laid inside the ring
    ctx.save();
    eyeCircle(ctx, x, y, R - 0.1); ctx.clip();
    var c0 = d.rest || 0, c, tilt = ((E.topTilt || 0) + (d.restTilt || 0) * (1 - ca)) * D2, inner = d.inner || 1;
    if (shut) { ca = 1; open = 0; }
    if (open >= 1) c = c0 * (1 - clamp01((open - 1) / 0.3)); else c = c0 + (0.62 - c0) * ca;
    var lw = Math.max(0.9, R * 0.2), ext = R + 2, top = y - R - 3, bot = y + R + 3, ye, yl, yr, dep, cy1;
    if (c > 0.015) {
      ye = y - R + 2 * R * c; var tn = Math.tan(Math.max(-1.2, Math.min(1.2, tilt)));
      yl = ye + (-1 * inner) * ext * tn; yr = ye + (1 * inner) * ext * tn;     // left end is the inner end when inner is -1
      dep = R * 0.25 * ca; cy1 = (yl + yr) / 2 + 2 * dep;
      ctx.fillStyle = lidC; ctx.beginPath(); ctx.moveTo(x - ext, top); ctx.lineTo(x - ext, yl); ctx.quadraticCurveTo(x, cy1, x + ext, yr); ctx.lineTo(x + ext, top); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - ext, yl); ctx.quadraticCurveTo(x, cy1, x + ext, yr); ctx.stroke();
    }
    var bl = clamp01(E.bottomLift || 0) * 0.42, b = bl * (1 - ca) + 0.38 * ca;
    if (b > 0.01) {
      ye = y + R - 2 * R * b; dep = R * 0.25 * (-1 + 2 * ca); cy1 = ye + 2 * dep;
      ctx.fillStyle = lidC; ctx.beginPath(); ctx.moveTo(x - ext, bot); ctx.lineTo(x - ext, ye); ctx.quadraticCurveTo(x, cy1, x + ext, ye); ctx.lineTo(x + ext, bot); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - ext, ye); ctx.quadraticCurveTo(x, cy1, x + ext, ye); ctx.stroke();
    }
    if (shut) {
      ctx.fillStyle = lidC; eyeCircle(ctx, x, y, R + 1); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.6, R * 0.3);
      if (happy) { ctx.beginPath(); ctx.moveTo(x - R * 0.62, y + R * 0.32); ctx.quadraticCurveTo(x, y - R * 0.95, x + R * 0.62, y + R * 0.32); ctx.stroke(); }
      else { var q = R * 0.38; ctx.lineWidth = Math.max(1.4, R * 0.24); ctx.beginPath(); ctx.moveTo(x - q, y - q); ctx.lineTo(x + q, y + q); ctx.moveTo(x + q, y - q); ctx.lineTo(x - q, y + q); ctx.stroke(); }
    }
    ctx.restore();
    if (d.ring) { ctx.strokeStyle = ink; ctx.lineWidth = d.ring; eyeCircle(ctx, x, y, R); ctx.stroke(); }
    ctx.restore();
  }
  function drawEyes(ctx, look, E, flip) {
    var set = EYE_DEFS[look.kind];
    if (!set || !E) return;
    set.eyes.forEach(function (d) { drawEye(ctx, d, E, look.lid, flip); });
  }
  SK.drawEyes = drawEyes;

  function brad(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(42,35,80,0.35)'; ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.35, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#d9a83a'; ctx.strokeStyle = '#7a5a14'; ctx.lineWidth = r * 0.28;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f3d777'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 6.2832); ctx.fill();
  }

  /* Draw the whole character. lay = {cx, by, u}: the base point (50, base) lands at pixel cx, by and one art unit is u pixels.
     sc = scene {pose, move, dx, dy, rot, sx, sy, emote: {id, k}}. st = style {edge: bool}. */
  function drawChar(ctx, look, sc, lay, st) {
    var def = look.def, pose = withMove(SK.normPose(def, sc.pose || {}), sc.move || 'none');
    pose.jit = sc.jit || pose.jit;
    var u = lay.u, edgePx = (st && st.edge) ? Math.max(1, lay.u * 1.0) : 0;
    var back = (sc.sx !== undefined && sc.sx < 0);
    ctx.save();
    ctx.translate(lay.cx, lay.by);
    ctx.scale(u, u);
    if (sc.dx || sc.dy) ctx.translate(sc.dx || 0, -(sc.dy || 0));
    if (sc.rot) ctx.rotate(sc.rot * D2R);
    ctx.scale(sc.sx === undefined ? 1 : sc.sx, sc.sy === undefined ? 1 : sc.sy);
    ctx.translate(0, -pose.hop * 32);
    ctx.rotate(pose.lean * D2R);
    ctx.scale(pose.sx, pose.sy * Math.cos(Math.min(80, Math.abs(pose.bend)) * D2R));
    ctx.translate(-50, -def.base);
    var eo = edgePx / u;        // edge offset in output pixels, kept steady whatever the squash (approximate in unit space)
    var o = { edge: edgePx, back: back };
    var order = 0, i, id;
    for (i = 0; i < def.parts.length; i++) {
      id = def.parts[i];
      if (!look.parts[id]) continue;
      ctx.save();
      partXform(ctx, id, def, pose, id === 'head' ? 0 : order++);
      drawCut(ctx, look.parts[id], 50, 50, 100, 100, o);
      if (id === 'head' && !back && sc.eyes) SK.drawEyes(ctx, look, sc.eyes, !!def.side && pose.look > 0);
      ctx.restore();
    }
    if (!back) {
      if (st && st.edge && def.brads) def.brads.forEach(function (b) { brad(ctx, b[0], b[1], 2.1); });
      // worn and held things ride on the part that carries their anchor
      var order2 = {}, k2 = 0;
      def.parts.forEach(function (pid) { order2[pid] = pid === 'head' ? 0 : k2++; });
      var place = function (slot, cut, w, h, ref, ox, oy) {
        var an = def.anchors[slot]; if (!an || !cut) return;
        ctx.save();
        if (an.part !== 'body' && look.parts[an.part]) partXform(ctx, an.part, def, pose, order2[an.part]);
        drawCut(ctx, cut, an.x + (50 - ref[0]) / 100 * w + (ox || 0), an.y - (ref[1] - 50) / 100 * h + (oy || 0), w, h, { edge: edgePx });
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
      // the emote, popped above the head
      var em = sc.emote, ecut = em ? (em.id === (look.sel.emote || '') && look.emote ? look.emote : SK.emoteCut(em.id)) : null;
      if (em && ecut && em.k > 0.01) {
        var sz = 34 * (em.s || 1) * em.k, ht = def.headTop;
        drawCut(ctx, ecut, ht[0] + (em.x || 0) * 55, ht[1] - 4.7 - sz / 2, sz, sz, { edge: edgePx });
      }
    }
    ctx.restore();
  }
  SK.drawChar = drawChar;

  /* paper confetti: phase 0..1 loops seamlessly */
  var CONF = ['#fff3a8', '#c9edc2', '#c6e0f7', '#e0d0f3', '#f9cddd', '#fddcb2'];
  function confetti(ctx, N, phase) {
    var n = 26, i;
    for (i = 0; i < n; i++) {
      var s1 = ((i * 97) % 101) / 101, s2 = ((i * 53) % 89) / 89, s3 = ((i * 31) % 43) / 43;
      var y = ((s2 + phase) % 1) * N * 1.15 - N * 0.08, x = s1 * N + Math.sin((phase + s3) * 6.2832 * 2) * N * 0.03;
      var sz = N * (0.026 + s3 * 0.02), r = (phase * 360 * (i % 2 ? 1 : -1) + i * 40) * D2R;
      ctx.save(); ctx.translate(x, y); ctx.rotate(r);
      ctx.fillStyle = 'rgba(42,35,80,0.3)'; ctx.fillRect(-sz / 2 + sz * 0.18, -sz * 0.3 + sz * 0.18, sz, sz * 0.6);
      ctx.fillStyle = CONF[i % CONF.length]; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, N * 0.004);
      ctx.fillRect(-sz / 2, -sz * 0.3, sz, sz * 0.6); ctx.strokeRect(-sz / 2, -sz * 0.3, sz, sz * 0.6);
      ctx.restore();
    }
  }

  /* ---------- the whole sticker: character, caption and bubble, then the die-cut ---------- */
  var bubbleCache = {};
  function bubbleCanvas(text, shape, tail) {
    var key = shape + '|' + (tail || 'down') + '|' + text;
    if (!bubbleCache[key]) {
      var keys = Object.keys(bubbleCache); if (keys.length > 12) delete bubbleCache[keys[0]];
      bubbleCache[key] = DP.bubbleCanvas({ shape: shape || 'speech', text: text, color: '#ffffff', tail: tail || 'down' });
    }
    return bubbleCache[key];
  }
  function fitText(ctx, text, maxW, maxPx) {
    var px = maxPx;
    for (; px > 10; px -= 2) { ctx.font = '700 ' + px + 'px ' + FONT; if (ctx.measureText(text).width <= maxW) break; }
    return px;
  }
  /* the caption strip: a paper label with a cardboard edge */
  function drawCaption(ctx, N, text, y0, h, st) {
    ctx.font = '700 ' + h * 0.5 + 'px ' + FONT;
    var px = fitText(ctx, text, N * 0.8, h * 0.56), tw = ctx.measureText(text).width, w = Math.min(N * 0.92, tw + h * 0.9), x = (N - w) / 2;
    if (st.edge) { ctx.fillStyle = CARD; rr(ctx, x + N * 0.006, y0 + N * 0.006, w, h, h * 0.2); ctx.fill(); }
    ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, N * 0.006);
    rr(ctx, x, y0, w, h, h * 0.2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, N / 2, y0 + h * 0.54);
    if (st.edge) { brad(ctx, x + h * 0.22, y0 + h * 0.5, h * 0.07); brad(ctx, x + w - h * 0.22, y0 + h * 0.5, h * 0.07); }
  }

  /* where the character goes inside a square of N px */
  function layoutFor(N, look, o) {
    var def = look.def;
    var capH = o.caption ? N * 0.17 : 0, bubH = o.bubble ? N * 0.3 : 0;
    var topU = def.headTop[1] - (o.emote ? 40 : 4) - (o.lift || 0), botU = def.base + 3;
    var y0 = N * 0.035 + bubH, y1 = N * 0.965 - capH - N * (o.caption ? 0.01 : 0);
    var u = Math.min((y1 - y0) / (botU - topU), N * 0.86 / 108);
    var by = y1 - (botU - def.base) * u;
    return { cx: N / 2, by: by, u: u, capH: capH, bubH: bubH, capY: N * 0.965 - capH, y0: y0 };
  }

  var RINGS = 30;
  function dilate(src, r, out) {
    var c = out.getContext('2d'), W = out.width, H = out.height, k, a;
    if (r > 0.5) {
      for (var ring = 0; ring < 2; ring++) {
        var rad = ring ? r * 0.6 : r;
        for (k = 0; k < RINGS; k++) { a = k / RINGS * 6.2832; c.drawImage(src, Math.cos(a) * rad, Math.sin(a) * rad); }
      }
    }
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  }

  /* comp is an N x N canvas holding the loose pieces. Adds the die-cut, the cardboard edge and the paper shadow. Returns the work canvas 'out'. */
  function finish(comp, N, st) {
    var out = work('out' + N, N, N), c = out.getContext('2d');
    var r = st.outline === 'thick' ? N * 0.03 : (st.outline === 'thin' ? N * 0.012 : 0);
    var sh = st.shadow ? Math.max(2, N * 0.014) : 0, ed = (st.edge && r > 0) ? Math.max(2, N * 0.008) : 0;
    if (r > 0 || sh > 0) {
      var mask = work('mask' + N, N, N);
      dilate(comp, r, mask);
      if (sh > 0 || ed > 0) {
        var tint = work('tint' + N, N, N), t = tint.getContext('2d');
        if (sh > 0) {
          t.drawImage(mask, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = 'rgba(42,35,80,0.32)'; t.fillRect(0, 0, N, N);
          c.drawImage(tint, sh + ed, sh + ed);
          t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, N, N);
        }
        if (ed > 0) {
          t.drawImage(mask, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = CARD; t.fillRect(0, 0, N, N);
          t.globalCompositeOperation = 'source-atop'; stripes(t, N, N, Math.max(4, N * 0.016), Math.max(1.5, N * 0.006), CARD_DARK);
          c.drawImage(tint, ed, ed);
        }
      }
      if (r > 0) c.drawImage(mask, 0, 0);
    }
    c.drawImage(comp, 0, 0);
    return out;
  }

  /* o: {caption, bubble, bubbleShape, lift, emote(bool: leave room above the head)}; st: {outline, edge, shadow}. Returns the canvas of size N. */
  SK.stickerLayer = function (N, look, sc, st, o) {
    o = o || {};
    var comp = work('comp' + N, N, N), c = comp.getContext('2d');
    var lay = layoutFor(N, look, o);
    if (sc.confetti !== undefined && sc.confetti !== null) confetti(c, N, sc.confetti);
    drawChar(c, look, sc, lay, { edge: st.edge === 'cardboard' ? true : false });
    if (o.bubble) {
      var bc = bubbleCanvas(o.bubble, o.bubbleShape), bw = Math.min(N * 0.94, lay.bubH * 0.98 * bc.width / bc.height), bh = bw * bc.height / bc.width;
      c.drawImage(bc, (N - bw) / 2, N * 0.015 + (lay.bubH - bh) / 2, bw, bh);
    }
    if (o.caption) drawCaption(c, N, o.caption, lay.capY, lay.capH * 0.86, { edge: st.edge === 'cardboard' });
    return finish(comp, N, st);
  };
  SK.finishLayer = finish;

  /* the smallest box around everything drawn, found on a 160 px copy. Returns {x,y,w,h} in the canvas's own pixels. */
  SK.contentBox = function (cv) {
    var s = 160, t = work('bbox', s, s), c = t.getContext('2d');
    c.drawImage(cv, 0, 0, s, s);
    var d = c.getImageData(0, 0, s, s).data, x0 = s, y0 = s, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < s; y++) for (x = 0; x < s; x++) if (d[(y * s + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { x: 0, y: 0, w: cv.width, h: cv.height };
    var k = cv.width / s;
    return { x: Math.max(0, (x0 - 1) * k), y: Math.max(0, (y0 - 1) * k), w: Math.min(cv.width, (x1 - x0 + 3) * k), h: Math.min(cv.height, (y1 - y0 + 3) * k) };
  };

  /* A still sticker, cropped to its art and scaled into size x size with a small margin. Draws on ctx at (x, y). */
  SK.drawSticker = function (ctx, x, y, size, look, sc, st, o) {
    var R = Math.round(size * 1.5);
    var layer = SK.stickerLayer(R, look, sc, st, o), b = SK.contentBox(layer);
    var m = size * 0.03, k = Math.min((size - 2 * m) / b.w, (size - 2 * m) / b.h);
    var dw = b.w * k, dh = b.h * k;
    ctx.drawImage(layer, b.x, b.y, b.w, b.h, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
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
        [[0, 0, 1], [0.8, 0.2, 0.75], [-0.8, 0.25, 0.7], [0.3, -0.4, 0.8]].forEach(function (p) {
          // paper shadow first, then the cloud
        });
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

  /* A frame of a reaction or a sticker: backdrop, then the die-cut layer centered. */
  SK.drawReactionFrame = function (cv, W, H, look, sc, st, o) {
    var ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    SK.drawBackdrop(ctx, W, H, st.backdrop);
    var N = Math.min(W, H), layer;
    if (o && o.still) { SK.drawSticker(ctx, (W - N) / 2, (H - N) / 2, N, look, sc, st, o); return; }
    layer = SK.stickerLayer(N, look, sc, st, o);
    ctx.drawImage(layer, (W - N) / 2, (H - N) / 2 - (H > W ? H * 0.04 : 0));
  };

  /* ---------- the phrase scene: a cardboard tablet showing a VOICE board ---------- */
  function tileText(ctx, text, cx, y, maxW, px) {
    ctx.font = '700 ' + px + 'px ' + FONT;
    while (px > 6 && ctx.measureText(text).width > maxW) { px -= 1; ctx.font = '700 ' + px + 'px ' + FONT; }
    ctx.fillText(text, cx, y);
  }
  /* one tile. press 0..1 (1 = pressed in). */
  function drawTile(ctx, tl, x, y, w, h, press, sc, flat) {
    var d = 3 * sc, rad = w * 0.12, p = press;
    var ox = p * d, oy = p * d;
    if (!flat && p < 0.5) {
      ctx.fillStyle = 'rgba(42,35,80,0.35)'; rr(ctx, x + d, y + d, w, h, rad); ctx.fill();
      ctx.fillStyle = CARD; rr(ctx, x + d * 0.5, y + d * 0.5, w, h, rad); ctx.fill();
    }
    x += ox; y += oy;
    ctx.fillStyle = SK.TYPE_COLORS[tl.type] || '#ffffff';
    ctx.strokeStyle = INK; ctx.lineWidth = (p >= 0.5 ? 3 : 2) * sc;
    rr(ctx, x, y, w, h, rad); ctx.fill(); ctx.stroke();
    var img = tl.sym ? SK.symbolReady(tl.sym) : null, labelH = h * 0.26;
    if (img) {
      var s = Math.min(w * 0.7, h * 0.62);
      ctx.drawImage(img, x + (w - s) / 2, y + h * 0.07, s, s);
    }
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var lab = String(tl.label);
    if (img) tileText(ctx, lab, x + w / 2, y + h - labelH * 0.55, w * 0.9, Math.max(7, w * 0.22));
    else tileText(ctx, lab, x + w / 2, y + h / 2, w * 0.86, Math.max(9, w * 0.3));
  }

  /* P comes from SK.phraseState. Draws everything for one frame. */
  SK.drawPhrase = function (cv, W, H, look, P, st) {
    var ctx = cv.getContext('2d'), L = P.L, sc = L.sc;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    SK.drawBackdrop(ctx, W, H, st.backdrop);
    var T = L.tablet, d = 4 * sc, i;
    // tablet: shadow, cardboard edge, dark bezel, cream screen
    if (st.shadow) { ctx.fillStyle = 'rgba(42,35,80,0.3)'; rr(ctx, T.x + d * 2, T.y + d * 2, T.w, T.h, T.r); ctx.fill(); }
    if (st.edge === 'cardboard') {
      ctx.fillStyle = CARD; rr(ctx, T.x + d, T.y + d, T.w, T.h, T.r); ctx.fill();
      ctx.save(); rr(ctx, T.x + d, T.y + d, T.w, T.h, T.r); ctx.clip(); ctx.translate(T.x, T.y); stripes(ctx, T.w + d * 2, T.h + d * 2, 8 * sc, 2.4 * sc, CARD_DARK); ctx.restore();
    }
    ctx.fillStyle = INK; rr(ctx, T.x, T.y, T.w, T.h, T.r); ctx.fill();
    var S = L.screen;
    ctx.fillStyle = PAPER; rr(ctx, S.x, S.y, S.w, S.h, S.r); ctx.fill();
    if (st.edge === 'cardboard') { brad(ctx, T.x + T.w / 2, T.y + T.h - (T.h - (S.y - T.y) - S.h) / 2, 3.2 * sc); }
    // sentence bar
    var B = L.bar;
    ctx.fillStyle = P.lit ? '#fff3a8' : '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = (P.lit ? 3.5 : 2.5) * sc;
    rr(ctx, B.x, B.y, B.w, B.h, B.r); ctx.fill(); ctx.stroke();
    // tiles
    for (i = 0; i < L.tiles.length; i++) {
      var tl = L.tiles[i], pr = P.press[i] || 0;
      drawTile(ctx, P.tiles[i], tl.x, tl.y, tl.w, tl.h, pr, sc);
      if (P.ring && P.ring.tile === i) {
        ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, (4 - 3 * P.ring.k) * sc);
        ctx.beginPath(); ctx.arc(tl.x + tl.w / 2 + 3 * sc, tl.y + tl.h / 2 + 3 * sc, tl.w * (0.5 + 0.3 * P.ring.k), 0, 6.2832); ctx.stroke();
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
      drawTile(ctx, P.tiles[ch.tile], x, y, w, h, 0, sc, true);
    }
    // the model
    if (look) {
      var N = Math.round(L.charN), layer = SK.stickerLayer(N, look, P.scene, { outline: 'thin', edge: st.edge, shadow: false }, { lift: 18, emote: !!P.scene.emote });
      ctx.drawImage(layer, P.charX - N / 2, L.charTop);
    }
    // the phrase in a speech bubble when asked
    if (P.bubble) {
      var bc = bubbleCanvas(P.bubble, 'speech', 'left'), room = H - (L.tablet.y + L.tablet.h) - 6 * sc;
      var bw = Math.min(W * 0.52, room * 1.05 * bc.width / bc.height), bh = bw * bc.height / bc.width;
      ctx.drawImage(bc, W - bw - 6 * sc, H - bh - 4 * sc, bw, bh);
    }
  };
})();
