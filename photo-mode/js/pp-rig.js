/* DIBS Puppet Studio: the puppet model, the controller and keyboard input, and the frame renderer.
   Plain ES5 in an IIFE. Nothing is fetched.
   A puppet's whole picture is one small array of numbers (PP.FIELDS), so a take is just those arrays at 30 frames a second, and a live frame,
   a playback frame and an exported frame are all drawn by the same function (PP.drawFrame), which is why they match. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, PP = window.PP = window.PP || {};
  var A = SK.A, D2R = Math.PI / 180;
  PP.FPS = 30;
  PP.STEP = 1 / 60;                                    // the simulation runs in fixed 1/60 s steps; every second step is one take frame

  /* ---------- the numbers that make a picture ---------- */
  /* x stage position -1..1, z depth 0.8..1.1, face -1 left or 1 right, head tilt deg, look -1..1, px py pupils -1..1, lid 0 open..1 shut, mouth 0..1,
     wa wb wing angles deg (the one on screen left, the one on screen right), hop = phase 0..1 of a hop or -1, ph walk phase in steps, walk 0..1 how much it walks,
     lean deg, bend deg, em = emote number (0 none), emt = seconds since the emote started,
     lift = extra height of a dance hop 0..1, spin = how far round a dance spin is 0..1 (0 none) */
  PP.FIELDS = ['x', 'z', 'face', 'head', 'look', 'px', 'py', 'lid', 'mouth', 'wa', 'wb', 'hop', 'ph', 'walk', 'lean', 'bend', 'em', 'emt', 'lift', 'spin'];
  PP.EMOTES = ['heart', 'steam', 'laugh', 'question', 'tears'];       // em = index + 1
  PP.EMOTE_NAMES = { heart: 'Love', steam: 'Mad', laugh: 'Laugh', question: 'Confused', tears: 'Sad' };
  PP.B_CYCLE = ['heart', 'steam', 'laugh', 'question'];
  PP.newState = function () { return { x: 0, z: 1, face: -1, head: 0, look: 0, px: 0, py: 0, lid: 0, mouth: 0, wa: 0, wb: 0, hop: -1, ph: 0, walk: 0, lean: 0, bend: 0, em: 0, emt: 0, lift: 0, spin: 0 }; };
  PP.toArray = function (ps) {
    var o = [], i, v;
    for (i = 0; i < PP.FIELDS.length; i++) { v = ps[PP.FIELDS[i]]; o.push(Math.round(v * 1000) / 1000); }
    return o;
  };
  PP.fromArray = function (a) { var o = {}, i; for (i = 0; i < PP.FIELDS.length; i++) o[PP.FIELDS[i]] = a[i] || 0; return o; };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(cur, target, dt, tau) { return cur + (target - cur) * (1 - Math.exp(-dt / tau)); }

  /* ---------- looks (the cardboard pieces of each character), loaded once ---------- */
  var looks = {};
  PP.lookKey = function (kind, color, extra) { return kind + ':' + (color || 0) + (extra ? '|' + extra : ''); };
  PP.loadLooks = function (list) {
    var jobs = [SK.preloadEmotes(PP.EMOTES)];
    list.forEach(function (s) {
      var key = PP.lookKey(s.kind, s.color, s.lx);
      if (!looks[key]) jobs.push(SK.loadLook(s.sel ? { kind: s.kind, color: s.color || 0, hat: s.sel.hat, neck: s.sel.neck, hold: s.sel.hold, pointer: s.sel.pointer } : { kind: s.kind, color: s.color || 0 }).then(function (l) { looks[key] = l; }));
    });
    return Promise.all(jobs);
  };
  PP.look = function (kind, color, extra) { return looks[PP.lookKey(kind, color, extra)] || null; };

  /* ---------- the scene of one puppet, from its numbers ---------- */
  var EYE_FROM_EMOTE = { heart: 'hearts', steam: 'squint', laugh: 'happy', question: 'up', tears: 'sad' };
  PP.sceneOf = function (look, ps, tsec) {
    var def = look.def, side = !!def.side, mir = (side && ps.face > 0) ? -1 : 1, s = A.base(), walk = ps.walk, st = Math.sin(ps.ph * Math.PI * 2), bob = Math.abs(st);
    var lookCs = ps.look * mir;
    s.pose.head = ps.head * mir;
    s.pose.look = side ? (lookCs > 0.35 ? 1 : 0) : clamp(lookCs, -1, 1);
    s.pose.lean = (ps.lean + (ps.face > 0 ? 1 : -1) * 4 * walk) * mir;
    s.pose.bend = ps.bend;
    s.pose.wingA = ps.wa; s.pose.wingB = ps.wb;
    var hopAmp = 0, hs = 1, hx = 1, hb = 0;
    if (ps.hop >= 0) { var h = A.hopAt(ps.hop); hopAmp = 0.55 * h.h; hs = h.sy; hx = h.sx; hb = h.bend; s.pose.wingA += 26 * h.h; s.pose.wingB += 26 * h.h; }
    s.pose.hop = hopAmp + 0.11 * walk * bob + (ps.lift || 0);                      // a small bounce on every step
    s.pose.bend += hb;
    s.sx = hx * (1 + 0.035 * walk * st); s.sy = hs * (1 - 0.03 * walk * bob);   // the body squashes left and right as each foot lands
    if (ps.spin > 0) s.sx *= (Math.cos(ps.spin * Math.PI * 2) || 0.001);   // a dance spin: the card turns, its back reads fine
    s.rot = 3.6 * walk * st * mir;                                // and sways
    var b = A.breathOf((tsec / 2.7) % 1, 1) * (1 - 0.7 * walk);
    s.dy += 0.9 * b; s.sy *= 1 + 0.011 * b;
    // eyes
    var e = A.eyeNew(); e.blink = false;
    e.open = clamp(1 - ps.lid, 0, 1);
    if (ps.spin > 0 && Math.abs(s.sx) < 0.55) e.open = 0.05;
    e.pupilDX = clamp(ps.px + 0.3 * ps.look, -1, 1) * mir; e.pupilDY = ps.py;
    var emoteId = ps.em > 0 ? PP.EMOTES[ps.em - 1] : null;
    if (emoteId) {
      var k = ps.emt < 0.22 ? A.outBack(ps.emt / 0.22) : (ps.emt > 2.05 ? Math.max(0, 1 - (ps.emt - 2.05) / 0.25) : 1);
      var cy = ps.emt * 1.2 * Math.PI * 2;
      if (k > 0.01) {
        s.emote = { id: emoteId, k: k, s: 1 + 0.055 * Math.sin(cy), y: 1.7 * Math.sin(cy + 1.3) };
        var pr = SK.eyePreset(EYE_FROM_EMOTE[emoteId] || 'open');
        if (pr.shape !== 'normal') { e.shape = pr.shape; if (pr.shape === 'heart') e.pupilDX = 0; }
        else if (emoteId === 'tears' || emoteId === 'steam') {
          e.open = Math.min(e.open, pr.open === undefined ? 1 : pr.open); e.topTilt = pr.topTilt || 0; e.bottomLift = pr.bottomLift || 0;
          if (emoteId === 'tears') e.pupilDY = Math.max(e.pupilDY, 0.7);
        } else if (emoteId === 'question') {
          e.L = { open: Math.min(e.open, 0.8), topTilt: 14, brow: { lift: -0.2, tilt: 14 } }; e.R = { open: Math.min(1.1, e.open * 1.12), brow: { lift: 0.9, tilt: -8 } };
          e.pupilDY = Math.min(e.pupilDY, -0.45);
        }
      }
    }
    s.eyes = e;
    s.mouth = { open: clamp(ps.mouth, 0, 1) };
    return { sc: s, mir: mir };
  };

  /* ---------- the stage: where a puppet stands and how big it is ---------- */
  var STYLE = { outline: 'thick', edge: 'cardboard', shadow: true, brads: true };
  PP.unitFor = function (W, H) { return Math.min(W * 0.62, H * 0.5) / 100; };
  /* depth: z (0.8 far .. 1.1 near) puts the feet at a height on the floor, and a prop's base y says the same thing the other way round, so puppets and props sort and scale alike */
  PP.depthY = function (z) { return 0.86 + (z - 1) * 0.3; };
  PP.zOfY = function (y) { return 1 + (y - 0.86) / 0.3; };
  /* x is -1..1 on stage; the script engine (ep-script.js) uses values past that, up to 6, to stand a puppet off stage */
  PP.place = function (W, H, ps) {
    var u = PP.unitFor(W, H) * ps.z, half = 50 * u;
    var range = Math.max(0, W / 2 - half * 0.9);
    return { u: u, cx: W / 2 + clamp(ps.x, -6, 6) * range, by: H * PP.depthY(ps.z) };
  };
  /* one puppet as a die-cut cardboard layer. Returns { cv, x, y } for drawImage. The canvas belongs to the pool and is only good until the next call of the same size. */
  PP.puppetLayer = function (W, H, slot, tsec, clip) {
    var look = PP.look(slot.kind, slot.color, slot.lx); if (!look) return null;   // slot.lx: optional key of a look with a costume (the Memes page)
    var pl = PP.place(W, H, slot.ps), u = pl.u, Lw = Math.ceil(156 * u), Lh = Math.ceil(172 * u), sc = PP.sceneOf(look, slot.ps, tsec);
    var gx = Math.round(pl.cx - Lw / 2), gy = Math.round(pl.by - (Lh - 18 * u)), ox = 0, oy = 0, cw = Lw, ch = Lh, pads = SK.padsFor(Math.min(W, H), STYLE);
    if (clip) {   // only the part of the puppet that lands in the crop (and a margin for the die-cut): a close shot is much cheaper to draw
      var m = Math.ceil(pads.r + pads.ed + pads.sh) + 3;
      var x0 = Math.max(0, clip.x - m - gx), y0 = Math.max(0, clip.y - m - gy), x1 = Math.min(Lw, clip.x + clip.w + m - gx), y1 = Math.min(Lh, clip.y + clip.h + m - gy);
      if (x1 <= x0 || y1 <= y0) return null;
      ox = x0; oy = y0; cw = x1 - x0; ch = y1 - y0;
    }
    if (slot.mod) slot.mod(sc.sc, { gx: gx, gy: gy, ox: ox, oy: oy, u: u, mir: sc.mir });   // optional per slot hook (the Memes page: eye presets, emotes, a pointer)
    var comp = SK.workCanvas('ppcomp' + cw + 'x' + ch, cw, ch), c = comp.getContext('2d');
    if (sc.mir < 0) c.setTransform(-1, 0, 0, 1, Lw - ox, -oy); else c.setTransform(1, 0, 0, 1, -ox, -oy);
    SK.drawChar(c, look, sc.sc, { cx: Lw / 2, by: Lh - 18 * u, u: u }, { brads: true });
    c.setTransform(1, 0, 0, 1, 0, 0);
    var out;
    if (PP.fast && Math.max(W, H) <= PP.fastMax) out = fastFinish(comp, cw, ch, pads);   // the live preview: fewer samples, same look
    else out = SK.finishLayer(comp, cw, ch, STYLE, pads);
    return { cv: out, x: gx + ox, y: gy + oy };
  };
  PP.fastMax = 1100;                                    // the quick die-cut is used up to this long side (the Episodes page raises it for a "Fast" export)
  PP.fast = true;
  /* the die-cut for a finished composition: the quick one in the live preview, the full one for exports */
  PP.finishLayer = function (comp, Lw, Lh, pads, live) { return live ? fastFinish(comp, Lw, Lh, pads) : SK.finishLayer(comp, Lw, Lh, STYLE, pads); };
  /* the die-cut with fewer outline samples than SK.finishLayer, for the live preview only. Exports use SK.finishLayer. */
  function fastFinish(comp, W, H, p) {
    var out = SK.workCanvas('ppout' + W + 'x' + H, W, H), c = out.getContext('2d'), mask = SK.workCanvas('ppmask' + W + 'x' + H, W, H), m = mask.getContext('2d'), k, a, n = 12;
    for (k = 0; k < n; k++) { a = k / n * 6.2832; m.drawImage(comp, Math.cos(a) * p.r, Math.sin(a) * p.r); }
    m.drawImage(comp, 0, 0);
    m.globalCompositeOperation = 'source-in'; m.fillStyle = '#ffffff'; m.fillRect(0, 0, W, H); m.globalCompositeOperation = 'source-over';
    SK.paperLayers(c, mask, W, H, p);
    c.drawImage(mask, 0, 0); c.drawImage(comp, 0, 0);
    return out;
  }

  /* The Episodes page keeps each finished puppet layer while its numbers stay the same, so a puppet that is only swaying a little is cut once, not 30 times a second.
     PP.layerCache is null (off) everywhere else (Puppet Studio, Stickers, Memes and the "Best" export never use it). Turn it on with PP.layerCache = PP.newLayerCache().
     While it is on, the numbers are rounded to steps too small to see (half a degree to a degree, a pixel or two of position, an eighth of a mouth) and the breathing
     moves in 16 steps, so the same look comes round again and again. */
  var QSTEP = { x: 0.004, z: 0.003, head: 1, look: 0.06, px: 0.08, py: 0.08, lid: 0.08, mouth: 0.125, wa: 1, wb: 1, lean: 1, bend: 1, walk: 0.04, ph: 0.01 };
  PP.newLayerCache = function (maxBytes) { return { max: maxBytes || 160e6, bytes: 0, map: {}, order: [], hits: 0, misses: 0 }; };
  PP.layerCache = null;
  var rawLayer = PP.puppetLayer;
  PP.puppetLayer = function (W, H, slot, tsec, clip) {
    var lc = PP.layerCache;
    if (!lc) return rawLayer(W, H, slot, tsec, clip);
    var ps = slot.ps, q = Math.round((((tsec / 2.7) % 1) + 1) % 1 * 16) % 16, qs = {}, i, f, st, v, key = slot.kind + ':' + (slot.color || 0) + (slot.lx ? '|' + slot.lx : '') + '|' + W + 'x' + H + '|' + (PP.fast ? 'f' : 'q') + '|' + q + '|' + (clip ? clip.x + ',' + clip.y + ',' + clip.w + ',' + clip.h : '') + '|' + (slot.mod ? 'm' : '');
    for (i = 0; i < PP.FIELDS.length; i++) { f = PP.FIELDS[i]; v = ps[f]; st = QSTEP[f]; if (st) v = Math.round(v / st) * st; qs[f] = v; key += ',' + (st ? Math.round(v / st) : v); }
    var hit = lc.map[key];
    if (hit) { lc.hits++; return hit; }
    lc.misses++;
    var L = rawLayer(W, H, { kind: slot.kind, color: slot.color, lx: slot.lx, mod: slot.mod, ps: qs }, q / 16 * 2.7, clip); if (!L) return null;
    var own = document.createElement('canvas'); own.width = L.cv.width; own.height = L.cv.height; own.getContext('2d').drawImage(L.cv, 0, 0);
    var ent = { cv: own, x: L.x, y: L.y, bytes: own.width * own.height * 4 };
    if (!slot.mod) {
      lc.map[key] = ent; lc.order.push(key); lc.bytes += ent.bytes;
      while (lc.bytes > lc.max && lc.order.length > 1) { var k = lc.order.shift(), old = lc.map[k]; if (old) { lc.bytes -= old.bytes; delete lc.map[k]; } }
    }
    return ent;
  };

  /* backdrops: Classroom, City, a second city, Green screen, Transparent. Drawn once per size and kept. */
  PP.BACKDROPS = [{ id: 'classroom', name: 'Classroom' }, { id: 'skyline', name: 'City' }, { id: 'lline', name: 'City on the L' },
    { id: 'chi-bean', name: 'Bean park' }, { id: 'chi-beach', name: 'Beach' }, { id: 'chi-pier', name: 'Pier' }, { id: 'chi-river', name: 'River' }, { id: 'chi-fountain', name: 'Fountain' }, { id: 'chi-twoflat', name: 'Two-flat' },
    { id: 'green', name: 'Green screen' }, { id: 'none', name: 'Transparent' }];
  PP.GREEN = '#00B140';
  /* the frame itself (wall, floor, props and puppets) is drawn by PP.drawFrame in pp-set.js */

  /* ---------- live puppets ---------- */
  PP.newSlot = function (kind, color) {
    return { kind: kind, color: color || 0, ps: PP.newState(), mode: 'face', blinkAt: 1.5 + Math.random() * 2, blinkT: -1, emoteI: 0, tick: 0, lastVoice: 0 };
  };
  /* Advance one puppet by dt seconds. inp = { lx, ly, rx, ry, lt, rt, walk (held), voice 0..1 }. */
  PP.stepSlot = function (sl, inp, dt) {
    var ps = sl.ps, face = sl.mode === 'face', walking = !!inp.walk, lx = inp.lx, ly = inp.ly, rx = inp.rx, ry = inp.ry, side = !!DP.PUPPETS[sl.kind].side, k;
    sl.tick += dt;
    // walking: the left stick moves the puppet across the stage and in and out of the scene
    var mv = 0;
    if (walking) {
      ps.x = clamp(ps.x + lx * 0.58 * dt, -1, 1);
      ps.z = clamp(ps.z + ly * 0.3 * dt, 0.8, 1.1);
      if (lx > 0.2) ps.face = 1; else if (lx < -0.2) ps.face = -1;
      mv = clamp(Math.hypot(lx, ly * 0.5), 0, 1);
    }
    var gait = walking && mv > 0.12 ? 1 : 0;
    ps.walk = smooth(ps.walk, gait, dt, 0.09);
    if (gait) ps.ph += mv * 1.25 * dt; else if (ps.walk > 0.02) ps.ph += 0.9 * dt;   // finish the step
    // the head, the eyes and the arms
    var tHead = 0, tLook = 0, tLean = 0, tBend = 0, tPx = 0, tPy = 0, tWa = 0, tWb = 0;
    if (!walking) {
      if (face) { tHead = lx * 22; tLook = lx; tLean = lx * 3; tBend = Math.max(0, ly) * 15; tHead += Math.min(0, ly) * 4; tPx = rx; tPy = ry; }
      else { tWa = arm(-lx, ly); tWb = arm(rx, ry); }
    } else { tPx = rx; tPy = ry; }
    if (!face && !walking) { tPx = 0; tPy = 0; }
    ps.head = smooth(ps.head, tHead, dt, 0.07); ps.look = smooth(ps.look, tLook, dt, 0.08); ps.lean = smooth(ps.lean, tLean, dt, 0.09); ps.bend = smooth(ps.bend, tBend, dt, 0.08);
    ps.px = smooth(ps.px, tPx, dt, 0.035); ps.py = smooth(ps.py, tPy, dt, 0.035);
    ps.wa = smooth(ps.wa, tWa, dt, 0.05); ps.wb = smooth(ps.wb, tWb, dt, 0.05);
    // the mouth: the trigger and the voice, whichever is more open
    var m = Math.max(inp.rt, inp.voice || 0);
    ps.mouth = smooth(ps.mouth, m, dt, m > ps.mouth ? 0.03 : 0.07);
    // the lids: the left trigger, plus a blink now and then while it is not touched
    var lid = inp.lt;
    if (inp.lt < 0.05) {
      if (sl.blinkT < 0 && sl.tick > sl.blinkAt) sl.blinkT = 0;
      if (sl.blinkT >= 0) { sl.blinkT += dt; var q = sl.blinkT / 0.2; if (q >= 1) { sl.blinkT = -1; sl.blinkAt = sl.tick + 2.2 + Math.random() * 3.2; } else lid = Math.max(lid, Math.sin(q * Math.PI)); }
    }
    ps.lid = smooth(ps.lid, lid, dt, lid > ps.lid ? 0.025 : 0.05);
    if (ps.hop >= 0) { ps.hop += dt / 0.75; if (ps.hop >= 1) ps.hop = -1; }
    if (ps.em > 0) { ps.emt += dt; if (ps.emt > 2.3) { ps.em = 0; ps.emt = 0; } }
    void side; void k;
  };
  /* the angle of an arm from where the stick points: down = rest, out = sideways, up = straight up. out is positive away from the body. */
  function arm(out, down) {
    var mag = Math.hypot(out, down);
    if (mag < 0.25) return 0;
    var a = Math.atan2(out, down) / D2R;
    return clamp(a, 0, 165) * clamp((mag - 0.25) / 0.4, 0, 1);
  }
  PP.hop = function (sl) { if (sl.ps.hop < 0) sl.ps.hop = 0; };
  PP.emote = function (sl, id) { var i = PP.EMOTES.indexOf(id); if (i < 0) return; sl.ps.em = i + 1; sl.ps.emt = 0; };
  PP.nextEmote = function (sl) { sl.emoteI = (sl.emoteI + 1) % PP.B_CYCLE.length; PP.emote(sl, PP.B_CYCLE[sl.emoteI]); };
  PP.recenter = function (sl) { sl.ps.x = 0; sl.ps.z = 1; };
  PP.resetEyes = function (sl) { sl.ps.px = 0; sl.ps.py = 0; sl.ps.lid = 0; };

  /* ---------- the controller ---------- */
  /* Xbox standard mapping: buttons 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 L3, 11 R3, 12 up, 13 down, 14 left, 15 right. axes 0 1 left stick, 2 3 right stick. */
  PP.ACTIONS = [
    { id: 'hop', name: 'Hop', def: 0 }, { id: 'emote', name: 'Emote', def: 1 }, { id: 'walk', name: 'Hold to walk', def: 2 }, { id: 'toggle', name: 'Face or arms', def: 3 },
    { id: 'prev', name: 'Previous character', def: 4 }, { id: 'next', name: 'Next character', def: 5 },
    { id: 'blink', name: 'Blink (trigger)', def: 6 }, { id: 'mouth', name: 'Mouth (trigger)', def: 7 },
    { id: 'backdrop', name: 'Next backdrop', def: 8 }, { id: 'record', name: 'Record or stop', def: 9 }, { id: 'recenter', name: 'Recenter puppet', def: 10 }, { id: 'reseteyes', name: 'Reset eyes', def: 11 },
    { id: 'eup', name: 'Love', def: 12 }, { id: 'edown', name: 'Sad', def: 13 }, { id: 'eleft', name: 'Confused', def: 14 }, { id: 'eright', name: 'Laugh', def: 15 },
    /* dance mode: these take over the face buttons and the D-pad, and R3 and L3 */
    { id: 'dstep', name: 'Dance: Step', def: 0, dance: 1 }, { id: 'dspin', name: 'Dance: Spin', def: 1, dance: 1 }, { id: 'darms', name: 'Dance: Arms up', def: 2, dance: 1 }, { id: 'dhop', name: 'Dance: Hop', def: 3, dance: 1 },
    { id: 'dwiggle', name: 'Dance: Wiggle', def: 12, dance: 1 }, { id: 'dpoint', name: 'Dance: Point', def: 13, dance: 1 }, { id: 'dclap', name: 'Dance: Clap', def: 14, dance: 1 }, { id: 'dslide', name: 'Dance: Slide', def: 15, dance: 1 },
    { id: 'dtap', name: 'Dance: Tap tempo', def: 11, dance: 1 }, { id: 'dlen', name: 'Dance: Move length (1, 2, 4 beats)', def: 10, dance: 1 }
  ];
  PP.map = {};
  PP.ACTIONS.forEach(function (a) { PP.map[a.id] = a.def; });
  var MAP_KEY = 'dibs-puppet-map';
  PP.loadMap = function () { try { var m = JSON.parse(localStorage.getItem(MAP_KEY) || 'null'); if (m) for (var k in m) if (k in PP.map && typeof m[k] === 'number') PP.map[k] = m[k]; } catch (e) {} };
  PP.saveMap = function () { try { localStorage.setItem(MAP_KEY, JSON.stringify(PP.map)); } catch (e) {} };
  PP.resetMap = function () { PP.ACTIONS.forEach(function (a) { PP.map[a.id] = a.def; }); try { localStorage.removeItem(MAP_KEY); } catch (e) {} };
  PP.BUTTON_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox'];

  /* keyboard stand-in for a controller (no controller, a laptop, tests) */
  PP.KEYS = [
    ['W A S D', 'Left stick: head turn and tilt, or the left arm'], ['Arrow keys', 'Right stick: eyes, or the right arm'], ['Space (hold)', 'Mouth'], ['Z (hold)', 'Blink'],
    ['X (hold)', 'Walk: A and D walk, W and S go back and forward'], ['F', 'Switch between face and arms'], ['H', 'Hop'], ['E', 'Emote (cycles love, mad, laugh, confused)'],
    ['1 2 3 4', 'Love, laugh, sad, confused'], ['1 to 8 in dance mode', 'Step, spin, arms up, hop, wiggle, point, clap, slide'], ['T and G in dance mode', 'Tap tempo, and the move length (1, 2 or 4 beats)'], ['[ and ]', 'Previous and next character'], ['R', 'Record or stop'], ['N', 'Next backdrop'], ['C', 'Recenter the puppet'], ['V', 'Reset the eyes']
  ];
  var kd = {}, kEdge = {};
  var KMAP = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'u', ArrowDown: 'dn', ArrowLeft: 'l', ArrowRight: 'r', Space: 'mouth', KeyZ: 'blink', KeyX: 'walk' };
  var KDANCE = { Digit1: 'dstep', Digit2: 'dspin', Digit3: 'darms', Digit4: 'dhop', Digit5: 'dwiggle', Digit6: 'dpoint', Digit7: 'dclap', Digit8: 'dslide', KeyT: 'dtap', KeyG: 'dlen' };
  var KPRESS = { KeyF: 'toggle', KeyH: 'hop', KeyE: 'emote', Digit1: 'eup', Digit2: 'eright', Digit3: 'edown', Digit4: 'eleft', BracketLeft: 'prev', BracketRight: 'next', KeyR: 'record', KeyN: 'backdrop', KeyC: 'recenter', KeyV: 'reseteyes' };
  PP.keyboardOn = true;
  window.addEventListener('keydown', function (e) {
    var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var c = e.code;
    if (KMAP[c]) { kd[KMAP[c]] = true; if (c === 'Space' || c.indexOf('Arrow') === 0) e.preventDefault(); }
    if (KPRESS[c] && !e.repeat) { kEdge[KPRESS[c]] = true; e.preventDefault(); }
    if (KDANCE[c] && !e.repeat) { kEdge[KDANCE[c]] = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', function (e) { if (KMAP[e.code]) kd[KMAP[e.code]] = false; });
  window.addEventListener('blur', function () { kd = {}; });
  function kbState() {
    var s = { lx: (kd.d ? 1 : 0) - (kd.a ? 1 : 0), ly: (kd.s ? 1 : 0) - (kd.w ? 1 : 0), rx: (kd.r ? 1 : 0) - (kd.l ? 1 : 0), ry: (kd.dn ? 1 : 0) - (kd.u ? 1 : 0), lt: kd.blink ? 1 : 0, rt: kd.mouth ? 1 : 0, held: { walk: !!kd.walk }, pressed: kEdge };
    kEdge = {};
    return s;
  }
  /* on-screen buttons (touch) feed the same slot */
  PP.touch = { mouth: false, blink: false, hop: false, emote: false };

  var DEAD = 0.13;
  function dz(x, y) {
    var m = Math.hypot(x, y);
    if (m < DEAD) return [0, 0];
    var k = (m - DEAD) / (1 - DEAD) / m; if (m > 1) k = 1 / m;
    return [x * k, y * k];
  }
  var prevBtn = {};
  /* Read every connected pad once. Returns { pads: [state...] } where state = { index, id, lx, ly, rx, ry, lt, rt, held, pressed, raw }, in pad order, plus the keyboard's state. */
  PP.poll = function () {
    var list = [], gps = [], i;
    try { gps = (navigator.getGamepads && navigator.getGamepads()) || []; } catch (e) { gps = []; }
    for (i = 0; i < gps.length; i++) {
      var g = gps[i]; if (!g || !g.connected) { delete prevBtn[i]; continue; }
      var b = g.buttons || [], ax = g.axes || [], pr = prevBtn[i] || [], now = [], j;
      for (j = 0; j < 17; j++) now.push(!!(b[j] && (b[j].pressed || b[j].value > 0.6)));
      var L = dz(ax[0] || 0, ax[1] || 0), R = dz(ax[2] || 0, ax[3] || 0), held = {}, pressed = {}, raw = [];
      PP.ACTIONS.forEach(function (a) { var idx = PP.map[a.id]; held[a.id] = !!now[idx]; if (now[idx] && !pr[idx]) pressed[a.id] = true; });
      for (j = 0; j < 17; j++) raw.push(b[j] ? b[j].value || 0 : 0);
      var lt = b[PP.map.blink] ? (b[PP.map.blink].value || (b[PP.map.blink].pressed ? 1 : 0)) : 0, rt = b[PP.map.mouth] ? (b[PP.map.mouth].value || (b[PP.map.mouth].pressed ? 1 : 0)) : 0;
      prevBtn[i] = now;
      list.push({ index: i, id: g.id || 'Controller', lx: L[0], ly: L[1], rx: R[0], ry: R[1], lt: clamp(lt, 0, 1), rt: clamp(rt, 0, 1), held: held, pressed: pressed, raw: raw, now: now, axes: [L[0], L[1], R[0], R[1]] });
    }
    return { pads: list, kb: kbState() };
  };
  /* wait for the next button press on any pad; resolves the button index. Used by the remap screen. */
  PP.nextButton = function (cancelled) {
    return new Promise(function (resolve) {
      var base = null;
      (function tick() {
        if (cancelled && cancelled()) return resolve(-1);
        var gps = []; try { gps = navigator.getGamepads() || []; } catch (e) {}
        var cur = [], i, j;
        for (i = 0; i < gps.length; i++) if (gps[i]) for (j = 0; j < gps[i].buttons.length; j++) cur[i * 32 + j] = !!(gps[i].buttons[j].pressed || gps[i].buttons[j].value > 0.6);
        if (!base) base = cur;
        else for (i = 0; i < gps.length; i++) if (gps[i]) for (j = 0; j < gps[i].buttons.length; j++) if (cur[i * 32 + j] && !base[i * 32 + j]) return resolve(j);
        base = base.map(function (v, n) { return v && cur[n]; });
        requestAnimationFrame(tick);
      })();
    });
  };
})();
