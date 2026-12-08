/* DIBS Stickers, Segments: a short video of 3 to 6 segments between an intro card and a goodbye. It reuses the Check-in look: the paper copy of the VOICE app
   screens, the long paper pointer, the title card that rolls up and down. Segment types: question and choices, word of the day, feelings check, this or that,
   count it, calendar (the check-in day and month), steps (how-to). Everything is a pure function of the frame number (12 poses a second, shown at 30 in a video).
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, X = SK.A, ART = SK.CIART, K = SK.ciKit, INK = SK.INK, FONT = SK.FONT, PI = Math.PI, FPS = 12, A = window.DIBS_ASSETS;
  var ease = X.smooth, clamp = X.clamp, lerp = X.lerp, BLUE = '#bcd9f5', T0 = 24, BEAT = 11, START = 20, ROLL = 4;

  /* ---------- the types ---------- */
  SK.SEG_TYPES = [['question', 'Question and choices'], ['word', 'Word of the day'], ['feelings', 'Feelings check'], ['thisorthat', 'This or that'], ['count', 'Count it'], ['calendar', 'Calendar'], ['steps', 'Steps']];
  SK.SEG_FEELINGS = ['happy', 'sad', 'mad', 'calm', 'excited', 'scared', 'silly', 'hungry'];
  function typeName(t) { for (var i = 0; i < SK.SEG_TYPES.length; i++) if (SK.SEG_TYPES[i][0] === t) return SK.SEG_TYPES[i][1]; return t; }
  SK.segTypeName = typeName;
  function uid() { return Math.random().toString(36).slice(2, 8); }
  SK.segUid = uid;

  /* a word: { label, sym (an app picture name or ''), img (a picture from the device or ''), type } */
  var cat = null;
  SK.segWord = function (label, sym, img) {
    label = String(label == null ? '' : label).slice(0, 24);
    var w = { label: label, sym: sym || '', img: img || '', type: 'category' };
    if (!w.sym && !w.img && label) { var m = SK.segMatch(label); if (m) { w.sym = m.sym || ''; w.type = m.type; } }
    else if (w.sym && A.symbols[w.sym]) { var m2 = SK.segMatch(w.label); if (m2 && m2.sym === w.sym) w.type = m2.type; }
    return w;
  };
  SK.segMatch = function (label) {
    if (!cat) cat = SK.wordCatalog();
    var q = String(label).toLowerCase().trim(), i;
    for (i = 0; i < cat.length; i++) if (cat[i].label.toLowerCase() === q && cat[i].sym) return cat[i];
    return null;
  };
  SK.segCatalogLabels = function () { if (!cat) cat = SK.wordCatalog(); return cat.filter(function (w) { return w.sym; }).map(function (w) { return w.label; }); };
  function W(label, sym) { return SK.segWord(label, sym || ''); }

  SK.segNew = function (type) {
    var s = { id: uid(), type: type };
    if (type === 'question') { s.q = 'What do you want to drink?'; s.choices = [W('juice'), W('water'), W('food')]; s.answer = 0; }
    else if (type === 'word') { s.word = W('happy'); }
    else if (type === 'feelings') { s.feel = ['happy', 'sad', 'mad', 'calm']; s.pick = 'happy'; }
    else if (type === 'thisorthat') { s.q = 'Which one do you like?'; s.a = W('eat'); s.b = W('drink'); s.pick = 0; }
    else if (type === 'count') { s.item = W('juice'); s.n = 5; }
    else if (type === 'calendar') { var d = new Date(); s.part = 'day'; s.dow = d.getDay(); s.month = d.getMonth(); s.year = String(d.getFullYear()); }
    else if (type === 'steps') { s.title = 'How to wash hands'; s.steps = [W('water'), SK.segWord('soap'), W('finished')]; }
    return s;
  };
  /* three starters */
  SK.SEG_STARTERS = [
    { id: 'feelings', name: 'Feelings', build: function () {
      var a = SK.segNew('feelings'), b = SK.segNew('question'), c = SK.segNew('feelings'), d = SK.segNew('thisorthat');
      b.q = 'What can help when you feel mad?'; b.choices = [W('help'), W('stop'), W('calm'), W('more')]; b.choices[2] = W('calm'); b.answer = 2;
      c.feel = ['excited', 'scared', 'silly', 'hungry']; c.pick = 'silly';
      d.q = 'Which feels better?'; d.a = W('good'); d.b = W('different'); d.pick = 0;
      return { name: 'Feelings check', intro: { title: 'Feelings check', sub: 'Let us see how we feel today.' }, goodbye: { title: 'Thank you for sharing!', sub: 'Every feeling is okay.' }, items: [a, b, c, d] };
    } },
    { id: 'word', name: 'Word of the day', build: function () {
      var a = SK.segNew('word'), b = SK.segNew('word'), c = SK.segNew('count'), d = SK.segNew('thisorthat');
      a.word = W('want'); b.word = W('more'); c.item = W('juice'); c.n = 4; d.q = 'Which word do you say?'; d.a = W('help'); d.b = W('stop'); d.pick = 0;
      return { name: 'Word of the day', intro: { title: 'Word of the day', sub: 'Say it with me.' }, goodbye: { title: 'Great talking!', sub: 'Use your words today.' }, items: [a, b, c, d] };
    } },
    { id: 'steps', name: 'How-to steps', build: function () {
      var a = SK.segNew('steps'), b = SK.segNew('steps'), c = SK.segNew('question');
      b.title = 'How to eat lunch'; b.steps = [SK.segWord('wait'), SK.segWord('eat'), SK.segWord('drink'), SK.segWord('finished')];
      c.q = 'What do you do first?'; c.choices = [W('water'), W('eat')]; c.answer = 0;
      return { name: 'How-to steps', intro: { title: 'How to', sub: 'One step at a time.' }, goodbye: { title: 'You can do it!', sub: 'Try it with a helper.' }, items: [a, b, c, SK.segNew('count')] };
    } }
  ];

  /* ---------- pictures: the app symbols and the pictures from the device, as tile icons ---------- */
  var IMG = {};
  function svgUri(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/^<svg\b(?![^>]*xmlns)/, '<svg xmlns="http://www.w3.org/2000/svg"')); }
  function keyOf(w) { return w.img ? 'i:' + w.img.length + ':' + w.img.slice(-24) : (w.sym && A.symbols[w.sym] ? 's:' + w.sym : ''); }
  var pending = [];
  /* the icon name for a word (or '' when it has no picture); the picture loads in the background and SK.segReady() waits for it */
  function iconOf(w) {
    var k = keyOf(w); if (!k) return '';
    var name = 'w:' + k;
    if (!ART.ICONS[name]) {
      ART.ICONS[name] = function (c) { var im = IMG[k]; if (im && im.complete && im.naturalWidth) { var s = Math.min(88 / im.naturalWidth, 88 / im.naturalHeight); c.drawImage(im, 50 - im.naturalWidth * s / 2, 50 - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s); } };
    }
    if (!IMG[k]) {
      var im = new Image(), p = new Promise(function (res) { im.onload = function () { res(); }; im.onerror = function () { res(); }; });
      im.src = w.img ? w.img : svgUri(A.symbols[w.sym]); IMG[k] = im; pending.push(p);
    }
    return name;
  }
  SK.segIcon = iconOf;
  SK.segImage = function (w) { var k = keyOf(w); iconOf(w); return k ? IMG[k] : null; };
  function wordsOf(s) {
    var o = [];
    if (s.type === 'question') o = s.choices.slice(); else if (s.type === 'word') o = [s.word]; else if (s.type === 'thisorthat') o = [s.a, s.b]; else if (s.type === 'count') o = [s.item]; else if (s.type === 'steps') o = s.steps.slice();
    else if (s.type === 'feelings') o = (s.feel || []).map(function (f) { return SK.segWord(f, f); });
    return o;
  }
  SK.segReady = function (proj) { (proj.items || []).forEach(function (s) { wordsOf(s).forEach(iconOf); }); var p = pending; pending = []; return Promise.all(p); };

  /* ---------- the model of one segment: its tiles, its taps, its title ---------- */
  var COLORS = SK.TYPE_COLORS;
  function tileOf(w) { return { label: w.label || ' ', color: COLORS[w.type] || BLUE, icon: iconOf(w), big: false, w: w }; }
  function feelTile(f) { return { label: f, color: COLORS.describing || BLUE, icon: iconOf(SK.segWord(f, f)), w: SK.segWord(f, f), feel: f }; }
  SK.segModel = function (s, nm) {
    var m = { seg: s, type: s.type, tiles: [], taps: [], category: typeName(s.type), chips: false, question: '', name: nm || 'Dibs', title: '' }, i;
    if (s.type === 'question') {
      m.tiles = s.choices.map(tileOf); m.taps.push({ tile: Math.min(s.answer, m.tiles.length - 1), text: s.choices[Math.min(s.answer, m.tiles.length - 1)].label }); m.question = s.q || 'Pick one'; m.category = 'Question';
    } else if (s.type === 'word') {
      m.tiles = [tileOf(s.word)]; m.taps.push({ tile: 0, text: s.word.label }); m.question = 'Word of the day'; m.category = 'Word of the day';
    } else if (s.type === 'feelings') {
      m.tiles = s.feel.map(feelTile); var pi = Math.max(0, s.feel.indexOf(s.pick)); m.taps.push({ tile: pi, text: s.feel[pi] }); m.question = 'How do you feel?'; m.category = 'Feelings'; m.feelId = s.feel[pi];
    } else if (s.type === 'thisorthat') {
      m.tiles = [tileOf(s.a), tileOf(s.b)]; var pk = s.pick ? 1 : 0; m.taps.push({ tile: pk, text: (pk ? s.b : s.a).label }); m.question = s.q || 'This or that?'; m.category = 'This or that';
    } else if (s.type === 'count') {
      for (i = 1; i <= 10; i++) m.tiles.push({ label: String(i), color: BLUE, icon: '', big: true });
      m.taps.push({ tile: clamp(s.n, 1, 10) - 1, text: String(clamp(s.n, 1, 10)) }); m.question = 'Let us count ' + (s.item.label ? s.item.label : ''); m.category = 'Count it';
    } else if (s.type === 'steps') {
      m.tiles = s.steps.map(tileOf); s.steps.forEach(function (st, k) { m.taps.push({ tile: k, text: st.label }); }); m.question = s.title || 'How to'; m.category = 'Steps';
    } else if (s.type === 'calendar') {
      m.ci = { part: s.part, dow: s.dow, month: s.month, year: s.year, weather: 'sunny', temp: '70', unit: 'F', name: '' };
      m.cm = SK.ciModel(s.part, m.ci); m.question = s.part === 'month' ? 'What month is it?' : 'What day is it?'; m.category = 'Calendar';
    }
    return m;
  };
  var CI_FROM = 9, CI_CUT = 5;
  function reactLen(m) {
    var s = m.seg;
    if (m.type === 'question') return 34; if (m.type === 'word') return 44; if (m.type === 'feelings') return 40; if (m.type === 'thisorthat') return 34;
    if (m.type === 'count') return 16 + 7 * clamp(s.n, 1, 10); if (m.type === 'steps') return 24;
    return 0;
  }
  /* the frames of a segment on its own, from its title card to its card rolling down again */
  SK.segFrames = function (m) {
    if (m.type === 'calendar') return START + (SK.ciFrames(m.cm) - CI_FROM - CI_CUT) + 14 + ROLL;
    return START + (T0 - START) + BEAT * m.taps.length + reactLen(m) + 16 + ROLL;
  };
  function coverAt(f, N) { if (f < START - 6) return 1; if (f < START - 2) return 1 - (f - (START - 7)) / 4; if (f >= N - ROLL) return (f - (N - ROLL - 1)) / ROLL; return 0; }

  /* ---------- the plan of the whole video ---------- */
  var INTRO = 48, BYE = 52;
  SK.segPlan = function (proj, nm) {
    var sc = [], at = 0;
    sc.push({ kind: 'intro', frames: INTRO, at: 0 }); at += INTRO;
    proj.items.forEach(function (s, i) { var m = SK.segModel(s, nm), n = SK.segFrames(m); sc.push({ kind: 'seg', m: m, i: i, frames: n, at: at }); at += n; });
    sc.push({ kind: 'bye', frames: BYE, at: at }); at += BYE;
    return { scenes: sc, total: at, seconds: at / FPS };
  };
  /* what the card that opens a scene looks like */
  function cardOf(plan, k) { var s = plan.scenes[Math.min(k, plan.scenes.length - 1)]; return s; }

  /* ---------- the state of one segment at frame f ---------- */
  function baseScene(D, f, o) {
    var ey = X.eyeNew();
    if (D.shape) ey.shape = D.shape;
    if (D.happy) { ey.shape = 'happy'; ey.blink = false; }
    if (D.wide) { ey.open = 1.25; ey.pupilScale = 0.6; }
    ['squint', 'sad'].forEach(function (k) { if (D[k]) { var pz = X.eyePreset(k), q; for (q in pz) ey[q] = pz[q]; } });
    if (D.preset) { var pp = X.eyePreset(D.preset), q2; for (q2 in pp) ey[q2] = pp[q2]; }
    if (D.pdx !== null) { ey.pupilDX = D.pdx; ey.pupilDY = D.dyp; } else if (D.dyp) { ey.pupilDY = D.dyp; ey.pupilDX = 0; }
    var b = X.breathOf((f % 24) / 24, 1); D.dy += 0.9 * b;
    var sc = X.base(); sc.pose = D.pose; sc.sx = D.sx; sc.sy = D.sy * (1 + 0.011 * b); sc.dy = D.dy; sc.jit = D.jit;
    sc.eyes = X.finishEyes(ey, sc, (f % 32 >= 10 && f % 32 <= 12) ? [0.45, 0, 0.45][f % 32 - 10] : 1);
    if (D.aim) sc.aim = { x: D.aim.x, y: D.aim.y, k: D.aim.k, side: D.aim.side, long: true };
    if (D.emote) sc.emote = { id: D.emote, k: 1, s: 1 + 0.05 * Math.sin(f * 0.7), y: 1.5 * Math.sin(f * 0.6 + 1.3) };
    return sc;
  }
  var FEEL = {   // what the character does for each feeling
    happy: { shape: 'happy', emote: 'heart', hop: 0.4 }, sad: { sad: 1, emote: 'tears', bend: 8 }, mad: { squint: 1, emote: 'steam', jit: 0.4 }, calm: { shape: 'happy', bend: 3, wings: 14 },
    excited: { shape: 'happy', hop: 0.7, wings: 110, emote: 'laugh', confetti: 1 }, scared: { wide: 1, emote: 'exclaim', jit: 0.5, bend: 6 }, silly: { preset: 'spiral', emote: 'laugh', hop: 0.3, wiggle: 1 }, hungry: { wide: 1, emote: 'question', bend: 5, wings: 30 }
  };
  /* own = this scene's frame, nxt = the scene whose card rolls down at the end */
  SK.segState = function (m, L, f, o) {
    o = o || {};
    var N = SK.segFrames(m), look = o.look, def = look && look.def, D = K.newD(), press = {}, ring = null, fly = null, n = m.taps.length, ci = null;
    var P = { L: L, model: m, f: f, N: N, press: press, ring: null, fly: null, msg: '', D: D, part: m.type, charX: L.homeX, cover: coverAt(f, N), nextCard: o.next || null };
    if (m.type === 'calendar') {
      var cf = CI_FROM + (f - START), cl = Math.max(CI_FROM, Math.min(cf, SK.ciFrames(m.cm) - 1));
      var P2 = SK.ciState(m.cm, L, (cl + 0.02) / FPS, { look: look }); P2.cover = 0; P2.seg = P; P2.segCover = P.cover; P2.nextCard = P.nextCard; P2.segF = f; P2.segN = N;
      P2.cardF = f; return P2;
    }
    var rs = T0 + BEAT * n, r = f - rs, cur = f - T0 < 0 ? -1 : Math.floor((f - T0) / BEAT);
    var kind = m.type, happy = false;
    if (cur >= 0 && cur < n) {
      var fr = (f - T0) - cur * BEAT, wf = X.B_WING[fr], tl = L.cell(m.taps[cur].tile);
      D.pose.hop = X.B_JUMP[fr] * 0.3; D.sy = X.B_SY[fr]; D.sx = X.B_SX[fr]; D.pose.bend = X.B_BEND[fr];
      K.sideWing(D, L, def, 75 * wf); D.pose.lean = 3 * wf * L.side; D.pose.head = -5 * wf; D.pose.look = L.side;
      D.aim = { x: tl.x + tl.w / 2, y: tl.y + tl.h * 0.78, k: X.B_K[fr], side: L.side }; D.pdx = L.side * 0.9; D.dyp = -0.7;
      var pr = fr === 6 || fr === 7 ? 1 : (fr === 8 ? 0.5 : 0); if (pr) press[m.taps[cur].tile] = pr;
      if (fr >= 6 && fr <= 8) ring = { tile: m.taps[cur].tile, k: (fr - 6) / 3 };
    }
    P.ring = ring;
    var done = cur < 0 ? 0 : Math.min(cur + (cur < n && (f - T0) - cur * BEAT >= 7 ? 1 : 0), n);
    if (cur >= 0 && cur < n && (f - T0) - cur * BEAT >= 7) { var ff = Math.min(1, ((f - T0) - cur * BEAT - 6) / 4); if (ff < 1) fly = { tile: m.taps[cur].tile, k: ff }; }
    P.fly = fly; P.msg = done ? m.taps[done - 1].text : ''; P.done = done; P.r = r; P.cur = cur;
    var A2 = P.A = { r: r, done: done };
    if (kind === 'steps') { P.category = 'Step ' + Math.max(1, Math.min(n, done || 1)) + ' of ' + n; }
    if (r >= 0) {
      if (kind === 'feelings') {
        var fe = FEEL[m.feelId] || FEEL.happy, rr = r;
        if (fe.shape) D.shape = fe.shape; if (fe.sad) D.sad = true; if (fe.squint) D.squint = true; if (fe.wide) D.wide = true; if (fe.preset) D.preset = fe.preset;
        if (rr >= 3) D.emote = fe.emote || '';
        if (fe.hop) { var a = K.hop(D, ((rr - 2) / 9) % 1, fe.hop); K.bothWings(D, def, (fe.wings || 40) * (0.4 + a.h)); } else if (fe.wings) K.bothWings(D, def, fe.wings);
        if (fe.jit) D.jit = r % 2 ? fe.jit : -fe.jit; if (fe.bend) D.pose.bend += fe.bend;
        if (fe.wiggle) { D.pose.lean = 6 * Math.sin(rr * 0.9); D.pose.head = 8 * Math.sin(rr * 0.9 + 1); }
        if (fe.confetti) D.confetti = clamp((rr - 4) / 22, 0, 0.99);
        D.pdx = 0; D.dyp = -0.3;
      } else if (kind === 'count') {
        var cn = clamp(m.seg.n, 1, 10), idx = Math.floor((r - 4) / 7);
        if (r >= 4 && idx < cn) { var a3 = K.hop(D, ((r - 4) / 7) % 1, 0.3); K.bothWings(D, def, 40 * a3.h + 10); if (a3.h > 0.5) happy = true; }
        else if (r >= 4 + cn * 7) { var a4 = K.hop(D, ((r - 4 - cn * 7) / 9) % 1, 0.5); K.bothWings(D, def, 100 * a4.h + 10); happy = true; D.confetti = clamp((r - 4 - cn * 7) / 12, 0, 0.99); }
      } else if (kind === 'word') {
        var sp = r - 6; if (sp >= 0) { var a5 = K.hop(D, ((sp) / 14) % 1, 0.35); K.bothWings(D, def, 50 * a5.h + 10); happy = a5.h > 0.4; D.pose.head = -4 * a5.h; }
        D.dyp = -0.3; D.pdx = 0;
      } else if (kind === 'steps') {
        var a6 = K.hop(D, (r / 10) % 1, 0.4); K.bothWings(D, def, 90 * a6.h + 14); happy = a6.h > 0.4; D.confetti = clamp(r / 22, 0, 0.99);
      } else {   // question, this or that
        var a7 = K.hop(D, (r / 10) % 1, 0.35); K.bothWings(D, def, 60 * a7.h + 12); happy = a7.h > 0.45; if (r > 6) D.confetti = clamp((r - 6) / 20, 0, 0.99);
      }
    }
    if (happy) D.happy = true;
    P.scene = baseScene(D, f, o);
    return P;
  };

  /* ---------- drawing the props ---------- */
  function rr(c, x, y, w, h, r) { SK.roundRect(c, x, y, w, h, r); }
  function paper(c, x, y, w, h, fill, lw, rad) {
    c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, x + lw * 2, y + lw * 2, w, h, rad); c.fill();
    c.fillStyle = fill; rr(c, x, y, w, h, rad); c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.2; c.lineJoin = 'round'; c.stroke();
  }
  function wrapText(c, text, maxW) {
    var words = String(text).split(' '), lines = [], cur = '', i, t;
    for (i = 0; i < words.length; i++) { t = cur ? cur + ' ' + words[i] : words[i]; if (cur && c.measureText(t).width > maxW) { lines.push(cur); cur = words[i]; } else cur = t; }
    lines.push(cur); return lines;
  }
  function bigText(c, text, cx, cy, maxW, maxH, px, col) {
    var lines, fs = px;
    do { c.font = '700 ' + fs + 'px ' + FONT; lines = wrapText(c, text, maxW); fs -= 2; } while ((lines.length * fs * 1.22 > maxH || lines.some(function (l) { return c.measureText(l).width > maxW; })) && fs > 8);
    c.fillStyle = col || INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    var lh = (fs + 2) * 1.22, y0 = cy - (lines.length - 1) * lh / 2;
    lines.forEach(function (l, k) { c.fillText(l, cx, y0 + k * lh); });
  }
  function drawWordPic(c, w, x, y, size) {
    var im = SK.segImage(w); if (!im || !im.complete || !im.naturalWidth) return;
    var s = Math.min(size / im.naturalWidth, size / im.naturalHeight);
    c.drawImage(im, x - im.naturalWidth * s / 2, y - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s);
  }
  function star(c, x, y, r, lw) {
    c.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * PI * 2 - PI / 2, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } c.closePath(); ART.shape(c, '#ffd84a', lw);
  }
  function check(c, x, y, s) { ART.icon(c, 'check', x - s / 2, y - s / 2, s); }

  function drawProp(c, L, P) {
    var m = P.model, s = m.seg, Pr = L.P, lw = L.lw.mid, f = P.f, r = P.r, A2 = P.A, i, cx = Pr.x + Pr.w / 2, cy = Pr.y + Pr.h / 2, T = m.type;
    if (T === 'question' || T === 'thisorthat' || T === 'feelings') {
      var qh = Pr.h * 0.34, qw = Pr.w * 0.94;
      if (T !== 'feelings' || true) { paper(c, Pr.x + (Pr.w - qw) / 2, Pr.y + Pr.h * 0.03, qw, qh, '#fffdf8', lw, qh * 0.1); bigText(c, m.question, cx, Pr.y + Pr.h * 0.03 + qh / 2, qw * 0.9, qh * 0.8, qh * 0.4); }
      var by = Pr.y + Pr.h * 0.42, bh = Pr.h * 0.56, done = P.done || 0;
      if (T === 'question') {
        var ch = s.choices, nn = ch.length, cw = Math.min(Pr.w / nn * 0.92, bh * 0.95), gap = (Pr.w - cw * nn) / (nn + 1);
        for (i = 0; i < nn; i++) {
          var x = Pr.x + gap + i * (cw + gap), pick = done && i === m.taps[0].tile, pop = pick ? X.outBack(clamp((r) / 6, 0, 1)) : 1, dim = done && !pick;
          c.save(); c.translate(x + cw / 2, by + bh * 0.5); var sc = pick ? 1 + 0.12 * Math.sin(clamp(r / 8, 0, 1) * PI) + 0.05 * (r > 8 ? 1 : 0) : 1; c.scale(sc, sc); c.globalAlpha = dim ? 0.45 : 1;
          paper(c, -cw / 2, -bh * 0.4, cw, bh * 0.8, tileOf(ch[i]).color, lw, cw * 0.1);
          drawWordPic(c, ch[i], 0, -bh * 0.1, Math.min(cw * 0.7, bh * 0.45)); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, ch[i].label, 0, bh * 0.27, cw * 0.9, Math.min(cw * 0.2, bh * 0.13));
          if (pick && r >= 2) check(c, cw * 0.36, -bh * 0.36, cw * 0.3 * X.outBack(clamp((r - 2) / 5, 0, 1)));
          c.restore();
        }
      } else if (T === 'thisorthat') {
        var cw2 = Math.min(Pr.w * 0.42, bh * 0.95), ws = [s.a, s.b];
        for (i = 0; i < 2; i++) {
          var x2 = cx + (i ? 1 : -1) * (Pr.w * 0.25), pk = done && i === m.taps[0].tile, dm = done && !pk;
          c.save(); c.translate(x2, by + bh * 0.5); var s2 = pk ? 1 + 0.12 * Math.sin(clamp(r / 8, 0, 1) * PI) : 1; c.scale(s2, s2); c.globalAlpha = dm ? 0.4 : 1;
          paper(c, -cw2 / 2, -bh * 0.4, cw2, bh * 0.8, tileOf(ws[i]).color, lw, cw2 * 0.1);
          drawWordPic(c, ws[i], 0, -bh * 0.1, Math.min(cw2 * 0.7, bh * 0.45)); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, ws[i].label, 0, bh * 0.27, cw2 * 0.9, Math.min(cw2 * 0.2, bh * 0.13));
          if (pk && r >= 2) check(c, cw2 * 0.36, -bh * 0.36, cw2 * 0.3 * X.outBack(clamp((r - 2) / 5, 0, 1)));
          c.restore();
        }
        c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + bh * 0.16 + 'px ' + FONT; c.fillText('or', cx, by + bh * 0.5);
      } else {   // feelings: the picked feeling grows into a big card
        var fe = m.tiles[m.taps[0].tile], bw = Math.min(Pr.w * 0.5, bh * 0.95), g = done ? X.outBack(clamp(r / 7, 0, 1)) : 0;
        if (done) { c.save(); c.translate(cx, by + bh * 0.5); c.scale(g, g); paper(c, -bw / 2, -bh * 0.45, bw, bh * 0.9, fe.color, lw, bw * 0.1); drawWordPic(c, fe.w, 0, -bh * 0.08, Math.min(bw * 0.75, bh * 0.55)); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, 'I feel ' + fe.label, 0, bh * 0.34, bw * 0.92, bh * 0.15); c.restore(); }
        else { c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + bh * 0.12 + 'px ' + FONT; c.fillText('Tap a feeling', cx, by + bh * 0.5); }
      }
    } else if (T === 'word') {
      var w = s.word, pw = Math.min(Pr.w * 0.8, Pr.h * 0.7), ph = Pr.h * 0.92, pop2 = P.done ? 1 + 0.08 * Math.sin(clamp(r / 6, 0, 1) * PI) : 1;
      c.save(); c.translate(cx, cy); c.scale(pop2, pop2);
      paper(c, -pw / 2, -ph / 2, pw, ph, tileOf(w).color, lw, pw * 0.06);
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, 'WORD OF THE DAY', 0, -ph * 0.4, pw * 0.8, ph * 0.07);
      drawWordPic(c, w, 0, -ph * 0.1, Math.min(pw * 0.62, ph * 0.46)); ART.fitText(c, w.label, 0, ph * 0.27, pw * 0.86, ph * 0.2);
      c.restore();
      // say it: a paper bubble that pulses with each hop
      if (r >= 6) {
        var pulse = 1 + 0.1 * Math.max(0, Math.sin(((r - 6) / 14) * PI * 2)), bw2 = Pr.w * 0.34, bh2 = Pr.h * 0.2, bx = Pr.x + Pr.w - bw2 * 0.55, byy = Pr.y + Pr.h * 0.56, k2 = X.outBack(clamp((r - 6) / 5, 0, 1));
        c.save(); c.translate(bx, byy); c.scale(pulse * k2, pulse * k2);
        c.beginPath(); rr(c, -bw2 / 2, -bh2 / 2, bw2, bh2, bh2 * 0.4); c.moveTo(-bw2 * 0.2, bh2 / 2 - 2); c.lineTo(-bw2 * 0.42, bh2 * 0.95); c.lineTo(-bw2 * 0.02, bh2 / 2 - 2); ART.shape(c, '#ffffff', lw);
        c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, 'Say it!', 0, 0, bw2 * 0.8, bh2 * 0.5); c.restore();
      }
    } else if (T === 'count') {
      var cn = clamp(s.n, 1, 10), cols = cn <= 5 ? cn : 5, rows = cn <= 5 ? 1 : 2, cwid = Pr.w * 0.92 / cols, chei = Pr.h * 0.62 / rows, sz = Math.min(cwid, chei * 0.7);
      paper(c, Pr.x + Pr.w * 0.02, Pr.y + Pr.h * 0.02, Pr.w * 0.96, Pr.h * 0.96, '#fffdf8', lw, Pr.h * 0.05);
      for (i = 0; i < cn; i++) {
        var ap = clamp((r - 4 - i * 7) / 5, 0, 1); if (ap <= 0) continue;
        var ox = Pr.x + Pr.w * 0.04 + (i % cols + 0.5) * cwid + (cols < 5 && rows === 1 ? (Pr.w * 0.92 - cwid * cols) / 2 : 0), oy = Pr.y + Pr.h * 0.07 + (Math.floor(i / cols) + 0.5) * chei, k3 = X.outBack(ap);
        c.save(); c.translate(ox, oy + chei * 0.1); c.scale(k3, k3);
        if (SK.segImage(s.item) && keyOf(s.item)) drawWordPic(c, s.item, 0, 0, sz); else star(c, 0, 0, sz * 0.5, lw);
        c.restore();
        c.save(); c.translate(ox + sz * 0.38, oy - chei * 0.28); c.scale(k3, k3); c.beginPath(); c.arc(0, 0, sz * 0.2, 0, 6.2832); ART.shape(c, '#e4002b', lw * 0.9); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, String(i + 1), 0, sz * 0.01, sz * 0.3, sz * 0.26); c.restore();
      }
      var fin = clamp((r - 4 - cn * 7) / 6, 0, 1);
      if (fin > 0) { c.save(); c.translate(cx, Pr.y + Pr.h * 0.8); var k4 = X.outBack(fin); c.scale(k4, k4); paper(c, -Pr.w * 0.25, -Pr.h * 0.11, Pr.w * 0.5, Pr.h * 0.22, '#fff3a8', lw, Pr.h * 0.05); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, cn + (s.item.label ? ' ' + s.item.label : ''), 0, 0, Pr.w * 0.46, Pr.h * 0.14); c.restore(); }
    } else if (T === 'steps') {
      var sn = s.steps.length, rh = Math.min(Pr.h * 0.94 / sn, Pr.h * 0.3), y0 = Pr.y + (Pr.h - rh * sn) / 2;
      for (i = 0; i < sn; i++) {
        var shown = (P.done || 0) > i || ((P.cur === i) && (f - T0) - i * BEAT >= 7), ap2 = shown ? X.outBack(clamp(((f - T0) - i * BEAT - 6) / 5, 0, 1)) : 0, yy = y0 + i * rh, active = (P.done || 0) === i + 1 && r < 0;
        c.save(); c.translate(cx, yy + rh / 2); var k5 = shown ? ap2 : 1; c.scale(shown ? k5 : 1, shown ? k5 : 1); c.globalAlpha = shown ? 1 : 0.35;
        var rw2 = Pr.w * 0.94; paper(c, -rw2 / 2, -rh * 0.44, rw2, rh * 0.88, shown ? tileOf(s.steps[i]).color : '#efe6d3', lw, rh * 0.15);
        c.beginPath(); c.arc(-rw2 / 2 + rh * 0.5, 0, rh * 0.3, 0, 6.2832); ART.shape(c, shown ? '#e4002b' : '#c9c3b2', lw); c.fillStyle = shown ? '#fff' : INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, String(i + 1), -rw2 / 2 + rh * 0.5, rh * 0.02, rh * 0.4, rh * 0.34);
        if (shown) drawWordPic(c, s.steps[i], -rw2 / 2 + rh * 1.4, 0, rh * 0.7);
        c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '700 ' + rh * 0.34 + 'px ' + FONT; var tx = -rw2 / 2 + rh * 2.0; c.fillText(shown || true ? s.steps[i].label : '', tx, rh * 0.02);
        if (shown && P.done > i + 1 || (shown && r >= 0)) check(c, rw2 / 2 - rh * 0.5, 0, rh * 0.5);
        c.restore(); void active;
      }
    }
  }

  /* ---------- the title cards ---------- */
  function drawCardBody(c, L, spec, f, looks, st, Wd, Ht) {
    var lw = L.lw, s = L.s;
    c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, Wd, Ht);
    c.fillStyle = '#c99a63'; c.fillRect(0, Ht - 9 * s, Wd, 9 * s); c.fillStyle = INK; c.fillRect(0, Ht - 3 * s, Wd, 3 * s);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    var look = looks.plain, def = look && look.def;
    if (spec.kind === 'seg') {
      var m = spec.m, tl = { label: m.category, color: BLUE, icon: { question: 'check', word: 'sun', feelings: 'sun', thisorthat: 'check', count: 'cal', calendar: 'cal', steps: 'check' }[m.type] }, ts = Math.min(Wd * 0.34, Ht * 0.18);
      if (m.type === 'word') { tl.icon = iconOf(m.seg.word) || 'sun'; tl.label = m.seg.word.label; tl.color = tileOf(m.seg.word).color; } else if (m.type === 'feelings') { tl.icon = iconOf(SK.segWord('happy', 'happy')); tl.label = 'feelings'; }
      else if (m.type === 'count') { tl.icon = iconOf(m.seg.item) || ''; tl.label = m.seg.item.label || 'count'; if (!tl.icon) { tl.icon = ''; tl.big = true; tl.label = '123'; } }
      else if (m.type === 'steps') { tl.icon = iconOf(m.seg.steps[0]) || 'check'; }
      K.drawVTile(c, tl, Wd / 2 - ts / 2, Ht * 0.26 - ts * 0.3, ts, ts, 0, { mid: lw.mid * 1.4, heavy: lw.heavy * 1.4, drop: 2.2 * s });
      c.fillStyle = '#4a4466'; c.font = '700 ' + Wd * 0.045 + 'px ' + FONT; c.fillText('Segment ' + (spec.i + 1) + ' of ' + spec.n, Wd / 2, Ht * 0.26 + ts * 0.8);
      c.fillStyle = INK; c.font = '700 ' + Wd * 0.1 + 'px ' + FONT;
      var lines = wrapText(c, m.question, Wd * 0.84), px = Wd * 0.1; while (lines.length > 3 && px > 20) { px -= 4; c.font = '700 ' + px + 'px ' + FONT; lines = wrapText(c, m.question, Wd * 0.84); }
      lines.forEach(function (ln, k) { c.fillText(ln, Wd / 2, Ht * 0.56 + k * px * 1.25); });
    } else {
      var intro = spec.kind === 'intro', tx = intro ? spec.proj.intro : spec.proj.goodbye, t = f / FPS;
      c.font = '700 ' + Wd * 0.115 + 'px ' + FONT; var l2 = wrapText(c, tx.title || (intro ? 'Hello!' : 'Goodbye!'), Wd * 0.86), px2 = Wd * 0.115;
      while (l2.length > 3 && px2 > 24) { px2 -= 4; c.font = '700 ' + px2 + 'px ' + FONT; l2 = wrapText(c, tx.title, Wd * 0.86); }
      l2.forEach(function (ln, k) { c.fillText(ln, Wd / 2, Ht * 0.14 + k * px2 * 1.2); });
      var sy = Ht * 0.14 + l2.length * px2 * 1.2 + Wd * 0.02;
      c.fillStyle = '#4a4466'; c.font = '400 ' + Wd * 0.05 + 'px ' + FONT; wrapText(c, tx.sub || '', Wd * 0.8).slice(0, 3).forEach(function (ln, k) { c.fillText(ln, Wd / 2, sy + k * Wd * 0.065); });
      if (intro) {   // one dot for each segment: how far there is to go
        var n = spec.n, dw = Math.min(Wd * 0.09, Wd * 0.7 / n), x0 = Wd / 2 - (n - 1) * dw * 0.6;
        for (var i = 0; i < n; i++) { c.beginPath(); c.arc(x0 + i * dw * 1.2, Ht * 0.47, dw * 0.38, 0, 6.2832); ART.shape(c, '#fff3a8', lw.mid); }
        c.fillStyle = '#4a4466'; c.font = '700 ' + Wd * 0.04 + 'px ' + FONT; c.fillText(n + ' segments', Wd / 2, Ht * 0.47 + dw * 0.9);
      }
      if (look) {
        var D = K.newD(), w = Math.sin(t * 7); D.pose.hop = 0.12 * Math.abs(Math.sin(t * 3.5)); D.pdx = 0; D.dyp = -0.2; D.happy = f > 4;
        if (f > 4) K.bothWings(D, def, 110 + 22 * w); D.pose.head = 4 * w; if (!intro && f > 4) D.confetti = clamp((f - 4) / 40, 0, 0.99);
        var sc = baseScene(D, f, {}), u = Math.min(Wd * 0.0055, Ht * 0.0036);
        if (D.confetti >= 0 && !intro) K.drawConfetti(c, Wd, Ht, D.confetti, s);
        SK.drawModel(c, Wd, Ht, look, sc, Wd / 2, Ht * 0.93, u, st);
      }
    }
  }
  function drawCardOn(c, Wd, Ht, L, spec, f, cover, looks, st) {
    if (cover <= 0) return;
    c.save(); c.translate(0, -(1 - cover) * Ht);
    c.fillStyle = 'rgba(42,35,80,0.3)'; c.fillRect(0, Ht, Wd, 6 * L.s);
    drawCardBody(c, L, spec, spec.cardF || 0, looks, st, Wd, Ht);
    c.restore();
  }

  /* ---------- one picture of a scene of the plan ---------- */
  /* plan from SK.segPlan, gf the frame of the whole video, looks { plain }, st the style. Scenes after a segment show its end roll with the next scene's card. */
  SK.segDraw = function (cv, Wd, Ht, looks, plan, proj, gf, st, nm) {
    var c = cv.getContext('2d'), k = 0; gf = Math.max(0, Math.min(plan.total - 1, gf));
    while (k < plan.scenes.length - 1 && gf >= plan.scenes[k + 1].at) k++;
    var sc = plan.scenes[k], f = gf - sc.at, L = SK.ciLayout(Wd, Ht), n = proj.items.length;
    function specOf(q) { var s = plan.scenes[Math.min(q, plan.scenes.length - 1)]; return s.kind === 'seg' ? { kind: 'seg', m: s.m, i: s.i, n: n, cardF: 0 } : { kind: s.kind, proj: proj, n: n, cardF: 0 }; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, Wd, Ht);
    if (sc.kind !== 'seg') { drawCardBody(c, L, { kind: sc.kind, proj: proj, n: n }, f, looks, st, Wd, Ht); return; }
    var nextSpec = specOf(k + 1);
    drawSegFrame(cv, Wd, Ht, looks, sc.m, f, st, nextSpec, specOf(k));
  };
  /* a segment on its own (preview, GIF): its card rolls up at the start and down again at the end, so the loop joins */
  SK.segDrawAlone = function (cv, Wd, Ht, looks, proj, idx, f, st, nm) {
    var m = SK.segModel(proj.items[idx], nm), spec = { kind: 'seg', m: m, i: idx, n: proj.items.length, cardF: 0 };
    drawSegFrame(cv, Wd, Ht, looks, m, f, st, spec, spec);
  };
  function drawSegFrame(cv, Wd, Ht, looks, m, f, st, nextSpec, ownSpec) {
    var c = cv.getContext('2d'), L = SK.ciLayout(Wd, Ht), P = SK.segState(m, L, f, { look: looks.plain }), tr = st.backdrop === 'none';
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, Wd, Ht);
    var cover = P.segCover !== undefined ? P.segCover : P.cover, N = P.segN || P.N;
    if (m.type === 'calendar') {   // the check-in draws its own picture; its title card is replaced by ours
      P.cover = 0; SK.drawCheckin(cv, Wd, Ht, { plain: looks.plain, scarf: looks.scarf }, P, st);
      c = cv.getContext('2d');
      cover = coverAt(f, SK.segFrames(m));
    } else {
      if (!tr) SK.drawBackdrop(c, Wd, Ht, st.backdrop || 'classroom', { bare: true });
      c.save(); drawProp(c, L, P); c.restore();
      if (P.category) m.category = P.category; else m.category = m.category;
      K.drawTablet(c, L, P, st);
      if (P.D.confetti >= 0) K.drawConfetti(c, Wd, Ht, P.D.confetti, L.s);
      if (looks.plain) SK.drawModel(c, Wd, Ht, looks.plain, P.scene, P.charX, L.baseY, L.u, st);
    }
    void N;
    if (!tr && cover > 0) {
      var f2 = f, atEnd = f >= SK.segFrames(m) - ROLL;
      drawCardOn(c, Wd, Ht, L, atEnd ? nextSpec : ownSpec, f2, cover, looks, st);
    }
  }
})();
