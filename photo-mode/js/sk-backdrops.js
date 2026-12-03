/* DIBS Stickers: Chicago backdrops in flat cut paper (the L on its tracks, the lakefront, the skyline at dusk) and the classroom calendar wall.
   Layers of plain colored paper with hard offset shadows. No gradients, no blur, no glow. Everything is a pure function of the frame size.
   Adds its ids to SK.BACKDROPS and wraps SK.drawBackdrop. SK.drawBackdrop(ctx, W, H, id, opt): opt.bare leaves the big wall calendar off the classroom wall (check-in draws its own). */
(function () {
  'use strict';
  var SK = window.SK;
  var INK = '#2a2350', FONT = 'Lexend, "Atkinson Hyperlegible", system-ui, sans-serif';
  var SHADOW = 'rgba(42,35,80,0.26)';

  SK.BACKDROPS.splice(5, 0,
    { id: 'lline', name: 'The L on its tracks' }, { id: 'lake', name: 'Lakefront' }, { id: 'skyline', name: 'Skyline at dusk' }, { id: 'classroom', name: 'Classroom calendar wall' });

  /* a flat paper shape: the hard offset shadow first, then the color. draw(c) only builds the path. */
  function layer(c, color, d, draw) {
    if (d) { c.save(); c.translate(d, d); draw(c); c.fillStyle = SHADOW; c.fill(); c.restore(); }
    draw(c); c.fillStyle = color; c.fill();
  }
  function rect(x, y, w, h) { return function (c) { c.beginPath(); c.rect(x, y, w, h); }; }
  function rrect(x, y, w, h, r) { return function (c) { SK.roundRect(c, x, y, w, h, r); }; }
  function poly(pts) { return function (c) { c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); }; }
  function circ(x, y, r) { return function (c) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); }; }
  function rnd(i) { var v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  function star4(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 8; i++) { var a = i / 8 * 6.2832 - 1.5708, rr = i % 2 ? r * 0.36 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath();
  }
  function star6(c, cx, cy, R) {
    c.beginPath();
    for (var i = 0; i < 12; i++) { var a = i / 12 * 6.2832 - 1.5708, r = i % 2 ? R * 0.56 : R; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    c.closePath();
  }
  function ink(c, w) { c.strokeStyle = INK; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; }

  /* ---------- the L on its tracks ---------- */
  function drawL(c, W, H) {
    var m = Math.min(W, H), d = Math.max(2, m * 0.008), i;
    c.fillStyle = '#a9d6ef'; c.fillRect(0, 0, W, H);
    layer(c, '#ffe9a8', 0, circ(W * 0.82, H * 0.13, m * 0.075));
    // buildings behind, two tones
    var x = -m * 0.02;
    for (i = 0; x < W; i++) { var bw = m * (0.1 + rnd(i) * 0.1), bh = H * (0.16 + rnd(i + 9) * 0.14); layer(c, '#8aa9c9', d, rect(x, H * 0.62 - bh, bw, bh + 4)); x += bw + m * 0.01; }
    x = m * 0.03;
    for (i = 20; x < W; i++) {
      var bw2 = m * (0.09 + rnd(i) * 0.09), bh2 = H * (0.08 + rnd(i + 5) * 0.12);
      layer(c, '#7391b5', d, rect(x, H * 0.62 - bh2, bw2, bh2 + 4));
      c.fillStyle = '#a9c4de';
      for (var wy = H * 0.62 - bh2 + m * 0.02; wy < H * 0.6; wy += m * 0.045) c.fillRect(x + bw2 * 0.2, wy, bw2 * 0.18, m * 0.022), c.fillRect(x + bw2 * 0.6, wy, bw2 * 0.18, m * 0.022);
      x += bw2 + m * 0.03;
    }
    // the elevated structure: pillars, a deck, a zigzag truss
    var deckY = H * 0.66, deckH = H * 0.035;
    for (x = m * 0.06; x < W; x += m * 0.34) layer(c, '#6e6a8c', d, rect(x, deckY, m * 0.04, H * 0.88 - deckY));
    layer(c, '#5d5a7a', d, rect(-4, deckY, W + 8, deckH));
    c.fillStyle = '#4b4768'; c.beginPath();
    var tw = m * 0.1; c.moveTo(0, deckY + deckH);
    for (x = 0; x < W + tw; x += tw) { c.lineTo(x + tw / 2, deckY + deckH + H * 0.045); c.lineTo(x + tw, deckY + deckH); }
    c.closePath(); c.fill();
    // ties and two rails
    c.fillStyle = '#3b3858';
    for (x = -m * 0.01; x < W; x += m * 0.045) c.fillRect(x, deckY - m * 0.012, m * 0.018, m * 0.014);
    c.fillRect(0, deckY - m * 0.026, W, m * 0.012);
    // the train: a long silver car with a blue stripe, a row of windows and one red flag star
    var tY = H * 0.43, tH = deckY - m * 0.03 - tY, tX = -m * 0.1, tW = W * 1.02;
    layer(c, '#dfe3ec', d * 1.5, rrect(tX, tY, tW, tH, tH * 0.22));
    c.fillStyle = '#41a0d8'; c.fillRect(tX, tY + tH * 0.66, tW, tH * 0.13);
    c.fillStyle = '#8f96ad'; c.fillRect(tX, tY + tH * 0.1, tW, tH * 0.04);
    var wn = Math.max(3, Math.round(tW / (m * 0.22)));
    for (i = 0; i < wn; i++) {
      var wx = tX + tW * (i + 0.5) / wn - m * 0.07;
      layer(c, '#3d4a6b', 0, rrect(wx, tY + tH * 0.2, m * 0.14, tH * 0.36, m * 0.015));
      c.fillStyle = '#bfe3f7'; c.fillRect(wx + m * 0.012, tY + tH * 0.24, m * 0.05, tH * 0.12);
    }
    c.fillStyle = '#e4002b'; star6(c, tX + tW * 0.5 + m * 0.12, tY + tH * 0.88, m * 0.022); c.fill();
    // the street
    layer(c, '#4b4768', 0, rect(0, H * 0.88, W, H * 0.12));
    c.fillStyle = '#fff3a8';
    for (x = m * 0.03; x < W; x += m * 0.16) c.fillRect(x, H * 0.945, m * 0.08, m * 0.014);
  }

  /* ---------- the lakefront ---------- */
  function drawLake(c, W, H) {
    var m = Math.min(W, H), d = Math.max(2, m * 0.008), i, x;
    c.fillStyle = '#8ccbe9'; c.fillRect(0, 0, W, H * 0.3);
    c.fillStyle = '#bfe6f6'; c.fillRect(0, H * 0.3, W, H * 0.22);
    layer(c, '#ffe08a', d, function (k) { k.beginPath(); k.arc(W * 0.74, H * 0.52, m * 0.13, Math.PI, 0); k.closePath(); });
    // a few small gulls
    ink(c, Math.max(2, m * 0.006));
    [[0.2, 0.12, 1], [0.3, 0.17, 0.7], [0.58, 0.1, 0.8]].forEach(function (g) {
      var gx = W * g[0], gy = H * g[1], s = m * 0.035 * g[2];
      c.beginPath(); c.moveTo(gx - s, gy); c.quadraticCurveTo(gx - s * 0.5, gy - s * 0.8, gx, gy); c.quadraticCurveTo(gx + s * 0.5, gy - s * 0.8, gx + s, gy); c.stroke();
    });
    // a tiny skyline on the horizon
    var hs = [0.06, 0.11, 0.08, 0.17, 0.1, 0.07, 0.13, 0.09];
    x = m * 0.02;
    hs.forEach(function (h, k) { var bw = m * 0.05; layer(c, '#7a8fb8', 0, rect(x, H * 0.52 - H * h, bw, H * h)); if (k === 3) { c.fillStyle = '#7a8fb8'; c.fillRect(x + bw * 0.4, H * 0.52 - H * h - m * 0.05, m * 0.008, m * 0.05); } x += bw + m * 0.004; });
    // the lake: scalloped paper strips
    var cols = ['#5fb3e0', '#4aa0d4', '#3a8cc4', '#2e78b0'], ys = [0.52, 0.6, 0.7, 0.8];
    cols.forEach(function (col, k) {
      var y0 = H * ys[k], r = m * (0.045 + k * 0.008);
      layer(c, col, d, function (q) { q.beginPath(); q.moveTo(-r, H); q.lineTo(-r, y0); for (var xx = -r; xx < W + r * 2; xx += r * 2) q.arc(xx + r, y0, r, Math.PI, 0); q.lineTo(W + 4 * r, H); q.closePath(); });
    });
    // a sailboat
    var bx = W * 0.26, by = H * 0.63;
    layer(c, '#e4002b', d, poly([[bx - m * 0.1, by], [bx + m * 0.1, by], [bx + m * 0.07, by + m * 0.04], [bx - m * 0.07, by + m * 0.04]]));
    layer(c, '#fffdf8', d, poly([[bx, by - m * 0.2], [bx, by - m * 0.01], [bx + m * 0.09, by - m * 0.01]]));
    layer(c, '#fffdf8', d, poly([[bx - m * 0.01, by - m * 0.16], [bx - m * 0.01, by - m * 0.01], [bx - m * 0.08, by - m * 0.01]]));
    // the beach and the path
    layer(c, '#f1d9a5', d, function (q) { q.beginPath(); q.moveTo(-4, H * 0.9); q.quadraticCurveTo(W * 0.5, H * 0.84, W + 4, H * 0.9); q.lineTo(W + 4, H); q.lineTo(-4, H); q.closePath(); });
    c.fillStyle = '#e2c48a'; c.fillRect(0, H * 0.955, W, H * 0.045);
    c.fillStyle = '#fffdf8';
    for (i = 0; i < 9; i++) c.fillRect(W * (i / 9 + 0.03), H * 0.972, W * 0.05, m * 0.01);
  }

  /* ---------- the skyline at dusk ---------- */
  function drawSkyline(c, W, H) {
    var m = Math.min(W, H), d = Math.max(2, m * 0.008), i, x;
    var bands = [['#2f2a6b', 0], ['#4a3a86', 0.22], ['#8a4a92', 0.38], ['#c4568a', 0.52], ['#f08a63', 0.64], ['#ffc779', 0.74]];
    bands.forEach(function (b, k) { c.fillStyle = b[0]; c.fillRect(0, H * b[1], W, H * ((bands[k + 1] ? bands[k + 1][1] : 1) - b[1])); });
    c.fillStyle = '#fff3c4';
    [[0.1, 0.07, 1], [0.34, 0.14, 0.7], [0.62, 0.06, 0.9], [0.9, 0.2, 0.8], [0.46, 0.04, 0.6], [0.78, 0.13, 0.6]].forEach(function (s) { star4(c, W * s[0], H * s[1], m * 0.022 * s[2]); c.fill(); });
    // the moon: a disc and a cut
    c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(W * 0.8, H * 0.2, m * 0.08, 0, 6.2832); c.fill();
    c.fillStyle = '#4a3a86'; c.beginPath(); c.arc(W * 0.8 + m * 0.04, H * 0.2 - m * 0.02, m * 0.07, 0, 6.2832); c.fill();
    // two rows of towers, windows lit in the near row
    function row(col, base, minH, spread, seed, lit) {
      var xx = -m * 0.02, k;
      for (k = seed; xx < W; k++) {
        var bw = m * (0.07 + rnd(k) * 0.1), bh = H * (minH + rnd(k + 7) * spread), top = base - bh;
        layer(c, col, d, rect(xx, top, bw, bh + 6));
        if (rnd(k + 3) > 0.7) { c.fillStyle = col; c.fillRect(xx + bw * 0.45, top - m * 0.05, m * 0.008, m * 0.05); }
        if (lit) {
          c.fillStyle = '#ffd86b';
          for (var wy = top + m * 0.03; wy < base - m * 0.03; wy += m * 0.04) for (var wx = xx + bw * 0.15; wx < xx + bw * 0.85; wx += m * 0.035) if (rnd(wy * 3.1 + wx * 1.7) > 0.5) c.fillRect(wx, wy, m * 0.016, m * 0.02);
        }
        xx += bw + m * 0.006;
      }
    }
    row('#3d3680', H * 0.9, 0.12, 0.16, 3, false);
    row('#1f1b45', H * 0.93, 0.07, 0.2, 40, true);
    // a tall tower with two antennas
    var tx = W * 0.2, tb = H * 0.93, th = H * 0.42;
    layer(c, '#1f1b45', d, rect(tx, tb - th, m * 0.12, th + 6));
    layer(c, '#1f1b45', 0, rect(tx + m * 0.015, tb - th - m * 0.03, m * 0.04, m * 0.03));
    c.fillStyle = '#1f1b45'; c.fillRect(tx + m * 0.02, tb - th - m * 0.12, m * 0.006, m * 0.09); c.fillRect(tx + m * 0.07, tb - th - m * 0.1, m * 0.006, m * 0.07);
    c.fillStyle = '#e4002b'; c.beginPath(); c.arc(tx + m * 0.023, tb - th - m * 0.12, m * 0.008, 0, 6.2832); c.fill();
    // the river and the ground
    c.fillStyle = '#15122f'; c.fillRect(0, H * 0.93, W, H * 0.07);
    c.fillStyle = '#3b3880'; for (i = 0; i < 8; i++) c.fillRect(W * (i / 8 + 0.02), H * 0.96, W * 0.07, m * 0.01);
  }

  /* ---------- the classroom calendar wall ---------- */
  var MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  function drawClassroom(c, W, H, opt) {
    var m = Math.min(W, H), d = Math.max(2, m * 0.008), i, x, now = new Date();
    c.fillStyle = '#f6e3c0'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#efd5a6'; for (x = 0; x < W; x += m * 0.12) c.fillRect(x, 0, m * 0.012, H * 0.8);
    // wainscot, baseboard, floor
    layer(c, '#e0b07a', 0, rect(0, H * 0.78, W, H * 0.22));
    layer(c, '#a96f3f', 0, rect(0, H * 0.78, W, m * 0.02));
    c.fillStyle = '#c98f5a'; c.fillRect(0, H * 0.9, W, H * 0.1);
    c.fillStyle = '#b57c48'; for (x = 0; x < W; x += m * 0.2) c.fillRect(x, H * 0.9, m * 0.006, H * 0.1);
    c.fillRect(0, H * 0.9, W, m * 0.006);
    // bunting along the top
    var cl = ['#bcd9f5', '#f9cddd', '#fff3a8', '#c9edc2', '#e0d0f3'], n = Math.max(6, Math.round(W / (m * 0.11)));
    ink(c, Math.max(1.5, m * 0.004)); c.beginPath(); c.moveTo(0, H * 0.015); c.quadraticCurveTo(W * 0.5, H * 0.05, W, H * 0.015); c.stroke();
    for (i = 0; i < n; i++) {
      var t = (i + 0.5) / n, bx = W * t, by = H * 0.015 + (H * 0.035) * (1 - Math.pow(2 * t - 1, 2)) * 1.0 + H * 0.002, bw = W / n * 0.8;
      layer(c, cl[i % cl.length], d * 0.6, poly([[bx - bw / 2, by], [bx + bw / 2, by], [bx, by + bw * 1.1]]));
    }
    if (opt && opt.bare) {
      // a clock and a row of letter tiles, so the wall is not empty behind a prop
      var cx = W * 0.9, cy = H * 0.14, r = m * 0.05;
      layer(c, '#fffdf8', d, circ(cx, cy, r)); ink(c, Math.max(2, m * 0.005)); c.beginPath(); c.arc(cx, cy, r, 0, 6.2832); c.stroke();
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - r * 0.7); c.moveTo(cx, cy); c.lineTo(cx + r * 0.45, cy + r * 0.15); c.stroke();
      return;
    }
    // the big wall calendar: a white sheet, a color header, a grid of days, today circled
    var px = W * 0.1, py = H * 0.13, pw = W * 0.8, ph = H * 0.56;
    layer(c, '#fffdf8', d * 1.5, rect(px, py, pw, ph));
    c.fillStyle = '#bcd9f5'; c.fillRect(px, py, pw, ph * 0.16);
    ink(c, Math.max(1.5, m * 0.004)); c.strokeRect(px, py, pw, ph);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + (ph * 0.08) + 'px ' + FONT;
    c.fillText(MONTHS[now.getMonth()], px + pw / 2, py + ph * 0.08);
    var gx = px + pw * 0.04, gy = py + ph * 0.2, gw = pw * 0.92, gh = ph * 0.76, cw = gw / 7, chh = gh / 6;
    var first = new Date(now.getFullYear(), now.getMonth(), 1).getDay(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    c.strokeStyle = '#c9c2d8'; c.lineWidth = Math.max(1, m * 0.003);
    for (i = 0; i <= 7; i++) { c.beginPath(); c.moveTo(gx + i * cw, gy); c.lineTo(gx + i * cw, gy + gh); c.stroke(); }
    for (i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(gx, gy + i * chh); c.lineTo(gx + gw, gy + i * chh); c.stroke(); }
    c.font = '700 ' + Math.min(cw, chh) * 0.36 + 'px ' + FONT;
    for (i = 1; i <= dim; i++) {
      var k = first + i - 1, cx2 = gx + (k % 7) * cw + cw / 2, cy2 = gy + Math.floor(k / 7) * chh + chh / 2;
      if (i === now.getDate()) { c.fillStyle = '#e4002b'; c.beginPath(); c.arc(cx2, cy2, Math.min(cw, chh) * 0.4, 0, 6.2832); c.fill(); c.fillStyle = '#ffffff'; }
      else c.fillStyle = (k % 7 === 0 || k % 7 === 6) ? '#8a1c1c' : INK;
      c.fillText(String(i), cx2, cy2 + 1);
    }
    c.fillStyle = '#d9a83a'; c.beginPath(); c.arc(px + pw * 0.5, py - m * 0.004, m * 0.016, 0, 6.2832); c.fill(); ink(c, Math.max(1.5, m * 0.004)); c.stroke();
  }

  var prev = SK.drawBackdrop;
  SK.drawBackdrop = function (ctx, W, H, id, opt) {
    if (id === 'lline' || id === 'lake' || id === 'skyline' || id === 'classroom') {
      ctx.save();
      if (id === 'lline') drawL(ctx, W, H); else if (id === 'lake') drawLake(ctx, W, H); else if (id === 'skyline') drawSkyline(ctx, W, H); else drawClassroom(ctx, W, H, opt);
      ctx.restore();
      return;
    }
    prev(ctx, W, H, id);
  };
})();
