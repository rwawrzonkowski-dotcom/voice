// Shapes: outlines from pixel masks, closed solids, tiles and frames. Units are mm.
(function (root) {
  'use strict';
  var earcut = root.earcut || require('../vendor/earcut.js');
  var F = { base: 2.4, side: 1.2, lip: 2.6, floor: 2.4, pocket: 1.2, rail: 3, edge: 2, stop: 3, bump: 4, bumpH: 0.35, bed: 250 };

  // ---- outlines (marching squares; points in doubled pixel units) ----
  function contours(mask, w, h) {
    var next = new Map(), x, y, K = 2 * w + 8;
    var at = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] ? 1 : 0; };
    var key = function (px, py) { return (py + 4) * K + px + 4; };
    var seg = function (a, b) { next.set(key(a[0], a[1]), [a, b]); };
    for (y = -1; y < h; y++) for (x = -1; x < w; x++) {
      var tl = at(x, y), tr = at(x + 1, y), br = at(x + 1, y + 1), bl = at(x, y + 1);
      var c = tl * 8 + tr * 4 + br * 2 + bl;
      if (c === 0 || c === 15) continue;
      var T = [2 * x + 1, 2 * y], R = [2 * x + 2, 2 * y + 1], B = [2 * x + 1, 2 * y + 2], L = [2 * x, 2 * y + 1];
      // inside stays on the same side of every segment
      switch (c) {
        case 1: seg(L, B); break; case 2: seg(B, R); break; case 3: seg(L, R); break;
        case 4: seg(R, T); break; case 5: seg(R, T); seg(L, B); break; case 6: seg(B, T); break;
        case 7: seg(L, T); break; case 8: seg(T, L); break; case 9: seg(T, B); break;
        case 10: seg(T, L); seg(B, R); break; case 11: seg(T, R); break; case 12: seg(R, L); break;
        case 13: seg(R, B); break; case 14: seg(B, L); break;
      }
    }
    var loops = [];
    while (next.size) {
      var start = next.keys().next().value, k = start, loop = [];
      do { var s = next.get(k); next.delete(k); loop.push(s[0]); k = key(s[1][0], s[1][1]); } while (k !== start && next.has(k));
      loops.push(loop);
    }
    return loops;
  }
  function simplify(pts, tol) {
    if (pts.length < 4) return pts;
    var far = 0, best = -1, i;
    for (i = 1; i < pts.length; i++) { var d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > best) { best = d; far = i; } }
    var dp = function (a) {
      var keep = new Uint8Array(a.length), st = [[0, a.length - 1]]; keep[0] = keep[a.length - 1] = 1;
      while (st.length) {
        var s = st.pop(), p = a[s[0]], q = a[s[1]], m = tol, mi = -1;
        var dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
        for (var j = s[0] + 1; j < s[1]; j++) { var e = Math.abs(dx * (a[j][1] - p[1]) - dy * (a[j][0] - p[0])) / len; if (e > m) { m = e; mi = j; } }
        if (mi >= 0) { keep[mi] = 1; st.push([s[0], mi], [mi, s[1]]); }
      }
      return a.filter(function (_, j) { return keep[j]; });
    };
    var out = dp(pts.slice(0, far + 1)).slice(0, -1).concat(dp(pts.slice(far).concat([pts[0]])).slice(0, -1));
    return out.length >= 3 ? out : pts;
  }
  function area(p) { var a = 0; for (var i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; }
  function inside(pt, p) {
    var c = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < (p[j][0] - p[i][0]) * (pt[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  }

  // ---- solids ----
  function Mesh() { this.v = []; this.t = []; }
  Mesh.prototype.add = function (m) { var n = this.v.length; for (var i = 0; i < m.v.length; i++) this.v.push(m.v[i]); for (i = 0; i < m.t.length; i++) this.t.push([m.t[i][0] + n, m.t[i][1] + n, m.t[i][2] + n]); return this; };
  Mesh.prototype.map = function (fn) { var m = new Mesh(); m.v = this.v.map(fn); m.t = this.t.slice(); if (volume(m) < 0) m.t = m.t.map(function (t) { return [t[0], t[2], t[1]]; }); return m; };
  Mesh.prototype.move = function (dx, dy, dz) { return this.map(function (p) { return [p[0] + dx, p[1] + dy, p[2] + (dz || 0)]; }); };
  function volume(m) {
    var s = 0;
    for (var i = 0; i < m.t.length; i++) { var a = m.v[m.t[i][0]], b = m.v[m.t[i][1]], c = m.v[m.t[i][2]];
      s += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    return s / 6;
  }
  // every edge used once in each direction
  function closed(m) {
    var e = new Map();
    for (var i = 0; i < m.t.length; i++) for (var k = 0; k < 3; k++) {
      var key = m.t[i][k] + '_' + m.t[i][(k + 1) % 3]; if (e.has(key)) return false; e.set(key, 1);
    }
    for (var it of e.keys()) { var p = it.split('_'); if (!e.has(p[1] + '_' + p[0])) return false; }
    return true;
  }
  // outer ring and hole rings -> closed prism
  function prism(outer, holes, z0, z1) {
    var rings = [area(outer) > 0 ? outer : outer.slice().reverse()].concat((holes || []).map(function (h) { return area(h) < 0 ? h : h.slice().reverse(); }));
    var flat = [], hi = [], n = 0;
    rings.forEach(function (r, i) { if (i) hi.push(n); r.forEach(function (p) { flat.push(p[0], p[1]); n++; }); });
    var tri = earcut(flat, hi), m = new Mesh(), i;
    for (i = 0; i < n; i++) m.v.push([flat[2 * i], flat[2 * i + 1], z0]);
    for (i = 0; i < n; i++) m.v.push([flat[2 * i], flat[2 * i + 1], z1]);
    for (i = 0; i < tri.length; i += 3) {
      var a = tri[i], b = tri[i + 1], c = tri[i + 2];
      var ccw = (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]) > 0;
      if (!ccw) { var s = b; b = c; c = s; }
      m.t.push([n + a, n + b, n + c], [a, c, b]);
    }
    var o = 0;
    rings.forEach(function (r) {
      for (var j = 0; j < r.length; j++) { var p = o + j, q = o + (j + 1) % r.length; m.t.push([p, q, n + q], [p, n + q, n + p]); }
      o += r.length;
    });
    return m;
  }
  // mask -> closed solid. toMM maps doubled-pixel points to mm.
  function extrudeMask(mask, w, h, toMM, z0, z1) {
    var loops = contours(mask, w, h), tols = [1.3, 0.8, 0.4, 0, 1.3, 0.8, 0.4, 0], result;
    for (var t = 0; t < tols.length; t++) {
      var polys = loops.map(function (l) { return simplify(l, tols[t]); }).map(function (l) { return l.map(toMM); });
      // second round: nudge points by under 0.004 mm, so no three sit on one line and confuse the triangulation
      if (t >= 4) polys = polys.map(function (l) { return l.map(function (p) { var a = Math.sin(p[0] * 127.1 + p[1] * 311.7) * 43758.5, b = Math.sin(p[0] * 269.5 + p[1] * 183.3) * 43758.5; return [p[0] + (a - Math.floor(a) - 0.5) * 0.008, p[1] + (b - Math.floor(b) - 0.5) * 0.008]; }); });
      // orientation in mask space tells outer from hole
      var raw = loops.map(function (l) { return area(l); });
      var outerSign = 0, big = 0; raw.forEach(function (a) { if (Math.abs(a) > big) { big = Math.abs(a); outerSign = Math.sign(a); } });
      var outers = [], holes = [];
      polys.forEach(function (p, i) { (Math.sign(raw[i]) === outerSign ? outers : holes).push({ p: p, a: Math.abs(area(p)), h: [] }); });
      outers.sort(function (a, b) { return a.a - b.a; });
      holes.forEach(function (hole) { for (var i = 0; i < outers.length; i++) if (outers[i].a > hole.a && inside(hole.p[0], outers[i].p)) { outers[i].h.push(hole.p); return; } });
      result = new Mesh();
      var ok = true;
      outers.forEach(function (o) { var m = prism(o.p, o.h, z0, z1); if (!closed(m)) ok = false; result.add(m); });
      result.ok = ok;
      if (ok) return result;
    }
    return result;
  }

  // ---- tile base: flat, with the top and bottom edges sloped for the frame rails ----
  function extrudeX(profile, x0, x1) { // profile in (y,z)
    return prism(profile, [], x0, x1).map(function (p) { return [p[2], p[0], p[1]]; });
  }
  function box(x0, y0, z0, x1, y1, z1) { return prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [], z0, z1); }
  function tileBase(W) {
    var a = W / 2, s = F.base - F.side;
    return extrudeX([[-a, 0], [a, 0], [a, F.side], [a - s, F.base], [-a + s, F.base], [-a, F.side]], -a, a);
  }

  // ---- frame ----
  function split(n, max) { var k = Math.ceil(n / max), out = []; for (var i = 0; i < k; i++) out.push(Math.floor(n / k) + (i < n % k ? 1 : 0)); return out; }
  function limits(W, c) { return { cols: Math.floor((F.bed - F.stop - F.bump - 0.5) / W), rows: Math.floor((F.bed - 2 * F.edge) / (W + 2 * c + F.rail)) }; }
  var KEY = { end: 5, waist: 3, len: 7 }; // half sizes: half width at the end, at the waist, depth into each part
  function keyMesh(gap) {
    var e = KEY.end - gap, w = KEY.waist - gap, l = KEY.len - gap;
    return prism([[-l, -e], [0, -w], [l, -e], [l, e], [0, w], [-l, e]], [], 0, F.pocket - 0.2);
  }
  // join: which sides meet another section
  function section(o) {
    var W = o.tile, c = o.clear, n = o.cols, m = o.rows, join = o.join || {};
    var left = !join.left, right = !join.right;
    var slot = W + 2 * c;
    var L = n * W + 0.5 + (left ? F.stop : 0) + (right ? F.bump : 0);
    var H = m * slot + (m - 1) * F.rail + 2 * F.edge;
    var mesh = new Mesh();
    // floor bottom layer: outline with half bow-tie pockets where a neighbour joins
    var notch = function (len) { return [len * 0.25, len * 0.75]; };
    var ring = [[0, 0]];
    var side = function (on, len, pt) {
      if (!on) return;
      notch(len).forEach(function (s) { ring.push(pt(s - KEY.waist, 0), pt(s - KEY.end, KEY.len), pt(s + KEY.end, KEY.len), pt(s + KEY.waist, 0)); });
    };
    side(join.bottom, L, function (s, d) { return [s, d]; });
    ring.push([L, 0]);
    side(join.right, H, function (s, d) { return [L - d, s]; });
    ring.push([L, H]);
    side(join.top, L, function (s, d) { return [L - s, H - d]; });
    ring.push([0, H]);
    side(join.left, H, function (s, d) { return [d, H - s]; });
    // a window under every tile saves filament and lets you push a tile out from behind
    var windows = [], inset = 9;
    for (var a = 0; a < n; a++) for (var b = 0; b < m; b++) {
      var wx = (left ? F.stop : 0) + a * W, wy = F.edge + b * (slot + F.rail);
      windows.push([[wx + inset, wy + inset], [wx + W - inset, wy + inset], [wx + W - inset, wy + slot - inset], [wx + inset, wy + slot - inset]]);
    }
    mesh.add(prism(ring, windows, 0, F.pocket));
    mesh.add(prism([[0, 0], [L, 0], [L, H], [0, H]], windows, F.pocket, F.floor));
    var z = F.floor, top = F.lip, under = F.side, reach = top - under, r = F.rail / 2;
    var rail = function (prof) { mesh.add(extrudeX(prof.map(function (p) { return [p[0], p[1] + z]; }), 0, L)); };
    rail([[0, 0], [F.edge, 0], [F.edge, under], [F.edge + reach, top], [0, top]]);
    rail([[H - F.edge, 0], [H, 0], [H, top], [H - F.edge - reach, top], [H - F.edge, under]]);
    var slots = [];
    for (var i = 0; i < m; i++) slots.push(F.edge + i * (slot + F.rail));
    for (i = 1; i < m; i++) { var y = slots[i] - r; rail([[y - r, 0], [y + r, 0], [y + r, under], [y + r + reach, top], [y - r - reach, top], [y - r, under]]); }
    if (left) mesh.add(box(0, 0, z, F.stop, H, z + top));
    if (right) slots.forEach(function (y0) {
      var x0 = L - F.bump + 0.3;
      var wedge = prism([[x0, z], [x0 + 3, z], [x0 + 2, z + F.bumpH], [x0 + 1.2, z + F.bumpH]], [], y0 + slot * 0.3, y0 + slot * 0.7);
      mesh.add(wedge.map(function (p) { return [p[0], p[2], p[1]]; }));
    });
    return { mesh: mesh, L: L, H: H, slots: slots, keys: (join.right ? 2 : 0) + (join.top ? 2 : 0) };
  }
  function frame(cols, rows, W, c) {
    var lim = limits(W, c), cs = split(cols, lim.cols), rs = split(rows, lim.rows), out = [], keys = 0;
    rs.forEach(function (m, j) { cs.forEach(function (n, i) {
      var s = section({ cols: n, rows: m, tile: W, clear: c, join: { left: i > 0, right: i < cs.length - 1, bottom: j > 0, top: j < rs.length - 1 } });
      s.name = 'frame-row' + (rs.length - j) + '-part' + (i + 1); s.cols = n; s.rows = m; keys += s.keys; out.push(s);
    }); });
    return { sections: out, keys: keys };
  }
  var api = { F: F, contours: contours, simplify: simplify, extrudeMask: extrudeMask, prism: prism, box: box, closed: closed, volume: volume, Mesh: Mesh, tileBase: tileBase, section: section, frame: frame, limits: limits, keyMesh: keyMesh, split: split };
  if (typeof module !== 'undefined') module.exports = api; else root.Geom = api;
})(typeof window !== 'undefined' ? window : globalThis);
