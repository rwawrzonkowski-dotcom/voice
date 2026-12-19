/* DIBS Puppet Studio: set props.
   Every prop is a small flat cut-paper drawing (an SVG string, ink outline #2a2350, flat fills, simple closed shapes, drawn in the same units as the puppets:
   a puppet is about 100 units wide and 150 tall). SK.cut turns the drawing into a cutout; PP.propLayer then gives it the same one-piece white die-cut,
   cardboard edge and hard shadow as a puppet, and keeps the finished bitmap for the size it is drawn at, so a frame only blits it.
   A prop in a set: { id, kind, x, y, scale, flip, layer } with x and y the base point (the feet) as a fraction of the stage width and height.
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, PP = window.PP = window.PP || {};
  var INK = '#2a2350', SANS = 'Arial, Helvetica, sans-serif';
  var M = 3;                                    // the drawings keep 3 units free at every edge, so the outline is never clipped

  function svg(w, h, body, extra) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '"><g stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"' + (extra || '') + '>' + body + '</g></svg>';
  }
  function rect(x, y, w, h, fill, rx, sw) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx || 0) + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + '/>'; }
  function circ(x, y, r, fill, sw) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + '/>'; }
  function path(d, fill, sw, extra) { return '<path d="' + d + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + (extra || '') + '/>'; }
  function line(d, sw, color) { return '<path d="' + d + '" fill="none" stroke-width="' + sw + '"' + (color ? ' stroke="' + color + '"' : '') + '/>'; }
  function text(x, y, size, t, fill) { return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="' + SANS + '" font-weight="700" font-size="' + size + '" fill="' + (fill || INK) + '" stroke="none">' + t + '</text>'; }
  /* a blob made of overlapping circles with ONE outline around the whole (ink discs first, the colour on top) */
  function blob(list, fill) {
    var a = '', b = '';
    list.forEach(function (c) { a += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + INK + '" stroke="' + INK + '" stroke-width="6"/>'; b += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + fill + '" stroke="none"/>'; });
    return a + b;
  }

  var C = { yellow: '#fff3a8', green: '#c9edc2', blue: '#c6e0f7', purple: '#e0d0f3', pink: '#f9cddd', peach: '#fddcb2', paper: '#fffdf8', wood: '#d9a566', woodDk: '#a96f3f', woodLt: '#ecc68e', red: '#e4002b', lblue: '#00a1de', steel: '#cfd4dd', steelDk: '#7b8190', navy: '#4b4768', leaf: '#7fc77a', leafDk: '#5fae6a' };

  /* ---------- classroom ---------- */
  function desk() {
    return svg(100, 76,
      rect(10, 26, 80, 40, C.wood, 3) +
      rect(16, 33, 32, 14, C.woodLt, 2, 2.4) + rect(52, 33, 32, 14, C.woodLt, 2, 2.4) + circ(32, 40, 2.4, C.woodDk, 2) + circ(68, 40, 2.4, C.woodDk, 2) +
      rect(11, 66, 10, 7, C.woodDk, 2) + rect(79, 66, 10, 7, C.woodDk, 2) +
      rect(4, 18, 92, 9, C.woodLt, 3) +
      rect(14, 9, 28, 9, C.blue, 1.5, 2.4) + rect(17, 3, 22, 6, C.pink, 1.5, 2.4) + line('M20 13h16', 2) +
      circ(72, 13, 5.5, C.red, 2.4) + line('M72 7.5q1-3 4-4', 2.4) + path('M73 6q4-3 7-1q-3 3-7 1z', C.leaf, 2));
  }
  function chair() {
    return svg(46, 70,
      rect(9, 38, 4.5, 29, C.steelDk, 1.5, 2.4) + rect(32.5, 38, 4.5, 29, C.steelDk, 1.5, 2.4) +
      rect(11, 50, 24, 3.5, C.steelDk, 1, 2) +
      rect(10, 27, 5, 11, C.steelDk, 1.5, 2.4) + rect(31, 27, 5, 11, C.steelDk, 1.5, 2.4) +
      rect(6, 4, 34, 22, C.peach, 6) + rect(4, 31, 38, 9, C.peach, 3));
  }
  function chalkboard() {
    return svg(150, 96,
      rect(4, 4, 142, 82, '#b98a52', 3) + rect(12, 12, 126, 66, '#2f5d50', 2) +
      line('M22 28q10-6 20 0t20 0', 2.4, '#fffdf8') + line('M22 40h50', 2.4, '#fffdf8') + line('M22 52h38', 2.4, '#fffdf8') +
      '<g fill="none" stroke="#fff3a8" stroke-width="2.4"><circle cx="108" cy="34" r="8"/><path d="M108 20v-5M108 48v5M94 34h-5M122 34h5M98 24l-3-3M118 44l3 3M118 24l3-3M98 44l-3 3"/></g>' +
      line('M84 62h40', 2.4, '#f9cddd') + text(40, 68, 14, '1 + 1', '#fffdf8') +
      rect(8, 86, 134, 7, '#8f6a40', 2) + rect(30, 82, 14, 4, C.paper, 1, 1.6) + rect(50, 83, 10, 3, C.pink, 1, 1.6));
  }
  function calendar() {
    var g = '';
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) g += rect(9 + c * 10.5, 29 + r * 8.5, 8, 6.5, (r === 1 && c === 2) ? C.yellow : C.blue, 1, 1.4);
    return svg(54, 68, rect(5, 8, 44, 56, C.paper, 2) + rect(5, 8, 44, 14, C.red, 2) + g + circ(27, 5.5, 2.6, '#d9a83a', 2) + line('M16 15h22', 2.4, C.paper));
  }
  function clock() {
    return svg(50, 50, circ(25, 25, 21.5, C.wood) + circ(25, 25, 16, C.paper) +
      line('M25 11v3M25 36v3M11 25h3M36 25h3', 2.4) + line('M25 25V16', 3) + line('M25 25l8 3', 3) + circ(25, 25, 2, INK, 1));
  }
  function bookshelf() {
    var cols = [C.pink, C.blue, C.yellow, C.green, C.purple, C.peach, '#f08a63'], s = rect(4, 3, 72, 122, '#b98a52', 3) + rect(10, 9, 60, 110, '#7a5a38', 1), yy, i, x, bh, bw;
    var ys = [38, 68, 98, 119];
    for (yy = 0; yy < 4; yy++) {
      x = 13;
      for (i = 0; i < 5; i++) { bw = 6 + ((i * 7 + yy * 3) % 5); bh = 16 + ((i * 5 + yy * 7) % 11); if (x + bw > 66) break; s += rect(x, ys[yy] - bh, bw, bh, cols[(i + yy * 2) % cols.length], 1, 2); x += bw + 1.5; }
      s += rect(8, ys[yy], 64, 5, '#b98a52', 1, 2.4);
    }
    return svg(80, 128, s);
  }
  function windowArt() {
    return svg(70, 84, rect(4, 4, 62, 72, C.paper, 3) + rect(10, 10, 23, 29, '#bfe3f7', 1, 2) + rect(37, 10, 23, 29, '#bfe3f7', 1, 2) + rect(10, 43, 23, 27, '#bfe3f7', 1, 2) + rect(37, 43, 23, 27, '#bfe3f7', 1, 2) +
      circ(20, 22, 5, C.yellow, 2) + path('M42 30q2-6 7-4q4-4 8 1q3 0 3 3z', C.paper, 2) + rect(1, 76, 68, 6, '#e0b07a', 2));
  }
  function plant() {
    return svg(46, 74,
      path('M23 44C8 40 5 22 17 6C27 18 30 34 23 44Z', C.leaf) + path('M23 44C38 40 41 22 29 8C19 20 16 34 23 44Z', C.leafDk) + path('M23 46C10 38 4 34 3 24C14 24 22 32 23 46Z', C.leaf) + path('M23 46C36 38 42 34 43 24C32 24 24 32 23 46Z', C.leaf) +
      path('M8 44H38L34 70Q33 71 31 71H15Q13 71 12 70Z', '#e4745a') + rect(5, 40, 36, 8, '#f08a63', 2));
  }
  function tablet() {
    var cols = [C.yellow, C.green, C.blue, C.pink, C.purple, C.peach], g = '', i;
    for (i = 0; i < 6; i++) g += rect(11 + (i % 3) * 14.3, 18 + Math.floor(i / 3) * 14, 12, 12, cols[i], 2, 1.8);
    g += rect(11, 47, 40, 7, '#e0d0f3', 2, 1.8) + rect(11, 57, 18, 5, C.green, 2, 1.8) + rect(33, 57, 18, 5, C.pink, 2, 1.8);
    return svg(62, 78, rect(18, 66, 26, 9, '#8f6a40', 2) + rect(4, 3, 54, 66, '#3b2f9e', 8) + rect(9, 8, 44, 56, C.paper, 3, 2) + rect(11, 10, 40, 6, C.paper, 1, 0.1) + g);
  }

  /* ---------- Chicago ---------- */
  function lcar() {
    var xs = [12, 52, 140, 180], s = rect(4, 10, 212, 64, C.steel, 14) + rect(18, 4, 184, 10, '#aeb4c0', 3) + rect(4, 52, 212, 10, C.lblue, 0, 2.4) + rect(10, 72, 200, 9, C.steelDk, 3), i, x;
    for (i = 0; i < 4; i++) { x = xs[i]; s += rect(x, 20, 28, 26, '#2f3e55', 5) + line('M' + (x + 6) + ' 27h8M' + (x + 6) + ' 32h5', 2, '#8fa4c0'); }
    s += rect(94, 18, 32, 54, '#aeb4c0', 3) + rect(98, 22, 11, 46, '#2f3e55', 2, 2) + rect(111, 22, 11, 46, '#2f3e55', 2, 2);
    s += circ(52, 86, 7, '#4b4a5e') + circ(168, 86, 7, '#4b4a5e');
    s += circ(207, 62, 3.4, '#fff4c2', 2) + path('M118 6h8v8h-8z', C.yellow, 2);
    return svg(220, 96, s);
  }
  function lsign() {
    return svg(56, 130,
      rect(24, 38, 8, 84, C.steelDk, 2) + rect(14, 120, 28, 7, C.navy, 2) +
      rect(4, 4, 48, 40, C.paper, 5) + path('M9 4h38q5 0 5 5v6H4V9q0-5 5-5Z', C.lblue, 3) +
      line('M20 21v14h14', 6) + circ(40, 29, 3.6, C.red, 1.6) + rect(24, 44, 8, 5, C.steelDk, 1, 2));
  }
  function lamp() {
    return svg(44, 160,
      rect(15, 146, 14, 11, C.navy, 2) + rect(18, 40, 8, 108, '#5d5a7a', 2) + rect(14, 136, 16, 11, '#5d5a7a', 2) +
      path('M22 40Q22 14 36 12', 'none', 5) + path('M22 40Q22 14 36 12', 'none', 2, ' stroke="#5d5a7a"') +
      rect(26, 4, 16, 8, C.navy, 2) + path('M27 12h14l-2 18H29z', '#ffe9a8', 3) + rect(29, 26, 10, 5, C.navy, 1.5, 2));
  }
  function bench() {
    return svg(100, 56,
      rect(10, 38, 8, 15, C.navy, 2) + rect(82, 38, 8, 15, C.navy, 2) + rect(8, 26, 84, 8, C.wood, 2) + rect(8, 34, 84, 5, C.woodDk, 1.5, 2.4) +
      rect(10, 6, 80, 8, C.wood, 2) + rect(10, 16, 80, 8, C.wood, 2) + rect(6, 4, 7, 36, C.navy, 2) + rect(87, 4, 7, 36, C.navy, 2));
  }
  function tree() {
    return svg(96, 152,
      path('M42 148L44 96Q40 90 36 84L42 82L46 90L50 74L56 76L52 94L56 100L58 148Z', '#a96f3f') +
      blob([[48, 40, 30], [26, 58, 22], [70, 58, 22], [38, 28, 22], [60, 26, 22]], C.leaf) +
      '<g stroke="none" fill="' + C.leafDk + '"><circle cx="30" cy="58" r="12"/><circle cx="66" cy="60" r="11"/><circle cx="50" cy="48" r="9"/></g>' +
      '<g stroke="none" fill="' + C.leaf + '"><circle cx="28" cy="55" r="9"/><circle cx="64" cy="57" r="8"/><circle cx="49" cy="45" r="6"/></g>' +
      rect(34, 144, 28, 5, C.navy, 2));
  }
  function hydrant() {
    return svg(40, 54,
      rect(7, 46, 26, 5, C.steelDk, 2) + rect(10, 14, 20, 32, C.red, 3) + path('M9 15Q9 4 20 4Q31 4 31 15Z', C.red) + rect(17, 0.5, 6, 4, C.yellow, 1, 2) +
      rect(2, 24, 8, 10, C.yellow, 2) + rect(30, 24, 8, 10, C.yellow, 2) + rect(10, 36, 20, 4, '#b0001f', 1, 2));
  }
  function hotdog() {
    var s = '', i, a0, a1, cx = 60, cy = 52, r = 46, cols = [C.red, C.paper];
    s += rect(57, 50, 6, 56, C.steelDk, 2);
    for (i = 0; i < 5; i++) {
      a0 = Math.PI + i * Math.PI / 5; a1 = Math.PI + (i + 1) * Math.PI / 5;
      s += path('M' + cx + ' ' + cy + 'L' + (cx + r * Math.cos(a0)).toFixed(1) + ' ' + (cy + r * Math.sin(a0)).toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r * Math.cos(a1)).toFixed(1) + ' ' + (cy + r * Math.sin(a1)).toFixed(1) + 'Z', cols[i % 2], 2.4);
    }
    s += rect(8, 66, 104, 38, C.yellow, 4) + rect(8, 60, 104, 8, C.red, 3) +
      rect(16, 74, 36, 22, C.paper, 3, 2.4) + rect(62, 74, 42, 22, '#1f6fb5', 3, 2.4) +
      rect(22, 80, 24, 6, '#f2c27b', 3, 1.8) + rect(24, 82, 20, 2.6, '#c4452b', 1.3, 0.1) + line('M26 80.5l3 1.6 3-1.6 3 1.6 3-1.6', 1.2, '#f2b705') +
      text(83, 89, 8.5, 'HOT DOGS', C.paper) +
      circ(28, 108, 8, '#4b4a5e') + circ(92, 108, 8, '#4b4a5e') + circ(28, 108, 2.6, C.steelDk, 1.4) + circ(92, 108, 2.6, C.steelDk, 1.4);
    return svg(120, 120, s);
  }
  function mailbox() {
    return svg(40, 72,
      rect(15, 40, 4.5, 27, C.steelDk, 1.5, 2.4) + rect(10, 66, 16, 3.5, C.navy, 1, 2) +
      path('M6 40V18Q6 6 20 6Q34 6 34 18V40Z', '#3b7fd0') + rect(9, 20, 22, 5, INK, 1.5, 1.6) + rect(10, 31, 20, 3, C.paper, 1, 1.6) +
      rect(33, 14, 3.5, 12, C.red, 1, 1.8) + rect(30, 12, 6.5, 5, C.red, 1, 1.8));
  }
  function busstop() {
    return svg(50, 130,
      rect(22, 44, 6, 78, C.steelDk, 2) + rect(14, 120, 22, 7, C.navy, 2) +
      rect(4, 3, 42, 40, '#1f6fb5', 6) + rect(10, 8, 30, 18, C.paper, 4, 2) + rect(13, 11, 7, 7, '#9fd0f0', 1, 1.2) + rect(22, 11, 7, 7, '#9fd0f0', 1, 1.2) + rect(31, 11, 6, 7, '#9fd0f0', 1, 1.2) +
      circ(17, 26, 3.2, INK, 1.4) + circ(33, 26, 3.2, INK, 1.4) + text(25, 37, 6.6, 'BUS STOP', C.paper) +
      rect(10, 48, 30, 14, C.paper, 3, 2.4) + text(25, 59, 9, 'STOP', C.red));
  }

  /* the catalog. wall: hangs on the wall (free up and down, not scaled by depth). layer: where it starts (back, middle, front). */
  PP.PROPS = [
    { id: 'chalkboard', group: 'classroom', name: 'Chalkboard', wall: true, layer: 'back', w: 150, h: 96, svg: chalkboard },
    { id: 'calendar', group: 'classroom', name: 'Wall calendar', wall: true, layer: 'back', w: 54, h: 68, svg: calendar },
    { id: 'clock', group: 'classroom', name: 'Clock', wall: true, layer: 'back', w: 50, h: 50, svg: clock },
    { id: 'window', group: 'classroom', name: 'Window', wall: true, layer: 'back', w: 70, h: 84, svg: windowArt },
    { id: 'bookshelf', group: 'classroom', name: 'Bookshelf', layer: 'back', w: 80, h: 128, svg: bookshelf },
    { id: 'desk', group: 'classroom', name: 'Desk', layer: 'middle', w: 100, h: 76, svg: desk },
    { id: 'chair', group: 'classroom', name: 'Chair', layer: 'middle', w: 46, h: 70, svg: chair },
    { id: 'plant', group: 'classroom', name: 'Plant', layer: 'middle', w: 46, h: 74, svg: plant },
    { id: 'tablet', group: 'classroom', name: 'VOICE tablet', layer: 'middle', w: 62, h: 78, svg: tablet },
    { id: 'lcar', group: 'chicago', name: 'L train car', wall: true, layer: 'back', w: 220, h: 96, svg: lcar },
    { id: 'lfront', group: 'chicago', name: 'The L (front)', wall: true, layer: 'back', w: 100, h: 100, base: 93, svg: function () { return window.DIBS_ASSETS && window.DIBS_ASSETS.theL ? window.DIBS_ASSETS.theL.blue : lcar(); } },
    { id: 'lsign', group: 'chicago', name: 'L platform sign', layer: 'middle', w: 56, h: 130, svg: lsign },
    { id: 'lamp', group: 'chicago', name: 'Lamp post', layer: 'middle', w: 44, h: 160, svg: lamp },
    { id: 'bench', group: 'chicago', name: 'Bench', layer: 'middle', w: 100, h: 56, svg: bench },
    { id: 'tree', group: 'chicago', name: 'Tree', layer: 'back', w: 96, h: 152, svg: tree },
    { id: 'hydrant', group: 'chicago', name: 'Fire hydrant', layer: 'middle', w: 40, h: 54, svg: hydrant },
    { id: 'hotdog', group: 'chicago', name: 'Hot dog stand', layer: 'middle', w: 120, h: 120, svg: hotdog },
    { id: 'mailbox', group: 'chicago', name: 'Mailbox', layer: 'middle', w: 40, h: 72, svg: mailbox },
    { id: 'busstop', group: 'chicago', name: 'Bus stop sign', layer: 'middle', w: 50, h: 130, svg: busstop }
  ];
  var byId = {}, svgCache = {};
  PP.PROPS.forEach(function (p) { p.base = p.base || p.h - M; byId[p.id] = p; });
  PP.PROP_GROUPS = [['classroom', 'Classroom'], ['chicago', 'Chicago'], ['pics', 'Your pictures']];
  /* add more props to the catalog from another file (the Memes page does this). def = { id, group, name, wall, layer, w, h, base, svg }. */
  PP.addProp = function (def) { if (byId[def.id]) return byId[def.id]; def.base = def.base || def.h - M; PP.PROPS.push(def); byId[def.id] = def; return def; };
  PP.propSvg = function (def) {
    if (def.pic) return def.svg();
    if (!svgCache[def.id]) svgCache[def.id] = def.svg();
    return svgCache[def.id];
  };
  PP.svgDataUrl = function (s) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); };

  /* The definition of a kind. A picture kind is 'pic:' and an id, and its picture lives in the set (set.pics[id] = { u: data URL, w, h, name }). */
  PP.propDef = function (kind, set) {
    if (byId[kind]) return byId[kind];
    if (kind && kind.indexOf('pic:') === 0) {
      var id = kind.slice(4), p = set && set.pics && set.pics[id];
      if (!p) return null;
      if (!p._def) {
        var k = 100 / Math.max(p.w, p.h), w = Math.round(p.w * k * 10) / 10, h = Math.round(p.h * k * 10) / 10;
        p._def = { id: kind, pic: true, group: 'pics', name: p.name || 'Picture', layer: 'middle', w: w, h: h, base: h, svg: function () { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + p.w + ' ' + p.h + '"><image href="' + p.u + '" width="' + p.w + '" height="' + p.h + '"/></svg>'; } };
      }
      return p._def;
    }
    return null;
  };

  /* ---------- cutouts, loaded on first use ---------- */
  var cuts = {}, loading = {};
  PP.onPropLoaded = null;
  PP.propCut = function (def) {
    var key = def.pic ? def.id + ':' + def.svg().length : def.id;
    if (cuts[key]) return cuts[key];
    if (!loading[key]) {
      loading[key] = SK.cut(PP.propSvg(def)).then(function (c) { cuts[key] = c; if (PP.onPropLoaded) PP.onPropLoaded(); return c; }, function () { loading[key] = null; });
    }
    return null;
  };
  /* resolves when every prop of the set has its cutout (exports wait for this) */
  PP.loadProps = function (set) {
    var jobs = [];
    ((set && set.props) || []).forEach(function (pr) {
      var def = PP.propDef(pr.kind, set); if (!def) return;
      PP.propCut(def);
      var key = def.pic ? def.id + ':' + def.svg().length : def.id;
      if (loading[key]) jobs.push(loading[key]);
    });
    return Promise.all(jobs);
  };

  /* ---------- the finished layer for one prop at one size ---------- */
  var STYLE = { outline: 'thick', edge: 'cardboard', shadow: true };
  var cache = {}, order = [], area = 0, LIMIT = 24e6;
  function evict() { while (area > LIMIT && order.length > 1) { var k = order.shift(), e = cache[k]; if (e) { area -= e.cv.width * e.cv.height; delete cache[k]; } } }
  PP.propCacheInfo = function () { return { n: order.length, area: area }; };
  PP.clearPropCache = function () { cache = {}; order = []; area = 0; };
  /* depth: a prop's base y says how far back it is, with the same law as the puppets (PP.depthOfY) */
  PP.propGeom = function (W, H, pr, set) {
    var def = PP.propDef(pr.kind, set); if (!def) return null;
    var u = PP.unitFor(W, H), z = def.wall ? 1 : PP.zOfY(pr.y), k = Math.round(u * pr.scale * z * 16) / 16;
    var w = def.w * k, h = def.h * k;
    return { def: def, k: k, w: w, h: h, bx: pr.x * W, by: pr.y * H, ax: pr.x * W - w / 2, ay: pr.y * H - def.base * k };
  };
  /* -> { cv, x, y } to drawImage, or null while the cutout is still loading */
  PP.propLayer = function (W, H, pr, set, geom) {
    var g = geom || PP.propGeom(W, H, pr, set); if (!g) return null;
    var cut = PP.propCut(g.def); if (!cut) return null;
    var live = PP.fast && Math.max(W, H) <= (PP.fastMax || 1100), N = Math.min(W, H), pads = SK.padsFor(N, STYLE);
    var key = (g.def.pic ? g.def.id + ':' + g.def.svg().length : g.def.id) + '|' + g.k + '|' + (pr.flip ? 1 : 0) + '|' + Math.round(N) + '|' + (live ? 'f' : 'q');
    var e = cache[key];
    if (!e) {
      var pl = Math.ceil(pads.l) + 2, pt = Math.ceil(pads.t) + 2, pr2 = Math.ceil(pads.rt) + 2, pb = Math.ceil(pads.b) + 2;
      var aw = Math.max(2, Math.round(g.w)), ah = Math.max(2, Math.round(g.h)), Lw = aw + pl + pr2, Lh = ah + pt + pb;
      var comp = SK.workCanvas('ppprop' + Lw + 'x' + Lh, Lw, Lh), c = comp.getContext('2d');
      c.imageSmoothingQuality = 'high';
      if (pr.flip) { c.translate(Lw, 0); c.scale(-1, 1); }
      var Mc = 28;
      c.drawImage(cut.art, Mc, Mc, cut.cw - 2 * Mc, cut.ch - 2 * Mc, pr.flip ? pr2 : pl, pt, aw, ah);
      c.setTransform(1, 0, 0, 1, 0, 0);
      var fin = PP.finishLayer(comp, Lw, Lh, pads, live), own = document.createElement('canvas');
      own.width = Lw; own.height = Lh; own.getContext('2d').drawImage(fin, 0, 0);
      e = cache[key] = { cv: own, pl: pl, pt: pt, aw: aw, ah: ah };
      order.push(key); area += Lw * Lh; evict();
    }
    return { cv: e.cv, x: Math.round(g.ax - e.pl), y: Math.round(g.ay - e.pt) };
  };
  void DP;
})();
