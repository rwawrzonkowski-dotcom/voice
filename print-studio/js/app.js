(async function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, A = window.Art, M = window.Make;
  var source = function (w, tile) { return A.source(w, w.img ? D.svgs[w.img] : null, tile); };
  var el = function (tag, attrs, kids) { var e = document.createElement(tag); Object.assign(e, attrs || {}); (kids || []).forEach(function (k) { e.append(k); }); return e; };
  $('#status').textContent = 'Loading words...';
  var bytes = Uint8Array.from(atob(window.VOICE_DATA), function (c) { return c.charCodeAt(0); });
  var D = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  try { var font = new FontFace('Studio Label', 'url(data:font/woff2;base64,' + window.VOICE_FONT + ')', { weight: '700' }); await font.load(); document.fonts.add(font); } catch (e) { console.warn(e); }
  var sel = [], sources = new Map(), KEY = 'voicePrintStudio';
  var saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  sel = saved.sel || [];
  var owned = saved.owned || ['white', 'black', 'red', 'yellow', 'blue', 'green', 'orange', 'brown'];
  var fixed = saved.slots || ['white', 'black', 'red', 'blue'];
  ['tile', 'fcols', 'frows', 'clearance'].forEach(function (id) { if (saved[id]) $('#' + id).value = saved[id]; });
  if (saved.auto === false) $('#auto').checked = false;
  $('#rim').checked = !!saved.rim;

  var num = function (id, d) { var i = $('#' + id), v = parseFloat(i.value); if (!isFinite(v)) return d; return Math.min(+i.max, Math.max(+i.min, v)); };
  var opt = function () { return { tile: num('tile', 45), clear: num('clearance', 0.25), auto: $('#auto').checked, rim: $('#rim').checked, owned: owned, slots: fixed }; };
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ sel: sel, owned: owned, slots: fixed, tile: $('#tile').value, fcols: $('#fcols').value, frows: $('#frows').value, clearance: $('#clearance').value, auto: $('#auto').checked, rim: $('#rim').checked })); } catch (e) {}
  }
  var wordOf = function (id) { return id.indexOf('custom:') === 0 ? { id: id, label: id.slice(7), type: 'little', img: null } : D.words[id]; };
  var svgUrl = function (img) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(D.svgs[img]); };

  // ---- word list ----
  var cats = [['', 'All words'], ['main', 'Main board']].concat(D.cats.map(function (c) { return [c.id, c.name]; }));
  cats.forEach(function (c) { $('#cat').append(el('option', { value: c[0], textContent: c[1] })); });
  var shown = [];
  function list() {
    var q = $('#search').value.trim().toLowerCase(), c = $('#cat').value;
    var ids = c === 'main' ? D.boards['45'].words : c ? D.cats.find(function (x) { return x.id === c; }).words : Object.keys(D.words);
    if (q) ids = ids.filter(function (id) { return D.words[id].label.toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return D.words[a].label.toLowerCase().indexOf(q) - D.words[b].label.toLowerCase().indexOf(q); });
    shown = ids;
    var box = $('#words'); box.textContent = '';
    ids.slice(0, 150).forEach(function (id) {
      var w = D.words[id];
      box.append(el('button', { className: sel.indexOf(id) >= 0 ? 'on' : '', onclick: function () { toggle(id); this.classList.toggle('on'); } },
        w.img ? [el('img', { src: svgUrl(w.img), alt: '', loading: 'lazy' }), w.label] : [w.label]));
    });
    if (ids.length > 150) box.append(el('p', { className: 'hint', textContent: '+' + (ids.length - 150) + ' more. Search or pick a category.' }));
  }
  function toggle(id) { var i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); changed(); }
  function add(ids) { ids.forEach(function (id) { if (sel.indexOf(id) < 0) sel.push(id); }); list(); changed(); }

  // ---- preview ----
  var run = 0, timer, plates = [];
  function changed() { save(); clearTimeout(timer); run++; $('#dlTiles').disabled = true; timer = setTimeout(preview, 150); }
  function draw(r) {
    var n = Math.max(r.w, r.h), c = el('canvas', { width: n, height: n }), x = c.getContext('2d'), img = x.createImageData(r.w, r.h);
    var rgb = r.names.map(function (m) { return [1, 3, 5].map(function (i) { return parseInt(A.BY[m].hex.substr(i, 2), 16); }); });
    for (var k = 0; k < r.lab.length; k++) { var v = r.lab[k]; if (v) { img.data.set(rgb[v - 1], 4 * k); img.data[4 * k + 3] = 255; } }
    x.putImageData(img, (n - r.w) / 2, (n - r.h) / 2);
    var small = el('canvas', { width: 224, height: 224 }); small.getContext('2d').drawImage(c, 0, 0, 224, 224);
    c.width = c.height = 0;
    return small;
  }
  async function preview() {
    var my = ++run, o = opt(), words = [];
    $('#count').textContent = $('#navcount').textContent = sel.length ? '(' + sel.length + ')' : '';
    for (var i = 0; i < sel.length; i++) {
      var w = wordOf(sel[i]); if (!w) continue;
      var key = sel[i] + '|' + o.tile;
      if (!sources.has(key)) { var full = await source(w, o.tile); sources.set(key, A.histogram(full)); }
      if (my !== run) return;
      words.push({ word: w, id: sel[i], hist: sources.get(key) });
      if (i % 20 === 19) { $('#status').textContent = 'Reading ' + (i + 1) + ' of ' + sel.length; await new Promise(function (ok) { setTimeout(ok); }); }
    }
    plates = M.plan(words, o);
    var box = $('#plates'), drawn = 0; box.textContent = '';
    for (var p = 0; p < plates.length; p++) {
      var pl = plates[p], tiles = el('div', { className: 'tiles' });
      var head = el('h3', {}, ['Plate ' + (p + 1) + ':']);
      pl.names.forEach(function (n, s) { var sw = el('span', { className: 'sw' }); sw.style.background = A.BY[n].hex; head.append(sw, 'slot ' + (s + 1) + ' ' + n); });
      box.append(el('div', { className: 'plate' }, [head, tiles]));
      for (var item of pl.items) {
        if (drawn >= 100) break;
        var r = M.renderItem(item, await source(item.word, o.tile), pl.names, o); drawn++;
        if (my !== run) return;
        tiles.append(el('button', { className: 'tile', title: r.notes.join('; ') || 'Remove', onclick: (function (id) { return function () { toggle(id); list(); }; })(item.id) },
          [draw(r), el('div', {}, [item.word.label + ' ', el('span', { className: r.grade, textContent: r.grade[0].toUpperCase() + r.grade.slice(1) })])]));
        if (drawn % 4 === 0) { await new Promise(function (ok) { setTimeout(ok); }); if (my !== run) return; }
      }
    }
    if (words.length > 100) box.append(el('p', { className: 'hint', textContent: 'Previews stop at 100 tiles. All ' + words.length + ' are in the download, and its READ-ME lists any to check.' }));
    $('#status').textContent = words.length ? plates.length + ' plate' + (plates.length > 1 ? 's' : '') : 'No words picked yet.';
    $('#dlTiles').disabled = !words.length;
  }

  // ---- settings ----
  A.FILAMENTS.forEach(function (f) {
    var sw = el('span', { className: 'sw' }); sw.style.background = f.hex;
    var cb = el('input', { type: 'checkbox', checked: owned.indexOf(f.name) >= 0, disabled: f.name === 'white' || f.name === 'black', onchange: function () { if (this.checked) owned.push(f.name); else owned.splice(owned.indexOf(f.name), 1); changed(); } });
    $('#owned').append(el('label', {}, [cb, sw, f.name]));
  });
  [0, 1, 2, 3].forEach(function (i) {
    var s = el('select', { onchange: function () { fixed[i] = this.value; changed(); } }, A.FILAMENTS.map(function (f) { return el('option', { value: f.name, textContent: f.name }); }));
    s.value = fixed[i]; $('#fixed').append(el('label', {}, ['Slot ' + (i + 1), s]));
  });
  function modes() { var a = $('#auto').checked; $('#owned').hidden = !a; $('#fixed').hidden = a; }
  function finfo() {
    var o = opt(), f = window.Geom.frame(Math.round(num('fcols', 5)), Math.round(num('frows', 3)), o.tile, o.clear);
    $('#finfo').textContent = f.sections.length + ' section' + (f.sections.length > 1 ? 's' : '') + (f.keys ? ' and ' + f.keys + ' join keys' : '') + '. Largest is ' + Math.round(Math.max.apply(null, f.sections.map(function (s) { return s.L; }))) + ' x ' + Math.round(Math.max.apply(null, f.sections.map(function (s) { return s.H; }))) + ' mm.';
  }
  // On claude.ai the page may not download by itself, so it asks the viewer app to save the file.
  var saver = window.claude && window.claude.use ? window.claude.use('downloads') : null;
  async function download(name, data) {
    var status = function (t) { $('#status').textContent = t; $('#dlnote').textContent = t; };
    if (saver) {
      var d = await saver;
      if (!d) { status('Saving files is not available in this view. Open the page in a browser, or use the offline copy.'); return; }
      try { await d.save({ filename: name, data: new Blob([data]) }); status('Saved ' + name); }
      catch (e) { status(e.code === 'declined' ? 'Not saved. Tap the button again to retry.' : 'Could not save ' + name + ' (' + (e.code || e.message) + '). Please try again.'); }
      return;
    }
    var a = el('a', { href: URL.createObjectURL(new Blob([data])), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
    status('Downloaded ' + name);
  }
  function credits() {
    var lines = sel.map(function (id) { var w = wordOf(id); return w && w.img ? w.label + ': ' + D.credits[w.img] : null; }).filter(Boolean);
    return ['Pictures used on these tiles', '', 'Mulberry Symbols (c) Steve Lee, mulberrysymbols.org, CC BY-SA 4.0', 'OpenMoji, openmoji.org, CC BY-SA 4.0',
      'Universal Core vocabulary, Project Core, UNC-Chapel Hill, CC BY 4.0', 'V.O.I.C.E. drawings (c) Richard Wawrzonkowski, all rights reserved', '',
      'Changes: colors reduced to filament colors, thin lines thickened, made into raised 3D tiles.', 'Tiles or files made from the CC BY-SA pictures are shared under CC BY-SA 4.0.', ''].concat(lines).join('\n');
  }
  async function busy(btn, fn) {
    btn.disabled = true;
    try { await fn(); } catch (e) { console.error(e); $('#status').textContent = $('#dlnote').textContent = 'Something went wrong: ' + e.message; }
    btn.disabled = false;
  }
  $('#dlTiles').onclick = function () { busy(this, async function () {
    var files = await M.tileFiles(plates, opt(), D.svgs, credits(), function (n, t) { $('#status').textContent = $('#dlnote').textContent = 'Making tile ' + n + ' of ' + t; });
    await download('voice-tiles.zip', await window.Pack.zip(files));
  }); };
  $('#dlFrame').onclick = function () { busy(this, async function () {
    var c = Math.round(num('fcols', 5)), r = Math.round(num('frows', 3));
    await download('voice-frame-' + c + 'x' + r + '.zip', await window.Pack.zip(await M.frameFiles(c, r, opt())));
  }); };
  $('#dlTest').onclick = function () { busy(this, async function () { await download('voice-fit-test.3mf', await M.fitTest(opt())); }); };
  $('#search').oninput = list; $('#cat').onchange = list;
  $('#addShown').onclick = function () { var b = this;
    if (shown.length > 200 && b.textContent.indexOf('Tap again') < 0) { b.textContent = 'Tap again to add ' + shown.length; setTimeout(function () { b.textContent = 'Add all shown'; }, 4000); return; }
    b.textContent = 'Add all shown'; add(shown); };
  document.querySelectorAll('[data-board]').forEach(function (b) { b.onclick = function () {
    var bd = D.boards[b.dataset.board]; $('#fcols').value = bd.cols; $('#frows').value = bd.rows; finfo(); add(bd.words);
  }; });
  $('#addCustom').onclick = function () { var t = $('#custom').value.trim().slice(0, 40); if (t) { add(['custom:' + t]); $('#custom').value = ''; } };
  $('#clear').onclick = function () { sel = []; list(); changed(); };
  $('#auto').onchange = function () { modes(); changed(); };
  $('#rim').onchange = changed;
  $('#tile').onchange = function () { this.value = num('tile', 45); finfo(); changed(); };
  ['fcols', 'frows', 'clearance'].forEach(function (id) { $('#' + id).onchange = function () { this.value = num(id, this.defaultValue); finfo(); save(); }; });
  // phones show one step at a time
  document.querySelectorAll('nav button').forEach(function (b) { b.onclick = function () {
    document.body.dataset.tab = b.dataset.tab; window.scrollTo(0, 0);
    document.querySelectorAll('nav button').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
  }; });
  modes(); finfo(); list(); preview();
  window.studioReady = true;
  window.studio = { data: D, opt: opt };
})();
