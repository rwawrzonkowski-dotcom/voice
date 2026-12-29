// Turns a word's picture and label into filament-colored pixels, and fixes what a 0.4 mm nozzle can't print.
(function (root) {
  'use strict';
  var PX = 10; // pixels per mm
  var FILAMENTS = [
    ['white', '#f7f7f2'], ['black', '#161616'], ['red', '#d22f27'], ['yellow', '#fcd92b'], ['blue', '#2f6fc4'], ['light blue', '#9fd2f2'],
    ['green', '#3f9d48'], ['orange', '#f28a1c'], ['brown', '#8a5a2b'], ['beige', '#ffe3bd'], ['pink', '#e8458f'], ['purple', '#6e4a9e'], ['gray', '#9a9a9a']
  ].map(function (f) { return { name: f[0], hex: f[1], lab: lab(hex(f[1])) }; });
  var BY = {}; FILAMENTS.forEach(function (f) { BY[f.name] = f; });
  function hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function lab(c) {
    var l = c.map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    var X = f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047), Y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]), Z = f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  }
  function dist(a, b) { return Math.hypot((a[0] - b[0]) * 0.8, a[1] - b[1], a[2] - b[2]); }
  function nearest(l, names) {
    if (l[0] < 32 && Math.hypot(l[1], l[2]) < 35 && names.indexOf('black') >= 0) return 'black';
    var best = names[0], d = 1e9;
    names.forEach(function (n) {
      // black is for lines; keep colored areas colored
      var e = dist(l, BY[n].lab) + (n === 'black' ? 25 : 0);
      if (e < d) { d = e; best = n; }
    });
    return best;
  }

  var images = new Map();
  function loadSvg(text) {
    return new Promise(function (ok, bad) {
      var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bad(new Error('picture will not load')); };
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    });
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function layout(tile) {
    var w = Math.round((tile - 2) * PX), h = Math.round((tile - 4) * PX);
    var label = Math.round(tile * 0.18 * PX), icon = Math.min(h - label - 5, w);
    return { w: w, h: h, label: label, icon: icon };
  }
  function fitText(ctx, text, width, height) {
    var font = function (s) { ctx.font = '700 ' + s + 'px "Studio Label", Arial, sans-serif'; };
    var fit = function (lines, max) {
      var s = max; font(s);
      var widest = Math.max.apply(null, lines.map(function (l) { return ctx.measureText(l).width; }));
      return widest > width ? Math.floor(s * width / widest) : s;
    };
    var one = { lines: [text], size: fit([text], Math.floor(height * 0.95)) };
    var words = text.split(' ');
    if (words.length > 1) {
      var best = null;
      for (var i = 1; i < words.length; i++) {
        var two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
        var s = fit(two, Math.floor(height * (height > 150 ? 0.3 : 0.55)));
        if (!best || s > best.size) best = { lines: two, size: s };
      }
      if (best.size > one.size) one = best;
    }
    font(one.size); return one;
  }

  // The word's picture as RGBA pixels (supersampled 2x) and its label as a mask.
  async function source(word, svg, tile) {
    var L = layout(tile), S = 2, ic = null;
    var t = canvas(L.w, L.h), tx = t.getContext('2d', { willReadFrequently: true });
    var area = svg ? { y: L.h - L.label, h: L.label } : { y: 0, h: L.h };
    var fit = fitText(tx, word.label, L.w - 6, area.h);
    tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillStyle = '#000';
    fit.lines.forEach(function (line, i) { tx.fillText(line, L.w / 2, area.y + area.h * (i + 0.5) / fit.lines.length + fit.size * 0.03); });
    var td = tx.getImageData(0, 0, L.w, L.h).data, text = new Uint8Array(L.w * L.h);
    for (var k = 0; k < text.length; k++) text[k] = td[4 * k + 3] > 110 ? 1 : 0;
    if (svg) {
      var img = images.get(svg) || await loadSvg(svg);
      var n = L.icon * S, c = canvas(n, n), x = c.getContext('2d', { willReadFrequently: true });
      var iw = img.width || 1, ih = img.height || 1, sc = n / Math.max(iw, ih);
      x.drawImage(img, (n - iw * sc) / 2, (n - ih * sc) / 2, iw * sc, ih * sc);
      ic = x.getImageData(0, 0, n, n).data;
    }
    return { L: L, S: S, icon: ic, text: text, size: fit.size / PX };
  }

  function disk(r) { var o = []; for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) o.push([x, y]); return o; }
  var R = disk(2);
  // pixels of m too narrow to hold a 0.5 mm disk
  function thin(m, w, h) {
    var open = new Uint8Array(w * h), x, y, i, a, b;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (!m[y * w + x]) continue;
      for (i = 0; i < R.length; i++) { a = x + R[i][0]; b = y + R[i][1]; if (a < 0 || b < 0 || a >= w || b >= h || !m[b * w + a]) break; }
      if (i === R.length) for (i = 0; i < R.length; i++) open[(y + R[i][1]) * w + x + R[i][0]] = 1;
    }
    var out = new Uint8Array(w * h);
    for (i = 0; i < out.length; i++) out[i] = m[i] && !open[i] ? 1 : 0;
    return out;
  }
  function specks(lab, w, h, min) { // recolor tiny blobs to what surrounds them
    var seen = new Uint8Array(w * h), n = 0;
    for (var s = 0; s < w * h; s++) {
      if (seen[s]) continue;
      var v = lab[s], st = [s], comp = [], edge = {}; seen[s] = 1;
      while (st.length) {
        var k = st.pop(), x = k % w; comp.push(k);
        [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w].forEach(function (q) {
          if (q < 0 || q >= w * h) return;
          if (lab[q] !== v) edge[lab[q]] = (edge[lab[q]] || 0) + 1; else if (!seen[q]) { seen[q] = 1; st.push(q); }
        });
      }
      if (comp.length < min) {
        var to = Object.keys(edge).sort(function (a, b) { return edge[b] - edge[a]; })[0];
        if (to !== undefined && v !== 0) { comp.forEach(function (k) { lab[k] = +to; }); n += comp.length; }
      }
    }
    return n;
  }

  // names: the plate's filaments. Returns lab (0 = bare base, else index+1 into names) and a quality report.
  function render(src, names, rim) {
    var L = src.L, w = L.w, h = L.h, lab_ = new Uint8Array(w * h), black = names.indexOf('black') + 1;
    var memo = new Map();
    var pick = function (r, g, b) { var key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2; var v = memo.get(key); if (v === undefined) { v = names.indexOf(nearest(lab([r, g, b]), names)) + 1; memo.set(key, v); } return v; };
    if (src.icon) {
      var ox = Math.floor((w - L.icon) / 2), n = L.icon * src.S;
      for (var y = 0; y < L.icon; y++) for (var x = 0; x < L.icon; x++) {
        var votes = {}, best = 0, bv = 0;
        for (var j = 0; j < src.S; j++) for (var i = 0; i < src.S; i++) {
          var p = 4 * ((y * src.S + j) * n + x * src.S + i), v = src.icon[p + 3] < 128 ? 0 : pick(src.icon[p], src.icon[p + 1], src.icon[p + 2]);
          var c = votes[v] = (votes[v] || 0) + (v === black ? 1.5 : 1);
          if (c > bv) { bv = c; best = v; }
        }
        lab_[y * w + x + ox] = best;
      }
    }
    for (var k = 0; k < w * h; k++) if (src.text[k]) lab_[k] = black;
    var before = lab_.slice(), ink = 0;
    for (k = 0; k < w * h; k++) if (before[k]) ink++;
    specks(lab_, w, h, 12);
    // thicken black lines; fold other slivers into their neighbours, or widen them if they stand alone
    var order = names.map(function (_, i) { return i + 1; }).filter(function (v) { return v !== black; }).concat([black]);
    order.forEach(function (v) {
      var m = new Uint8Array(w * h); for (var k = 0; k < m.length; k++) m[k] = lab_[k] === v ? 1 : 0;
      var t = thin(m, w, h);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var k2 = y * w + x; if (!t[k2]) continue;
        var near = {}, alone = true;
        R.forEach(function (o) { var a = x + o[0], b = y + o[1]; if (a >= 0 && b >= 0 && a < w && b < h) { var u = lab_[b * w + a]; if (u && u !== v) { near[u] = (near[u] || 0) + 1; alone = false; } } });
        if (v === black || alone) disk(v === black ? 1 : 2).forEach(function (o) { var a = x + o[0], b = y + o[1]; if (a >= 0 && b >= 0 && a < w && b < h && (v === black || !lab_[b * w + a])) lab_[b * w + a] = v; });
        else lab_[k2] = +Object.keys(near).sort(function (p, q) { return near[q] - near[p]; })[0];
      }
    });
    specks(lab_, w, h, 25);
    var changed = 0;
    for (k = 0; k < w * h; k++) if (before[k] !== lab_[k]) changed++;
    if (rim) {
      var rv = names.indexOf(nearest(lab(hex(rim)), names)) + 1;
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (xx < 8 || yy < 8 || xx >= w - 8 || yy >= h - 8) lab_[yy * w + xx] = rv;
    }
    var share = ink ? changed / ink : 0, notes = [];
    if (share > 0.14) notes.push('a lot of fine detail was changed');
    if (src.size < 3.6) notes.push('label is small');
    var grade = notes.length ? 'check' : share > 0.04 ? 'fixed' : 'good';
    return { lab: lab_, w: w, h: h, names: names, grade: grade, changed: share, notes: notes };
  }
  // raised height above the tile face
  function rise(name) { return name === 'white' ? 0.4 : name === 'black' ? 0.8 : 0.6; }

  // histogram of the picture's colors, for choosing each plate's filaments
  function histogram(src) {
    var h = new Map();
    if (src.icon) for (var p = 0; p < src.icon.length; p += 16) {
      if (src.icon[p + 3] < 128) continue;
      var key = (src.icon[p] >> 4) << 8 | (src.icon[p + 1] >> 4) << 4 | src.icon[p + 2] >> 4;
      h.set(key, (h.get(key) || 0) + 1);
    }
    var total = 0; h.forEach(function (v) { total += v; });
    return Array.from(h).map(function (e) { return { lab: lab([(e[0] >> 8) * 17, (e[0] >> 4 & 15) * 17, (e[0] & 15) * 17]), w: e[1] / total }; });
  }
  function cost(hist, names) { var s = 0; hist.forEach(function (c) { s += c.w * dist(c.lab, BY[nearest(c.lab, names)].lab); }); return s; }

  root.Art = { PX: PX, FILAMENTS: FILAMENTS, BY: BY, layout: layout, source: source, render: render, rise: rise, histogram: histogram, cost: cost };
})(window);
