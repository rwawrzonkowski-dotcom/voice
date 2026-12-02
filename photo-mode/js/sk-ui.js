/* DIBS Stickers: the page. Three modes (Sticker, Reaction GIF, Say it on the app), one panel at a time, exports and the pack.
   Plain ES5 in an IIFE. Nothing is fetched; everything is drawn on canvases. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, A = window.DIBS_ASSETS;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svgUri(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/^<svg\b(?![^>]*xmlns)/, '<svg xmlns="http://www.w3.org/2000/svg"')); }
  var reduced = false;
  try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  /* ---------- settings ---------- */
  var DEFAULTS = {
    mode: 'sticker', panel: 'who', kind: 'dibs', color: 0,
    pose: 'wave', fine: null, fineOpen: false, move: 'wave',
    emote: '', eyes: 'auto', hat: '', neck: '', hold: '', holdFind: '', holdOpen: false,
    caption: '', bubbleOn: false, bubbleText: 'Hello!',
    phrase: 'I want more juice', board: 'small', say: true,
    outline: 'thick', edge: 'cardboard', shadow: true,
    bg: { sticker: 'none', reaction: 'none', phrase: 'cream' },
    shape: 'square', gifSize: 480, pngSize: 512, guide: false
  };
  var S = JSON.parse(JSON.stringify(DEFAULTS));
  try {
    var saved = JSON.parse(localStorage.getItem('dibs-stickers-settings') || 'null');
    if (saved && typeof saved === 'object') { for (var k0 in saved) if (k0 in DEFAULTS && k0 !== 'bg') S[k0] = saved[k0]; if (saved.bg) for (var b0 in saved.bg) S.bg[b0] = saved.bg[b0]; }
  } catch (e) {}
  if (!DP.PUPPETS[S.kind]) S.kind = 'dibs';
  function persist() { try { localStorage.setItem('dibs-stickers-settings', JSON.stringify(S)); } catch (e) {} }

  var MODES = [{ id: 'sticker', name: 'Sticker' }, { id: 'reaction', name: 'Reaction GIF' }, { id: 'phrase', name: 'Say it on the app', short: 'Say it' }];
  var PANELS = {
    sticker: [['who', 'Who'], ['pose', 'Pose'], ['extras', 'Extras'], ['words', 'Words'], ['look', 'Look'], ['save', 'Save']],
    reaction: [['who', 'Who'], ['move', 'Move'], ['extras', 'Extras'], ['words', 'Words'], ['look', 'Look'], ['save', 'Save']],
    phrase: [['who', 'Who'], ['phrase', 'Phrase'], ['look', 'Look'], ['save', 'Save']]
  };

  /* ---------- the character and what it wears ---------- */
  var look = null, lookSeq = 0, lookKey = '', dirty = true;
  function wantedSel() {
    var h = null;
    if (S.hold) { var p = S.hold.split(':'); h = { t: p[0], id: p.slice(1).join(':') }; }
    return { kind: S.kind, color: S.color, emote: S.mode === 'phrase' ? '' : S.emote, hat: S.mode === 'phrase' ? '' : S.hat, neck: S.mode === 'phrase' ? '' : S.neck, hold: S.mode === 'phrase' ? null : h, pointer: S.mode === 'phrase' };
  }
  function refreshLook() {
    var sel = wantedSel(), key = JSON.stringify(sel);
    if (key === lookKey && look) { dirty = true; return Promise.resolve(); }
    lookKey = key;
    var seq = ++lookSeq;
    return Promise.all([SK.loadLook(sel), SK.preloadEmotes(SK.moveEmotes())]).then(function (r) {
      if (seq !== lookSeq) return;
      look = r[0]; dirty = true;
    }, function (e) { say('Could not draw that: ' + (e && e.message || e), true); });
  }

  /* pose values for the Sticker mode */
  function poseValues() {
    var def = DP.PUPPETS[S.kind];
    if (!S.fine || S.fine.kind !== S.kind) {
      var d = DP.poseFromPreset(S.pose, null, S.kind);
      S.fine = { kind: S.kind, head: d.head, wingA: d.wingA, wingB: d.wingB, lean: d.lean, bend: d.bend, hop: d.hop, look: d.look };
    }
    return S.fine;
  }

  /* ---------- phrase model ---------- */
  var model = null, modelKey = '', modelReady = false, layoutCache = {};
  function refreshModel() {
    var key = S.phrase + '|' + S.board;
    if (key === modelKey && model) return;
    modelKey = key; layoutCache = {};
    model = SK.buildPhrase(S.phrase, S.board); modelReady = false;
    var m = model;
    SK.loadPhraseArt(m).then(function () { if (m === model) { modelReady = true; dirty = true; } });
  }
  function layoutFor(W, H) {
    var k = W + 'x' + H;
    if (!layoutCache[k]) layoutCache[k] = SK.phraseLayout(W, H, model);
    return layoutCache[k];
  }

  /* ---------- drawing a frame, for the preview and for every export ---------- */
  function aspect() { return S.mode === 'sticker' ? 1 : (S.shape === 'tall' ? 9 / 16 : 1); }
  function styleFor(ov) {
    ov = ov || {};
    return { outline: S.outline, edge: S.edge, shadow: S.shadow && !ov.noShadow, backdrop: ov.bg || S.bg[S.mode] };
  }
  function duration() {
    if (S.mode === 'reaction') return SK.moveFrames(S.move) / SK.FPS;
    if (S.mode === 'phrase') return SK.phraseDuration(model);
    return SK.STILL_FRAMES / SK.FPS;    // the breathing loop of a still, in the preview only
  }
  function goodTime() { return S.mode === 'phrase' ? Math.max(0, duration() - 0.9) : (S.mode === 'sticker' ? 0 : duration() * 0.3); }
  /* the fit for the picture: the smallest box around every picture of the loop (cached on the look), so nothing is cut off */
  function planFor(sceneFn, key) {
    return SK.planFor(look, key + '|' + (S.caption || '') + '|' + (S.bubbleOn ? S.bubbleText : ''), sceneFn, { caption: S.caption || '', bubble: S.bubbleOn ? S.bubbleText : '' });
  }
  /* ov: {noShadow, bg, still (a saved sticker stays still, the preview breathes), popT (first loop of a video: the emote pops in once)} */
  function renderAt(cv, W, H, t, ov) {
    if (!look) return false;
    ov = ov || {};
    var st = styleFor(ov), m = S.mode;
    if (m === 'sticker') {
      var pv = poseValues(), anim = ov.still ? null : Math.floor(t * SK.FPS + 1e-6), sc = SK.stillScene(pv, S.emote, S.eyes, anim);
      var plan = planFor(function () { return SK.stillLoop(pv, S.emote); }, 's|' + S.emote + '|' + [pv.head, pv.wingA, pv.wingB, pv.lean, pv.bend, pv.hop, pv.look].join(','));
      SK.drawReactionFrame(cv, W, H, look, sc, st, { plan: plan });
    } else if (m === 'reaction') {
      var sc2 = SK.frameAt(S.move, t, S.emote, S.eyes, { popT: ov.popT });
      var plan2 = planFor(function () { return SK.moveLoop(S.move, S.emote); }, 'r|' + S.move + '|' + S.emote);
      SK.drawReactionFrame(cv, W, H, look, sc2, st, { plan: plan2 });
    } else {
      if (!model || !modelReady) return false;
      var L = layoutFor(W, H), P = SK.phraseState(model, L, t, { bubble: S.say, look: look });
      SK.drawPhrase(cv, W, H, look, P, { edge: st.edge, shadow: st.shadow, backdrop: st.backdrop });
    }
    return true;
  }

  /* ---------- the preview ---------- */
  var pv = $('pv'), stage = $('stage');
  var playing = !reduced, t0 = 0, pausedT = 0, lastFrame = -1, pvW = 0, pvH = 0;
  function layoutStage() {
    var wrap = stage.parentNode.parentNode, avail = Math.min(wrap.clientWidth || 360, 560), a = aspect();
    var maxH = window.innerWidth >= 900 ? window.innerHeight * 0.72 : Math.max(220, window.innerHeight * 0.40);
    var w = Math.min(avail - 8, maxH * a), h = w / a;
    stage.style.width = Math.round(w) + 'px'; stage.style.height = Math.round(h) + 'px';
    var dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (cw !== pvW || ch !== pvH) { pvW = cw; pvH = ch; pv.width = cw; pv.height = ch; dirty = true; lastFrame = -1; }
    stage.className = 'stage' + (S.bg[S.mode] === 'none' ? ' checker' : '');
    var safe = $('safe');
    safe.hidden = !(S.guide && S.shape === 'tall' && S.mode !== 'sticker');
    if (!safe.hidden && !safe.firstChild) safe.innerHTML = '<i style="left:0;right:0;top:0;height:8%"></i><i style="left:0;right:0;bottom:0;height:25%"></i><i style="right:0;top:8%;bottom:25%;width:12%"></i>';
  }
  function curT() { return playing ? ((performance.now() - t0) / 1000) % Math.max(0.1, duration()) : pausedT; }
  function tick() {
    var t = (S.mode === 'sticker' && !playing) ? 0 : curT(), f = Math.floor(t * SK.FPS + 1e-6);
    if (dirty || f !== lastFrame) {
      if (renderAt(pv, pv.width, pv.height, t, null)) { dirty = false; lastFrame = f; }
    }
    requestAnimationFrame(tick);
  }
  function setPlaying(on) {
    if (on === playing) return;
    if (on) t0 = performance.now() - pausedT * 1000; else pausedT = curT();
    playing = on; $('playBtn').textContent = on ? 'Pause' : 'Play'; dirty = true;
  }
  function restartClock() { t0 = performance.now(); pausedT = playing ? 0 : goodTime(); dirty = true; }

  /* ---------- messages ---------- */
  function say(text, warn) { var m = $('msg'); m.textContent = text || ''; m.className = 'msg' + (warn ? ' warn' : ''); }

  /* ---------- the controls ---------- */
  function chip(key, val, label, on, cls, inner) {
    return '<button type="button" class="chip ' + (cls || '') + '" data-set="' + key + '" data-val="' + esc(val) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (inner || '') + esc(label) + '</button>';
  }
  function chipsFor(key, list, cur) { return '<div class="row">' + list.map(function (o) { return chip(key, o[0], o[1], String(cur) === String(o[0])); }).join('') + '</div>'; }
  function thumbChip(key, val, label, on, svg) { return chip(key, val, label, on, 'thumb', svg ? '<img alt="" src="' + svgUri(svg) + '">' : '<img alt="" src="data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 44 44%27%3E%3Cpath d=%27M10 10L34 34M34 10L10 34%27 stroke=%27%232a2350%27 stroke-width=%273%27 fill=%27none%27/%3E%3C/svg%3E">'); }
  function slider(key, label, min, max, step, val) { return '<label class="slide"><span>' + label + '</span><input type="range" data-in="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + label + '"></label>'; }

  var HOLD_COSTUMES = ['stick', 'football'];
  function panelHtml(p) {
    var def = DP.PUPPETS[S.kind], m = S.mode, h = '';
    if (p === 'who') {
      h += '<h3>Pick a character</h3><div class="row">' + DP.PUPPET_LIST.map(function (k) { return thumbChip('kind', k, DP.PUPPETS[k].name, S.kind === k, DP.charSvg(k, 0)); }).join('') + '</div>';
      if (def.colors) {
        h += '<h3>Color</h3><div class="row">' + def.colors.map(function (c, i) {
          return '<button type="button" class="chip sw" data-set="color" data-val="' + i + '" aria-pressed="' + (S.color === i ? 'true' : 'false') + '" aria-label="' + esc(c.name) + '">' + (c.sw ? '<span class="swatch" style="background:' + c.sw + '"></span>' : '') + esc(c.name) + '</button>';
        }).join('') + '</div>';
      }
      h += '<p class="help">Everyone is drawn as a flat paper cutout, the same ones as in photo mode.</p>';
    } else if (p === 'pose') {
      h += '<h3>Pose</h3><div class="row">' + DP.POSES.map(function (o) { return chip('pose', o.id, o.name, S.pose === o.id); }).join('') + '</div>';
      h += '<div class="row"><button type="button" class="btn small" data-act="fine" aria-pressed="' + (S.fineOpen ? 'true' : 'false') + '">Fine tune</button></div>';
      if (S.fineOpen) {
        var f = poseValues();
        h += slider('f.head', 'Head', -40, 40, 1, f.head);
        if (def.wings >= 1) h += slider('f.wingA', def.wings === 2 ? 'Left wing' : 'Wing', 0, 160, 1, f.wingA);
        if (def.wings === 2) h += slider('f.wingB', 'Right wing', 0, 160, 1, f.wingB);
        h += slider('f.lean', 'Lean', -25, 25, 1, f.lean) + slider('f.bend', 'Bend', -20, 45, 1, f.bend) + slider('f.hop', 'Hop', 0, 1, 0.05, f.hop);
        h += '<h3>Looking</h3>' + '<div class="row">' + [[-1, 'Left'], [0, 'Straight'], [1, 'Right']].map(function (o) { return '<button type="button" class="chip" data-act="look" data-val="' + o[0] + '" aria-pressed="' + (f.look === o[0] ? 'true' : 'false') + '">' + o[1] + '</button>'; }).join('') + '</div>';
      }
    } else if (p === 'move') {
      h += '<h3>Pick a move</h3><div class="row">' + SK.MOVES.map(function (o) { return chip('move', o.id, o.name, S.move === o.id); }).join('') + '</div>';
      h += '<p class="help">Each move is about 1 to 2 seconds and loops. The poses step 12 times a second, like paper puppets.</p>';
    } else if (p === 'extras') {
      h += '<h3>Emote above the head</h3><div class="row">' + thumbChip('emote', '', 'None', !S.emote, '') + DP.EMOTES.map(function (e) { return thumbChip('emote', e.id, e.name, S.emote === e.id, e.svg); }).join('') + '</div>';
      h += '<h3>Eyes</h3>' + chipsFor('eyes', SK.EYE_CHOICES, S.eyes) + '<p class="help">Auto picks eyes to match the emote' + (m === 'reaction' ? ' or the move' : '') + '. The others stay the same all the way through.</p>';
      h += '<h3>Hat</h3><div class="row">' + chip('hat', '', 'None', !S.hat) + DP.COSTUMES.filter(function (c) { return c.slot === 'head'; }).map(function (c) { return chip('hat', c.id, c.name, S.hat === c.id); }).join('') + '</div>';
      h += '<h3>Around the neck</h3><div class="row">' + chip('neck', '', 'None', !S.neck) + DP.COSTUMES.filter(function (c) { return c.slot === 'neck'; }).map(function (c) { return chip('neck', c.id, c.name, S.neck === c.id); }).join('') + '</div>';
      h += '<h3>Holding</h3><div class="row">' + chip('hold', '', 'Nothing', !S.hold) + HOLD_COSTUMES.map(function (id) { var c = DP.costumeInfo(id); return chip('hold', 'costume:' + id, c.name, S.hold === 'costume:' + id); }).join('') +
        '<button type="button" class="btn small" data-act="holdopen" aria-pressed="' + (S.holdOpen ? 'true' : 'false') + '">A picture word</button></div>';
      if (S.holdOpen) {
        var q = (S.holdFind || '').toLowerCase();
        h += '<input type="text" class="field" data-in="holdFind" placeholder="Find a picture word, like juice" aria-label="Find a picture word" value="' + esc(S.holdFind || '') + '" autocomplete="off">';
        h += '<div class="sympick"><div class="row">' + Object.keys(A.symbols).filter(function (n) { return !q || n.replace(/-/g, ' ').indexOf(q) >= 0; }).map(function (n) { return thumbChip('hold', 'symbol:' + n, n.replace(/-/g, ' '), S.hold === 'symbol:' + n, A.symbols[n]); }).join('') + '</div></div>';
      }
    } else if (p === 'words') {
      h += '<label class="lab" for="capIn">Caption on a paper strip</label><input type="text" id="capIn" class="field" data-in="caption" maxlength="24" placeholder="Like Thank you" value="' + esc(S.caption) + '" autocomplete="off">';
      h += '<div class="row" style="margin-top:8px">' + ['Thank you', 'Yes!', 'No', 'Hi!', 'Help', 'LOL'].map(function (c) { return '<button type="button" class="chip" data-act="cap" data-val="' + c + '" aria-pressed="' + (S.caption === c ? 'true' : 'false') + '">' + c + '</button>'; }).join('') + '<button type="button" class="chip" data-act="cap" data-val="">No caption</button></div>';
      h += '<h3>Speech bubble</h3><div class="row">' + chip('bubbleOn', 'true', 'On', S.bubbleOn) + chip('bubbleOn', 'false', 'Off', !S.bubbleOn) + '</div>';
      if (S.bubbleOn) h += '<input type="text" class="field" data-in="bubbleText" maxlength="40" aria-label="What the bubble says" value="' + esc(S.bubbleText) + '" autocomplete="off">';
    } else if (p === 'phrase') {
      h += '<label class="lab" for="phIn">Type what to say</label><input type="text" id="phIn" class="field" data-in="phrase" maxlength="80" value="' + esc(S.phrase) + '" autocomplete="off" aria-describedby="phHelp">';
      h += '<p class="help" id="phHelp" style="margin-top:6px">Each word is found on the VOICE board and tapped in turn. Words with a picture show it on the tile.</p>';
      h += '<div id="wchips" class="wchips"></div>';
      h += '<h3>Try one</h3><div class="row">' + ['I want more juice', 'I want water', 'I like you', 'I want help', 'Stop that', 'Go home'].map(function (c) { return '<button type="button" class="chip" data-act="phr" data-val="' + c + '" aria-pressed="' + (S.phrase === c ? 'true' : 'false') + '">' + c + '</button>'; }).join('') + '</div>';
      h += '<h3>Board size</h3><div class="row">' + chip('board', 'small', 'Small, 12 tiles', S.board === 'small') + chip('board', 'full', 'Full board, 45 tiles', S.board === 'full') + '</div>';
      h += '<h3>Say it in a bubble at the end</h3><div class="row">' + chip('say', 'true', 'On', S.say) + chip('say', 'false', 'Off', !S.say) + '</div>';
    } else if (p === 'look') {
      h += '<h3>Outline</h3>' + chipsFor('outline', [['thick', 'Thick'], ['thin', 'Thin'], ['none', 'None']], S.outline);
      h += '<h3>Edge</h3>' + chipsFor('edge', [['cardboard', 'Cardboard'], ['flat', 'Flat']], S.edge);
      h += '<h3>Shadow</h3><div class="row">' + chip('shadow', 'true', 'On', S.shadow) + chip('shadow', 'false', 'Off', !S.shadow) + '</div>';
      h += '<h3>Backdrop</h3><div class="row">' + SK.BACKDROPS.map(function (b) {
        return '<button type="button" class="chip sw" data-set="bg" data-val="' + b.id + '" aria-pressed="' + (S.bg[S.mode] === b.id ? 'true' : 'false') + '">' + (b.c ? '<span class="swatch" style="background:' + b.c + '"></span>' : '') + esc(b.name) + '</button>';
      }).join('') + '</div>';
      if (S.bg[S.mode] === 'none') h += '<p class="help">Transparent shows a checkerboard here only. Nothing is drawn behind it when you save.</p>';
    } else if (p === 'save') {
      if (m === 'sticker') {
        h += '<h3>Size</h3>' + chipsFor('pngSize', [[512, '512 px, WhatsApp and Telegram'], [618, '618 px, iMessage large'], [1080, '1080 px, big']], S.pngSize);
        h += '<div class="bigsave"><button type="button" class="btn primary" id="btnSavePng">Save sticker</button></div>';
        h += '<p class="note">On iPhone: save the picture to Photos, open it, touch and hold Dibs and tap Add Sticker. It then shows up in the emoji keyboard under Stickers, in Messages and most apps.</p>';
      } else {
        h += '<h3>Shape</h3>' + chipsFor('shape', [['square', 'Square'], ['tall', 'Tall, 9 by 16']], S.shape);
        if (S.shape === 'square') h += '<h3>GIF size</h3>' + chipsFor('gifSize', [[480, '480 px'], [600, '600 px, GIPHY']], S.gifSize);
        var tr = S.bg[m] === 'none';
        h += '<p class="note">' + (tr ? 'The backdrop is transparent, so the GIF is a see-through sticker for GIPHY. The shadow is left out of it. Pick a backdrop in Look for a GIF with a background.' : 'The GIF has the backdrop you picked. Choose Transparent in Look for a GIPHY sticker.') + '</p>';
        h += '<div class="bigsave"><button type="button" class="btn primary" id="btnMakeGif">Make GIF</button><button type="button" class="btn" id="btnMakeVideo">Make video for TikTok and Reels</button></div>';
        h += '<p class="help" style="margin-top:10px">A video is ' + (S.shape === 'tall' ? '1080 by 1920' : '1080 by 1080') + ', 30 frames a second, and repeats the move for at least 6 seconds. Videos need a backdrop, so a transparent one becomes Cream paper.</p>';
        if (S.shape === 'tall') h += '<div class="row" style="margin-top:8px"><button type="button" class="btn small" data-act="guide" aria-pressed="' + (S.guide ? 'true' : 'false') + '">Show TikTok safe area</button></div>';
      }
    }
    return h;
  }

  function renderModes() {
    $('modes').innerHTML = MODES.map(function (o) {
      var label = o.short ? '<span class="full">' + o.name + '</span><span class="short" aria-hidden="true">' + o.short + '</span>' : o.name;
      return '<button type="button" class="chip" role="tab" data-mode="' + o.id + '" aria-label="' + o.name + '" aria-selected="' + (S.mode === o.id) + '" aria-pressed="' + (S.mode === o.id) + '">' + label + '</button>';
    }).join('');
  }
  function renderTabs() {
    var list = PANELS[S.mode];
    if (!list.some(function (p) { return p[0] === S.panel; })) S.panel = list[0][0];
    $('panelTabs').setAttribute('data-n', list.length);
    $('panelTabs').innerHTML = list.map(function (p) { return '<button type="button" class="chip" role="tab" data-panel="' + p[0] + '" aria-selected="' + (S.panel === p[0]) + '" aria-pressed="' + (S.panel === p[0]) + '">' + p[1] + '</button>'; }).join('');
  }
  function renderPanel() {
    var panel = $('panel'), y = panel.scrollTop;
    panel.innerHTML = panelHtml(S.panel);
    if (S.panel === 'phrase') paintWordChips();
    panel.scrollTop = y;
    $('playBtn').hidden = S.mode === 'sticker';
    $('guideBtn').hidden = true;
    var help = { sticker: 'Pick who and a pose. Save sticker makes a transparent PNG.', reaction: 'A short looping move. Save it as a GIF or a TikTok video.', phrase: 'Dibs taps each word on a cardboard VOICE board and the sentence builds up.' };
    $('pvHelp').textContent = help[S.mode];
  }
  function paintWordChips() {
    var el = $('wchips'); if (!el || !model) return;
    var words = model.words;
    if (!words.length) { el.innerHTML = '<span class="wchip none">Type a word to start</span>'; return; }
    el.innerHTML = words.map(function (w) {
      var img = w.sym ? '<img alt="" src="' + svgUri(A.symbols[w.sym]) + '">' : '';
      return '<span class="wchip' + (w.matched ? '' : ' none') + '" style="' + (w.matched ? 'background:' + (SK.TYPE_COLORS[w.type] || '#fff') : '') + '">' + img + esc(w.label) + '</span>';
    }).join('') + (model.unmatched.length ? '<p class="help" style="flex-basis:100%">No picture yet for: ' + esc(model.unmatched.join(', ')) + '. Those words show as text tiles.</p>' : '') + (model.full && S.board === 'small' ? '<p class="help" style="flex-basis:100%">That is more than 12 words, so the full board is used.</p>' : '');
  }
  function renderAll() { renderModes(); renderTabs(); renderPanel(); layoutStage(); }

  /* state changes */
  var LOOK_KEYS = { kind: 1, color: 1, emote: 1, hat: 1, neck: 1, hold: 1 };
  function setKey(key, val) {
    if (key === 'bg') S.bg[S.mode] = val;
    else if (key === 'bubbleOn' || key === 'say' || key === 'shadow') S[key] = (val === 'true' || val === true);
    else if (key === 'color' || key === 'pngSize' || key === 'gifSize') S[key] = parseInt(val, 10);
    else S[key] = val;
    if (key === 'kind') { S.color = 0; S.fine = null; }
    if (key === 'pose') S.fine = null;
    if (key === 'board') refreshModel();
    persist();
    if (key === 'shape' || key === 'bg') layoutStage();
    if (key in LOOK_KEYS) refreshLook();
    if (key === 'move') restartClock();
    dirty = true;
  }

  function onPanelClick(e) {
    var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
    if (b.id === 'btnSavePng') return savePng();
    if (b.id === 'btnMakeGif') return makeGif();
    if (b.id === 'btnMakeVideo') return makeVideo();
    var act = b.getAttribute('data-act');
    if (b.hasAttribute('data-set')) { setKey(b.getAttribute('data-set'), b.getAttribute('data-val')); renderPanel(); return; }
    if (act === 'fine') { S.fineOpen = !S.fineOpen; persist(); renderPanel(); }
    else if (act === 'look') { poseValues().look = parseInt(b.getAttribute('data-val'), 10); S.pose = 'custom'; dirty = true; renderPanel(); }
    else if (act === 'holdopen') { S.holdOpen = !S.holdOpen; persist(); renderPanel(); }
    else if (act === 'cap') { S.caption = b.getAttribute('data-val'); persist(); dirty = true; renderPanel(); }
    else if (act === 'phr') { S.phrase = b.getAttribute('data-val'); persist(); refreshModel(); restartClock(); renderPanel(); }
    else if (act === 'guide') { S.guide = !S.guide; persist(); layoutStage(); renderPanel(); }
  }
  function onPanelInput(e) {
    var el = e.target, key = el.getAttribute('data-in'); if (!key) return;
    if (key.indexOf('f.') === 0) { var f = poseValues(); f[key.slice(2)] = parseFloat(el.value); S.pose = 'custom'; dirty = true; persist(); return; }
    if (key === 'holdFind') { S.holdFind = el.value; var pos = el.selectionStart; renderPanel(); var n = $('panel').querySelector('[data-in="holdFind"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) {} } return; }
    S[key] = el.value; persist();
    if (key === 'phrase') { refreshModel(); paintWordChips(); restartClock(); }
    dirty = true;
  }
  $('panel').addEventListener('click', onPanelClick);
  $('panel').addEventListener('input', onPanelInput);
  $('modes').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !b.getAttribute('data-mode')) return;
    S.mode = b.getAttribute('data-mode'); persist();
    if (S.mode === 'phrase') refreshModel();
    refreshLook(); restartClock(); renderAll(); say('');
  });
  $('panelTabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !b.getAttribute('data-panel')) return;
    S.panel = b.getAttribute('data-panel'); persist(); renderTabs(); renderPanel();
  });
  $('playBtn').addEventListener('click', function () { setPlaying(!playing); });
  window.addEventListener('resize', layoutStage);
  if (window.ResizeObserver) new ResizeObserver(layoutStage).observe($('stage').parentNode.parentNode);

  /* ---------- saving a file ----------
     Normally a plain download link. Inside a claude.ai artifact the viewer blocks those, so the
     artifact's downloads capability is used when it is there. */
  var dlApi = null;
  try { if (window.claude && window.claude.use) window.claude.use('downloads').then(function (d) { dlApi = d || null; }, function () {}); } catch (e) {}
  function saveFile(blob, filename) {
    if (dlApi) {
      return blob.arrayBuffer().then(function (buf) { return dlApi.save({ filename: filename, data: new Uint8Array(buf) }); })
        .catch(function (e) { if (e && e.code !== 'declined') say('Could not save the file here: ' + (e.message || e.code || e), true); });
    }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return Promise.resolve();
  }

  /* ---------- results ---------- */
  var cur = null;   // the thing just made: {blob, type, name, ext, w, h, kind, thumb, png618}
  function bytesText(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function canShareFile(file) { try { return !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } }
  var lastUrl = '';
  function showResult(r) {
    cur = r; SK.last = r;
    if (lastUrl) { try { URL.revokeObjectURL(lastUrl); } catch (e) {} }
    lastUrl = URL.createObjectURL(r.blob);
    $('resTitle').textContent = r.kind === 'png' ? 'Your sticker' : (r.kind === 'gif' ? 'Your GIF' : 'Your video');
    $('resBox').innerHTML = r.kind === 'video' ? '<video controls loop muted playsinline src="' + lastUrl + '"></video>' : '<img alt="The finished ' + r.kind + '" src="' + lastUrl + '">';
    $('resInfo').textContent = r.w + ' by ' + r.h + ', ' + bytesText(r.blob.size) + ', ' + r.ext.toUpperCase();
    var dl = $('resDownload'); dl.href = lastUrl; dl.setAttribute('download', r.name + '.' + r.ext);
    var file = null; try { file = new File([r.blob], r.name + '.' + r.ext, { type: r.type }); } catch (e) {}
    var sh = $('resShare'); sh.hidden = !(file && canShareFile(file)); sh._file = file;
    dl.textContent = sh.hidden ? 'Save' : 'Download';
    sh.textContent = r.kind === 'video' ? 'Save to Photos or share' : (r.kind === 'png' ? 'Save to Photos or share' : 'Share');
    $('resHelp').textContent = r.kind === 'png' ? 'On iPhone, save to Photos, open it, touch and hold Dibs and tap Add Sticker.' : (r.kind === 'gif' ? (r.transparent ? 'This GIF has a see-through background. Upload it to GIPHY as a sticker to use it in other apps.' : 'Upload it to GIPHY to find it from other apps.') : 'This is a 9 by 16 or square video you can post straight to TikTok or Reels.');
    $('resAdd').disabled = false; $('resAdd').textContent = 'Add to pack';
    $('resultModal').hidden = false; $('resClose').focus();
  }
  $('resClose').addEventListener('click', function () { $('resultModal').hidden = true; });
  $('resDownload').addEventListener('click', function (e) {
    if (!dlApi || !cur) return;
    e.preventDefault(); saveFile(cur.blob, cur.name + '.' + cur.ext);
  });
  $('resShare').addEventListener('click', function () {
    var f = $('resShare')._file; if (!f || !navigator.share) return;
    navigator.share({ files: [f], title: 'DIBS sticker' }).catch(function () {});
  });
  $('resAdd').addEventListener('click', function () {
    var b = $('resAdd'); if (!cur) return;
    b.disabled = true;
    packAdd(cur).then(function () { b.textContent = 'Added to pack'; countPack(); }, function (e) { b.disabled = false; say('Could not save to the pack here: ' + (e && e.message || e), true); });
  });

  /* ---------- exports ---------- */
  function blobOf(cv, type) { return new Promise(function (res) { cv.toBlob(res, type || 'image/png'); }); }
  function thumbOf(cv, px) { var t = document.createElement('canvas'), r = cv.width / cv.height; t.width = r >= 1 ? px : Math.round(px * r); t.height = r >= 1 ? Math.round(px / r) : px; t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height); return t.toDataURL('image/png'); }
  function paintSticker(size) {
    var cv = document.createElement('canvas'); cv.width = cv.height = size;
    renderAt(cv, size, size, 0, { still: true });
    return cv;
  }
  function savePng() {
    if (!look) return say('Still drawing. Try again in a moment.', true);
    say('');
    var size = S.pngSize, cv = paintSticker(size);
    var c618 = size === 618 ? cv : paintSticker(618), c512 = size === 512 ? cv : paintSticker(512);
    Promise.all([blobOf(cv), blobOf(c512), blobOf(c618)]).then(function (b) {
            showResult({ kind: 'png', blob: b[0], type: 'image/png', ext: 'png', name: 'dibs-sticker', w: size, h: size, thumb: thumbOf(cv, 96), png512: b[1], png618: b[2], transparent: S.bg.sticker === 'none' });
    });
  }

  var job = null;
  function showProgress(title, text) { $('prTitle').textContent = title; $('prText').textContent = text || ''; $('prBar').value = 0; $('progressModal').hidden = false; }
  function setProgress(p, text) { $('prBar').value = Math.round(p * 100); if (text) $('prText').textContent = text; }
  $('prCancel').addEventListener('click', function () { if (job) job.cancelled = true; });

  function gifSize() { return S.shape === 'tall' ? { w: 480, h: 854 } : { w: S.gifSize, h: S.gifSize }; }
  function makeGif() {
    if (!look || (S.mode === 'phrase' && (!model || !modelReady || !model.seq.length))) return say(S.mode === 'phrase' ? 'Type a phrase first.' : 'Still drawing. Try again in a moment.', true);
    say('');
    var sz = gifSize(), W = sz.w, H = sz.h, total = Math.round(duration() * SK.FPS), tr = S.bg[S.mode] === 'none';
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    var delays = [], i; for (i = 0; i < total; i++) delays.push(Math.round((i + 1) * 100 / SK.FPS) - Math.round(i * 100 / SK.FPS));
    var wasPlaying = playing; setPlaying(false);
    job = { cancelled: false };
    showProgress('Making your GIF', total + ' pictures, ' + W + ' by ' + H);
    SK.encodeGif({
      width: W, height: H, frames: total, delays: delays, transparent: tr,
      getFrame: function (n) { renderAt(cv, W, H, n / SK.FPS + 0.002, { noShadow: tr }); return ctx.getImageData(0, 0, W, H).data; },
      onProgress: function (p) { setProgress(p); },
      isCancelled: function () { return job.cancelled; }
    }).then(function (blob) {
      $('progressModal').hidden = true; job = null;
      var c2 = document.createElement('canvas'); c2.width = W; c2.height = H; renderAt(c2, W, H, goodTime(), { noShadow: tr });
      showResult({ kind: 'gif', blob: blob, type: 'image/gif', ext: 'gif', name: 'dibs-' + (S.mode === 'phrase' ? 'say-it' : S.move), w: W, h: H, thumb: thumbOf(c2, 96), transparent: tr, frames: total });
      if (wasPlaying) setPlaying(true);
    }, function (err) {
      $('progressModal').hidden = true; job = null; if (wasPlaying) setPlaying(true);
      if (!(err && err.message === 'cancelled')) say('The GIF could not be made: ' + (err && err.message || err), true);
    });
  }

  function pickMime() {
    if (!window.MediaRecorder) return '';
    var list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < list.length; i++) { try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {} }
    return '';
  }
  function makeVideo() {
    var mime = pickMime();
    if (!mime || !HTMLCanvasElement.prototype.captureStream) return say('This browser cannot record video. Try a recent Chrome, Edge, Firefox or Safari.', true);
    if (!look || (S.mode === 'phrase' && (!model || !modelReady || !model.seq.length))) return say(S.mode === 'phrase' ? 'Type a phrase first.' : 'Still drawing. Try again in a moment.', true);
    say('');
    var W = 1080, H = S.shape === 'tall' ? 1920 : 1080, dur = duration(), secs = Math.ceil(6 / dur) * dur;
    var bg = S.bg[S.mode] === 'none' ? 'cream' : S.bg[S.mode];
    var out = document.createElement('canvas'); out.width = W; out.height = H;
    var octx = out.getContext('2d');
    var cache = document.createElement('canvas'); cache.width = W; cache.height = H;
    var wasPlaying = playing; setPlaying(false);
    job = { cancelled: false };
    showProgress('Making your video', W + ' by ' + H + ', about ' + Math.round(secs) + ' seconds. It records as it plays, so keep this page open.');
    var stream = out.captureStream(30), chunks = [], rec;
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8000000 }); } catch (e) { try { rec = new MediaRecorder(stream); } catch (e2) { $('progressModal').hidden = true; return say('This browser could not start the recorder.', true); } }
    rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
    var done = false;
    rec.onstop = function () {
      if (done) return; done = true;
      $('progressModal').hidden = true;
      var cancelled = job && job.cancelled; job = null; if (wasPlaying) setPlaying(true);
      if (cancelled) return;
      var type = (rec.mimeType || mime).split(';')[0], blob = new Blob(chunks, { type: type }), ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
      if (!blob.size) return say('The video came out empty. Try again.', true);
      var c2 = document.createElement('canvas'); c2.width = 540; c2.height = H === 1920 ? 960 : 540; renderAt(c2, c2.width, c2.height, goodTime(), { bg: bg });
      showResult({ kind: 'video', blob: blob, type: type, ext: ext, name: 'dibs-' + (S.mode === 'phrase' ? 'say-it' : S.move), w: W, h: H, thumb: thumbOf(c2, 96), transparent: false });
    };
    var start = performance.now(), last = -1;
    rec.start();
    (function loop() {
      var el = (performance.now() - start) / 1000;
      if (job && job.cancelled || el >= secs) { try { rec.stop(); } catch (e) {} return; }
      var t = el % dur, f = Math.floor(t * SK.FPS + 1e-6);
      if (f !== last) { renderAt(cache, W, H, t, { bg: bg, popT: el < dur ? t : undefined }); last = f; }
      octx.drawImage(cache, 0, 0);
      setProgress(el / secs);
      setTimeout(loop, 16);
    })();
  }

  /* ---------- the pack (IndexedDB), and its zip ---------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var rq = indexedDB.open('dibs-stickers', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('items', { keyPath: 'id', autoIncrement: true }); };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error || new Error('no storage')); };
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('items', mode), st = t.objectStore('items'), r = fn(st); t.oncomplete = function () { res(r && r.result); }; t.onerror = t.onabort = function () { rej(t.error || new Error('storage failed')); }; }); });
  }
  function packAdd(r) {
    return tx('readwrite', function (st) { return st.add({ kind: r.kind, name: r.name, ext: r.ext, type: r.type, w: r.w, h: r.h, thumb: r.thumb, blob: r.blob, png512: r.png512 || null, png618: r.png618 || null, at: Date.now() }); });
  }
  function packAll() { return tx('readonly', function (st) { return st.getAll(); }).then(function (l) { return l || []; }); }
  function countPack() { packAll().then(function (l) { $('packBtn').textContent = 'My pack (' + l.length + ')'; }, function () { $('packBtn').textContent = 'My pack'; }); }
  function openPack() {
    $('pkHelp').textContent = 'Stickers, GIFs and videos you added. Export makes one zip with the sizes each app wants and a how-to file.';
    $('packModal').hidden = false; fillPack();
  }
  function fillPack() {
    packAll().then(function (list) {
      $('pkList').innerHTML = list.length ? '' : '<p class="help">Nothing here yet. Make something and tap Add to pack.</p>';
      $('pkExport').disabled = !list.length;
      list.forEach(function (it) {
        var d = document.createElement('div'); d.className = 'pkitem';
        d.innerHTML = '<img alt="" src="' + it.thumb + '"><div>' + esc(it.kind === 'png' ? 'Sticker' : (it.kind === 'gif' ? 'GIF' : 'Video')) + ' ' + it.id + '</div><button type="button" class="btn small" data-rm="' + it.id + '">Remove</button>';
        $('pkList').appendChild(d);
      });
    }, function () { $('pkList').innerHTML = '<p class="help">Saving a pack is not available in this browser window.</p>'; $('pkExport').disabled = true; });
  }
  $('packBtn').addEventListener('click', openPack);
  $('pkClose').addEventListener('click', function () { $('packModal').hidden = true; });
  $('pkList').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !b.getAttribute('data-rm')) return;
    tx('readwrite', function (st) { return st.delete(parseInt(b.getAttribute('data-rm'), 10)); }).then(function () { fillPack(); countPack(); });
  });
  var HOWTO = [
    'DIBS Stickers pack',
    '',
    'What is in this zip',
    '  stickers/512      PNG stickers, 512 by 512, for WhatsApp and Telegram',
    '  stickers/618      PNG stickers, 618 by 618, the large iMessage sticker size',
    '  gifs              animated GIFs (see-through ones work as GIPHY stickers)',
    '  videos            MP4 or WebM clips for TikTok and Reels',
    '  tray.png          a 96 by 96 icon, for a sticker pack tray',
    '',
    'iPhone, stickers in your emoji keyboard (iOS 17 and later, works offline)',
    '  1. Save a PNG from stickers/618 to Photos.',
    '  2. Open it in Photos, then touch and hold the character until it lifts.',
    '  3. Tap Add Sticker.',
    '  4. Open the emoji keyboard in Messages or most other apps and tap the Stickers tab.',
    '',
    'Animated stickers in Instagram, TikTok, Snapchat, WhatsApp and X (GIPHY)',
    '  1. Make a free GIPHY account and open a brand or artist channel.',
    '  2. Upload the see-through GIFs from the gifs folder as stickers.',
    '  3. Once GIPHY approves them they show up in GIF and sticker search inside those apps.',
    '  This needs the internet once, and GIPHY has to approve the channel.',
    '',
    'WhatsApp',
    '  Use a sticker pack app (search your app store for sticker maker), make a new pack, and add the PNGs from stickers/512.',
    '  The tray.png is the pack icon.',
    '',
    'TikTok and Reels',
    '  Post the file from the videos folder as it is. It is made 1080 pixels wide.',
    '',
    'An iMessage sticker pack of your own or a custom keyboard needs a native iOS app built in Xcode with an Apple Developer account. The 618 px PNGs are already the right size for that.',
    ''
  ].join('\n');
  $('pkExport').addEventListener('click', function () {
    packAll().then(function (list) {
      var files = [], n = {};
      list.forEach(function (it) {
        var base = (it.kind === 'png' ? 'sticker-' : (it.kind === 'gif' ? 'gif-' : 'video-')) + it.id;
        if (it.kind === 'png') { files.push({ name: 'stickers/512/' + base + '.png', data: it.png512 || it.blob }); files.push({ name: 'stickers/618/' + base + '.png', data: it.png618 || it.blob }); }
        else if (it.kind === 'gif') files.push({ name: 'gifs/' + base + '.gif', data: it.blob });
        else files.push({ name: 'videos/' + base + '.' + it.ext, data: it.blob });
      });
      var first = list[0];
      var trayP = new Promise(function (res) {
        var src = first.png512 || (first.kind === 'png' ? first.blob : null);
        var url = src ? URL.createObjectURL(src) : first.thumb, im = new Image();
        im.onload = function () { var c = document.createElement('canvas'); c.width = c.height = 96; c.getContext('2d').drawImage(im, 0, 0, 96, 96); if (src) URL.revokeObjectURL(url); c.toBlob(res); };
        im.onerror = function () { res(null); };
        im.src = url;
      });
      return trayP.then(function (tray) {
        if (tray) files.push({ name: 'tray.png', data: tray });
        files.push({ name: 'HOW-TO.txt', data: HOWTO });
        return SK.makeZip(files);
      });
    }).then(function (zip) {
      SK.lastZip = zip;
      saveFile(zip, 'dibs-sticker-pack.zip');
    }, function (e) { say('Could not make the zip: ' + (e && e.message || e), true); });
  });

  /* close dialogs with Escape */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    ['resultModal', 'packModal'].forEach(function (id) { $(id).hidden = true; });
  });

  /* ---------- go ---------- */
  window.SKUI = { state: S, set: function (k, v) { setKey(k, v); renderAll(); }, ready: false, renderAt: renderAt, duration: duration, look: function () { return look; }, model: function () { return model; }, modelReady: function () { return modelReady; }, refreshLook: refreshLook, refreshModel: refreshModel };
  renderAll();
  refreshModel();
  (DP.fontReady ? DP.fontReady() : Promise.resolve()).then(refreshLook).then(function () {
    window.SKUI.ready = true; restartClock(); requestAnimationFrame(tick); countPack();
  });
  $('playBtn').textContent = playing ? 'Pause' : 'Play';
  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) window.addEventListener('load', function () {
    var hadSw = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadSw && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
})();
