/* DIBS Puppet Studio: the mouth rig.
   The cardboard characters have no mouth, so this draws one over the head art, inside the head's transform (like the eyes), when the mouth is open.
   SK.drawMouth(ctx, look, mouth, flip) with mouth = {open: 0..1}. Closed (open under 0.03) draws nothing: the head art shows as it is.
   Open: the closed beak, jaw or muzzle is covered, then a dark mouth gap, a lower beak or jaw piece that drops by `open`, and flat paper pieces with
   the same ink outline as the head. Flat colors only (no gradients, no blur). Every coordinate is in the head part's 100 x 100 art, like SK.EYE_DEFS.
   Colors are read from the head art itself (once per look), so every color variant matches. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var D2R = Math.PI / 180;
  var GAP = '#3a1f2b', TONGUE = '#e0728e', TOOTH = '#fffdf8';

  /* a color from the head art at (x, y), art units; cached on the look */
  function sampler(look) {
    if (look._mp) return look._mp;
    var cut = look.parts && look.parts.head, cache = {}, cx = null;
    function get(x, y, dflt) {
      var key = x + ',' + y;
      if (cache[key]) return cache[key];
      var col = dflt;
      try {
        if (!cx) { var cv = document.createElement('canvas'); cv.width = cut.art.width; cv.height = cut.art.height; cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(cut.art, 0, 0); }
        var u = (cut.cw - 56) / 100, d = cx.getImageData(Math.round(cut.cw / 2 + (x - 50) * u), Math.round(cut.ch / 2 + (y - 50) * u), 1, 1).data;
        if (d[3] > 200) col = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
      } catch (e) {}
      cache[key] = col; return col;
    }
    look._mp = { samp: get };
    return look._mp;
  }

  function rot(p, hx, hy, deg) {
    var a = deg * D2R, c = Math.cos(a), s = Math.sin(a), x = p[0] - hx, y = p[1] - hy;
    return [hx + x * c - y * s, hy + x * s + y * c];
  }
  function poly(pts) { var d = '', i; for (i = 0; i < pts.length; i++) d += (i ? 'L' : 'M') + pts[i][0].toFixed(2) + ' ' + pts[i][1].toFixed(2); return d + 'Z'; }
  function fillPath(c, d, fill) { c.fillStyle = fill; c.fill(new Path2D(d)); }
  function strokePath(c, d, ink, w) { c.strokeStyle = ink; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(new Path2D(d)); }
  function shape(c, d, fill, ink, w) { var p = new Path2D(d); c.fillStyle = fill; c.fill(p); if (ink) { c.strokeStyle = ink; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p); } }
  function erase(c, d) { c.save(); c.globalCompositeOperation = 'destination-out'; c.fill(new Path2D(d)); c.restore(); }
  function tooth(c, x, y, w, h, up, ink, lw) {
    var s = up ? -1 : 1;
    shape(c, 'M' + (x - w / 2) + ' ' + y + 'L' + (x + w / 2) + ' ' + y + 'L' + x + ' ' + (y + s * h) + 'Z', TOOTH, ink, lw);
  }
  function qy(y0, cy, y1, t) { return (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1; }

  /* A beak or snout that hinges: the upper piece stays, the lower piece swings about the hinge, the dark gap shows between.
     g = {erase: path under the closed beak (removed from the art), T: tip, U: upper base corner, S: hinge/seam point on the base, L: lower base corner,
     maxDeg, ink, fillAt: [x, y] where to read the beak paper color, lw, extra(c, o, S)} */
  function hingedBeak(g) {
    return function (c, o, S) {
      var T = g.T, U = g.U, H = g.S, L = g.L, deg = -g.maxDeg * o, fill = S.samp(g.fillAt[0], g.fillAt[1], g.fallback || '#4b4860');
      var lt = rot(T, H[0], H[1], deg), ll = rot(L, H[0], H[1], deg), lw = g.lw || 2.4;
      erase(c, g.erase);
      shape(c, poly([H, T, lt]), GAP, null, 0);                       // the dark gap between the two pieces
      if (o > 0.3) {                                                  // a tongue tip
        var m = [(H[0] * 0.55 + (T[0] + lt[0]) / 2 * 0.45), (H[1] * 0.55 + (T[1] + lt[1]) / 2 * 0.45)];
        shape(c, poly([[H[0], H[1]], [H[0] + (T[0] - H[0]) * 0.5, H[1] + (T[1] - H[1]) * 0.5 + 0.4], [H[0] + (lt[0] - H[0]) * 0.5, H[1] + (lt[1] - H[1]) * 0.5 - 0.3]]), TONGUE, null, 0);
        void m;
      }
      shape(c, poly([H, lt, ll]), fill, g.ink, lw);                   // lower piece, swung down
      shape(c, poly([T, U, H]), fill, g.ink, lw);                     // upper piece, stays
      if (g.extra) g.extra(c, o, S);
    };
  }

  var INK = '#3d3a4f';
  var DEFS = {};

  /* Dibs and the pigeon: a short cone beak, seen from the front. The cone is covered with head paper, a short upper beak stays, a dark mouth opens
     under it and a small lower beak drops. */
  DEFS.dibs = {
    draw: function (c, o, S) {
      var drop = 5 * o, beak = S.samp(50, 46, '#4b4860'), ink = INK;
      shape(c, 'M41.4 44.5H58.6V49.5A21.3 21.3 0 0 1 41.4 49.5Z', S.head, null, 0);        // paper over the closed cone (the head ring below stays)
      shape(c, 'M44.6 44.4Q43.6 49.4 ' + (45.8) + ' ' + (49.8 + drop) + 'L54.2 ' + (49.8 + drop) + 'Q56.4 49.4 55.4 44.4Z', GAP, null, 0);
      if (o > 0.35) shape(c, 'M47 ' + (49.6 + drop) + 'Q50 ' + (47.6 + drop * 0.55) + ' 53 ' + (49.6 + drop) + 'Z', TONGUE, null, 0);
      shape(c, 'M45.4 ' + (48.6 + drop) + 'L54.6 ' + (48.6 + drop) + 'L50 ' + (54.4 + drop) + 'Z', beak, ink, 2.5);                 // lower beak
      shape(c, 'M43.8 42.6L56.2 42.6L50 46.9Z', beak, ink, 2.6);                                                           // upper beak, shorter than the closed cone
    }
  };
  DEFS.pigeon = DEFS.dibs;

  /* Chance (frog): the lower jaw drops. A dark gap shows under the smile line, upper teeth hang into it. */
  DEFS.chance = {
    draw: function (c, o, S) {
      var d = 6.2 * o, jaw = S.samp(60, 51.4, '#7dbc65'), ink = INK;
      shape(c, 'M32.4 48.4Q50 53.3 67.6 48.4L68 53.2L32 53.2Z', GAP, null, 0);
      if (o > 0.3) shape(c, 'M40 ' + (52.4 + d * 0.55) + 'Q50 ' + (49.2 + d * 0.55) + ' 60 ' + (52.4 + d * 0.55) + 'Z', TONGUE, null, 0);
      shape(c, 'M31.6 ' + (49.2 + d) + 'Q50 ' + (53.8 + d) + ' 68.4 ' + (49.2 + d) + 'L67.2 ' + (54.4 + d) + 'Q50 ' + (58 + d) + ' 32.8 ' + (54.4 + d) + 'Z', jaw, ink, 2.7);   // lower jaw, dropped
      strokePath(c, 'M32 47.4Q50 52 68 47.4', ink, 2.6);                                            // the smile line, now the upper lip
      [39.6, 48.6, 57.6].forEach(function (x) { var t = (x - 32) / 36, y = qy(47.4, 52, 47.4, t) + 1.0; tooth(c, x, y, 3.6, 2.2 + 1.8 * o, false, ink, 1.2); });
    }
  };

  /* Hiram (bulldog): a dark mouth opens under the w shaped lip line, the two fangs ride up on the lower lip, a tongue shows. */
  DEFS.hiram = {
    draw: function (c, o, S) {
      var cream = S.samp(38, 51, '#f4eadd'), ink = INK, yb = 55.2 + 5.6 * o, cy = 2 * yb - 54.4, wl = 'M37 53.4Q43 58.3 50 53.2Q57 58.3 63 53.4';
      shape(c, 'M38.4 46.6H46.4V53.7H38.4Z', cream, null, 0); shape(c, 'M53.6 46.6H61.6V53.7H53.6Z', cream, null, 0);   // paper over the closed fangs
      shape(c, 'M37.4 54Q43 59.6 50 54.6Q57 59.6 62.6 54Q50 ' + cy + ' 37.4 54Z', GAP, null, 0);
      if (o > 0.3) shape(c, 'M44 ' + (yb - 0.2) + 'Q50 ' + (yb - 4.6) + ' 56 ' + (yb - 0.2) + 'Q50 ' + (yb + 0.9) + ' 44 ' + (yb - 0.2) + 'Z', TONGUE, null, 0);
      strokePath(c, 'M37.6 54Q50 ' + cy + ' 62.4 54', ink, 2.2);                                    // the lower lip
      strokePath(c, wl, ink, 2.8);                                                                 // the upper lip line again, over the gap
      [43.4, 56.6].forEach(function (x) { var t = (x - 37.4) / 25, ly = qy(54, cy, 54, t) - 0.6; shape(c, 'M' + (x - 2.9) + ' ' + ly + 'L' + x + ' ' + (ly - 5.8) + 'L' + (x + 2.9) + ' ' + ly + 'Z', ink, ink, 1.4); shape(c, 'M' + (x - 1.1) + ' ' + (ly - 0.9) + 'L' + x + ' ' + (ly - 3.9) + 'L' + (x + 1.1) + ' ' + (ly - 0.9) + 'Z', TOOTH, null, 0); });
    }
  };

  /* Ivy and Monty: a thin side-on beak that splits. Ivy is dark, Monty's has an orange nostril. */
  DEFS.ivy = {
    draw: hingedBeak({ erase: 'M18.4 23.9L31 17.6L31 31.4Z', T: [20.4, 24.2], U: [31.8, 20.1], S: [32.4, 24.9], L: [32.2, 29.2], maxDeg: 30, ink: INK, fillAt: [27.5, 24.3], lw: 2.2, fallback: '#5a5672' })
  };
  DEFS.monty = {
    draw: hingedBeak({ erase: 'M18.8 39.9L29.9 35.4L29.9 46.4Z', T: [20.6, 39.9], U: [32.4, 37.4], S: [33.2, 41.5], L: [33.6, 45.2], maxDeg: 32, ink: INK, fillAt: [27, 38.9], lw: 2.2, fallback: '#5a5672',
      extra: function (c, o, S) { shape(c, 'M26.6 40.2L30.6 39.1L30.6 41.5Z', S.samp(28.6, 40.6, '#f78f3e'), null, 0); } })
  };

  /* Sue (the skull): the lower jaw swings down about a hinge at the back, the upper teeth hang into a dark gap, small teeth stand on the jaw. */
  DEFS.sue = {
    draw: function (c, o, S) {
      var deg = -15 * o, H = [51.4, 42.2], ink = INK, cream = S.samp(36, 47.6, '#efe4cc'), i, x, base;
      var jl = [[20.4, 44.6], [52.6, 43.6], [50.9, 48.4], [36, 52.2], [22.4, 49.2]];     // the jaw, closed
      var jr = jl.map(function (p) { return rot(p, H[0], H[1], deg); });
      shape(c, poly([[20.6, 40.6], [52.6, 40.6], [52.8, 42.6], jr[1], jr[0], [20.3, 41.6]]), GAP, ink, 2.6);       // the gap, between the skull and the jaw
      for (i = 0; i < 5; i++) { x = 24.6 + i * 5.05; base = 40.5 - (x - 22.3) * 0.03; shape(c, 'M' + (x - 2.5) + ' ' + base + 'L' + (x + 2.5) + ' ' + base + 'L' + x + ' ' + (base + 3.7) + 'Z', TOOTH, ink, 1.1); }
      c.save(); c.translate(H[0], H[1]); c.rotate(deg * D2R); c.translate(-H[0], -H[1]);
      shape(c, 'M20.6 44.4L52.6 43.4L51.2 48.3Q36 55.2 22.2 49.2Z', ink, ink, 2.6);                                  // the jaw, solid ink band
      shape(c, 'M24.4 46.4Q36.6 51.4 49.4 44.8L49.4 46.2Q36.6 53.4 24.4 47.8Z', cream, null, 0);                    // the cream bottom of it
      if (o > 0.3) shape(c, 'M29 44.6Q36 40.6 43 44.6Z', TONGUE, null, 0);
      for (i = 0; i < 4; i++) { x = 26.6 + i * 6.6; tooth(c, x, 44.6 - (x - 20) * 0.025, 4.4, 3, true, ink, 1.1); }
      c.restore();
    }
  };

  /* Wacker (the hooked beak): the upper beak stays; a small lower beak swings out from under it and a dark gap shows. */
  DEFS.wacker = {
    draw: function (c, o, S) {
      var H = [31.2, 33.8], ink = '#2a2350', deg = -30 * o, fill = S.samp(14, 30, '#6c7791'), len = Math.min(1, 0.35 + o * 4);
      var T = [H[0] + (20.8 - H[0]) * len, H[1] + (38.8 - H[1]) * len], B = [30.2, 39.8];
      var Tr = rot(T, H[0], H[1], deg), Br = rot(B, H[0], H[1], deg), P1 = [23.4, 35.2], P2 = [21.4, 41.6];
      shape(c, poly([H, P1, P2, Tr, Br]), GAP, null, 0);
      if (o > 0.35) shape(c, poly([[H[0] - 1, H[1] + 1], [H[0] - 5.5, H[1] + 3.2], [Tr[0] + 3.2, Tr[1] - 0.5]]), TONGUE, null, 0);
      shape(c, poly([[H[0] + 0.4, H[1] - 0.4], Tr, Br]), fill, ink, 2.5);
    }
  };

  SK.MOUTH_DEFS = DEFS;
  SK.drawMouth = function (ctx, look, m, flip) {
    var def = DEFS[look.kind], o = m && m.open;
    if (!def || !(o > 0.03)) return;
    if (o > 1) o = 1;
    var S = sampler(look);
    S.head = look.lid || '#d9a46b';
    ctx.save();
    try { def.draw(ctx, o, S); } catch (e) {}
    ctx.restore();
  };
})();
