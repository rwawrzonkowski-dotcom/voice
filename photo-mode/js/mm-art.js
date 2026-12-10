/* DIBS Memes: the props and costumes the meme templates need, in the same flat cut-paper drawing style as pp-props.js.
   Every prop is a small SVG string (ink outline, 3 wide, round joins, flat fills, no gradients, no glow, no words) that PP.drawFrame draws as a die-cut cardboard cutout.
   They are added to the Puppet Studio prop catalog with PP.addProp, group 'memes'. The top hat, bow tie, mug and card are costumes the puppets can wear or hold.
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, PP = window.PP;
  var A = window.DIBS_ASSETS;
  var INK = '#2a2350';
  var C = { yellow: '#fff3a8', green: '#c9edc2', blue: '#c6e0f7', purple: '#e0d0f3', pink: '#f9cddd', peach: '#fddcb2', paper: '#fffdf8', wood: '#d9a566', woodDk: '#a96f3f', woodLt: '#ecc68e', red: '#e4002b', steel: '#cfd4dd', steelDk: '#7b8190', navy: '#4b4768', leaf: '#7fc77a', leafDk: '#5fae6a' };
  var T = SK.TYPE_COLORS;

  function svg(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '"><g stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' + body + '</g></svg>'; }
  function rect(x, y, w, h, fill, rx, sw) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx || 0) + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + '/>'; }
  function circ(x, y, r, fill, sw) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + '/>'; }
  function ell(x, y, rx, ry, fill, sw) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + '/>'; }
  function path(d, fill, sw, extra) { return '<path d="' + d + '" fill="' + fill + '"' + (sw ? ' stroke-width="' + sw + '"' : '') + (extra || '') + '/>'; }
  function line(d, sw, color) { return '<path d="' + d + '" fill="none" stroke-width="' + sw + '"' + (color ? ' stroke="' + color + '"' : '') + '/>'; }
  function blob(list, fill) {
    var a = '', b = '';
    list.forEach(function (c) { a += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + INK + '" stroke="' + INK + '" stroke-width="6"/>'; b += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + fill + '" stroke="none"/>'; });
    return a + b;
  }
  function f1(v) { return Math.round(v * 10) / 10; }

  /* ---------- butterfly ---------- */
  function butterfly() {
    var half = path('M30 25C22 4 4 4 4 17C4 29 18 34 30 29Z', '#fbb35c') + path('M30 29C16 30 8 38 14 46C20 52 28 45 30 35Z', '#f6924a') +
      circ(14, 17, 3.4, C.paper, 2) + circ(21, 12, 2.2, C.paper, 1.6) + circ(17, 42, 2.4, C.paper, 1.6) + line('M29 27C20 22 14 18 9 14', 1.8);
    return svg(64, 56, '<g>' + half + '</g><g transform="translate(64 0) scale(-1 1)">' + half + '</g>' +
      rect(28.5, 15, 7, 31, '#4b4768', 3.5) + line('M30 16C28 10 24 6 20 5M34 16C36 10 40 6 44 5', 2.4) + circ(19.5, 4.6, 2.2, '#4b4768', 1.6) + circ(44.5, 4.6, 2.2, '#4b4768', 1.6));
  }
  /* ---------- pizza ---------- */
  function pizzaSlice() {
    return svg(76, 80,
      path('M8 18L38 74L68 18Z', '#fcd05c') +
      path('M16 33Q38 24 60 33', 'none', 2, ' stroke="#f0a93a"') +
      rect(4, 5, 68, 15, '#e8b06a', 7) + line('M14 11h8M28 14h6M46 11h8M60 14h5', 2, '#c98a45') +
      circ(28, 36, 6.4, '#e4573d', 2.4) + circ(48, 38, 6.4, '#e4573d', 2.4) + circ(38, 54, 6, '#e4573d', 2.4) +
      path('M22 30l3 -2 2 4zM52 31l3 2-3 3z', '#7fc77a', 1.6) + path('M36 64l3-3 1 4z', '#7fc77a', 1.6));
  }
  function pizzaCrust() {
    return svg(84, 44,
      path('M16 20L68 20L44 40Q40 36 36 40Q32 36 28 39Q24 34 20 36Q18 28 16 20Z', '#e4745a') +
      line('M24 27q8-2 14 0M42 30q6-2 10-1', 2, '#b54a36') +
      rect(4, 4, 76, 18, '#e8b06a', 9) + line('M14 11h8M30 15h7M48 11h9M66 15h6', 2, '#c98a45') +
      '');
  }
  /* ---------- mug (a prop, and a costume to hold) ---------- */
  function mugBody() {
    return path('M42 18Q54 14 54 30Q54 44 42 40', 'none', 6, ' stroke="' + INK + '"') + path('M42 18Q54 14 54 30Q54 44 42 40', 'none', 3, ' stroke="#fddcb2"') +
      path('M10 12H44V38Q44 48 34 48H20Q10 48 10 38Z', '#fddcb2') + ell(27, 12, 17, 5, '#8a5a3a', 3) + ell(27, 11, 11, 2.4, '#a8744d', 0.1) +
      rect(10, 26, 34, 6, '#e4745a', 0, 2.4);
  }
  function mug() { return svg(60, 54, '<g transform="translate(2 2)">' + mugBody() + '</g>'); }
  function mugCostume() { return svg(100, 100, '<g transform="translate(14 14) scale(1.35)">' + mugBody() + '</g>'); }

  /* ---------- the two big tiles (blank faces) ---------- */
  function tile(fill) {
    return svg(100, 100, rect(8, 12, 86, 84, '#2a2350', 12, 0.1) + rect(6, 6, 88, 84, fill, 12) +
      rect(20, 17, 60, 40, C.paper, 8, 2.4) + rect(20, 63, 60, 17, C.paper, 6, 2.4));
  }
  /* ---------- sign on a table (Change My Mind) ---------- */
  function signTable() {
    return svg(150, 100,
      rect(18, 58, 6, 38, C.woodDk, 2) + rect(126, 58, 6, 38, C.woodDk, 2) + rect(24, 80, 102, 5, C.woodDk, 1.5, 2.4) +
      rect(8, 50, 134, 10, C.wood, 3) + rect(8, 57, 134, 5, C.woodDk, 2, 2.4) +
      rect(26, 6, 98, 46, C.paper, 4) + rect(32, 12, 86, 34, 'none', 3, 2) + rect(66, 2, 18, 9, '#f9cddd', 1.5, 2));
  }
  /* ---------- little cafe table with a salad ---------- */
  function cafeTable() {
    var s = rect(31, 34, 8, 40, C.steelDk, 2) + ell(35, 78, 20, 6, C.navy, 3) +
      ell(35, 34, 34, 9, '#f3e3c6', 3) + path('M3 34Q35 48 67 34', 'none', 3) + ell(35, 31, 16, 5.2, C.paper, 2.4) +
      blob([[28, 24, 8], [38, 22, 8], [45, 26, 6], [22, 27, 5.4]], C.leaf);
    s += circ(36, 19, 3.4, '#e4573d', 1.8) + circ(27, 23, 2.8, '#e4573d', 1.8) + path('M32 26q3-3 6 0', 'none', 1.8) + '<g fill="#fff3a8" stroke="none"><circle cx="42" cy="26" r="1.2"/><circle cx="30" cy="19" r="1.2"/><circle cx="46" cy="29" r="1.2"/></g>';
    return svg(70, 88, s);
  }
  /* ---------- tv on a stand (blank screen) ---------- */
  function tv() {
    return svg(124, 116,
      rect(12, 76, 100, 34, C.wood, 3) + rect(18, 82, 40, 22, C.woodLt, 2, 2.4) + rect(66, 82, 40, 22, C.woodLt, 2, 2.4) + circ(52, 93, 2.2, C.woodDk, 1.6) + circ(72, 93, 2.2, C.woodDk, 1.6) +
      rect(16, 108, 10, 5, C.woodDk, 1.5, 2.4) + rect(98, 108, 10, 5, C.woodDk, 1.5, 2.4) +
      rect(52, 66, 20, 11, '#7b8190', 2) +
      rect(6, 6, 112, 64, '#4b4768', 8) + rect(14, 13, 96, 50, '#cfe9f7', 3) +
      path('M22 62L52 14L66 14L36 62Z', '#e6f4fb', 0.1) + path('M72 62L90 36L98 36L80 62Z', '#e6f4fb', 0.1) + rect(14, 13, 96, 50, 'none', 3, 2.4) +
      circ(100, 67, 1.8, C.yellow, 1.2));
  }
  /* ---------- playing cards ---------- */
  function cardBack(x, y, w, h, fill) {
    var s = rect(x, y, w, h, C.paper, 4) + rect(x + 3.5, y + 3.5, w - 7, h - 7, fill, 2, 2), i;
    var cx = x + w / 2, cy = y + h / 2;
    s += path('M' + cx + ' ' + (cy - h * 0.28) + 'L' + (cx + w * 0.26) + ' ' + cy + 'L' + cx + ' ' + (cy + h * 0.28) + 'L' + (cx - w * 0.26) + ' ' + cy + 'Z', C.paper, 2);
    s += circ(cx, cy, w * 0.06, fill, 1.6);
    void i;
    return s;
  }
  function card() { return svg(46, 62, cardBack(4, 4, 38, 54, '#3b6fd0')); }
  function cardCostume() { return svg(100, 100, '<g transform="translate(26 14) rotate(8 24 40) scale(1.1)">' + cardBack(4, 4, 38, 54, '#3b6fd0') + '</g>'); }
  function cardStack() {
    var s = '', i, y;
    s += rect(6, 20, 50, 82, C.paper, 4);
    for (i = 0; i < 9; i++) { y = 28 + i * 8.2; s += line('M7 ' + f1(y) + 'H' + (i % 3 === 1 ? 55 : 54), 2, i % 2 ? '#3b6fd0' : INK); }
    s += rect(4, 4, 56, 24, '#3b6fd0', 4);
    s += rect(8, 8, 48, 16, 'none', 2, 2) + path('M32 9L44 16L32 23L20 16Z', C.paper, 2);
    return svg(64, 106, s);
  }
  /* ---------- paper flames, smoke ---------- */
  function flameShape(fill, sx, sy, tx, ty) {
    return '<g transform="translate(' + tx + ' ' + ty + ') scale(' + sx + ' ' + sy + ')">' + path('M35 4C41 20 61 30 61 56C61 76 50 86 35 86C20 86 9 76 9 56C9 46 14 40 18 31C21 39 25 41 29 38C25 24 29 12 35 4Z', fill) + '</g>';
  }
  function flame(inner) {
    return svg(70, 90, flameShape('#ffb878', 1, 1, 0, 0) + '<g stroke="none">' + flameShape('#ffd98c', 0.68, 0.68, 11.2, 27.5).replace(/stroke-width="[^"]*"/g, '') + flameShape('#fff2b8', 0.38, 0.4, 21.7, 53).replace(/stroke-width="[^"]*"/g, '') + '</g>' + (inner ? '' : ''));
  }
  function flameSmall() { return flame(); }
  function smoke() {
    return svg(100, 78, blob([[30, 48, 20], [52, 36, 24], [74, 46, 19], [52, 56, 22]], '#dcd8e4') +
      '<g fill="none" stroke="#9d98ae" stroke-width="2.4"><path d="M44 36q6-8 13-2q5 6-2 9q-6 1-7-4"/><path d="M26 50q5-6 10-1q3 5-3 6"/><path d="M68 50q5-6 10-1q3 5-3 6"/></g>');
  }
  /* ---------- paper starbursts (flat, no glow): four sizes ---------- */
  function star(cx, cy, n, ro, ri, fill, rot) {
    var d = '', i, a, r;
    for (i = 0; i < n * 2; i++) { r = i % 2 ? ri : ro; a = (rot || 0) + i * Math.PI / n; d += (i ? 'L' : 'M') + f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a)); }
    return path(d + 'Z', fill);
  }
  function burst(size, n, layers) {
    var h = size / 2, s = '', i;
    for (i = 0; i < layers.length; i++) s += star(h, h, n + (i ? 0 : 0), (h - 4) * layers[i][0], (h - 4) * layers[i][0] * layers[i][1], layers[i][2], i * Math.PI / (n * 2));
    return svg(size, size, s);
  }
  var BURSTS = [
    { n: 8, size: 90, layers: [[1, 0.7, '#fff3a8']] },
    { n: 10, size: 130, layers: [[1, 0.68, '#fddcb2'], [0.55, 0.7, '#fff3a8']] },
    { n: 12, size: 180, layers: [[1, 0.66, '#f9cddd'], [0.7, 0.7, '#fddcb2'], [0.4, 0.7, '#fff3a8']] },
    { n: 16, size: 250, layers: [[1, 0.64, '#e0d0f3'], [0.78, 0.68, '#f9cddd'], [0.56, 0.7, '#fddcb2'], [0.34, 0.7, '#fff3a8']] }
  ];
  /* ---------- snow ---------- */
  function snowPile() {
    return svg(120, 46, path('M4 40Q4 28 18 28Q22 14 38 18Q48 6 64 16Q78 8 90 20Q104 18 108 30Q116 32 116 40Q116 44 110 44H10Q4 44 4 40Z', C.paper) +
      path('M12 40Q30 34 54 38Q80 34 108 39', 'none', 2, ' stroke="#b9d2e8"') + path('M26 24Q34 20 42 24', 'none', 2, ' stroke="#b9d2e8"'));
  }
  function snowCap() {
    return svg(64, 30, path('M4 24Q2 14 14 12Q18 3 32 6Q44 1 50 10Q62 12 60 24Q56 22 54 26Q50 22 46 26Q42 21 38 26Q34 21 30 26Q26 22 22 26Q18 22 14 26Q9 22 4 24Z', C.paper) + path('M16 16Q26 11 40 15', 'none', 2, ' stroke="#b9d2e8"'));
  }
  /* ---------- costumes: top hat and bow tie, a mug and a card to hold ---------- */
  function topHat() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' +
      path('M30 66L33 14Q50 8 67 14L70 66Z', '#3b3550') + path('M31 52H69L70 66H30Z', '#e4002b') + path('M33 14Q50 20 67 14', 'none', 2, ' stroke="#6a6488"') +
      path('M16 70Q16 62 30 63H70Q84 62 84 70Q84 76 70 76H30Q16 76 16 70Z', '#3b3550') + '</g></svg>';
  }
  function bowTie() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' +
      path('M50 50L18 33Q12 50 18 67Z', '#e4002b') + path('M50 50L82 33Q88 50 82 67Z', '#e4002b') + rect(43, 41, 14, 18, '#b0001f', 4) + '</g></svg>';
  }

  /* ---------- a window with an open pane, and the dark room behind it (a puppet stands between the two) ---------- */
  function windowFrame() {
    return svg(84, 100, '<path fill-rule="evenodd" d="M4 10Q4 4 10 4H74Q80 4 80 10V84H4Z M14 14V74H70V14Z" fill="#fddcb2"/>' +
      rect(0, 84, 84, 12, '#e0b07a', 3) + path('M14 14Q22 24 14 40Z', C.pink, 2) + path('M70 14Q62 24 70 40Z', C.pink, 2));
  }
  function windowRoom() { return svg(84, 100, rect(10, 10, 64, 68, '#3b3550', 2) + rect(10, 62, 64, 16, '#4b4768', 2, 2)); }

  /* ---------- a blank chalkboard (the words go on it), and the hot dog cart and bus stop without their lettering ---------- */
  function chalkBlank() {
    return svg(150, 96, rect(4, 4, 142, 82, '#b98a52', 3) + rect(12, 12, 126, 66, '#2f5d50', 2) +
      path('M12 12L58 12L26 78L12 78Z', '#386b5c', 0.1) + path('M84 12L102 12L70 78L52 78Z', '#386b5c', 0.1) + rect(12, 12, 126, 66, 'none', 2) +
      rect(8, 86, 134, 7, '#8f6a40', 2) + rect(30, 82, 14, 4, C.paper, 1, 1.6) + rect(50, 83, 10, 3, C.pink, 1, 1.6));
  }
  function noText(id) { return function () { return PP.propDef(id, null).svg().replace(/<text[\s\S]*?<\/text>/g, ''); }; }

  /* ---------- register ---------- */
  var defs = [
    { id: 'butterfly', name: 'Butterfly', wall: true, layer: 'middle', w: 64, h: 56, svg: butterfly },
    { id: 'pizzaslice', name: 'Pizza slice', layer: 'middle', w: 76, h: 80, svg: pizzaSlice },
    { id: 'pizzacrust', name: 'Pizza crust', layer: 'middle', w: 84, h: 44, svg: pizzaCrust },
    { id: 'mug', name: 'Coffee mug', wall: true, layer: 'middle', w: 60, h: 54, svg: mug },
    { id: 'tile-a', wall: true, name: 'Big tile, yellow', layer: 'middle', w: 100, h: 100, svg: function () { return tile(T.people); } },
    { id: 'tile-b', wall: true, name: 'Big tile, pink', layer: 'middle', w: 100, h: 100, svg: function () { return tile(T.social); } },
    { id: 'tile-c', wall: true, name: 'Big tile, green', layer: 'middle', w: 100, h: 100, svg: function () { return tile(T.action); } },
    { id: 'signtable', name: 'Sign on a table', layer: 'middle', w: 150, h: 100, svg: signTable },
    { id: 'cafetable', name: 'Cafe table with salad', layer: 'middle', w: 70, h: 88, svg: cafeTable },
    { id: 'tv', name: 'TV on a stand', layer: 'middle', w: 124, h: 116, svg: tv },
    { id: 'card', name: 'Playing card', layer: 'middle', w: 46, h: 62, svg: card },
    { id: 'cardstack', name: 'Stack of cards', layer: 'middle', w: 64, h: 106, svg: cardStack },
    { id: 'flame', name: 'Paper flame', layer: 'middle', w: 70, h: 90, svg: flame },
    { id: 'smoke', name: 'Paper smoke', layer: 'back', wall: true, w: 100, h: 78, svg: smoke },
    { id: 'snowpile', name: 'Snow pile', layer: 'middle', w: 120, h: 46, svg: snowPile },
    { id: 'chalkboard-blank', name: 'Blank chalkboard', wall: true, layer: 'back', w: 150, h: 96, svg: chalkBlank },
    { id: 'hotdog-blank', name: 'Hot dog cart, no words', layer: 'middle', w: 120, h: 120, svg: noText('hotdog') },
    { id: 'busstop-blank', name: 'Bus stop sign, no words', layer: 'middle', w: 50, h: 130, svg: noText('busstop') },
    { id: 'windowroom', name: 'Dark room behind a window', wall: true, layer: 'back', w: 84, h: 100, svg: windowRoom },
    { id: 'windowframe', name: 'Window with an open pane', wall: true, layer: 'front', w: 84, h: 100, svg: windowFrame },
    { id: 'snowcap', name: 'Snow cap', wall: true, layer: 'front', w: 64, h: 30, svg: snowCap }
  ];
  BURSTS.forEach(function (b, i) {
    defs.push({ id: 'burst' + (i + 1), name: 'Starburst ' + (i + 1), layer: 'back', wall: true, w: b.size, h: b.size, base: b.size / 2, svg: function () { return burst(b.size, b.n, b.layers); } });
  });
  defs.forEach(function (d) { d.group = 'memes'; PP.addProp(d); });
  PP.PROP_GROUPS.splice(2, 0, ['memes', 'Memes']);

  A.costumes.tophat = topHat(); A.costumes.bowtie = bowTie(); A.costumes.mug = mugCostume(); A.costumes.card = cardCostume();
  DP.COSTUMES.push({ id: 'tophat', name: 'Top hat', slot: 'head', ref: [50, 74], refW: 56 });
  DP.COSTUMES.push({ id: 'bowtie', name: 'Bow tie', slot: 'neck', ref: [50, 50], refW: 70 });
  DP.COSTUMES.push({ id: 'mug', name: 'Mug', slot: 'hand', ref: [38, 56], hand: 0.5 });
  DP.COSTUMES.push({ id: 'card', name: 'Card', slot: 'hand', ref: [40, 66], hand: 0.5 });
})();
