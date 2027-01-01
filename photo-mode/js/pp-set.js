/* DIBS Puppet Studio: the set. A set is { name, wall, wallPic, floor, floorY, pics, props }.
   This file draws the wall and the floor in flat cut paper, draws a whole frame (wall, floor, back props, puppets and middle props sorted by how far forward
   their feet are, front props), keeps sets in this browser (localStorage, with IndexedDB for sets too big for it), and packs a set into a .dibsset zip
   (also used inside a take file). Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP;
  var INK = '#2a2350', GREEN = PP.GREEN || '#00B140';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(i) { var v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  PP.uid = function () { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); };

  /* ---------- the choices ---------- */
  PP.WALLS = [
    { id: 'classroom', name: 'Classroom', g: 'Scenes' }, { id: 'classroomwall', name: 'Classroom wall', g: 'Scenes' }, { id: 'skyline', name: 'City', g: 'Scenes' }, { id: 'lline', name: 'City on the L', g: 'Scenes' },
    { id: 'brick', name: 'Brick wall', g: 'Scenes' }, { id: 'sky', name: 'Sky', g: 'Scenes' },
    { id: 'chi-bean', name: 'Bean park', g: 'Chicago' }, { id: 'chi-beach', name: 'Lakefront beach', g: 'Chicago' }, { id: 'chi-pier', name: 'Pier and Ferris wheel', g: 'Chicago' },
    { id: 'chi-river', name: 'River and bridges', g: 'Chicago' }, { id: 'chi-river-green', name: 'Green river', g: 'Chicago', hide: true }, { id: 'chi-fountain', name: 'Fountain park', g: 'Chicago' }, { id: 'chi-twoflat', name: 'Two-flat street', g: 'Chicago' },
    { id: 'paper-people', name: 'Yellow paper', g: 'Paper', c: SK.TYPE_COLORS.people }, { id: 'paper-action', name: 'Green paper', g: 'Paper', c: SK.TYPE_COLORS.action },
    { id: 'paper-describing', name: 'Blue paper', g: 'Paper', c: SK.TYPE_COLORS.describing }, { id: 'paper-question', name: 'Purple paper', g: 'Paper', c: SK.TYPE_COLORS.question },
    { id: 'paper-social', name: 'Pink paper', g: 'Paper', c: SK.TYPE_COLORS.social }, { id: 'paper-category', name: 'Peach paper', g: 'Paper', c: SK.TYPE_COLORS.category },
    { id: 'paper-cream', name: 'Cream paper', g: 'Paper', c: '#fbf6ea' },
    { id: 'pic', name: 'My picture', g: 'Other' }, { id: 'green', name: 'Green screen', g: 'Other' }, { id: 'none', name: 'Transparent', g: 'Other' }
  ];
  PP.FLOORS = [{ id: 'none', name: 'No floor' }, { id: 'wood', name: 'Wood boards' }, { id: 'tile', name: 'Classroom tile' }, { id: 'sidewalk', name: 'Sidewalk' }, { id: 'grass', name: 'Grass' }];
  PP.wallName = function (id) { for (var i = 0; i < PP.WALLS.length; i++) if (PP.WALLS[i].id === id) return PP.WALLS[i].name; return id; };

  /* ---------- pictures ---------- */
  var imgs = {};
  PP.imgFor = function (url) {
    var e = imgs[url];
    if (e) return e.ok ? e.im : null;
    var im = new Image(); e = imgs[url] = { im: im, ok: false };
    im.onload = function () { e.ok = true; PP.invalidateBg(); if (PP.onPropLoaded) PP.onPropLoaded(); };
    im.src = url;
    return null;
  };
  /* resolves when the wall picture and every prop cutout of the set are ready (exports wait for this) */
  PP.ready = function (set) {
    var jobs = [PP.loadProps(set)];
    if (set.wall === 'pic' && set.wallPic) jobs.push(new Promise(function (res) { var t = setInterval(function () { if (PP.imgFor(set.wallPic)) { clearInterval(t); res(); } }, 30); setTimeout(function () { clearInterval(t); res(); }, 4000); }));
    if (set.floor === 'pic' && set.floorPic) jobs.push(new Promise(function (res) { var t = setInterval(function () { if (PP.imgFor(set.floorPic)) { clearInterval(t); res(); } }, 30); setTimeout(function () { clearInterval(t); res(); }, 4000); }));
    return Promise.all(jobs);
  };
  var bgEpoch = 0;
  PP.invalidateBg = function () { bgEpoch++; };

  /* ---------- walls ---------- */
  function wallClassroom(c, W, H, set) {
    var m = Math.min(W, H), x, i, fy = (set.floorY || 0.74) * H;
    c.fillStyle = '#f6e3c0'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#efd5a6'; for (x = 0; x < W; x += m * 0.12) c.fillRect(x, 0, m * 0.012, H);
    c.fillStyle = '#e0b07a'; c.fillRect(0, fy - H * 0.1, W, H * 0.1 + 2);
    c.fillStyle = '#c98f5a'; c.fillRect(0, fy - H * 0.1, W, m * 0.008);
    c.fillStyle = '#a96f3f'; c.fillRect(0, fy - m * 0.02, W, m * 0.02 + 2);
    var cl = ['#bcd9f5', '#f9cddd', '#fff3a8', '#c9edc2', '#e0d0f3'], n = Math.max(6, Math.round(W / (m * 0.11))), d = Math.max(2, m * 0.006);
    c.strokeStyle = INK; c.lineWidth = Math.max(1.5, m * 0.004); c.beginPath(); c.moveTo(0, H * 0.015); c.quadraticCurveTo(W * 0.5, H * 0.05, W, H * 0.015); c.stroke();
    for (i = 0; i < n; i++) {
      var t = (i + 0.5) / n, bx = W * t, by = H * 0.015 + (H * 0.035) * (1 - Math.pow(2 * t - 1, 2)) + H * 0.002, bw = W / n * 0.8;
      c.fillStyle = 'rgba(42,35,80,0.26)'; c.beginPath(); c.moveTo(bx - bw / 2 + d, by + d); c.lineTo(bx + bw / 2 + d, by + d); c.lineTo(bx + d, by + bw * 1.1 + d); c.closePath(); c.fill();
      c.fillStyle = cl[i % cl.length]; c.beginPath(); c.moveTo(bx - bw / 2, by); c.lineTo(bx + bw / 2, by); c.lineTo(bx, by + bw * 1.1); c.closePath(); c.fill();
    }
  }
  function wallBrick(c, W, H) {
    var m = Math.min(W, H), bh = m * 0.05, bw = m * 0.12, g = Math.max(1.5, m * 0.004), cols = ['#d2694a', '#c45a3c', '#dc7a58'], r, i, x;
    c.fillStyle = '#ead2b8'; c.fillRect(0, 0, W, H);
    for (r = 0; r * bh < H; r++) {
      var off = (r % 2) * bw / 2;
      for (i = -1, x = -bw; x < W + bw; i++, x += bw) { c.fillStyle = cols[Math.floor(rnd(r * 53 + i * 7 + 3) * 3)]; c.fillRect(x + off + g, r * bh + g, bw - 2 * g, bh - 2 * g); }
    }
  }
  function drawWall(c, W, H, id, set) {
    var i;
    if (id === 'green') { c.fillStyle = GREEN; c.fillRect(0, 0, W, H); return; }
    if (id === 'none' || !id) return;
    if (id === 'cream') { c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, H); return; }
    if (id === 'classroomwall') return wallClassroom(c, W, H, set);
    if (id === 'brick') return wallBrick(c, W, H);
    if (id === 'pic') {
      var im = set && set.wallPic ? PP.imgFor(set.wallPic) : null;
      c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, H);
      if (im) { var k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; c.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); }
      return;
    }
    if (id.indexOf('paper-') === 0) { for (i = 0; i < PP.WALLS.length; i++) if (PP.WALLS[i].id === id) { c.fillStyle = PP.WALLS[i].c; c.fillRect(0, 0, W, H); return; } }
    SK.drawBackdrop(c, W, H, id);
  }

  /* ---------- floors: from the floor line down, flat paper ---------- */
  function rowsOf(y0, H, n, grow) {
    var w = [], sum = 0, i, ys = [y0];
    for (i = 0; i < n; i++) { w.push(1 + i * grow); sum += w[i]; }
    for (i = 0; i < n; i++) ys.push(ys[i] + (H - y0) * w[i] / sum);
    return ys;
  }
  function drawFloor(c, W, H, id, floorY, set) {
    if (!id || id === 'none') return;
    if (id === 'pic') {   // a floor picture (from Procreate Pocket): covers from the floor line down
      var fim = set && set.floorPic ? PP.imgFor(set.floorPic) : null, fy = Math.round(floorY * H);
      if (fim) { var fk = Math.max(W / fim.naturalWidth, (H - fy) / fim.naturalHeight), fw = fim.naturalWidth * fk, fh = fim.naturalHeight * fk; c.save(); c.beginPath(); c.rect(0, fy, W, H - fy); c.clip(); c.drawImage(fim, (W - fw) / 2, H - fh, fw, fh); c.restore(); }
      c.fillStyle = INK; c.fillRect(0, fy, W, Math.max(1.5, Math.min(W, H) * 0.0048));
      return;
    }
    var m = Math.min(W, H), y0 = Math.round(floorY * H), i, j, x, ys, line = Math.max(1.5, m * 0.004);
    if (id === 'wood') {
      c.fillStyle = '#d9a566'; c.fillRect(0, y0, W, H - y0);
      ys = rowsOf(y0, H, 7, 0.28);
      for (i = 0; i < 7; i++) {
        c.fillStyle = i % 2 ? '#e2b274' : '#d4a05f'; c.fillRect(0, ys[i], W, ys[i + 1] - ys[i]);
        c.fillStyle = '#a96f3f'; c.fillRect(0, ys[i], W, line);
        var step = m * 0.62, off = (rnd(i * 5 + 1)) * step;
        for (x = off - step; x < W; x += step) c.fillRect(x, ys[i], line, ys[i + 1] - ys[i]);
      }
      c.fillStyle = '#8f6a40'; c.fillRect(0, y0, W, m * 0.014);
    } else if (id === 'tile') {
      c.fillStyle = '#fffdf8'; c.fillRect(0, y0, W, H - y0);
      ys = rowsOf(y0, H, 6, 0.35);
      for (i = 0; i < 6; i++) {
        var tw = m * (0.14 + i * 0.03), ox = (i % 2) * tw / 2;
        for (j = 0, x = -tw; x < W + tw; j++, x += tw) { if ((i + j) % 2) { c.fillStyle = '#c6e0f7'; c.fillRect(x + ox, ys[i], tw, ys[i + 1] - ys[i]); } }
      }
      c.fillStyle = '#8aa9c9'; for (i = 0; i < 6; i++) c.fillRect(0, ys[i], W, line * 0.8);
      c.fillStyle = '#7391b5'; c.fillRect(0, y0, W, m * 0.014);
    } else if (id === 'sidewalk') {
      c.fillStyle = '#cfcfd8'; c.fillRect(0, y0, W, H - y0);
      var cb = Math.max(m * 0.03, (H - y0) * 0.12);
      c.fillStyle = '#e4e4ea'; c.fillRect(0, y0, W, cb); c.fillStyle = '#a8a8b8'; c.fillRect(0, y0 + cb, W, line * 1.5);
      ys = rowsOf(y0 + cb, H, 4, 0.4);
      for (i = 0; i < 4; i++) {
        c.fillStyle = '#b4b4c4'; c.fillRect(0, ys[i], W, line);
        var sw = m * (0.34 + i * 0.07), so = ((i % 2) * 0.5 + rnd(i) * 0.2) * sw;
        for (x = so - sw; x < W; x += sw) c.fillRect(x, ys[i], line, ys[i + 1] - ys[i]);
      }
      c.fillStyle = INK; c.fillRect(0, y0, W, line * 1.2);
      return;
    } else if (id === 'grass') {
      c.fillStyle = '#7fc77a'; c.fillRect(0, y0, W, H - y0);
      var tz = m * 0.05;
      c.fillStyle = '#5fae6a'; c.beginPath(); c.moveTo(0, y0);
      for (x = 0; x < W + tz; x += tz) { c.lineTo(x + tz / 2, y0 + tz * 0.8); c.lineTo(x + tz, y0); }
      c.closePath(); c.fill();
      for (i = 0; i < 70; i++) {
        var gx = rnd(i * 3 + 1) * W, gy = y0 + tz + rnd(i * 3 + 2) * (H - y0 - tz), gs = m * (0.014 + rnd(i * 3 + 3) * 0.016), k = (gy - y0) / (H - y0);
        gs *= 0.7 + k * 0.8;
        c.beginPath(); c.moveTo(gx - gs, gy); c.lineTo(gx - gs * 0.5, gy - gs * 1.6); c.lineTo(gx, gy - gs * 0.2); c.lineTo(gx + gs * 0.5, gy - gs * 1.8); c.lineTo(gx + gs, gy); c.closePath(); c.fill();
      }
    }
    c.fillStyle = INK; c.fillRect(0, y0, W, line * 1.2);
  }

  /* wall and floor as one bitmap, kept for each frame size. o: { bg: 'green' | 'none' | 'cream' replaces the whole background, solid: a see-through wall becomes cream paper } */
  PP.bgCanvas = function (set, W, H, o) {
    o = o || {};
    var wall = set.wall || 'classroom', floor = set.floor || 'none';
    if (o.bg) { wall = o.bg; floor = 'none'; }
    else if (o.solid && wall === 'none') wall = 'cream';
    if (wall === 'none' && floor === 'none') return null;
    var pk = (set.wallPic ? set.wallPic.length + ':' + set.wallPic.slice(-20) : '') + (floor === 'pic' && set.floorPic ? 'f' + set.floorPic.length + ':' + set.floorPic.slice(-20) : '');
    var key = W + 'x' + H + '|' + wall + '|' + floor + '|' + (set.floorY || 0.74) + '|' + pk + '|' + bgEpoch;
    var cache = set._bg || (set._bg = {});
    if (!cache[key]) {
      var ks = Object.keys(cache); if (ks.length > 4) delete cache[ks[0]];
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var c = cv.getContext('2d');
      drawWall(c, W, H, wall, set); drawFloor(c, W, H, floor, set.floorY || 0.74, set);
      cache[key] = cv;
    }
    return cache[key];
  };
  /* a small picture of a wall or a floor for the picker */
  var thumbCache = {};
  PP.thumbOf = function (kind, id, w, h) {
    var key = kind + ':' + id + ':' + w + 'x' + h; if (thumbCache[key]) return thumbCache[key];
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var c = cv.getContext('2d');
    var s = { wall: kind === 'wall' ? id : 'paper-cream', floor: kind === 'floor' ? id : 'none', floorY: kind === 'floor' ? 0.2 : 0.74, props: [], pics: {} };
    try { drawWall(c, w, h, s.wall, s); drawFloor(c, w, h, s.floor, s.floorY); } catch (e) {}
    return (thumbCache[key] = cv.toDataURL('image/png'));
  };

  /* ---------- the set ---------- */
  PP.newSet = function (name) { return { v: 1, name: name || '', wall: 'classroom', wallPic: null, floor: 'none', floorY: 0.74, pics: {}, props: [] }; };
  PP.cloneSet = function (s) {
    var o = { v: 1, name: s.name || '', wall: s.wall, wallPic: s.wallPic || null, floorPic: s.floorPic || null, floor: s.floor, floorY: s.floorY, pics: {}, props: JSON.parse(JSON.stringify(s.props || [])) }, k;
    for (k in (s.pics || {})) o.pics[k] = { u: s.pics[k].u, w: s.pics[k].w, h: s.pics[k].h, name: s.pics[k].name };
    return o;
  };
  PP.isWall = function (id) { return PP.WALLS.some(function (w) { return w.id === id; }); };
  /* make an object read from storage or a file into a safe set */
  PP.cleanSet = function (o) {
    var s = PP.newSet(String(o && o.name || '').slice(0, 60)), k;
    if (!o || typeof o !== 'object') return s;
    if (PP.isWall(o.wall)) s.wall = o.wall;
    if (o.wall === 'cream') s.wall = 'paper-cream';
    s.floor = PP.FLOORS.some(function (f) { return f.id === o.floor; }) ? o.floor : 'none';
    s.floorY = clamp(+o.floorY || 0.74, 0.6, 0.78);
    if (typeof o.wallPic === 'string' && /^data:image\/(jpeg|png);base64,/.test(o.wallPic)) s.wallPic = o.wallPic;
    if (s.wall === 'pic' && !s.wallPic) s.wall = 'paper-cream';
    if (typeof o.floorPic === 'string' && /^data:image\/(jpeg|png);base64,/.test(o.floorPic)) { s.floorPic = o.floorPic; if (o.floor === 'pic') s.floor = 'pic'; }
    for (k in (o.pics || {})) { var p = o.pics[k]; if (p && typeof p.u === 'string' && /^data:image\/(jpeg|png);base64,/.test(p.u) && p.w > 0 && p.h > 0) s.pics[String(k).slice(0, 24)] = { u: p.u, w: +p.w, h: +p.h, name: String(p.name || 'Picture').slice(0, 40) }; }
    (o.props || []).slice(0, 200).forEach(function (pr) {
      if (!pr || !PP.propDef(pr.kind, s)) return;
      s.props.push({ id: String(pr.id || PP.uid()).slice(0, 24), kind: pr.kind, x: clamp(+pr.x || 0.5, -0.2, 1.2), y: clamp(+pr.y || 0.85, 0, 1.1), scale: clamp(+pr.scale || 1, 0.2, 4), flip: !!pr.flip, layer: pr.layer === 'back' || pr.layer === 'front' ? pr.layer : 'middle' });
    });
    return s;
  };
  function mk(kind, x, y, scale, layer, flip) {
    var def = PP.propDef(kind, null);
    return { id: PP.uid(), kind: kind, x: x, y: y, scale: scale || 1, flip: !!flip, layer: layer || (def && def.layer) || 'middle' };
  }
  PP.STARTERS = [
    { name: 'Classroom', build: function () {
      var s = PP.newSet('Classroom'); s.wall = 'classroomwall'; s.floor = 'tile'; s.floorY = 0.74;
      s.props = [mk('chalkboard', 0.42, 0.4, 0.55), mk('clock', 0.85, 0.2, 0.6), mk('calendar', 0.85, 0.44, 0.55), mk('plant', 0.1, 0.86, 0.75, 'middle'), mk('desk', 0.7, 0.9, 0.8, 'middle')];
      return s;
    } },
    { name: 'Chicago street', build: function () {
      var s = PP.newSet('Chicago street'); s.wall = 'sky'; s.floor = 'sidewalk'; s.floorY = 0.74;
      s.props = [mk('lcar', 0.5, 0.5, 0.55, 'back'), mk('lamp', 0.1, 0.86, 0.75, 'middle'), mk('hydrant', 0.3, 0.9, 0.85, 'middle'), mk('bench', 0.65, 0.86, 0.7, 'middle'), mk('busstop', 0.89, 0.84, 0.7, 'middle')];
      return s;
    } }
  ];

  /* ---------- a whole frame ---------- */
  /* f = { t, slots: [{ kind, color, ps }] }. o = { set, bg, solid, props: false to leave the props out, placed: an array that receives where each prop was drawn }.
     Without o.set, backdrop (a wall id) is the whole set. */
  /* framings for a shot: a fixed zoom into the stage. wide is the whole stage, medium is 1.3 times closer, close is 2 times closer and follows the lead puppet's head. */
  PP.FRAMINGS = { wide: { id: 'wide', name: 'Wide', z: 1 }, medium: { id: 'medium', name: 'Medium', z: 1.3 }, close: { id: 'close', name: 'Close', z: 2 } };
  PP.HEAD_UP = 108;   // the middle of the head is this many puppet units above the feet
  /* where the crop of a framing starts, in pixels of the zoomed stage (VW by VH). f.slots[0] leads. */
  PP.cropFor = function (framing, W, H, VW, VH, f) {
    var ox = (VW - W) / 2, oy, lead = null, i;
    for (i = 0; i < f.slots.length; i++) if (f.slots[i] && f.slots[i].ps) { lead = f.slots[i]; break; }
    if (framing === 'close' && lead) {
      var pl = PP.place(VW, VH, lead.ps);
      ox = pl.cx - W / 2; oy = pl.by - PP.HEAD_UP * pl.u - H * 0.4;
    } else oy = VH * 0.86 - H * 0.9;
    return { x: Math.round(Math.max(0, Math.min(VW - W, ox))), y: Math.round(Math.max(0, Math.min(VH - H, oy))) };
  };
  /* f = { t, slots: [{ kind, color, ps }] }. o = { set, bg, solid, props: false to leave the props out, placed: an array that receives where each prop was drawn, framing: 'wide' | 'medium' | 'close', afterWall(ctx, W, H): draws on the wall, behind the props and puppets (wide framing only) }.
     Without o.set, backdrop (a wall id) is the whole set. */
  PP.drawFrame = function (ctx, W, H, f, backdrop, o) {
    o = o || {};
    var set = o.set || { wall: backdrop || 'classroom', floor: 'none', floorY: 0.74, props: [], pics: {} };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var fr = PP.FRAMINGS[o.framing], z = fr && !o.placed ? fr.z : 1, VW = Math.round(W * z), VH = Math.round(H * z), cr = z > 1 ? PP.cropFor(o.framing, W, H, VW, VH, f) : { x: 0, y: 0 };
    var bg = PP.bgCanvas(set, VW, VH, o); if (bg) { if (z > 1) ctx.drawImage(bg, cr.x, cr.y, W, H, 0, 0, W, H); else ctx.drawImage(bg, 0, 0); }
    if (o.afterWall && z <= 1) o.afterWall(ctx, W, H);
    var back = [], mid = [], front = [];
    if (o.props !== false) (set.props || []).forEach(function (pr) {
      var g = PP.propGeom(VW, VH, pr, set); if (!g) return;
      var it = { t: 0, pr: pr, g: g, y: pr.y };
      (pr.layer === 'back' ? back : (pr.layer === 'front' ? front : mid)).push(it);
    });
    f.slots.forEach(function (s) { if (s && s.ps) mid.push({ t: 1, slot: s, y: PP.depthY(s.ps.z) }); });
    function byY(a, b) { return a.y - b.y || a.t - b.t; }
    back.sort(byY); mid.sort(byY); front.sort(byY);
    var placed = o.placed; if (placed) placed.length = 0;
    [back, mid, front].forEach(function (list) {
      list.forEach(function (it) {
        if (it.t === 1) { var L = PP.puppetLayer(VW, VH, it.slot, f.t, z > 1 ? { x: cr.x, y: cr.y, w: W, h: H } : null); if (L) ctx.drawImage(L.cv, L.x - cr.x, L.y - cr.y); return; }
        var P = PP.propLayer(VW, VH, it.pr, set, it.g);
        if (P) { ctx.drawImage(P.cv, P.x - cr.x, P.y - cr.y); if (placed) placed.push({ pr: it.pr, g: it.g, L: P }); }
      });
    });
  };

  /* ---------- keeping sets in this browser ---------- */
  var LS = 'dibs-puppet-set:', DB = 'dibs-puppet-studio', WORK = '__working__';
  function lsOk() { try { return !!window.localStorage; } catch (e) { return false; } }
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no indexedDB'));
      var rq; try { rq = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore('sets', { keyPath: 'name' }); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('indexedDB failed')); };
    });
  }
  function idbDo(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('sets', mode), st = tx.objectStore('sets'), out = fn(st);
        tx.oncomplete = function () { db.close(); res(out && out.result !== undefined ? out.result : undefined); };
        tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('indexedDB failed')); };
      });
    });
  }
  function plain(s) { var o = PP.cloneSet(s); o.name = s.name; return o; }
  PP.sets = {
    /* -> [{ name, where: 'ls' | 'idb', props, saved }] */
    list: function () {
      var out = [], i, k;
      if (lsOk()) { try { for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k && k.indexOf(LS) === 0 && k.slice(LS.length) !== WORK) { try { var o = JSON.parse(localStorage.getItem(k)); out.push({ name: k.slice(LS.length), where: 'ls', props: (o.props || []).length, saved: o.saved || 0 }); } catch (e) {} } } } catch (e) {} }
      return idbDo('readonly', function (st) { return st.getAll(); }).then(function (all) {
        (all || []).forEach(function (o) { if (o.name !== WORK && !out.some(function (x) { return x.name === o.name; })) out.push({ name: o.name, where: 'idb', props: (o.props || []).length, saved: o.saved || 0 }); });
        return sortList(out);
      }, function () { return sortList(out); });
    },
    get: function (name) {
      var raw = null; if (lsOk()) { try { raw = localStorage.getItem(LS + name); } catch (e) {} }
      if (raw) { try { return Promise.resolve(PP.cleanSet(Object.assign(JSON.parse(raw), { name: name }))); } catch (e) {} }
      return idbDo('readonly', function (st) { return st.get(name); }).then(function (o) { if (!o) throw new Error('That set is not saved here.'); return PP.cleanSet(o); });
    },
    /* -> { where: 'ls' | 'idb', moved: true when it did not fit in the small store } */
    put: function (set, name) {
      name = name || set.name; var o = plain(set); o.name = name; o.saved = Date.now();
      var json = JSON.stringify(o), failed = null;
      if (lsOk()) { try { localStorage.setItem(LS + name, json); return idbDo('readwrite', function (st) { return st.delete(name); }).then(function () { return { where: 'ls' }; }, function () { return { where: 'ls' }; }); } catch (e) { failed = e; } }
      return idbDo('readwrite', function (st) { return st.put(o); }).then(function () { try { localStorage.removeItem(LS + name); } catch (e) {} return { where: 'idb', moved: !!failed }; }, function (e) { throw new Error('This browser has no room to keep the set. Export it as a file instead. ' + (e && e.message || '')); });
    },
    del: function (name) {
      if (lsOk()) { try { localStorage.removeItem(LS + name); } catch (e) {} }
      return idbDo('readwrite', function (st) { return st.delete(name); }).then(function () {}, function () {});
    },
    rename: function (from, to) {
      return PP.sets.get(from).then(function (s) { s.name = to; return PP.sets.put(s, to); }).then(function () { return PP.sets.del(from); });
    },
    WORK: WORK
  };
  function sortList(l) { return l.sort(function (a, b) { return a.name < b.name ? -1 : 1; }); }

  /* ---------- a set in a zip (a .dibsset file, and inside a take file) ---------- */
  function dataBytes(u) {
    var i = u.indexOf(','), bin = atob(u.slice(i + 1)), a = new Uint8Array(bin.length), k;
    for (k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    return a;
  }
  function dataUrl(bytes, mime) {
    var s = '', k, CH = 0x8000;
    for (k = 0; k < bytes.length; k += CH) s += String.fromCharCode.apply(null, bytes.subarray(k, k + CH));
    return 'data:' + mime + ';base64,' + btoa(s);
  }
  function mimeOf(u) { return /^data:image\/jpeg/.test(u) ? 'image/jpeg' : 'image/png'; }
  /* adds prefix + 'set.json' and the pictures to a zip builder (add files one after another) */
  PP.packSet = function (z, set, prefix) {
    prefix = prefix || '';
    var meta = { format: 'dibs-puppet-set', v: 1, name: set.name || '', wall: set.wall, floor: set.floor, floorY: set.floorY, props: set.props, pics: {}, wallPic: null }, jobs = [], k;
    for (k in set.pics) (function (id) {
      var p = set.pics[id], ext = mimeOf(p.u) === 'image/jpeg' ? 'jpg' : 'png', file = 'img/' + id + '.' + ext;
      meta.pics[id] = { file: file, w: p.w, h: p.h, name: p.name }; jobs.push([prefix + file, dataBytes(p.u)]);
    })(k);
    if (set.floorPic) { var fext = mimeOf(set.floorPic) === 'image/jpeg' ? 'jpg' : 'png'; meta.floorPic = { file: 'img/floor.' + fext }; jobs.push([prefix + 'img/floor.' + fext, dataBytes(set.floorPic)]); }
    if (set.wallPic) { var wext = mimeOf(set.wallPic) === 'image/jpeg' ? 'jpg' : 'png'; meta.wallPic = { file: 'img/wall.' + wext }; jobs.push([prefix + 'img/wall.' + wext, dataBytes(set.wallPic)]); }
    return jobs.reduce(function (ch, j) { return ch.then(function () { return z.add(j[0], j[1]); }); }, z.add(prefix + 'set.json', JSON.stringify(meta)));
  };
  /* files = { 'name': Uint8Array } from SK.readZip. Returns a clean set, or null when there is no set in there. */
  PP.unpackSet = function (files, prefix) {
    prefix = prefix || '';
    if (!files[prefix + 'set.json']) return null;
    var meta;
    try { meta = JSON.parse(new TextDecoder().decode(files[prefix + 'set.json'])); } catch (e) { throw new Error('This set file is damaged.'); }
    if (meta.format !== 'dibs-puppet-set') throw new Error('This is not a Puppet Studio set.');
    var o = { name: meta.name, wall: meta.wall, floor: meta.floor, floorY: meta.floorY, props: meta.props, pics: {}, wallPic: null, floorPic: null }, k;
    for (k in (meta.pics || {})) { var p = meta.pics[k], b = files[prefix + p.file]; if (b) o.pics[k] = { u: dataUrl(b, /\.jpe?g$/.test(p.file) ? 'image/jpeg' : 'image/png'), w: p.w, h: p.h, name: p.name }; }
    if (meta.floorPic && files[prefix + meta.floorPic.file]) o.floorPic = dataUrl(files[prefix + meta.floorPic.file], /\.jpe?g$/.test(meta.floorPic.file) ? 'image/jpeg' : 'image/png');
    if (meta.wallPic && files[prefix + meta.wallPic.file]) o.wallPic = dataUrl(files[prefix + meta.wallPic.file], /\.jpe?g$/.test(meta.wallPic.file) ? 'image/jpeg' : 'image/png');
    return PP.cleanSet(o);
  };
  PP.setFile = function (set) { var z = SK.zipBuilder(); return PP.packSet(z, set, '').then(function () { return z.finish(); }); };
  PP.readSetFile = function (blob) {
    return SK.readZip(blob).then(function (files) {
      var s = PP.unpackSet(files, ''); if (!s) throw new Error('This is not a Puppet Studio set.');
      return s;
    }, function (e) {
      // a plain JSON set (images embedded as data URLs) opens too
      return new Promise(function (res, rej) {
        var r = new FileReader();
        r.onload = function () { try { var o = JSON.parse(r.result); if (o && o.props) return res(PP.cleanSet(o)); } catch (x) {} rej(new Error('This is not a Puppet Studio set.')); };
        r.onerror = function () { rej(e); }; r.readAsText(blob);
      });
    });
  };

  /* ---------- pictures from the device: a wall (JPEG, at most 1600 px) or a cutout prop (PNG, at most 800 px) ---------- */
  PP.readPicture = function (file, kind) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(url);
        var max = kind === 'wall' ? 1600 : 800, k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var c = cv.getContext('2d');
        if (kind === 'wall') { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); }
        c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, w, h);
        res({ u: cv.toDataURL(kind === 'wall' ? 'image/jpeg' : 'image/png', 0.85), w: w, h: h, name: String(file.name || 'Picture').replace(/\.[^.]*$/, '').slice(0, 24) || 'Picture' });
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That picture could not be opened.')); };
      im.src = url;
    });
  };
})();
