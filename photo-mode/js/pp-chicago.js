/* DIBS Puppet Studio: six Chicago walls in flat cut paper. A bean style sculpture in a park, the lakefront beach, a pier with a Ferris wheel, the river with bridges
   (also green), a fountain in a lakefront park, and a brick two-flat street. Closed simple shapes with an ink outline and a hard offset paper shadow, in the VOICE colors.
   No gradients, no blur, no glow, no names, no logos, no signs with words. Every wall is a pure function of the frame size, so a 9:16 and a 16:9 frame draw the same scene.
   Wraps SK.drawBackdrop (sk-backdrops.js) with the ids in PP.CHI_IDS. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP = window.PP || {};
  var INK = '#2a2350', SHADOW = 'rgba(42,35,80,0.26)', PI2 = Math.PI * 2;
  var C = { people: '#fff3a8', action: '#c9edc2', describing: '#c6e0f7', question: '#e0d0f3', social: '#f9cddd', category: '#fddcb2', red: '#e4002b', sky: '#a9d6ef', sky2: '#c9e8f7' };
  function rnd(i) { var v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  PP.CHI_IDS = ['chi-bean', 'chi-beach', 'chi-pier', 'chi-river', 'chi-river-green', 'chi-fountain', 'chi-twoflat'];

  /* one flat paper piece: hard shadow, color, ink outline. path(c) builds the path only. */
  function piece(c, m, color, path, o) {
    o = o || {};
    var d = o.d === undefined ? Math.max(2, m * 0.008) : o.d, lw = o.lw || Math.max(2, m * 0.0055);
    if (d) { c.save(); c.translate(d, d); path(c); c.fillStyle = SHADOW; c.fill(); c.restore(); }
    path(c); c.fillStyle = color; c.fill();
    if (o.ink !== false) { c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  }
  function line(c, m, x0, y0, x1, y1, w) { c.strokeStyle = INK; c.lineWidth = w || Math.max(2, m * 0.005); c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function R(x, y, w, h) { return function (c) { c.beginPath(); c.rect(x, y, w, h); }; }
  function RR(x, y, w, h, r) { return function (c) { SK.roundRect(c, x, y, w, h, r); }; }
  function CI(x, y, r) { return function (c) { c.beginPath(); c.arc(x, y, r, 0, PI2); }; }
  function PO(pts) { return function (c) { c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); }; }
  function band(c, color, y0, y1, W) { c.fillStyle = color; c.fillRect(0, y0, W, y1 - y0); }
  /* a flat cloud: three round puffs on a flat base */
  function cloud(c, m, x, y, s) {
    piece(c, m, '#ffffff', function (q) { q.beginPath(); q.moveTo(x - s * 1.5, y + s * 0.5); q.arc(x - s * 0.9, y + s * 0.05, s * 0.55, Math.PI * 0.9, Math.PI * 1.75); q.arc(x - s * 0.05, y - s * 0.3, s * 0.75, Math.PI * 1.15, Math.PI * 1.9); q.arc(x + s * 0.85, y + s * 0.02, s * 0.6, Math.PI * 1.45, Math.PI * 0.15); q.lineTo(x + s * 1.5, y + s * 0.5); q.closePath(); }, { d: Math.max(2, m * 0.006), lw: Math.max(2, m * 0.0045) });
  }
  function sun(c, m, x, y, r) { piece(c, m, '#ffe08a', CI(x, y, r)); }
  /* a round tree: trunk and a round crown, with a lighter shape on the crown */
  function tree(c, m, x, base, s, crown) {
    piece(c, m, '#a96f3f', R(x - s * 0.07, base - s * 0.5, s * 0.14, s * 0.5), { d: 0 });
    piece(c, m, crown || '#6fbf73', CI(x, base - s * 0.78, s * 0.42));
    piece(c, m, crown ? '#8cd391' : '#8cd391', function (q) { q.beginPath(); q.arc(x - s * 0.14, base - s * 0.86, s * 0.17, 0, PI2); }, { d: 0, ink: false });
  }
  /* a city block of flat towers; tones for the back and the front row */
  function towers(c, m, W, baseY, minH, spread, seed, col, win, step) {
    var x = -m * 0.02, i, k, bw, bh;
    for (i = seed; x < W; i++) {
      bw = m * (0.08 + rnd(i) * 0.1); bh = (minH + rnd(i + 7) * spread);
      piece(c, m, col, R(x, baseY - bh, bw, bh + 2), { d: Math.max(2, m * 0.005), lw: Math.max(1.5, m * 0.004) });
      if (rnd(i + 3) > 0.72) piece(c, m, col, R(x + bw * 0.42, baseY - bh - m * 0.04, m * 0.012, m * 0.04), { d: 0, lw: Math.max(1.5, m * 0.004) });
      if (win) {
        c.fillStyle = win;
        for (k = baseY - bh + m * 0.035; k < baseY - m * 0.03; k += step || m * 0.05) { c.fillRect(x + bw * 0.2, k, bw * 0.16, m * 0.022); c.fillRect(x + bw * 0.62, k, bw * 0.16, m * 0.022); }
      }
      x += bw + m * 0.012;
    }
  }
  /* the tall paired-antenna tower and a stepped tower, generic */
  function bigTowers(c, m, x, baseY, h) {
    var w = m * 0.12;
    piece(c, m, '#4b4768', R(x, baseY - h, w, h + 2));
    piece(c, m, '#4b4768', R(x + w * 0.12, baseY - h - m * 0.05, w * 0.76, m * 0.055));
    piece(c, m, '#4b4768', R(x + w * 0.2, baseY - h - m * 0.1, w * 0.12, m * 0.055), { d: 0 });
    piece(c, m, '#4b4768', R(x + w * 0.68, baseY - h - m * 0.1, w * 0.12, m * 0.055), { d: 0 });
    c.fillStyle = '#a9c4de'; var k; for (k = baseY - h + m * 0.04; k < baseY - m * 0.05; k += m * 0.06) { c.fillRect(x + w * 0.2, k, w * 0.14, m * 0.025); c.fillRect(x + w * 0.66, k, w * 0.14, m * 0.025); c.fillRect(x + w * 0.43, k, w * 0.14, m * 0.025); }
  }
  /* scalloped water strips from y0 down; colors top to bottom */
  function water(c, m, W, y0, y1, cols, r) {
    var n = cols.length, k, h = (y1 - y0) / n;
    cols.forEach(function (col, k) {
      var yy = y0 + k * h;
      piece(c, m, col, function (q) { q.beginPath(); q.moveTo(-r, y1 + 4); q.lineTo(-r, yy); for (var xx = -r; xx < W + r * 2; xx += r * 2) q.arc(xx + r, yy, r, Math.PI, 0); q.lineTo(W + 3 * r, y1 + 4); q.closePath(); }, { d: k ? Math.max(2, m * 0.006) : 0, lw: Math.max(1.5, m * 0.004), ink: k > 0 });
    });
    void k;
  }
  function wide(W, H) { return W / H > 1.2; }

  /* ---------- 1. the park with a shiny bean sculpture ---------- */
  function drawBean(c, W, H) {
    var m = Math.min(W, H), wd = wide(W, H), i, x;
    band(c, C.sky, 0, H, W);
    band(c, C.sky2, H * 0.22, H * 0.5, W);
    cloud(c, m, W * 0.2, H * 0.09, m * 0.07); cloud(c, m, W * 0.82, H * 0.17, m * 0.06);
    // the skyline behind the park
    var ground = H * 0.7;
    towers(c, m, W, ground, H * 0.1, H * 0.14, 3, '#8aa9c9', '#bfd4e8');
    towers(c, m, W, ground, H * 0.06, H * 0.1, 40, '#7391b5', '#a9c4de');
    bigTowers(c, m, W * (wd ? 0.84 : 0.8), ground, H * 0.3);
    // the lawn, and a plaza of pale stone
    band(c, '#7fc77a', ground, H, W);
    c.fillStyle = '#5fae6a'; c.beginPath(); c.moveTo(0, ground);
    for (x = 0; x < W + m * 0.05; x += m * 0.05) { c.lineTo(x + m * 0.025, ground + m * 0.03); c.lineTo(x + m * 0.05, ground); }
    c.closePath(); c.fill(); line(c, m, 0, ground, W, ground);
    piece(c, m, '#e8dfd0', PO([[W * 0.1, H * 0.755], [W * 0.9, H * 0.755], [W * 1.08, H * 0.91], [-W * 0.08, H * 0.91]]), { d: 0 });
    for (i = 0; i < 4; i++) line(c, m, W * (0.28 + i * 0.15), H * 0.755, W * (0.2 + i * 0.2) - W * 0.1, H * 0.91, Math.max(1.5, m * 0.003));
    // trees at the edges
    tree(c, m, W * 0.07, ground + m * 0.02, m * 0.34); tree(c, m, W * 0.94, ground + m * 0.02, m * 0.3);
    // the bean: a smooth silver kidney shape with an arch under it, a bright band and the city mirrored in the lower half
    var bw = wd ? Math.min(W * 0.52, H * 0.95) : W * 0.86, bh = bw * 0.5, bx = wd ? W * 0.4 : W * 0.5, by = H * 0.745;
    function bean(q) {
      q.beginPath();
      q.moveTo(bx - bw * 0.5, by);
      q.bezierCurveTo(bx - bw * 0.56, by - bh * 0.5, bx - bw * 0.36, by - bh * 1.0, bx - bw * 0.02, by - bh * 1.0);
      q.bezierCurveTo(bx + bw * 0.38, by - bh * 1.02, bx + bw * 0.58, by - bh * 0.5, bx + bw * 0.5, by);
      q.lineTo(bx + bw * 0.27, by);
      q.bezierCurveTo(bx + bw * 0.27, by - bh * 0.5, bx - bw * 0.27, by - bh * 0.5, bx - bw * 0.27, by);
      q.closePath();
    }
    piece(c, m, '#6e7aa6', PO([[bx - bw * 0.27, by], [bx - bw * 0.2, by - bh * 0.3], [bx + bw * 0.2, by - bh * 0.3], [bx + bw * 0.27, by]]), { d: 0, ink: false });
    piece(c, m, '#d9deea', bean, { d: Math.max(3, m * 0.012), lw: Math.max(2.5, m * 0.007) });
    c.save(); bean(c); c.clip();
    // the reflected sky, a lighter top band, the mirrored skyline low down and a dark seam of reflected ground
    c.fillStyle = '#eef2f9'; c.beginPath(); c.moveTo(bx - bw * 0.46, by - bh * 0.55); c.bezierCurveTo(bx - bw * 0.36, by - bh * 0.95, bx + bw * 0.1, by - bh * 1.02, bx + bw * 0.42, by - bh * 0.7); c.bezierCurveTo(bx + bw * 0.1, by - bh * 0.78, bx - bw * 0.3, by - bh * 0.76, bx - bw * 0.46, by - bh * 0.55); c.fill();
    c.fillStyle = '#9fb6d6';
    for (i = 0; i < 9; i++) { var tw = bw * (0.045 + rnd(i + 5) * 0.03), tx = bx - bw * 0.5 + i * bw * 0.115, th = bh * (0.1 + rnd(i) * 0.2); c.fillRect(tx, by - bh * 0.5 - th * 0.2, tw, th); }
    c.fillStyle = '#8aa6cc'; c.beginPath(); c.moveTo(bx - bw * 0.56, by - bh * 0.34); c.quadraticCurveTo(bx, by - bh * 0.5, bx + bw * 0.56, by - bh * 0.3); c.lineTo(bx + bw * 0.56, by + 4); c.lineTo(bx - bw * 0.56, by + 4); c.closePath(); c.fill();
    c.fillStyle = '#7fc77a'; c.beginPath(); c.moveTo(bx - bw * 0.56, by - bh * 0.12); c.quadraticCurveTo(bx, by - bh * 0.24, bx + bw * 0.56, by - bh * 0.1); c.lineTo(bx + bw * 0.56, by + 4); c.lineTo(bx - bw * 0.56, by + 4); c.closePath(); c.fill();
    c.restore();
    c.strokeStyle = INK; c.lineWidth = Math.max(2.5, m * 0.007); c.lineJoin = 'round'; bean(c); c.stroke();
    // a low stone rim under the bean
    piece(c, m, '#cfc6b6', R(bx - bw * 0.56, by, bw * 1.12, m * 0.016), { d: 0 });
    // lamp posts and a bench in front of the plaza
    function lamp(lx) { piece(c, m, '#4b4768', R(lx - m * 0.008, H * 0.74, m * 0.016, H * 0.12), { d: 0, lw: Math.max(1.5, m * 0.003) }); piece(c, m, C.people, CI(lx, H * 0.735, m * 0.02)); }
    lamp(W * 0.12); lamp(W * 0.88);
  }

  /* ---------- 2. the lakefront beach ---------- */
  function drawBeach(c, W, H) {
    var m = Math.min(W, H), i, x, wd = wide(W, H);
    band(c, '#8ccbe9', 0, H * 0.32, W); band(c, '#bfe6f6', H * 0.32, H * 0.5, W);
    sun(c, m, W * 0.78, H * 0.14, m * 0.075);
    cloud(c, m, W * 0.2, H * 0.12, m * 0.065); cloud(c, m, W * 0.5, H * 0.27, m * 0.05);
    // gulls
    c.strokeStyle = INK; c.lineWidth = Math.max(2, m * 0.006); c.lineCap = 'round';
    [[0.34, 0.2, 1], [0.64, 0.1, 0.7], [0.9, 0.3, 0.8]].forEach(function (g) { var gx = W * g[0], gy = H * g[1], s = m * 0.035 * g[2]; c.beginPath(); c.moveTo(gx - s, gy); c.quadraticCurveTo(gx - s * 0.5, gy - s * 0.8, gx, gy); c.quadraticCurveTo(gx + s * 0.5, gy - s * 0.8, gx + s, gy); c.stroke(); });
    // a tiny skyline on the far shore
    var hz = H * 0.5;
    towers(c, m, W * (wd ? 0.5 : 1), hz, H * 0.03, H * 0.07, 11, '#7a8fb8', null, m * 0.05);
    bigTowers(c, m, W * (wd ? 0.34 : 0.62), hz, H * 0.14);
    // the lake in four strips
    water(c, m, W, hz, H * 0.76, ['#5fb3e0', '#4aa0d4', '#3a8cc4', '#2e78b0'], m * 0.05);
    // a sailboat
    var bx = W * (wd ? 0.7 : 0.27), by = H * 0.6;
    piece(c, m, C.red, PO([[bx - m * 0.1, by], [bx + m * 0.1, by], [bx + m * 0.07, by + m * 0.04], [bx - m * 0.07, by + m * 0.04]]));
    piece(c, m, '#fffdf8', PO([[bx + m * 0.005, by - m * 0.21], [bx + m * 0.005, by - m * 0.01], [bx + m * 0.1, by - m * 0.01]]));
    piece(c, m, '#fffdf8', PO([[bx - m * 0.005, by - m * 0.16], [bx - m * 0.005, by - m * 0.01], [bx - m * 0.08, by - m * 0.01]]));
    // the sand, with a foam edge
    var sy = H * 0.74;
    piece(c, m, '#f6e6bb', function (q) { q.beginPath(); q.moveTo(-4, sy); for (var xx = -4; xx < W + m * 0.1; xx += m * 0.16) { q.quadraticCurveTo(xx + m * 0.04, sy - m * 0.025, xx + m * 0.08, sy); q.quadraticCurveTo(xx + m * 0.12, sy + m * 0.025, xx + m * 0.16, sy); } q.lineTo(W + m * 0.2, H + 4); q.lineTo(-4, H + 4); q.closePath(); }, { d: 0 });
    c.fillStyle = '#ecd49a'; for (i = 0; i < 6; i++) { c.beginPath(); c.ellipse(W * (0.1 + i * 0.17 + rnd(i) * 0.05), H * (0.84 + rnd(i + 3) * 0.12), m * 0.06, m * 0.014, 0, 0, PI2); c.fill(); }
    // a lifeguard chair
    var lx = W * (wd ? 0.1 : 0.12), lb = H * 0.8;
    line(c, m, lx - m * 0.04, lb, lx - m * 0.02, lb - m * 0.12, Math.max(3, m * 0.01)); line(c, m, lx + m * 0.06, lb, lx + m * 0.04, lb - m * 0.12, Math.max(3, m * 0.01));
    piece(c, m, '#fffdf8', R(lx - m * 0.05, lb - m * 0.16, m * 0.12, m * 0.045));
    piece(c, m, C.red, PO([[lx - m * 0.065, lb - m * 0.26], [lx + m * 0.085, lb - m * 0.26], [lx + m * 0.07, lb - m * 0.2], [lx - m * 0.05, lb - m * 0.2]]));
    piece(c, m, '#fffdf8', R(lx - m * 0.045, lb - m * 0.2, m * 0.1, m * 0.04), { d: 0 });
    // a striped umbrella
    var ux = W * (wd ? 0.9 : 0.86), ub = H * 0.9, ur = m * 0.15;
    line(c, m, ux, ub, ux + m * 0.01, ub - m * 0.2, Math.max(3, m * 0.008));
    var segs = ['#e4002b', '#fffdf8', '#f6c349', '#fffdf8'];
    piece(c, m, '#fffdf8', function (q) { q.beginPath(); q.moveTo(ux - ur, ub - m * 0.2); q.quadraticCurveTo(ux, ub - m * 0.2 - ur * 1.3, ux + ur, ub - m * 0.2); q.closePath(); });
    c.save(); c.beginPath(); c.moveTo(ux - ur, ub - m * 0.2); c.quadraticCurveTo(ux, ub - m * 0.2 - ur * 1.3, ux + ur, ub - m * 0.2); c.closePath(); c.clip();
    for (i = 0; i < 4; i++) { c.fillStyle = segs[i]; c.fillRect(ux - ur + i * ur / 2, ub - m * 0.2 - ur * 1.4, ur / 2 + 1, ur * 1.5); }
    c.restore();
    c.strokeStyle = INK; c.lineWidth = Math.max(2, m * 0.0055); c.beginPath(); c.moveTo(ux - ur, ub - m * 0.2); c.quadraticCurveTo(ux, ub - m * 0.2 - ur * 1.3, ux + ur, ub - m * 0.2); c.closePath(); c.stroke();
    // a beach ball
    var qx = W * (wd ? 0.26 : 0.5), qy = H * 0.965, qr = m * 0.035;
    piece(c, m, '#fffdf8', CI(qx, qy, qr), { d: 0 });
    c.save(); c.beginPath(); c.arc(qx, qy, qr, 0, PI2); c.clip(); c.fillStyle = C.red; c.fillRect(qx - qr, qy - qr, qr * 0.66, qr * 2); c.fillStyle = '#41a0d8'; c.fillRect(qx + qr * 0.34, qy - qr, qr, qr * 2); c.restore();
    c.strokeStyle = INK; c.lineWidth = Math.max(2, m * 0.005); c.beginPath(); c.arc(qx, qy, qr, 0, PI2); c.stroke();
  }

  /* ---------- 3. the pier with a Ferris wheel ---------- */
  function drawPier(c, W, H) {
    var m = Math.min(W, H), i, x, wd = wide(W, H);
    band(c, '#8ccbe9', 0, H * 0.3, W); band(c, '#bfe6f6', H * 0.3, H * 0.62, W);
    cloud(c, m, W * 0.15, H * 0.08, m * 0.06); cloud(c, m, W * 0.86, H * 0.2, m * 0.055);
    // the water, and the pier deck over it
    var deck = H * 0.74;
    water(c, m, W, H * 0.58, deck, ['#5fb3e0', '#4aa0d4', '#3a8cc4'], m * 0.05);
    // the Ferris wheel: two legs, a rim, spokes and colored gondolas
    var r = wd ? Math.min(H * 0.28, W * 0.2) : Math.min(W * 0.4, H * 0.19), cx = wd ? W * 0.5 : W * 0.5, cy = deck - r * 1.28;
    piece(c, m, '#7391b5', PO([[cx, cy], [cx - r * 0.5, deck], [cx - r * 0.3, deck], [cx, cy + r * 0.12]]), { d: 0 });
    piece(c, m, '#7391b5', PO([[cx, cy], [cx + r * 0.5, deck], [cx + r * 0.3, deck], [cx, cy + r * 0.12]]), { d: 0 });
    piece(c, m, '#fffdf8', function (q) { q.beginPath(); q.arc(cx, cy, r, 0, PI2); q.arc(cx, cy, r * 0.92, 0, PI2, true); }, { d: Math.max(2, m * 0.008) });
    for (i = 0; i < 12; i++) { var a = i / 12 * PI2 + 0.26; line(c, m, cx, cy, cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96, Math.max(1.5, m * 0.0035)); }
    var gc = [C.people, C.action, C.describing, C.question, C.social, C.category];
    for (i = 0; i < 12; i++) { var b = i / 12 * PI2 + 0.26, gx = cx + Math.cos(b) * r, gy = cy + Math.sin(b) * r; piece(c, m, gc[i % 6], RR(gx - r * 0.1, gy - r * 0.02, r * 0.2, r * 0.17, r * 0.04), { d: Math.max(1.5, m * 0.004), lw: Math.max(1.5, m * 0.004) }); }
    piece(c, m, C.red, CI(cx, cy, r * 0.09));
    // the pier hall with a flag, off to one side, and lamp posts along the deck
    var hx = wd ? W * 0.04 : W * 0.0, hw = wd ? W * 0.18 : W * 0.26, hh = H * 0.1;
    piece(c, m, '#f0c8a0', R(hx, deck - hh, hw, hh));
    piece(c, m, '#c45a3c', PO([[hx - m * 0.02, deck - hh], [hx + hw + m * 0.02, deck - hh], [hx + hw - m * 0.04, deck - hh - m * 0.07], [hx + m * 0.04, deck - hh - m * 0.07]]));
    for (i = 0; i < 4; i++) piece(c, m, '#a9d6ef', RR(hx + hw * (0.1 + i * 0.22), deck - hh * 0.8, hw * 0.14, hh * 0.5, m * 0.01), { d: 0, lw: Math.max(1.5, m * 0.004) });
    line(c, m, hx + hw * 0.5, deck - hh - m * 0.07, hx + hw * 0.5, deck - hh - m * 0.17, Math.max(2, m * 0.005));
    piece(c, m, C.red, PO([[hx + hw * 0.5, deck - hh - m * 0.17], [hx + hw * 0.5 + m * 0.08, deck - hh - m * 0.145], [hx + hw * 0.5, deck - hh - m * 0.12]]), { d: 0 });
    // the deck: planks, a rail, and posts down into the water
    piece(c, m, '#d9a566', R(-4, deck, W + 8, H - deck + 4), { d: 0 });
    var rows = [deck, deck + (H - deck) * 0.18, deck + (H - deck) * 0.42, deck + (H - deck) * 0.72];
    c.fillStyle = '#c28c4e'; for (i = 0; i < 4; i += 2) c.fillRect(0, rows[i], W, (rows[i + 1] - rows[i]));
    c.strokeStyle = '#8f6a40'; c.lineWidth = Math.max(1.5, m * 0.004); for (i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, rows[i]); c.lineTo(W, rows[i]); c.stroke(); }
    line(c, m, 0, deck, W, deck, Math.max(2.5, m * 0.007));
    line(c, m, 0, deck - m * 0.05, W, deck - m * 0.05, Math.max(2, m * 0.005));
    for (x = m * 0.03; x < W; x += m * 0.12) line(c, m, x, deck - m * 0.05, x, deck, Math.max(2, m * 0.005));
    function lamp(lx) { piece(c, m, '#4b4768', R(lx - m * 0.007, deck - m * 0.2, m * 0.014, m * 0.2), { d: 0, lw: Math.max(1.5, m * 0.003) }); piece(c, m, C.people, CI(lx, deck - m * 0.21, m * 0.022)); }
    lamp(W * (wd ? 0.35 : 0.4)); lamp(W * (wd ? 0.66 : 0.9));
  }

  /* ---------- 4. the river with bridges (and the green river) ---------- */
  function drawRiver(c, W, H, green) {
    var m = Math.min(W, H), i, x, wd = wide(W, H);
    band(c, '#a9d6ef', 0, H * 0.5, W); band(c, '#c9e8f7', H * 0.22, H * 0.5, W);
    sun(c, m, W * 0.84, H * 0.12, m * 0.06); cloud(c, m, W * 0.2, H * 0.12, m * 0.06);
    var bank = H * 0.52;
    // buildings along the far bank, in two rows
    towers(c, m, W, bank, H * 0.08, H * 0.16, 5, '#8aa9c9', '#bfd4e8');
    towers(c, m, W, bank, H * 0.05, H * 0.1, 33, '#7391b5', '#a9c4de');
    bigTowers(c, m, W * (wd ? 0.7 : 0.1), bank, H * 0.26);
    // the river: blue or green, in scalloped strips
    var cols = green ? ['#5fc46a', '#4fb35b', '#3fa14c', '#33903f'] : ['#5fb3e0', '#4aa0d4', '#3a8cc4', '#2e78b0'];
    water(c, m, W, bank, H * 0.8, cols, m * 0.05);
    // a far bridge (a low deck) and the near bridge: a steel truss with two towers
    var d1 = H * 0.585;
    piece(c, m, '#a9a4c4', R(-4, d1, W + 8, m * 0.022), { d: 0 });
    for (x = m * 0.1; x < W; x += m * 0.3) piece(c, m, '#a9a4c4', R(x, d1, m * 0.02, H * 0.05), { d: 0, lw: Math.max(1.5, m * 0.003) });
    var deckY = H * 0.665, th = H * 0.075, t1 = W * (wd ? 0.2 : 0.14), t2 = W * (wd ? 0.8 : 0.86), tw = m * 0.11;
    piece(c, m, '#e4002b', R(-4, deckY, W + 8, m * 0.03));
    c.strokeStyle = INK; c.lineWidth = Math.max(2, m * 0.005); c.lineJoin = 'round';
    var tx0 = t1 + tw, tx1 = t2 - tw, step = (tx1 - tx0) / Math.max(4, Math.round((tx1 - tx0) / (m * 0.2)));
    c.beginPath(); c.moveTo(tx0, deckY - th); c.lineTo(tx1, deckY - th); c.stroke();
    for (x = tx0, i = 0; x < tx1 - 1; x += step, i++) { c.beginPath(); c.moveTo(x, deckY); c.lineTo(x + step / 2, deckY - th); c.lineTo(x + step, deckY); c.stroke(); }
    [t1, t2].forEach(function (tx, k) {
      piece(c, m, '#e4002b', R(tx, deckY - th * 1.9, tw, th * 1.9 + m * 0.03));
      piece(c, m, '#c6101f', PO([[tx - m * 0.01, deckY - th * 1.9], [tx + tw + m * 0.01, deckY - th * 1.9], [tx + tw / 2, deckY - th * 2.5]]));
      piece(c, m, '#fffdf8', RR(tx + tw * 0.28, deckY - th * 1.6, tw * 0.44, th * 0.7, m * 0.01), { d: 0, lw: Math.max(1.5, m * 0.004) });
      piece(c, m, '#4b4768', R(tx + tw * 0.2, deckY + m * 0.03, tw * 0.6, H * 0.8 - deckY - m * 0.03), { d: 0, lw: Math.max(1.5, m * 0.004) });
    });
    // the riverwalk in front: a stone wall, a rail and paving
    var wy = H * 0.8;
    piece(c, m, '#cfc6b6', R(-4, wy, W + 8, H - wy + 4), { d: 0 });
    piece(c, m, '#e0d8c8', R(-4, wy, W + 8, m * 0.04), { d: 0 });
    c.strokeStyle = '#a79d8b'; c.lineWidth = Math.max(1.5, m * 0.003); for (x = 0; x < W; x += m * 0.2) { c.beginPath(); c.moveTo(x, wy + m * 0.04); c.lineTo(x - m * 0.04, H); c.stroke(); }
    line(c, m, 0, wy, W, wy, Math.max(2.5, m * 0.007));
    line(c, m, 0, wy - m * 0.05, W, wy - m * 0.05, Math.max(2, m * 0.005));
    for (x = m * 0.03; x < W; x += m * 0.1) line(c, m, x, wy - m * 0.05, x, wy, Math.max(2, m * 0.004));
  }

  /* ---------- 5. the fountain in a lakefront park ---------- */
  function drawFountain(c, W, H) {
    var m = Math.min(W, H), i, x, wd = wide(W, H);
    band(c, '#8ccbe9', 0, H * 0.3, W); band(c, '#bfe6f6', H * 0.3, H * 0.5, W);
    cloud(c, m, W * 0.18, H * 0.09, m * 0.06); cloud(c, m, W * 0.84, H * 0.2, m * 0.05);
    var hz = H * 0.46;
    towers(c, m, W, hz, H * 0.07, H * 0.12, 21, '#8aa9c9', '#bfd4e8');
    towers(c, m, W, hz, H * 0.04, H * 0.07, 60, '#7391b5', '#a9c4de');
    // the lawn and the stone plaza
    var g = H * 0.5;
    band(c, '#7fc77a', g, H, W);
    c.fillStyle = '#5fae6a'; c.beginPath(); c.moveTo(0, g); for (x = 0; x < W + m * 0.05; x += m * 0.05) { c.lineTo(x + m * 0.025, g + m * 0.03); c.lineTo(x + m * 0.05, g); } c.closePath(); c.fill(); line(c, m, 0, g, W, g);
    tree(c, m, W * 0.06, g + m * 0.1, m * 0.4); tree(c, m, W * 0.95, g + m * 0.08, m * 0.36); if (wd) { tree(c, m, W * 0.18, g + m * 0.04, m * 0.3); tree(c, m, W * 0.82, g + m * 0.04, m * 0.3); }
    var cx = W * 0.5, by = H * 0.77;
    piece(c, m, '#e8dfd0', function (q) { q.beginPath(); q.ellipse(cx, by + m * 0.03, Math.min(W * 0.56, m * 0.86), m * 0.13, 0, 0, PI2); }, { d: 0 });
    // the fountain: three round basins stacked up on a column, flat water jets and pink stone
    var stone = '#f0c3b8', stone2 = '#e2a99c', wc = '#8ccbe9', w2 = '#bfe6f6';
    var r1 = Math.min(W * 0.46, m * 0.64);
    function basin(rx, y, h, col, wcol) {
      piece(c, m, col, PO([[cx - rx, y - h], [cx + rx, y - h], [cx + rx * 0.82, y], [cx - rx * 0.82, y]]));
      piece(c, m, wcol, function (q) { q.beginPath(); q.ellipse(cx, y - h, rx, h * 0.28, 0, 0, PI2); });
    }
    basin(r1, by, m * 0.075, stone, wc);
    // water jets arching out of the middle tiers, drawn as flat closed shapes
    function jet(x0, y0, x1, y1, h, w) {
      piece(c, m, w2, function (q) { q.beginPath(); q.moveTo(x0, y0); q.quadraticCurveTo((x0 + x1) / 2, y0 - h, x1, y1); q.lineTo(x1 - w, y1); q.quadraticCurveTo((x0 + x1) / 2, y0 - h + w * 1.6, x0 - w * 0.2, y0 + w * 0.2); q.closePath(); }, { d: 0, lw: Math.max(1.5, m * 0.004) });
    }
    var r2 = r1 * 0.62, y2 = by - m * 0.24, r3 = r1 * 0.34, y3 = by - m * 0.46;
    piece(c, m, stone2, R(cx - m * 0.04, y3, m * 0.08, by - m * 0.075 - y3), { d: 0 });
    basin(r2, y2, m * 0.06, stone, wc);
    piece(c, m, stone2, R(cx - m * 0.03, y3 - m * 0.2, m * 0.06, m * 0.2), { d: 0 });
    basin(r3, y3, m * 0.05, stone, wc);
    for (i = -1; i <= 1; i += 2) { jet(cx + i * r3 * 0.7, y3 - m * 0.03, cx + i * r2 * 0.9, y2 - m * 0.04, m * 0.12, m * 0.012); jet(cx + i * r2 * 0.8, y2 - m * 0.03, cx + i * r1 * 0.88, by - m * 0.07, m * 0.1, m * 0.014); }
    piece(c, m, w2, PO([[cx - m * 0.014, y3 - m * 0.2], [cx + m * 0.014, y3 - m * 0.2], [cx + m * 0.05, y3 - m * 0.02], [cx - m * 0.05, y3 - m * 0.02]]), { d: 0, lw: Math.max(1.5, m * 0.004) });
    piece(c, m, w2, CI(cx, y3 - m * 0.26, m * 0.02), { d: 0, lw: Math.max(1.5, m * 0.004) });
    // flower beds in the corners
    [[0.1, 0.94], [0.9, 0.94]].forEach(function (p) { piece(c, m, '#9a6b3d', function (q) { q.beginPath(); q.ellipse(W * p[0], H * p[1], m * 0.14, m * 0.035, 0, 0, PI2); }, { d: 0 }); for (i = 0; i < 5; i++) piece(c, m, [C.social, C.people, '#ffffff', C.question, C.category][i], CI(W * p[0] + (i - 2) * m * 0.045, H * p[1] - m * 0.012 * (i % 2), m * 0.018), { d: 0, lw: Math.max(1.5, m * 0.003) }); });
  }

  /* ---------- 6. the brick two-flat street ---------- */
  function twoflat(c, m, x, base, w, h, brick, trim, roofy, door) {
    var i, fl = h / 2, ww = w * 0.16, wh = fl * 0.42;
    piece(c, m, brick, R(x, base - h, w, h));
    // the flat roof edge with a stone cornice
    piece(c, m, trim, R(x - m * 0.012, base - h - m * 0.03, w + m * 0.024, m * 0.035), { d: Math.max(2, m * 0.005) });
    piece(c, m, trim, R(x + w * 0.1, base - h - m * 0.07, w * 0.8, m * 0.045), { d: 0 });
    // brick courses
    c.strokeStyle = 'rgba(42,35,80,0.2)'; c.lineWidth = Math.max(1, m * 0.002);
    for (i = 1; i < 14; i++) { c.beginPath(); c.moveTo(x, base - h + i * h / 14); c.lineTo(x + w, base - h + i * h / 14); c.stroke(); }
    // upstairs: a bay of three windows; downstairs: a window and the front door
    var uy = base - h + fl * 0.22;
    piece(c, m, trim, R(x + w * 0.14, uy - m * 0.012, w * 0.72, wh + m * 0.03), { d: 0 });
    for (i = 0; i < 3; i++) piece(c, m, '#a9d6ef', R(x + w * 0.18 + i * (w * 0.22), uy, w * 0.18, wh), { d: 0, lw: Math.max(1.5, m * 0.004) });
    piece(c, m, trim, R(x + w * 0.1, uy + wh + m * 0.018, w * 0.8, m * 0.014), { d: 0 });
    var ly = base - fl * 0.84;
    piece(c, m, trim, R(x + w * 0.08, ly - m * 0.012, w * 0.36, wh + m * 0.03), { d: 0 });
    piece(c, m, '#a9d6ef', R(x + w * 0.11, ly, w * 0.3, wh), { d: 0, lw: Math.max(1.5, m * 0.004) });
    line(c, m, x + w * 0.26, ly, x + w * 0.26, ly + wh, Math.max(1.5, m * 0.004));
    piece(c, m, trim, R(x + w * 0.55, base - fl * 0.86, w * 0.3, fl * 0.86), { d: 0 });
    piece(c, m, door, R(x + w * 0.59, base - fl * 0.78, w * 0.22, fl * 0.78), { d: 0, lw: Math.max(1.5, m * 0.004) });
    piece(c, m, '#a9d6ef', R(x + w * 0.63, base - fl * 0.7, w * 0.14, fl * 0.26), { d: 0, lw: Math.max(1.5, m * 0.003) });
    piece(c, m, '#fff3a8', CI(x + w * 0.775, base - fl * 0.36, m * 0.007), { d: 0, lw: Math.max(1, m * 0.003) });
    // the stoop: three steps with a rail
    for (i = 0; i < 3; i++) piece(c, m, '#cfc6b6', R(x + w * 0.5 - i * m * 0.005, base - m * 0.018 * (i + 1) + m * 0.002, w * 0.4 + i * m * 0.01, m * 0.018), { d: 0, lw: Math.max(1.5, m * 0.003) });
    void roofy;
  }
  function drawTwoflat(c, W, H) {
    var m = Math.min(W, H), i, x, wd = wide(W, H);
    band(c, '#a9d6ef', 0, H, W); band(c, '#c9e8f7', H * 0.14, H * 0.4, W);
    cloud(c, m, W * 0.2, H * 0.08, m * 0.06); cloud(c, m, W * 0.82, H * 0.14, m * 0.05);
    var base = H * 0.76, ww = wd ? W * 0.3 : W * 0.78, hh = wd ? H * 0.5 : H * 0.34;
    if (wd) {
      // two neighbors and a gap between, so the street looks like a block
      twoflat(c, m, W * 0.02, base, ww, hh, '#c45a3c', '#f1e6d0', 0, '#3b6ea5');
      twoflat(c, m, W * 0.35, base, ww, hh * 1.04, '#d68a5a', '#fffdf8', 0, '#2f7d4f');
      twoflat(c, m, W * 0.68, base, ww, hh, '#b24a35', '#f1e6d0', 0, '#7a4aa0');
    } else {
      twoflat(c, m, W * 0.11, base, ww, hh, '#c45a3c', '#f1e6d0', 0, '#3b6ea5');
      // slivers of the neighbors on each side
      piece(c, m, '#d68a5a', R(-m * 0.1, base - hh * 0.93, W * 0.11 + m * 0.1, hh * 0.93));
      piece(c, m, '#b24a35', R(W * 0.89, base - hh * 0.98, W * 0.11 + m * 0.1, hh * 0.98));
      piece(c, m, '#fffdf8', R(-m * 0.1, base - hh * 0.93 - m * 0.03, W * 0.11 + m * 0.12, m * 0.03), { d: 0 });
      piece(c, m, '#f1e6d0', R(W * 0.89 - m * 0.02, base - hh * 0.98 - m * 0.03, W * 0.11 + m * 0.12, m * 0.03), { d: 0 });
      piece(c, m, '#a9d6ef', R(W * 0.02, base - hh * 0.75, W * 0.06, hh * 0.22), { d: 0, lw: Math.max(1.5, m * 0.004) });
      piece(c, m, '#a9d6ef', R(W * 0.92, base - hh * 0.75, W * 0.06, hh * 0.22), { d: 0, lw: Math.max(1.5, m * 0.004) });
    }
    // the parkway tree, an iron fence along the front, the sidewalk and the street
    if (!wd) tree(c, m, W * 0.93, base + m * 0.04, m * 0.46, '#6fbf73');
    piece(c, m, '#7fc77a', R(-4, base, W + 8, H * 0.05), { d: 0 });
    line(c, m, 0, base + m * 0.01, W, base + m * 0.01, Math.max(2, m * 0.005));
    for (x = m * 0.02; x < W; x += m * 0.05) line(c, m, x, base - m * 0.045, x, base + m * 0.01, Math.max(1.5, m * 0.0035));
    line(c, m, 0, base - m * 0.045, W, base - m * 0.045, Math.max(2, m * 0.005));
    var sw = base + H * 0.05;
    piece(c, m, '#cfcfd8', R(-4, sw, W + 8, H * 0.07), { d: 0 });
    c.strokeStyle = '#a8a8b8'; c.lineWidth = Math.max(1.5, m * 0.004); for (x = m * 0.15; x < W; x += m * 0.4) { c.beginPath(); c.moveTo(x, sw); c.lineTo(x - m * 0.04, sw + H * 0.07); c.stroke(); }
    piece(c, m, '#e4e4ea', R(-4, sw + H * 0.07, W + 8, m * 0.02), { d: 0 });
    piece(c, m, '#4b4768', R(-4, sw + H * 0.07 + m * 0.02, W + 8, H), { d: 0 });
    c.fillStyle = '#fff3a8'; for (x = m * 0.05; x < W; x += m * 0.2) c.fillRect(x, H * 0.965, m * 0.1, m * 0.012);
  }

  var prev = SK.drawBackdrop;
  SK.drawBackdrop = function (ctx, W, H, id, opt) {
    var f = id === 'chi-bean' ? drawBean : id === 'chi-beach' ? drawBeach : id === 'chi-pier' ? drawPier : id === 'chi-fountain' ? drawFountain : id === 'chi-twoflat' ? drawTwoflat : null;
    if (f || id === 'chi-river' || id === 'chi-river-green') {
      ctx.save();
      if (f) f(ctx, W, H); else drawRiver(ctx, W, H, id === 'chi-river-green');
      ctx.restore();
      return;
    }
    prev(ctx, W, H, id, opt);
  };
})();
