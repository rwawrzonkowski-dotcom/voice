/* DIBS Memes: the page. A picker of the 26 templates, the 1080 x 1080 preview, a few tweaks for each picture (who is in it, where they stand, how big,
   which way they face, eyes, emote, wall), Save PNG, Save all as a zip, and the hooks the render script uses (MM.renderIndex, MM.renderAll, MM.contactSheet).
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP, MM = window.MM;
  var SIZE = 1080;
  var tweaks = {};              // template id -> { panels: [ { wall, cast: [ { k, dx, ds, flip, eyes, emote } ] } ] }
  var cur = 0, curPanel = 0, busy = false, dirty = false, seq = 0;
  var el = {};
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tmpl() { return MM.TEMPLATES[cur]; }
  function ovOf(t, make) {
    var o = tweaks[t.id];
    if (!o && make) {
      o = tweaks[t.id] = { panels: t.panels.map(function (p) { return { wall: '', cast: p.cast.map(function () { return {}; }) }; }) };
    }
    return o || null;
  }
  function say(msg, warn) { el.msg.textContent = msg || ''; el.msg.className = 'msg' + (warn ? ' warn' : ''); }

  /* ---------- the preview ---------- */
  function draw() {
    if (busy) { dirty = true; return; }
    busy = true; dirty = false;
    var my = ++seq;
    MM.render(tmpl(), ovOf(tmpl(), false), SIZE, { canvas: el.pv, quality: false }).then(function () {
      busy = false;
      if (dirty || my !== seq) draw();
    }, function (e) { busy = false; say('That picture could not be drawn: ' + (e && e.message || e), true); });
  }

  /* ---------- the tweaks ---------- */
  function opt(v, label, cur2) { return '<option value="' + esc(v) + '"' + (String(cur2) === String(v) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function eyeOptions(sel) {
    return opt('', 'As made', sel) + SK.EYE_CHOICES.filter(function (c) { return c[0] !== 'auto'; }).map(function (c) { return opt(c[0], c[1].replace(' ^ ^', ''), sel); }).join('');
  }
  var EMOTE_NAMES = { exclaim: 'Exclaim', question: 'Question', sweat: 'Sweat', heart: 'Love', steam: 'Mad', laugh: 'Laugh', tears: 'Sad', zzz: 'Sleepy', shiver: 'Shiver', idea: 'Idea', note: 'Music' };
  function emoteOptions(sel) {
    return opt('', 'As made', sel) + opt('none', 'None', sel) + MM.EMOTE_IDS.filter(Boolean).map(function (id) { return opt(id, EMOTE_NAMES[id] || id, sel); }).join('');
  }
  function wallOptions(sel) {
    var groups = {}, order = [], h = opt('', 'As made', sel);
    MM.WALL_IDS.forEach(function (id) {
      var def = null; PP.WALLS.forEach(function (w) { if (w.id === id) def = w; });
      var g = def ? def.g : 'Other'; if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push(opt(id, PP.wallName(id), sel));
    });
    return h + order.map(function (g) { return '<optgroup label="' + esc(g) + '">' + groups[g].join('') + '</optgroup>'; }).join('');
  }
  function renderPanel() {
    var t = tmpl(), o = ovOf(t, false), h = '', op, cast;
    h += '<h2>' + esc(t.title) + '</h2><p class="help">' + esc(t.name) + '. The blank paper is for your words.</p>';
    if (t.panels.length > 1) {
      h += '<div class="row" role="group" aria-label="Which picture">' + t.panels.map(function (p, i) { return '<button type="button" class="chip" data-act="panel" data-val="' + i + '" aria-pressed="' + (i === curPanel) + '">Picture ' + (i + 1) + '</button>'; }).join('') + '</div>';
    }
    op = (o && o.panels[curPanel]) || { wall: '', cast: [] };
    cast = t.panels[curPanel].cast;
    h += '<label class="lab" for="twWall">Background</label><select id="twWall" class="field" data-set="wall">' + wallOptions(op.wall) + '</select>';
    cast.forEach(function (c, j) {
      var oc = op.cast[j] || {}, kind = oc.k || c.k, name = '';
      MM.CHARS.forEach(function (x) { if (x[0] === kind) name = x[1]; });
      h += '<div class="who" data-j="' + j + '"><h3>' + esc(name) + '</h3>' +
        '<label class="lab" for="twK' + j + '">Who</label><select id="twK' + j + '" class="field" data-set="k">' + MM.CHARS.map(function (x) { return opt(x[0], x[1], kind); }).join('') + '</select>' +
        '<div class="slide"><span>Left or right</span><input type="range" min="-0.5" max="0.5" step="0.05" value="' + (oc.dx || 0) + '" data-set="dx" aria-label="Move left or right"></div>' +
        '<div class="slide"><span>Size</span><input type="range" min="-0.4" max="0.4" step="0.05" value="' + (oc.ds || 0) + '" data-set="ds" aria-label="Size"></div>' +
        '<div class="row"><button type="button" class="chip" data-act="flip" aria-pressed="' + (!!oc.flip) + '">Face the other way</button></div>' +
        '<div class="two"><div><label class="lab" for="twE' + j + '">Eyes</label><select id="twE' + j + '" class="field" data-set="eyes">' + eyeOptions(oc.eyes || '') + '</select></div>' +
        '<div><label class="lab" for="twM' + j + '">Emote</label><select id="twM' + j + '" class="field" data-set="emote">' + emoteOptions(oc.emote || '') + '</select></div></div></div>';
    });
    el.panel.innerHTML = h;
  }
  function onChange(e) {
    var t = e.target, who = t.closest('.who'), set = t.getAttribute('data-set'), o, oc;
    if (!set) return;
    o = ovOf(tmpl(), true);
    if (set === 'wall') o.panels[curPanel].wall = t.value;
    else if (who) {
      oc = o.panels[curPanel].cast[+who.getAttribute('data-j')];
      if (set === 'dx' || set === 'ds') oc[set] = +t.value; else oc[set] = t.value;
      if (set === 'k') { var hd = who.querySelector('h3'); MM.CHARS.forEach(function (x) { if (x[0] === t.value) hd.textContent = x[1]; }); }
    }
    draw(); thumbOf(cur);
  }
  function onClick(e) {
    var b = e.target.closest('button[data-act]'), who, oc;
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'panel') { curPanel = +b.getAttribute('data-val'); renderPanel(); return; }
    if (act === 'flip') {
      who = b.closest('.who'); oc = ovOf(tmpl(), true).panels[curPanel].cast[+who.getAttribute('data-j')];
      oc.flip = !oc.flip; b.setAttribute('aria-pressed', oc.flip ? 'true' : 'false'); draw(); thumbOf(cur);
    }
  }

  /* ---------- the picker ---------- */
  var thumbJobs = Promise.resolve();
  function thumbOf(i) {
    var cv = el.grid.querySelectorAll('canvas')[i];
    if (!cv) return;
    thumbJobs = thumbJobs.then(function () { return MM.render(MM.TEMPLATES[i], ovOf(MM.TEMPLATES[i], false), 240, { canvas: cv, quality: false }); }).catch(function () {});
  }
  function buildGrid() {
    el.grid.innerHTML = MM.TEMPLATES.map(function (t, i) {
      return '<button type="button" class="mthumb" role="option" data-i="' + i + '" aria-selected="' + (i === cur) + '" aria-pressed="' + (i === cur) + '"><canvas width="240" height="240" aria-hidden="true"></canvas><span>' + esc(t.name) + '</span></button>';
    }).join('');
    MM.TEMPLATES.forEach(function (t, i) { thumbOf(i); });
  }
  function pick(i) {
    cur = i; curPanel = 0;
    Array.prototype.forEach.call(el.grid.children, function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); b.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    renderPanel(); say(''); draw();
  }

  /* ---------- saving ---------- */
  function download(blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }
  function blobOf(cv) { return new Promise(function (res, rej) { cv.toBlob(function (b) { if (b) res(b); else rej(new Error('The picture could not be saved.')); }, 'image/png'); }); }
  function saveOne() {
    var t = tmpl(); say('Making the full size picture...');
    el.save.disabled = true;
    MM.render(t, ovOf(t, false), SIZE, { quality: true }).then(blobOf).then(function (b) { download(b, pad(cur + 1) + '-' + t.id + '.png'); say('Saved ' + pad(cur + 1) + '-' + t.id + '.png (1080 x 1080).'); })
      .catch(function (e) { say(e.message || String(e), true); }).then(function () { el.save.disabled = false; });
  }
  function saveAll() {
    var z = SK.zipBuilder(), chain = Promise.resolve(), n = MM.TEMPLATES.length;
    el.zip.disabled = true; el.save.disabled = true;
    MM.TEMPLATES.forEach(function (t, i) {
      chain = chain.then(function () {
        say('Making picture ' + (i + 1) + ' of ' + n + '...');
        return MM.render(t, ovOf(t, false), SIZE, { quality: true }).then(blobOf).then(function (b) { return z.add(pad(i + 1) + '-' + t.id + '.png', b); });
      });
    });
    chain.then(function () { return z.finish(); }).then(function (blob) { download(blob, 'dibs-memes.zip'); say('Saved dibs-memes.zip with ' + n + ' pictures.'); })
      .catch(function (e) { say(e.message || String(e), true); }).then(function () { el.zip.disabled = false; el.save.disabled = false; });
  }
  function reset() { delete tweaks[tmpl().id]; curPanel = 0; renderPanel(); draw(); thumbOf(cur); say('Back to the original.'); }

  /* ---------- hooks for the render script ---------- */
  MM.renderIndex = function (i, size) { return MM.render(MM.TEMPLATES[i], null, size || SIZE, { quality: true }).then(function (cv) { return cv.toDataURL('image/png'); }); };
  MM.renderAll = function (size) {
    var out = [], chain = Promise.resolve();
    MM.TEMPLATES.forEach(function (t, i) { chain = chain.then(function () { return MM.renderIndex(i, size).then(function (u) { out.push({ file: pad(i + 1) + '-' + t.id + '.png', data: u }); }); }); });
    return chain.then(function () { return out; });
  };
  /* every template as a small picture in a grid with its number underneath (numbers only) */
  MM.contactSheet = function (cols, cell) {
    cols = cols || 5; cell = cell || 320;
    var n = MM.TEMPLATES.length, rows = Math.ceil(n / cols), gap = 28, lab = 40, W = gap + cols * (cell + gap), H = gap + rows * (cell + lab + gap);
    var cv = document.createElement('canvas'), c, chain = Promise.resolve();
    cv.width = W; cv.height = H; c = cv.getContext('2d');
    c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, H);
    MM.TEMPLATES.forEach(function (t, i) {
      chain = chain.then(function () {
        return MM.render(t, null, cell, { quality: true }).then(function (pic) {
          var x = gap + (i % cols) * (cell + gap), y = gap + Math.floor(i / cols) * (cell + lab + gap);
          c.fillStyle = 'rgba(42,35,80,0.30)'; c.fillRect(x + 6, y + 6, cell, cell);
          c.drawImage(pic, x, y); c.strokeStyle = '#3d3a4f'; c.lineWidth = 3; c.strokeRect(x, y, cell, cell);
          c.fillStyle = '#2a2350'; c.font = '700 26px Lexend, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(String(i + 1), x + cell / 2, y + cell + lab / 2 + 2);
        });
      });
    });
    return chain.then(function () { return cv.toDataURL('image/png'); });
  };

  /* ---------- start ---------- */
  function init() {
    el.pv = $('pv'); el.msg = $('msg'); el.panel = $('panel'); el.grid = $('grid'); el.save = $('saveBtn'); el.zip = $('zipBtn');
    el.panel.addEventListener('change', onChange); el.panel.addEventListener('input', function (e) { if (e.target.type === 'range') onChange(e); });
    el.panel.addEventListener('click', onClick);
    el.grid.addEventListener('click', function (e) { var b = e.target.closest('.mthumb'); if (b) pick(+b.getAttribute('data-i')); });
    el.save.addEventListener('click', saveOne); el.zip.addEventListener('click', saveAll); $('resetBtn').addEventListener('click', reset);
    buildGrid(); pick(0);
    var right = document.querySelector('.right');
    $('panelTabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]'); if (!b) return;
      Array.prototype.forEach.call(this.children, function (c) { c.setAttribute('aria-selected', String(c === b)); });
      right.setAttribute('data-v', b.getAttribute('data-v')); right.scrollTop = 0;
    });
    var layout = function () {
      var st = $('stage'), wide = DIBSShell.on() ? Math.min(document.querySelector('.left').clientWidth - 8, Math.max(150, DIBSShell.maxStage(230))) : 0;
      st.style.width = st.style.height = wide ? wide + 'px' : '';
    };
    DIBSShell.onLayout(layout); layout();
    window.MMready = true;
  }
  init();

  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) window.addEventListener('load', function () {
    var hadSw = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadSw && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
})();
