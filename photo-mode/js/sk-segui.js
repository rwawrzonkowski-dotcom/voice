/* DIBS Stickers, Segments: the panels (Plan, Edit, Save) and what sk-ui.js asks of this mode. Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var SK = window.SK, U = SK.segui = {}, H = null, S = null, saveT = 0, KEY = 'dibs-stickers-seg';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var FEEL_NAMES = SK.SEG_FEELINGS;
  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], DOW = [1, 2, 3, 4, 5, 6, 0];

  U.init = function (host) {
    H = host; S = host.S;
    var raw = null; try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    S.seg = raw && raw.items && raw.items.length ? clean(raw) : SK.SEG_STARTERS[0].build();
    if (!S.seg.cur || S.seg.cur >= S.seg.items.length) S.seg.cur = 0;
    SK.segReady(S.seg);
  };
  function clean(p) {
    var o = { name: String(p.name || 'My segments').slice(0, 40), intro: { title: String((p.intro || {}).title || 'Hello!').slice(0, 60), sub: String((p.intro || {}).sub || '').slice(0, 90) }, goodbye: { title: String((p.goodbye || {}).title || 'Goodbye!').slice(0, 60), sub: String((p.goodbye || {}).sub || '').slice(0, 90) }, items: [], cur: p.cur | 0 };
    (p.items || []).slice(0, 6).forEach(function (s) { if (s && SK.segTypeName(s.type) !== s.type) { var d = SK.segNew(s.type), k; for (k in s) d[k] = s[k]; o.items.push(d); } });
    return o;
  }
  function changed(noRender) {
    clearTimeout(saveT); saveT = setTimeout(function () { try { localStorage.setItem(KEY, JSON.stringify(S.seg)); } catch (e) { H.say('This browser would not keep the segments.', true); } }, 500);
    SK.segReady(S.seg).then(function () { H.dirty(); });
    H.dirty(); H.restart(); if (!noRender) H.renderPanel();
  }
  function cur() { return S.seg.items[S.seg.cur] || S.seg.items[0]; }
  function look() { return H.look(); }
  U.plan = function () { return SK.segPlan(S.seg); };
  U.model = function () { return SK.segModel(cur()); };
  U.frames = function (view) { return view === 'all' ? U.plan().total : SK.segFrames(U.model()); };
  U.seconds = function () { return U.plan().total / SK.FPS; };
  U.goodTime = function () { var m = U.model(), n = SK.segFrames(m); return Math.max(0, Math.min(n - 6, m.type === 'calendar' ? n - 12 : 24 + 11 * m.taps.length + 22)) / SK.FPS; };
  U.draw = function (cv, W, Hh, f, st, view) {
    var looks = { plain: look(), scarf: null };
    if (view === 'all') SK.segDraw(cv, W, Hh, looks, U.plan(), S.seg, f, st);
    else SK.segDrawAlone(cv, W, Hh, looks, S.seg, Math.min(S.seg.cur, S.seg.items.length - 1), f, st);
  };

  /* ---------- panels ---------- */
  function chip(act, val, label, on, dis) { return '<button type="button" class="chip" data-act="' + act + '" data-val="' + esc(val) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (dis ? ' disabled' : '') + '>' + esc(label) + '</button>'; }
  function summary(s) {
    if (s.type === 'question') return s.q; if (s.type === 'word') return s.word.label; if (s.type === 'feelings') return s.feel.join(', '); if (s.type === 'thisorthat') return s.a.label + ' or ' + s.b.label;
    if (s.type === 'count') return s.n + ' ' + (s.item.label || 'things'); if (s.type === 'calendar') return s.part === 'month' ? 'the month' : 'the day'; return s.title;
  }
  function wordField(path, label, w) {
    var im = SK.segImage(w), url = w.img || '';
    if (!url && w.sym && window.DIBS_ASSETS.symbols[w.sym]) url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.DIBS_ASSETS.symbols[w.sym].replace(/^<svg\b(?![^>]*xmlns)/, '<svg xmlns="http://www.w3.org/2000/svg"'));
    void im;
    return '<label class="lab" for="sgw-' + path + '">' + esc(label) + '</label><div class="row" style="align-items:center;flex-wrap:nowrap">' + (url ? '<img alt="" src="' + url + '" style="width:48px;height:48px;object-fit:contain;border:2px solid var(--ink);border-radius:8px;background:#fff;flex:0 0 auto">' : '<span class="nopic" style="width:48px;height:48px;flex:0 0 auto;display:flex;align-items:center;justify-content:center;border:2px dashed var(--ink);border-radius:8px;font:700 12px Lexend,sans-serif">Text</span>') +
      '<input type="text" id="sgw-' + path + '" class="field" list="sgWords" maxlength="24" data-in="sg.' + path + '" value="' + esc(w.label) + '" autocomplete="off" style="flex:1 1 120px;width:auto"></div>' +
      '<div class="row" style="align-items:center"><label class="btn small" style="cursor:pointer">Own picture<input type="file" accept="image/*" data-in="sgfile.' + path + '" hidden></label>' + (w.img ? '<button type="button" class="btn small" data-act="sgnopic" data-val="' + path + '">Remove picture</button>' : '') + '</div>';
  }
  function getW(s, path) { var p = path.split('.'); return p.length === 2 ? s[p[0]][+p[1]] : s[p[0]]; }
  function setW(s, path, w) { var p = path.split('.'); if (p.length === 2) s[p[0]][+p[1]] = w; else s[p[0]] = w; }
  function editHtml() {
    var s = cur(), h = '';
    if (!s) return '<p class="help">Add a segment in Plan first.</p>';
    h += '<h3>' + esc(SK.segTypeName(s.type)) + ', segment ' + (S.seg.cur + 1) + ' of ' + S.seg.items.length + '</h3>';
    h += '<datalist id="sgWords">' + SK.segCatalogLabels().map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist>';
    var i;
    if (s.type === 'question' || s.type === 'thisorthat') h += '<label class="lab" for="sgq">The question</label><input type="text" id="sgq" class="field" data-in="sg.q" maxlength="60" value="' + esc(s.q) + '" autocomplete="off">';
    if (s.type === 'question') {
      s.choices.forEach(function (w, k) { h += wordField('choices.' + k, 'Choice ' + (k + 1), w); });
      h += '<div class="row" style="margin-top:6px">' + (s.choices.length < 4 ? '<button type="button" class="btn small" data-act="sgaddch">Add a choice</button>' : '') + (s.choices.length > 2 ? '<button type="button" class="btn small" data-act="sgrmch">Remove the last choice</button>' : '') + '</div>';
      h += '<h3>The character taps</h3><div class="row">' + s.choices.map(function (w, k) { return chip('sgans', k, w.label || 'Choice ' + (k + 1), s.answer === k); }).join('') + '</div>';
    } else if (s.type === 'word') {
      h += wordField('word', 'The word', s.word) + '<p class="help">The word, its picture and a Say it bubble. Pick a board word to get its VOICE picture, or type your own and add a picture.</p>';
    } else if (s.type === 'feelings') {
      h += '<h3>Feelings on the tablet (2 to 6)</h3><div class="row">' + FEEL_NAMES.map(function (f) { return chip('sgfeel', f, f, s.feel.indexOf(f) >= 0); }).join('') + '</div>';
      h += '<h3>The character picks</h3><div class="row">' + s.feel.map(function (f) { return chip('sgpick', f, f, s.pick === f); }).join('') + '</div><p class="help">The eyes and the little picture over its head match the feeling.</p>';
    } else if (s.type === 'thisorthat') {
      h += wordField('a', 'This', s.a) + wordField('b', 'Or that', s.b);
      h += '<h3>The character picks</h3><div class="row">' + chip('sgthis', 0, s.a.label || 'This', !s.pick) + chip('sgthis', 1, s.b.label || 'That', !!s.pick) + '</div>';
    } else if (s.type === 'count') {
      h += wordField('item', 'What to count (a picture shows for board words, a star otherwise)', s.item);
      h += '<h3>How many</h3><div class="row">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return chip('sgn', n, String(n), s.n === n); }).join('') + '</div>';
    } else if (s.type === 'calendar') {
      h += '<h3>Which page</h3><div class="row">' + chip('sgpart', 'day', 'The day', s.part === 'day') + chip('sgpart', 'month', 'The month', s.part === 'month') + '</div>';
      if (s.part === 'day') h += '<h3>Day</h3><div class="row">' + DOW.map(function (d, k) { return chip('sgdow', d, DAYS[k], s.dow === d); }).join('') + '</div>';
      else h += '<h3>Month</h3><div class="row">' + SK.CI_MONTHS.map(function (n, k) { return chip('sgmonth', k, n, s.month === k); }).join('') + '</div>';
      h += '<div class="row" style="margin-top:6px"><button type="button" class="btn small" data-act="sgtoday">Use today</button></div><p class="help">The same tear-off and wall calendar as in Check-in.</p>';
    } else if (s.type === 'steps') {
      h += '<label class="lab" for="sgt">Title of the how-to</label><input type="text" id="sgt" class="field" data-in="sg.title" maxlength="50" value="' + esc(s.title) + '" autocomplete="off">';
      s.steps.forEach(function (w, k) { h += wordField('steps.' + k, 'Step ' + (k + 1), w); });
      h += '<div class="row" style="margin-top:6px">' + (s.steps.length < 5 ? '<button type="button" class="btn small" data-act="sgaddst">Add a step</button>' : '') + (s.steps.length > 2 ? '<button type="button" class="btn small" data-act="sgrmst">Remove the last step</button>' : '') + '</div>';
    }
    void i; return h;
  }
  function planHtml() {
    var p = S.seg, h = '', n = p.items.length, secs = Math.round(U.seconds());
    h += '<h3>Start from a template</h3><div class="row">' + SK.SEG_STARTERS.map(function (t) { return chip('sgtpl', t.id, t.name, false); }).join('') + '</div>';
    h += '<h3>What you see</h3><div class="row">' + chip('sgview', 'seg', 'This segment', S.segView !== 'all') + chip('sgview', 'all', 'The whole video', S.segView === 'all') + '</div>';
    h += '<h3>Segments (' + n + ' of 3 to 6, about ' + secs + ' seconds)</h3>';
    p.items.forEach(function (s, i) {
      h += '<div class="segrow" data-seg="' + i + '"><button type="button" class="chip segpick" data-act="sgsel" data-val="' + i + '" aria-pressed="' + (p.cur === i) + '"><b>' + (i + 1) + '. ' + esc(SK.segTypeName(s.type)) + '</b><span class="meta">' + esc(summary(s)) + '</span></button>' +
        '<div class="segbtns"><button type="button" class="btn small" data-act="sgup" data-val="' + i + '"' + (i ? '' : ' disabled') + '>Up</button><button type="button" class="btn small" data-act="sgdown" data-val="' + i + '"' + (i < n - 1 ? '' : ' disabled') + '>Down</button><button type="button" class="btn small" data-act="sgdup" data-val="' + i + '"' + (n < 6 ? '' : ' disabled') + '>Copy</button><button type="button" class="btn small" data-act="sgdel" data-val="' + i + '"' + (n > 3 ? '' : ' disabled') + '>Delete</button></div></div>';
    });
    if (secs < 30 || secs > 60) h += '<p class="note">' + (secs < 30 ? 'That is under 30 seconds. Add a segment to get to about 30 to 60.' : 'That is over 60 seconds. Remove a segment to keep it short.') + '</p>';
    h += '<h3>Add a segment</h3><div class="row">' + SK.SEG_TYPES.map(function (t) { return chip('sgadd', t[0], t[1], false, n >= 6); }).join('') + '</div>';
    h += '<h3>Intro card</h3><input type="text" class="field" data-in="sg.intro.title" maxlength="60" aria-label="Intro title" value="' + esc(p.intro.title) + '" autocomplete="off"><input type="text" class="field" data-in="sg.intro.sub" maxlength="90" aria-label="Intro line" value="' + esc(p.intro.sub) + '" style="margin-top:6px" autocomplete="off">';
    h += '<h3>Goodbye card</h3><input type="text" class="field" data-in="sg.goodbye.title" maxlength="60" aria-label="Goodbye title" value="' + esc(p.goodbye.title) + '" autocomplete="off"><input type="text" class="field" data-in="sg.goodbye.sub" maxlength="90" aria-label="Goodbye line" value="' + esc(p.goodbye.sub) + '" style="margin-top:6px" autocomplete="off">';
    return h;
  }
  U.panelHtml = function (panel) { return panel === 'plan' ? planHtml() : editHtml(); };
  U.saveHtml = function () {
    var secs = Math.round(U.seconds()), h = '<h3>Shape</h3><div class="row">' + chip('sgshape', 'tall', 'Tall, 9 by 16', S.segShape !== 'square') + chip('sgshape', 'square', 'Square', S.segShape === 'square') + '</div>';
    if (S.segShape === 'square') h += '<h3>GIF size</h3><div class="row">' + chip('sggif', 480, '480 px', S.gifSize === 480) + chip('sggif', 600, '600 px, GIPHY', S.gifSize === 600) + '</div>';
    h += '<p class="note">This saves the segment you are looking at: ' + esc(SK.segTypeName((cur() || {}).type || '')) + ', segment ' + (S.seg.cur + 1) + '. Each segment is its own GIF, video or picture.</p>';
    h += '<div class="bigsave"><button type="button" class="btn primary" id="btnMakeGif">Make GIF</button><button type="button" class="btn" id="btnMakeVideo">Make video</button><button type="button" class="btn" id="btnSavePng">Save picture</button></div>';
    h += '<h3>The whole video</h3><p class="help">The intro card, your ' + S.seg.items.length + ' segments and the goodbye in one ' + (S.segShape === 'square' ? 'square' : '9 by 16') + ' video of about ' + secs + ' seconds, at a steady 30 frames a second. It is made frame by frame, so keep this page open.</p>';
    h += '<div class="bigsave"><button type="button" class="btn primary" id="btnWhole">Make the whole video</button></div>';
    if (S.segShape !== 'square') h += '<div class="row" style="margin-top:8px"><button type="button" class="btn small" data-act="guide" aria-pressed="' + (S.guide ? 'true' : 'false') + '">Show TikTok safe area</button></div>';
    return h;
  };

  /* ---------- clicks and typing ---------- */
  U.act = function (act, b) {
    if (act.indexOf('sg') !== 0) return false;
    var v = b.getAttribute('data-val'), p = S.seg, s = cur(), i = parseInt(v, 10);
    if (act === 'sgtpl') { var t = SK.SEG_STARTERS.filter(function (x) { return x.id === v; })[0]; S.seg = t.build(); S.seg.cur = 0; S.segView = 'all'; }
    else if (act === 'sgview') S.segView = v;
    else if (act === 'sgsel') { p.cur = i; S.segView = 'seg'; }
    else if (act === 'sgadd') { if (p.items.length >= 6) return true; p.items.push(SK.segNew(v)); p.cur = p.items.length - 1; S.segView = 'seg'; }
    else if (act === 'sgup' && i > 0) { var a = p.items.splice(i, 1)[0]; p.items.splice(i - 1, 0, a); p.cur = i - 1; }
    else if (act === 'sgdown' && i < p.items.length - 1) { var a2 = p.items.splice(i, 1)[0]; p.items.splice(i + 1, 0, a2); p.cur = i + 1; }
    else if (act === 'sgdup' && p.items.length < 6) { var c = JSON.parse(JSON.stringify(p.items[i])); c.id = SK.segUid(); p.items.splice(i + 1, 0, c); p.cur = i + 1; }
    else if (act === 'sgdel' && p.items.length > 3) { p.items.splice(i, 1); p.cur = Math.max(0, Math.min(p.cur, p.items.length - 1)); }
    else if (act === 'sgaddch' && s.choices.length < 4) s.choices.push(SK.segWord('')); else if (act === 'sgrmch' && s.choices.length > 2) { s.choices.pop(); s.answer = Math.min(s.answer, s.choices.length - 1); }
    else if (act === 'sgans') s.answer = i;
    else if (act === 'sgfeel') { var at = s.feel.indexOf(v); if (at >= 0) { if (s.feel.length > 2) s.feel.splice(at, 1); } else if (s.feel.length < 6) s.feel.push(v); s.feel = FEEL_NAMES.filter(function (f) { return s.feel.indexOf(f) >= 0; }); if (s.feel.indexOf(s.pick) < 0) s.pick = s.feel[0]; }
    else if (act === 'sgpick') s.pick = v;
    else if (act === 'sgthis') s.pick = i;
    else if (act === 'sgn') s.n = i;
    else if (act === 'sgpart') s.part = v; else if (act === 'sgdow') s.dow = i; else if (act === 'sgmonth') s.month = i;
    else if (act === 'sgtoday') { var d = new Date(); s.dow = d.getDay(); s.month = d.getMonth(); s.year = String(d.getFullYear()); }
    else if (act === 'sgaddst' && s.steps.length < 5) s.steps.push(SK.segWord('')); else if (act === 'sgrmst' && s.steps.length > 2) s.steps.pop();
    else if (act === 'sgnopic') { var w = getW(s, v); w.img = ''; }
    else if (act === 'sggif') { S.gifSize = i; H.persist(); }
    else if (act === 'sgshape') { S.segShape = v; H.persist(); H.layout(); }
    else return false;
    changed(); return true;
  };
  U.input = function (key, el) {
    var path = key.slice(3), s = cur(), p = S.seg;
    if (path === 'q' || path === 'title') s[path] = el.value;
    else if (path.indexOf('intro.') === 0 || path.indexOf('goodbye.') === 0) { var q = path.split('.'); p[q[0]][q[1]] = el.value; }
    else { var w = getW(s, path); if (w) { w.label = el.value; if (!w.img) { var ww = SK.segWord(el.value); w.sym = ww.sym; w.type = ww.type; } } }
    changed(true);
  };
  U.change = function (el) {
    var key = el.getAttribute('data-in') || '';
    if (key.indexOf('sgfile.') === 0 && el.files && el.files[0]) {
      var path = key.slice(7), s = cur();
      H.readPicture(el.files[0]).then(function (url) { var w = getW(s, path); w.img = url; changed(); }, function (e) { H.say(e.message, true); });
    }
    if (key.indexOf('sg.') === 0 && /^(sg\.(choices|steps)\.\d|sg\.(a|b|word|item))$/.test(key)) H.renderPanel();
  };
})();
