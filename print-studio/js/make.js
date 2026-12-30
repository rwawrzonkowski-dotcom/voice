// Plates, tiles and export files. No page code here.
(function (root) {
  'use strict';
  var G = root.Geom, A = root.Art, P = root.Pack;
  var PER_ROW = 4, PER_PLATE = 20, GAP = 5; // leaves room on the right for the prime tower
  var TYPE_COLORS = { people: '#fcd92b', action: '#3f9d48', describing: '#2f6fc4', question: '#6e4a9e', social: '#e8458f', category: '#f28a1c', place: '#2f6fc4', noun: '#f28a1c', little: '#9a9a9a' };
  function perPlate(tile) {
    var cols = Math.max(1, Math.min(PER_ROW, Math.floor((246 + GAP) / (tile + GAP)))), rows = Math.floor((246 + GAP) / (tile + GAP));
    return { cols: cols, rows: rows, n: Math.min(PER_PLATE, cols * rows) };
  }
  // words: [{word, src}] -> [{names:[4], items:[]}]
  function plan(words, opt) {
    var size = perPlate(opt.tile).n, plates = [];
    var chunk = function (names, items) { for (var i = 0; i < items.length; i += size) plates.push({ names: names, items: items.slice(i, i + size) }); };
    if (!opt.auto) { chunk(opt.slots.slice(), words); return plates; }
    var extra = opt.owned.filter(function (n) { return n !== 'white' && n !== 'black'; });
    var sets = [];
    if (extra.length < 2) sets = [['white', 'black'].concat(extra)];
    else for (var i = 0; i < extra.length; i++) for (var j = i + 1; j < extra.length; j++) sets.push(['white', 'black', extra[i], extra[j]]);
    var costs = words.map(function (w) { var h = w.hist; return sets.map(function (s) { return A.cost(h, s); }); });
    var best = costs.map(function (c) { return Math.min.apply(null, c); });
    var left = words.map(function (_, i) { return i; });
    while (left.length) {
      // the color set that suits the most remaining words
      var pick = 0, score = -1;
      sets.forEach(function (_, s) {
        var fit = 0, total = 0;
        left.forEach(function (i) { if (costs[i][s] <= best[i] + 3) fit++; total += costs[i][s] - best[i]; });
        var v = Math.min(fit, size) * 1000 - total / left.length;
        if (v > score) { score = v; pick = s; }
      });
      var fits = left.filter(function (i) { return costs[i][pick] <= best[i] + 3; });
      if (fits.length < size) { // top up with the next closest words rather than print a nearly empty plate
        var more = left.filter(function (i) { return fits.indexOf(i) < 0 && costs[i][pick] <= best[i] + 7; }).sort(function (a, b) { return costs[a][pick] - best[a] - costs[b][pick] + best[b]; });
        fits = fits.concat(more.slice(0, size - fits.length));
      }
      if (!fits.length) fits = left.slice(0, 1);
      var use = fits.slice(0, Math.max(size, Math.floor(fits.length / size) * size));
      use = fits.length > size ? fits.slice(0, size) : fits;
      plates.push({ names: sets[pick], items: use.map(function (i) { return words[i]; }) });
      left = left.filter(function (i) { return use.indexOf(i) < 0; });
    }
    return plates;
  }
  function renderItem(item, src, names, opt) { return A.render(src, names, opt.rim ? TYPE_COLORS[item.word.type] : null); }
  function tileParts(r, opt) {
    var names = r.names, W = opt.tile, F = G.F, bad = false;
    var white = names.indexOf('white'), baseSlot = white >= 0 ? white + 1 : 1;
    var parts = [{ name: 'base', slot: baseSlot, mesh: G.tileBase(W) }];
    var x0 = -r.w / A.PX / 2, y1 = r.h / A.PX / 2;
    var toMM = function (p) { return [x0 + (p[0] / 2 + 0.5) / A.PX, y1 - (p[1] / 2 + 0.5) / A.PX]; };
    names.forEach(function (name, i) {
      var m = new Uint8Array(r.w * r.h), any = false;
      for (var k = 0; k < m.length; k++) if (r.lab[k] === i + 1) { m[k] = 1; any = true; }
      if (!any) return;
      var mesh = G.extrudeMask(m, r.w, r.h, toMM, F.base, +(F.base + A.rise(name)).toFixed(2));
      if (!mesh.ok) bad = true;
      parts.push({ name: name, slot: i + 1, mesh: mesh });
    });
    return { parts: parts, closed: !bad };
  }
  function place(objects, tile, size) {
    var rows = Math.ceil(objects.length / size.cols), y0 = 128 + (rows * (tile + GAP) - GAP) / 2;
    objects.forEach(function (o, i) { o.x = 5 + tile / 2 + (i % size.cols) * (tile + GAP); o.y = y0 - tile / 2 - Math.floor(i / size.cols) * (tile + GAP); });
    return objects;
  }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  function slots(names) { return names.map(function (n, i) { return 'slot ' + (i + 1) + ' ' + n; }).join(', '); }
  async function tileFiles(plates, opt, svgs, credits, progress) {
    var files = [], size = perPlate(opt.tile), list = [], done = 0, total = plates.reduce(function (a, p) { return a + p.items.length; }, 0);
    for (var i = 0; i < plates.length; i++) {
      var p = plates[i], objects = [], lines = [];
      for (var item of p.items) {
        var src = await A.source(item.word, item.word.img ? svgs[item.word.img] : null, opt.tile), r = renderItem(item, src, p.names, opt), t = tileParts(r, opt);
        if (!t.closed) r.notes.push('has a shape Bambu Studio may ask to repair');
        objects.push({ name: item.word.label, parts: t.parts });
        lines.push('  ' + item.word.label + (r.notes.length ? '  (check: ' + r.notes.join('; ') + ')' : ''));
        if (progress) progress(++done, total);
        await new Promise(function (ok) { setTimeout(ok); });
      }
      var file = 'plate-' + pad(i + 1) + '.3mf';
      files.push({ name: file, data: await P.threeMF(place(objects, opt.tile, size)) });
      list.push(file + ': ' + slots(p.names) + '\n' + lines.join('\n'));
    }
    files.push({ name: 'READ-ME.txt', data: HOWTO + '\n\nLOAD THESE FILAMENTS\n\n' + list.join('\n\n') + '\n' });
    files.push({ name: 'CREDITS.txt', data: credits });
    return files;
  }
  var HOWTO = [
    'VOICE Print Studio tiles', '',
    '1. In Bambu Studio choose the A1 with a 0.4 mm nozzle, and "0.20mm Standard".',
    '2. Add four filaments to the project (or sync them from the AMS lite), in the slot order listed below.',
    '3. Use File > Import > Import 3MF and pick one plate file. If asked, load geometry only.',
    '4. Check that the tiles show the colors you expect, then slice and print.',
    '   Turn "Arrange" off if asked: the tiles are already placed.',
    'No supports are needed.'
  ].join('\n');
  async function frameFiles(cols, rows, opt) {
    var f = G.frame(cols, rows, opt.tile, opt.clear), files = [];
    for (var s of f.sections)
      files.push({ name: s.name + '.3mf', data: await P.threeMF([{ name: s.name, x: 128 - s.L / 2, y: 128 - s.H / 2, parts: [{ name: s.name, slot: 1, mesh: s.mesh }] }]) });
    if (f.keys) {
      var keys = [];
      for (var i = 0; i < f.keys; i++) keys.push({ name: 'join key ' + (i + 1), x: 40 + (i % 8) * 22, y: 100 + Math.floor(i / 8) * 16, parts: [{ name: 'key', slot: 1, mesh: G.keyMesh(0.15) }] });
      files.push({ name: 'join-keys.3mf', data: await P.threeMF(keys) });
    }
    files.push({ name: 'READ-ME.txt', data: ['VOICE tile frame, ' + cols + ' across and ' + rows + ' down, for ' + opt.tile + ' mm tiles.', '',
      'Print each file in one color. No supports are needed.', 'Print the fit test first if you have not: a tile should slide in with light friction.',
      f.keys ? 'Sections: "row1" is the top row of the board and "part1" is its left end. Turn the sections over and press the ' + f.keys + ' join keys into the pockets (a drop of glue makes it permanent).' : '',
      'Slide tiles in from the right-hand end. A small bump holds them in.'].join('\n') });
    return files;
  }
  async function fitTest(opt) {
    var s = G.section({ cols: 1, rows: 1, tile: opt.tile, clear: opt.clear });
    return P.threeMF([
      { name: 'fit test frame', x: 60, y: 100, parts: [{ name: 'frame', slot: 1, mesh: s.mesh }] },
      { name: 'fit test tile', x: 90 + s.L + opt.tile / 2, y: 100 + s.H / 2, parts: [{ name: 'tile', slot: 1, mesh: G.tileBase(opt.tile) }] }
    ]);
  }
  root.Make = { plan: plan, renderItem: renderItem, tileParts: tileParts, tileFiles: tileFiles, frameFiles: frameFiles, fitTest: fitTest, perPlate: perPlate, slots: slots };
})(window);
