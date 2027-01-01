/* DIBS Puppet Studio: the Set tab. Choosing the wall and the floor, adding props, and editing them on the stage itself with a mouse or a finger
   (tap to select, drag to move, the yellow corner to resize), the buttons under the stage, undo, and saving sets by name.
   pp-ui.js calls PP.setui.init with a few hooks. Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP, U = PP.setui = {};
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var H = null, sel = '', undo = [], grp = 'classroom', saved = null, nameDraft = null, drag = null, MAXU = 60;
  U.placed = [];

  U.init = function (host) {
    H = host;
    var pv = H.pv;
    pv.addEventListener('pointerdown', down); pv.addEventListener('pointermove', move); pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up);
    $('panel').addEventListener('click', onPanel);
    $('panel').addEventListener('input', onInput);
    $('panel').addEventListener('change', onChange);
    $('setbar').addEventListener('click', onBar);
    $('picWall').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) addWallPic(f); });
    $('picProp').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) addPropPic(f); });
    $('setImport').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) importFile(f); });
    document.addEventListener('keydown', function (e) {
      if (!U.editing()) return;
      var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); del(); }
      else if (e.key === 'Escape' && sel) { sel = ''; refresh(); }
      else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); doUndo(); }
    });
  };
  U.editing = function () { return H && H.panel() === 'set' && (H.mode() === 'live' || H.mode() === 'review'); };
  function set() { return H.getSet(); }
  function prop(id) { var s = set(), i; for (i = 0; i < s.props.length; i++) if (s.props[i].id === id) return s.props[i]; return null; }
  U.selected = function () { return U.editing() ? sel : ''; };
  U.reset = function () { sel = ''; undo = []; saved = null; refresh(); };
  function refresh() { H.renderPanel(); renderBar(); }
  function changed() { H.changed(); }

  /* ---------- undo ---------- */
  function snap() { var s = set(); undo.push({ wall: s.wall, wallPic: s.wallPic, floor: s.floor, floorY: s.floorY, props: JSON.parse(JSON.stringify(s.props)) }); if (undo.length > MAXU) undo.shift(); }
  function doUndo() {
    var u = undo.pop(), s = set(); if (!u) return;
    s.wall = u.wall; s.wallPic = u.wallPic; s.floor = u.floor; s.floorY = u.floorY; s.props = u.props; PP.invalidateBg();
    if (sel && !prop(sel)) sel = '';
    changed(); refresh();
  }

  /* ---------- editing ---------- */
  function floorMinY(s) { return Math.max((s.floorY || 0.74) + 0.02, 0.76); }
  function limitY(s, def, y) { return def.wall ? clamp(y, 0.06, (s.floorY || 0.74) + 0.08) : clamp(y, floorMinY(s), 0.96); }
  function addProp(kind) {
    var s = set(), def = PP.propDef(kind, s); if (!def) return;
    snap();
    var W = H.pv.width, Hh = H.pv.height, u = PP.unitFor(W, Hh), sc = clamp(0.55 * W / (def.w * u), 0.3, 1), n = s.props.length;
    var pr = { id: PP.uid(), kind: kind, x: clamp(0.5 + ((n % 5) - 2) * 0.07, 0.15, 0.85), y: def.wall ? limitY(s, def, (s.floorY || 0.74) - 0.14) : 0.86, scale: Math.round(sc * 100) / 100, flip: false, layer: def.layer };
    s.props.push(pr); sel = pr.id; PP.propCut(def);
    changed(); refresh();
  }
  function del() { var s = set(); if (!sel) return; snap(); s.props = s.props.filter(function (p) { return p.id !== sel; }); sel = ''; changed(); refresh(); }
  function onBar(e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-b'), pr = sel ? prop(sel) : null, s = set();
    if (a === 'undo') return doUndo();
    if (!pr) return;
    if (a === 'flip') { snap(); pr.flip = !pr.flip; }
    else if (a === 'dup') { snap(); var c = JSON.parse(JSON.stringify(pr)); c.id = PP.uid(); c.x = clamp(pr.x + 0.06, 0.02, 0.98); var d = PP.propDef(c.kind, s); c.y = limitY(s, d, pr.y + 0.01); s.props.push(c); sel = c.id; }
    else if (a === 'del') return del();
    else if (a === 'back' || a === 'middle' || a === 'front') { snap(); pr.layer = a; }
    changed(); refresh();
  }
  function renderBar() {
    var bar = $('setbar'), show = H.panel() === 'set' && H.mode() !== 'rec' && H.mode() !== 'count';
    bar.hidden = !show; if (!show) return;
    var pr = sel ? prop(sel) : null, off = pr ? '' : ' disabled';
    function ch(a, t, on, dis) { return '<button type="button" class="chip" data-b="' + a + '"' + (on !== undefined ? ' aria-pressed="' + on + '"' : '') + (dis === false ? '' : off) + '>' + t + '</button>'; }
    bar.innerHTML = '<div class="grp" role="group" aria-label="Edit the selected prop">' + '<button type="button" class="chip" data-b="undo"' + (undo.length ? '' : ' disabled') + '>Undo</button>' + ch('flip', 'Flip') + ch('dup', 'Duplicate') + ch('del', 'Delete') + '</div>' +
      '<div class="grp" role="group" aria-label="Layer">' + ch('back', 'Back', !!pr && pr.layer === 'back') + ch('middle', 'Middle', !!pr && pr.layer === 'middle') + ch('front', 'Front', !!pr && pr.layer === 'front') + '</div>' +
      (pr ? '' : '<p class="help" style="flex-basis:100%;text-align:center">Tap a prop on the stage to pick it. Drag to move it, drag the yellow corner to resize.</p>');
  }
  U.renderBar = renderBar;

  /* ---------- the pointer on the stage ---------- */
  function pt(e) { var r = H.pv.getBoundingClientRect(); return { nx: (e.clientX - r.left) / r.width, ny: (e.clientY - r.top) / r.height, px: (e.clientX - r.left) / r.width * H.pv.width, py: (e.clientY - r.top) / r.height * H.pv.height }; }
  function hr() { return Math.max(16, H.pv.width * 0.035); }
  function hit(p) {
    var i, o;
    for (i = U.placed.length - 1; i >= 0; i--) {
      o = U.placed[i]; var L = o.L, lx = Math.round(p.px - L.x), ly = Math.round(p.py - L.y);
      if (lx < 0 || ly < 0 || lx >= L.cv.width || ly >= L.cv.height) continue;
      try { if (L.cv.getContext('2d').getImageData(lx, ly, 1, 1).data[3] > 40) return o; } catch (e) { return o; }
    }
    return null;
  }
  function down(e) {
    if (!U.editing()) return;
    var p = pt(e), cur = sel ? U.placed.filter(function (o) { return o.pr.id === sel; })[0] : null;
    if (cur) {
      var hx = cur.g.ax + cur.g.w, hy = cur.g.ay;
      if (Math.hypot(p.px - hx, p.py - hy) < hr() * 1.6) {
        snap(); drag = { id: sel, mode: 'size', s0: cur.pr.scale, d0: Math.max(10, Math.hypot(p.px - cur.g.bx, p.py - cur.g.by)), ref: cur.pr.scale }; try { H.pv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); return;
      }
    }
    var o = hit(p);
    if (!o) { if (sel) { sel = ''; refresh(); } return; }
    sel = o.pr.id; drag = { id: sel, mode: 'move', dx: p.nx - o.pr.x, dy: p.ny - o.pr.y, moved: false }; try { H.pv.setPointerCapture(e.pointerId); } catch (x) {}
    refresh(); e.preventDefault();
  }
  function move(e) {
    if (!drag) return;
    var pr = prop(drag.id), s = set(); if (!pr) { drag = null; return; }
    var p = pt(e), def = PP.propDef(pr.kind, s);
    if (drag.mode === 'move') {
      var nx = clamp(p.nx - drag.dx, 0.02, 0.98), ny = limitY(s, def, p.ny - drag.dy);
      if (!drag.moved && Math.hypot(nx - pr.x, ny - pr.y) < 0.004) return;
      if (!drag.moved) { drag.moved = true; snap(); }
      pr.x = nx; pr.y = ny;
    } else {
      var cur = U.placed.filter(function (o) { return o.pr.id === drag.id; })[0], bx = pr.x * H.pv.width, by = pr.y * H.pv.height;
      pr.scale = Math.round(clamp(drag.s0 * Math.hypot(p.px - bx, p.py - by) / drag.d0, 0.25, 3.5) * 100) / 100; void cur;
    }
    e.preventDefault();
  }
  function up() { if (drag) { var was = drag; drag = null; changed(); if (was.mode === 'size' || was.moved) renderBar(); } }

  /* ---------- drawn on the screen canvas only (never in an export) ---------- */
  U.overlay = function (ctx, W, Hh) {
    if (!U.editing() || !sel) return;
    var o = U.placed.filter(function (q) { return q.pr.id === sel; })[0]; if (!o) return;
    var g = o.g, lw = Math.max(2, W * 0.005), r = hr();
    ctx.save(); ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a2350'; ctx.lineWidth = lw; ctx.setLineDash([lw * 3, lw * 2]); ctx.strokeRect(g.ax, g.ay, g.w, g.h); ctx.setLineDash([]);
    ctx.fillStyle = '#fff3a8'; ctx.lineWidth = lw; ctx.fillRect(g.ax + g.w - r * 0.8, g.ay - r * 0.8, r * 1.6, r * 1.6); ctx.strokeRect(g.ax + g.w - r * 0.8, g.ay - r * 0.8, r * 1.6, r * 1.6);
    ctx.fillStyle = '#2a2350'; ctx.beginPath(); ctx.arc(g.bx, g.by, lw * 1.6, 0, 6.2832); ctx.fill();
    ctx.restore();
  };

  /* ---------- pictures ---------- */
  function addWallPic(f) {
    H.say('Reading the picture.');
    PP.readPicture(f, 'wall').then(function (p) { snap(); var s = set(); s.wallPic = p.u; s.wall = 'pic'; PP.invalidateBg(); H.say('Wall picture set.'); changed(); refresh(); }, function (e) { H.say(e.message, true); });
  }
  function addPropPic(f) {
    H.say('Reading the picture.');
    PP.readPicture(f, 'prop').then(function (p) { var s = set(), id = PP.uid(); s.pics[id] = p; grp = 'pics'; H.say(''); addProp('pic:' + id); }, function (e) { H.say(e.message, true); });
  }

  /* ---------- the panel ---------- */
  function chip(a, label, on, img, extra) {
    return '<button type="button" class="chip thumb" data-a="' + a + '" aria-pressed="' + on + '"' + (extra || '') + '>' + (img ? '<img alt="" width="44" height="44" src="' + img + '">' : '') + esc(label) + '</button>';
  }
  U.panelHtml = function () {
    var s = set(), h = '', i;
    if (H.mode() === 'rec' || H.mode() === 'count') return '<p class="note">Stop recording to change the set.</p>';
    h += '<p class="help">' + (H.mode() === 'review' ? 'Editing the set of this take. ' : '') + 'Tap a prop to add it, then drag it on the stage. The puppet stays on stage, and walking works as usual.</p>';
    h += '<div class="exgrp"><h3>Props</h3><div class="grp" role="group" aria-label="Prop group" style="justify-content:flex-start;margin-bottom:8px">' +
      PP.PROP_GROUPS.map(function (g) { return '<button type="button" class="chip" data-a="grp:' + g[0] + '" aria-pressed="' + (grp === g[0]) + '">' + g[1] + '</button>'; }).join('') + '</div><div class="row propgrid">';
    if (grp === 'pics') {
      Object.keys(s.pics).forEach(function (id) { h += chip('add:pic:' + id, s.pics[id].name, false, s.pics[id].u); });
      h += '<button type="button" class="btn small" data-a="picprop">Add a picture</button></div><p class="help">A photo or drawing becomes a cutout with the same white edge and cardboard. Pictures are made smaller (up to 800 px) and kept with the set.</p>';
    } else {
      PP.PROPS.filter(function (d) { return d.group === grp; }).forEach(function (d) { h += chip('add:' + d.id, d.name, false, PP.svgDataUrl(PP.propSvg(d))); });
      h += '</div>';
    }
    h += '</div>';
    h += '<div class="exgrp phoneonly"><h3>Shape</h3><div class="row">' + ['9:16', '16:9'].map(function (a) { return '<button type="button" class="chip" data-a="asp:' + a + '" aria-pressed="' + (H.aspect() === a) + '">' + a + '</button>'; }).join('') + '</div></div>';
    h += '<div class="exgrp"><h3>Wall</h3><div class="row wallgrid">';
    PP.WALLS.forEach(function (w) {
      if (w.hide) return;
      if (w.id === 'chi-river') h += chip('wall:chi-river', w.name, s.wall === 'chi-river' || s.wall === 'chi-river-green', PP.thumbOf('wall', s.wall === 'chi-river-green' ? 'chi-river-green' : 'chi-river', 44, 44));
      else if (w.id === 'pic') h += chip('wall:pic', w.name, s.wall === 'pic', s.wallPic || PP.thumbOf('wall', 'paper-cream', 44, 44));
      else h += chip('wall:' + w.id, w.name, s.wall === w.id, w.id === 'none' ? null : PP.thumbOf('wall', w.id, 44, 44), w.id === 'none' ? '' : '');
    });
    h += '</div>';
    if (s.wall === 'chi-river' || s.wall === 'chi-river-green') h += '<div class="sw"><button type="button" class="chip" data-a="greenriver" aria-pressed="' + (s.wall === 'chi-river-green') + '">Green river</button><span class="help">The river is dyed green for the day in March.</span></div>';
    h += '<div class="row"><button type="button" class="btn small" data-a="picwall">Use my own picture as the wall</button></div></div>';
    h += '<div class="exgrp"><h3>Floor</h3><div class="row wallgrid">';
    PP.FLOORS.forEach(function (f) { h += chip('floor:' + f.id, f.name, s.floor === f.id, f.id === 'none' ? null : PP.thumbOf('floor', f.id, 44, 44)); });
    h += '</div><label class="lab" for="floorY">Where the floor starts</label><input type="range" id="floorY" min="0.6" max="0.78" step="0.01" value="' + (s.floorY || 0.74) + '"' + (s.floor === 'none' ? ' disabled' : '') + '><p class="help">The puppets stand on the floor and walk up it (hold X, left stick up) to go behind things.</p></div>';
    h += '<div class="exgrp"><h3>Sets</h3><div class="sw"><input type="text" id="setName" class="field" maxlength="60" placeholder="Name this set" aria-label="Set name" value="' + esc(nameDraft !== null ? nameDraft : s.name) + '" style="flex:1 1 140px;min-height:44px;font:700 14px Lexend,system-ui,sans-serif;border:2px solid var(--ink);border-radius:10px;padding:0 10px"><button type="button" class="btn primary" data-a="save" style="min-height:44px;font-size:14px">Save set</button></div>';
    h += '<div class="plrow"><h3 style="font-size:14px">Starters</h3></div><div class="row">' + PP.STARTERS.map(function (st, k) { return '<button type="button" class="btn small" data-a="starter:' + k + '">' + esc(st.name) + '</button>'; }).join('') + '<button type="button" class="btn small" data-a="empty">Empty set</button></div>';
    h += '<div class="plrow"><h3 style="font-size:14px">Saved in this browser</h3></div>';
    if (saved === null) h += '<p class="help">Looking.</p>';
    else if (!saved.length) h += '<p class="help">Nothing saved yet. Name the set and press Save set.</p>';
    else saved.forEach(function (it) {
      var n = esc(it.name);
      h += '<div class="exrow"><b style="flex:1 1 120px;font:700 14px Lexend,system-ui,sans-serif">' + n + '</b><span class="help" style="flex:0 0 auto">' + it.props + ' props</span><button type="button" class="btn small" data-a="load" data-n="' + n + '">Load</button><button type="button" class="btn small" data-a="ren" data-n="' + n + '">Rename</button><button type="button" class="btn small" data-a="del" data-n="' + n + '">Delete</button></div>';
    });
    h += '<div class="row" style="margin-top:8px"><button type="button" class="btn small" data-a="export">Export (.dibsset)</button><button type="button" class="btn small" data-a="import">Import</button></div></div>';
    return h;
  };
  U.afterRender = function () { if (saved === null) loadList(); };
  function loadList() { PP.sets.list().then(function (l) { saved = l; if (H.panel() === 'set') { keepName(); H.renderPanel(); } }); }
  function keepName() { var el = $('setName'); if (el) nameDraft = el.value; }
  function onInput(e) {
    if (e.target.id === 'setName') nameDraft = e.target.value;
    if (e.target.id === 'floorY') { set().floorY = parseFloat(e.target.value); PP.invalidateBg(); var s = set(); s.props.forEach(function (p) { var d = PP.propDef(p.kind, s); p.y = limitY(s, d, p.y); }); }
  }
  function onChange(e) { if (e.target.id === 'floorY') { changed(); } }
  function onPanel(e) {
    var b = e.target.closest('button[data-a]'); if (!b || !H || H.panel() !== 'set') return;
    var a = b.getAttribute('data-a'), s = set(), p = a.split(':'), k = p[0], rest = a.slice(k.length + 1);
    if (k === 'grp') { grp = rest; keepName(); return H.renderPanel(); }
    if (k === 'add') return addProp(rest);
    if (k === 'asp') { keepName(); return H.setAspect(rest); }
    if (k === 'greenriver') { keepName(); snap(); s.wall = s.wall === 'chi-river-green' ? 'chi-river' : 'chi-river-green'; PP.invalidateBg(); changed(); return refresh(); }
    if (k === 'wall') { if (rest === 'pic' && !s.wallPic) return $('picWall').click(); keepName(); snap(); s.wall = rest; PP.invalidateBg(); changed(); return refresh(); }
    if (k === 'floor') { keepName(); snap(); s.floor = rest; PP.invalidateBg(); changed(); return refresh(); }
    if (k === 'picwall') return $('picWall').click();
    if (k === 'picprop') return $('picProp').click();
    if (k === 'starter') { var st = PP.STARTERS[+rest].build(); return replace(st, 'Loaded ' + st.name + '.'); }
    if (k === 'empty') return replace(PP.newSet(''), 'New empty set.');
    if (k === 'save') return save();
    if (k === 'load') { var nm = b.getAttribute('data-n'); return PP.sets.get(nm).then(function (x) { replace(x, 'Loaded ' + nm + '.'); }, function (er) { H.say(er.message, true); }); }
    if (k === 'ren') { var old = b.getAttribute('data-n'), nn = window.prompt('New name for ' + old, old); if (nn && nn.trim() && nn.trim() !== old) PP.sets.rename(old, nn.trim().slice(0, 60)).then(function () { saved = null; loadList(); H.say('Renamed.'); }, function (er) { H.say(er.message, true); }); return; }
    if (k === 'del') { var dn = b.getAttribute('data-n'); if (window.confirm('Delete the set ' + dn + ' from this browser?')) PP.sets.del(dn).then(function () { saved = null; loadList(); H.say('Deleted ' + dn + '.'); }); return; }
    if (k === 'export') return exportFile();
    if (k === 'import') return $('setImport').click();
  }
  function replace(ns, msg) { snap(); var s = set(); s.wall = ns.wall; s.wallPic = ns.wallPic; s.floor = ns.floor; s.floorY = ns.floorY; s.pics = ns.pics; s.props = ns.props; s.name = ns.name; s._bg = null; nameDraft = null; sel = ''; PP.invalidateBg(); PP.loadProps(s).then(function () {}); changed(); refresh(); H.say(msg || ''); }
  function save() {
    keepName(); var s = set(), nm = String(nameDraft !== null ? nameDraft : s.name).trim().slice(0, 60);
    if (!nm) { H.say('Give the set a name first.', true); var el = $('setName'); if (el) el.focus(); return; }
    s.name = nm; nameDraft = null;
    PP.sets.put(s, nm).then(function (r) {
      H.say('Saved ' + nm + '.' + (r.moved ? ' The pictures made it too big for the small store, so it is kept in the browser\'s larger storage.' : ''), !!r.moved);
      saved = null; loadList();
    }, function (er) { H.say(er.message, true); });
  }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  function exportFile() {
    var s = set(); keepName();
    PP.setFile(s).then(function (b) { download(b, (String(nameDraft || s.name || 'dibs-set').replace(/[^\w\- ]+/g, '').trim() || 'dibs-set') + '.dibsset'); H.say('Set file saved.'); }, function (e) { H.say('Could not make the set file: ' + (e && e.message || e), true); });
  }
  function importFile(f) {
    PP.readSetFile(f).then(function (ns) { if (!ns.name) ns.name = String(f.name).replace(/\.[^.]*$/, ''); replace(ns, 'Opened ' + (ns.name || 'the set') + '.'); }, function (e) { H.say(e.message || 'Could not open that file.', true); });
  }
  U.exportFile = exportFile;
})();
