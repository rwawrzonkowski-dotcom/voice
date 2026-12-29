/* DIBS Stickers, Check-in: the morning meeting. The character answers on a small paper copy of the VOICE app's own screens
   (the message bar, the orange row with its word chips and category label, a grid of rounded tiles with the picture over a bold label,
   the orange Back tile and the empty gray cells), taps the tile with the long paper pointer, the word goes to the message bar and then the answer has its own animation:
   day (tear-off calendar), month (wall calendar flipping), year (odometer), weather (a window scene for each tile), temperature (thermometer), attendance (pocket chart).
   Word lists and tile colors are copied from the app screens. Everything is a pure function of the time, poses step on twos, and every clip begins and ends on the same
   title card, so a loop joins cleanly. The whole check-in video (SK.ciWhole, SK.drawWhole, at the bottom) has a title card only at its start and end. */
(function () {
  'use strict';
  var SK = window.SK, X = SK.A, ART = SK.CIART, INK = SK.INK, FONT = SK.FONT, PI = Math.PI, FPS = 12;
  var ease = X.smooth, clamp = X.clamp, lerp = X.lerp;
  var BLUE = '#bcd9f5', PEACH = '#ffe6d4', PEACH2 = '#fcd6a6', BACK = '#f7b46c', EMPTY = '#e2e2e2', PAGE = '#f4bd7c', ORANGE = '#e8923a';
  var TYPE = SK.TYPE_COLORS;
  var DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];   // the app lists Monday first; JS counts Sunday as 0

  /* ---------- the words, copied from the app's screens ---------- */
  SK.CI_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'weekend', 'today', 'yesterday', 'tomorrow', 'week'];
  SK.CI_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  SK.CI_WEATHER = [['sunny', 'sun', BLUE], ['cloudy', 'cloudy', BLUE], ['rainy', 'rainy', BLUE], ['windy', 'windy', BLUE], ['stormy', 'stormy', BLUE], ['thunder', 'thunder', PEACH], ['lightning', 'lightning', PEACH],
    ['rainbow', 'rainbow', BLUE], ['foggy', 'foggy', BLUE], ['hot outside', 'hot', BLUE], ['cold outside', 'cold', BLUE], ['snowy', 'snowy', BLUE]];
  SK.CI_PARTS = [['day', 'Day'], ['month', 'Month'], ['year', 'Year'], ['weather', 'Weather'], ['temp', 'Temperature'], ['attend', 'Attendance']];
  var QUESTION = { day: 'What day is it?', month: 'What month is it?', year: 'What year is it?', weather: 'What is the weather?', temp: 'How hot or cold is it?', attend: 'Who is here today?' };
  var WORDCHIPS = ['a', 'is', 'and', 'to', 'will', 'has', 'him', 'there'];

  /* what the answers are when nothing has been changed: from today's date (the weather and the temperature follow the season) */
  SK.ciDefaults = function (d) {
    d = d || new Date();
    var m = d.getMonth(), w = (m === 11 || m <= 1) ? ['snowy', 28] : (m <= 4 ? ['rainy', 56] : (m <= 7 ? ['sunny', 82] : ['cloudy', 58]));
    var x = SK.ciWxDefaults(d, 'F');
    return { part: 'day', dow: d.getDay(), month: m, year: String(d.getFullYear()), weather: w[0], temp: String(w[1]), unit: 'F', high: x.high, low: x.low, feels: x.feels, name: '' };
  };
  /* High, Low and Feels like for the season, in the asked unit */
  SK.ciWxDefaults = function (d, unit) {
    var m = (d || new Date()).getMonth(), v = (m === 11 || m <= 1) ? [34, 22, 18] : (m <= 4 ? [62, 45, 54] : (m <= 7 ? [86, 68, 88] : [62, 46, 55]));
    if (unit === 'C') v = v.map(function (n) { return Math.round((n - 32) * 5 / 9); });
    return { high: String(v[0]), low: String(v[1]), feels: String(v[2]) };
  };
  function nameOf(ci) { var n = String(ci.name || '').replace(/\s+/g, ' ').trim(); return n ? n.slice(0, 18) : 'Dibs'; }
  function tempVal(ci) { var v = parseInt(String(ci.temp).replace(/[^0-9-]/g, ''), 10); return isNaN(v) ? 0 : clamp(v, -99, 199); }
  function classOf(v, unit) { var F = unit === 'C' ? v * 9 / 5 + 32 : v; return F >= 85 ? 'hot' : (F >= 65 ? 'warm' : (F >= 45 ? 'cool' : 'cold')); }
  function tempClass(ci) { return classOf(tempVal(ci), ci.unit); }
  /* the forecast card: a row for each of High, Low and Feels like that has a number in it */
  function wxRows(ci) {
    var out = [];
    [['high', 'High'], ['low', 'Low'], ['feels', 'Feels like']].forEach(function (k) {
      var v = parseInt(String(ci[k[0]] === undefined ? '' : ci[k[0]]).replace(/[^0-9-]/g, ''), 10);
      if (!isNaN(v)) out.push({ id: k[0], label: k[1], value: clamp(v, -99, 199) });
    });
    return out;
  }
  SK.ciTempClass = tempClass;

  function num10() { var o = [], i; for (i = 0; i < 10; i++) o.push({ label: String(i), color: BLUE, icon: '', big: true }); return o; }
  /* a model: the tiles of the screen and the taps (each tap = one tile, and the text it adds to the message bar) */
  SK.ciModel = function (part, ci) {
    var m = { part: part, ci: ci, tiles: [], taps: [], category: '', chips: true, question: QUESTION[part], name: nameOf(ci) }, i, a;
    if (part === 'day') {
      for (i = 0; i < 12; i++) { var lab = SK.CI_DAYS[i]; m.tiles.push({ label: lab, color: BLUE, icon: i < 7 ? 'cal' : (i === 7 ? 'cal' : (i === 8 ? 'today' : (i === 9 ? 'pastfuture' : (i === 10 ? 'pastfuture' : 'week')))), arg: i < 7 ? i : (i === 7 ? 5 : (i === 9 ? -1 : (i === 10 ? 1 : 0))) }); }
      var di = DAY_ORDER.indexOf(ci.dow); m.taps.push({ tile: di, text: SK.CI_DAYS[di] }); m.chips = false;
    } else if (part === 'month') {
      for (i = 0; i < 12; i++) m.tiles.push({ label: SK.CI_MONTHS[i], color: BLUE, icon: 'cal', arg: i });
      m.taps.push({ tile: ci.month, text: SK.CI_MONTHS[ci.month] }); m.chips = false;
    } else if (part === 'weather') {
      SK.CI_WEATHER.forEach(function (w) { m.tiles.push({ label: w[0], color: w[2], icon: w[1] }); });
      var wi = 0; SK.CI_WEATHER.forEach(function (w, k) { if (w[0] === ci.weather) wi = k; });
      m.taps.push({ tile: wi, text: SK.CI_WEATHER[wi][0] }); m.category = 'Weather'; m.weather = SK.CI_WEATHER[wi][0];
      m.rows = wxRows(ci); m.rows.forEach(function (w) { if (w.id === 'feels') m.feelsClass = classOf(w.value, ci.unit); });
    } else if (part === 'year') {
      m.tiles = num10(); m.tiles.push({ label: 'year', color: BLUE, icon: 'cal', arg: 3 }); m.tiles.push({ label: String(ci.year), color: BLUE, icon: '', big: false });
      var ys = String(ci.year).replace(/[^0-9]/g, '').slice(0, 4) || '0', acc = '';
      for (i = 0; i < ys.length; i++) { acc += ys.charAt(i); m.taps.push({ tile: parseInt(ys.charAt(i), 10), text: acc }); }
      m.digits = ys; m.category = 'Year';
    } else if (part === 'temp') {
      m.tiles = num10(); m.tiles.push({ label: '°F', color: PEACH, icon: '', big: true }); m.tiles.push({ label: '°C', color: PEACH, icon: '', big: true });
      var v = tempVal(ci), ds = String(Math.abs(v)), pre = v < 0 ? '-' : '', acc2 = pre;
      for (i = 0; i < ds.length; i++) { acc2 += ds.charAt(i); m.taps.push({ tile: parseInt(ds.charAt(i), 10), text: acc2 }); }
      m.taps.push({ tile: ci.unit === 'C' ? 11 : 10, text: acc2 + '°' + (ci.unit === 'C' ? 'C' : 'F') });
      m.category = 'Temperature'; m.value = v; m.cls = tempClass(ci);
    } else {
      m.tiles.push({ label: m.name, color: TYPE.people, icon: '', big: false }); m.tiles.push({ label: 'I', color: TYPE.people, icon: '', big: true }); m.tiles.push({ label: 'here', color: TYPE.action, icon: 'check' }); m.tiles.push({ label: 'today', color: BLUE, icon: 'today' });
      m.taps.push({ tile: 0, text: m.name }); m.category = 'Here today';
    }
    return m;
  };

  /* ---------- timeline ---------- */
  var TS = 13, BEAT = 11, HOLD = 14, RLEN = { day: 42, month: 50, year: 22, weather: 56, temp: 44, attend: 44 }, CARD_HOLD = 6;
  function rs(m) { return TS + BEAT * m.taps.length; }
  /* the forecast card: it slides in at CARD_AT (after the window scene), a row pops in every ROW_BEAT, then the Feels like reaction */
  var CARD_AT = 34, ROW_AT = 40, ROW_BEAT = 8;
  function hasCard(m) { return !!(m.rows && m.rows.length); }
  function rowAt(i) { return ROW_AT + ROW_BEAT * i; }
  function feelsAt(m) { return rowAt(m.rows.length - 1) + 6; }
  function rlen(m) { return hasCard(m) ? feelsAt(m) + (m.feelsClass ? 26 : 6) : RLEN[m.part]; }
  SK.ciFrames = function (m) { return rs(m) + rlen(m) + HOLD + 4; };
  SK.ciDuration = function (m) { return SK.ciFrames(m) / FPS; };
  SK.ciGoodTime = function (m) { return (SK.ciFrames(m) - 4 - 6) / FPS; };
  function coverAt(f, N) { if (f <= CARD_HOLD - 1) return 1; if (f <= CARD_HOLD + 2) return 1 - (f - (CARD_HOLD - 1)) / 4; if (f >= N - 1) return 1; if (f >= N - 4) return (f - (N - 5)) / 4; return 0; }

  /* ---------- layout ---------- */
  var layoutCache = {};
  SK.ciLayout = function (W, H, banner) {
    var key = W + 'x' + H + (banner ? 'b' : ''); if (layoutCache[key]) return layoutCache[key];
    var portrait = H > W * 1.2, m = W * 0.03, s = W / 480, P, T, u, homeX, baseY, cols;
    if (portrait) {
      P = { x: m, y: m, w: W - 2 * m, h: H * 0.4 };
      T = { x: m, y: P.y + P.h + m * 0.8, w: W * 0.6, h: 0 }; T.h = H - T.y - m; cols = 4;
      var zw = W - (T.x + T.w) - m * 0.4; u = Math.min((zw + W * 0.05) / 88, (H - T.y) * 0.34 / 100); homeX = T.x + T.w + zw / 2 + W * 0.012;
      if (banner) {   // the whole video: the question banner on top, the answer picture under it, the same size of character
        var Bn = { x: m, y: m, w: W - 2 * m, h: H * 0.082 };
        P = { x: m, y: Bn.y + Bn.h + m * 0.7, w: W - 2 * m, h: H * 0.355 };
        T.y = P.y + P.h + m * 0.8; T.h = H - T.y - m;
      }
    } else {
      T = { x: W * 0.5, y: m, w: W * 0.5 - m, h: H - 2 * m }; cols = 3;
      P = { x: m, y: m, w: T.x - 1.6 * m, h: H * 0.52 };
      var zw2 = T.x - m * 1.2; u = Math.min(zw2 / 90, (H - P.y - P.h) / 100 * 0.98); homeX = m + zw2 / 2;
    }
    baseY = H - m * 0.5 - u * 1.5;
    var bz = W * 0.014, S = { x: T.x + bz, y: T.y + bz, w: T.w - 2 * bz, h: T.h - 2 * bz * 1.9 }, pad = S.w * 0.022, g = S.w * 0.012;
    var hb = Math.max(16 * s, S.w * (portrait ? 0.088 : 0.1)), ho = hb * 1.2, ix = S.x + pad, iw = S.w - 2 * pad;
    var top = { x: ix, y: S.y + pad, w: iw, h: hb }, orow = { x: ix, y: top.y + hb + g, w: iw, h: ho };
    var gy = orow.y + ho + g * 1.4, gh = S.y + S.h - pad - gy, cw = (iw - (cols - 1) * g) / cols, need = Math.ceil(12 / cols) + 1;
    var rows = Math.max(need, Math.floor((gh + g) / (cw * 0.96 + g))), ch = Math.min(cw * 1.1, (gh - (rows - 1) * g) / rows);
    var L = { W: W, H: H, portrait: portrait, s: s, m: m, P: P, T: T, S: S, top: top, orow: orow, cols: cols, rows: rows, cw: cw, ch: ch, g: g, gx: ix, gy: gy, u: u, homeX: homeX, baseY: baseY, banner: banner && portrait ? Bn : null, side: portrait ? -1 : 1, lw: { fine: 1.4 * s, mid: 2 * s, heavy: 3 * s } };
    L.cell = function (i) { return { x: L.gx + (i % cols) * (cw + g), y: L.gy + Math.floor(i / cols) * (ch + g), w: cw, h: ch }; };
    layoutCache[key] = L; return L;
  };

  /* ---------- Dibs: the pose for each moment ---------- */
  function newD() { return { pose: { head: 0, wingA: 0, wingB: 0, lean: 0, bend: 0, hop: 0, look: 0 }, sx: 1, sy: 1, dy: 0, jit: 0, shape: '', open: 1, dx: 0, dyp: 0, emote: '', glasses: 0, scarf: false, aim: null, pdx: null, wide: false, squint: false, puffs: false, fan: false, umbrella: 0, confetti: -1, sad: false }; }
  function sideWing(D, L, def, a) { var side = L.side; if (def && def.wings === 1) { if (side > 0) D.pose.wingA = Math.max(D.pose.wingA, a); } else if (def && def.wings === 0) { /* none */ } else if (side < 0) D.pose.wingA = Math.max(D.pose.wingA, a); else D.pose.wingB = Math.max(D.pose.wingB, a); }
  function bothWings(D, def, a) { if (def && def.wings === 1) D.pose.wingA = a; else if (!def || def.wings !== 0) { D.pose.wingA = a; D.pose.wingB = a; } }
  function hop(D, c, amp) { var a = X.hopAt(c); D.pose.hop = Math.max(D.pose.hop, amp * a.h); D.sx *= a.sx; D.sy *= a.sy; D.pose.bend += a.bend; return a; }

  /* the geometry of the props, shared by the drawing and by where Dibs points */
  function propRects(L) {
    var P = L.P, cx = P.x + P.w / 2, r = {};
    var dw = Math.min(P.w * 0.6, P.h * 0.78 * 0.86), dh = Math.min(dw * 1.17, P.h * 0.96); dw = dh / 1.17;
    r.day = { x: cx - dw / 2, y: P.y + (P.h - dh) / 2, w: dw, h: dh };
    var mh = P.h * 0.97, mw = Math.min(P.w * 0.8, mh * 0.78); r.month = { x: cx - mw / 2, y: P.y + (P.h - mh) / 2, w: mw, h: mh };
    var ow = Math.min(P.w * 0.92, P.h * 1.4), oh = Math.min(P.h * 0.9, ow * 0.6); r.odo = { x: cx - ow / 2, y: P.y + (P.h - oh) / 2 + P.h * 0.04, w: ow, h: oh };
    var wm = P.h * 0.02; r.win = { x: P.x + wm, y: P.y + wm, w: P.w - 2 * wm, h: P.h - 2 * wm };
    r.thermo = { x: cx, y: P.y + P.h * 0.07, h: P.h * 0.66, w: P.h * 0.12 };
    var cw2 = Math.min(P.w * 0.84, P.h * 1.08), ch2 = P.h * 0.96; r.chart = { x: cx - cw2 / 2, y: P.y + (P.h - ch2) / 2, w: cw2, h: ch2 };
    return r;
  }

  /* ---------- the state of the whole picture at time t ---------- */
  SK.ciState = function (model, L, t, o) {
    o = o || {};
    /* o.raw: no looping and no title card (the whole video runs a part past its own end while the next one comes in); o.idle: the frame that drives breathing and blinking */
    var N = SK.ciFrames(model), f = Math.floor(t * FPS + 1e-6); if (!o.raw) f = ((f % N) + N) % N;
    var idle = o.idle !== undefined ? o.idle : f, part = model.part, look = o.look, def = look && look.def, R = rs(model), r = f - R, n = model.taps.length;
    var D = newD(), press = {}, fly = null, msgN = 0, ring = null, rect = propRects(L), ci = model.ci, cur = f - TS < 0 ? -1 : Math.floor((f - TS) / BEAT);
    var P = { L: L, model: model, f: f, N: N, r: r, cover: o.raw ? 0 : coverAt(f, N), press: press, fly: null, msg: '', ring: null, D: D, rect: rect, part: part, charX: L.homeX };
    var wingBase = 0;
    // taps
    if (cur >= 0 && cur < n) {
      var fr = (f - TS) - cur * BEAT, wf = X.B_WING[fr], tl = L.cell(model.taps[cur].tile);
      D.pose.hop = X.B_JUMP[fr] * 0.3; D.sy = X.B_SY[fr]; D.sx = X.B_SX[fr]; D.pose.bend = X.B_BEND[fr];
      sideWing(D, L, def, 75 * wf); D.pose.lean = 3 * wf * L.side; D.pose.head = -5 * wf; D.pose.look = L.side;
      D.aim = { x: tl.x + tl.w / 2, y: tl.y + tl.h * 0.78, k: X.B_K[fr], side: L.side }; D.pdx = L.side * 0.9; D.dyp = -0.7;
      var pr = fr === 6 || fr === 7 ? 1 : (fr === 8 ? 0.5 : 0); if (pr) press[model.taps[cur].tile] = pr;
      if (fr >= 6 && fr <= 8) ring = { tile: model.taps[cur].tile, k: (fr - 6) / 3 };
    }
    P.ring = ring;
    var done = cur < 0 ? 0 : Math.min(cur + (cur < n && (f - TS) - cur * BEAT >= 7 ? 1 : 0), n);
    if (cur >= 0 && cur < n && (f - TS) - cur * BEAT >= 7) { var ff = Math.min(1, ((f - TS) - cur * BEAT - 6) / 4); if (ff < 1) fly = { tile: model.taps[cur].tile, k: ff }; }
    P.fly = fly; P.msg = done ? model.taps[done - 1].text : '';
    if (hasCard(model)) model.rows.forEach(function (w, i) { if (r >= rowAt(i)) { P.msg += ', ' + w.label.toLowerCase() + ' ' + w.value; P.wide = true; } });
    // the answer
    var A = P.A = { r: r };
    var happyEyes = false;
    if (part === 'day') {
      var rc = rect.day, wk = (ci.dow === 0 || ci.dow === 6);
      A.tear = clamp((r - 6) / 7, 0, 1); A.drop = clamp((r - 12) / 9, 0, 1); A.landed = r >= 21;
      var kk = r < 0 ? 0 : (r < 5 ? ease(r / 5) : (r < 12 ? 1 : (r < 17 ? 1 - ease((r - 12) / 5) : 0)));
      if (r >= 0 && kk > 0) { D.aim = { x: rc.x + rc.w * 0.9, y: rc.y + rc.h * 0.92, k: kk, side: L.side }; sideWing(D, L, def, 70 * kk); D.pose.look = L.side; D.pose.lean = 3 * kk * L.side; }
      if (r >= 22 && r < 40) {
        if (wk) { var a = hop(D, ((r - 22) / 9) % 1, 0.55); bothWings(D, def, 112 + 12 * a.h); D.pose.head = -10 * (a.h - a.h * 0.5); if (a.h > 0.45) happyEyes = true; D.confetti = (r - 22) / 18; }
        else { var a2 = hop(D, ((r - 22) / 10) % 1, 0.2); if (a2.h > 0.5) happyEyes = true; bothWings(D, def, 20 * a2.h); }
      }
    } else if (part === 'month') {
      var rm = rect.month; A.landed = r >= 17; A.pop = clamp((r - 17) / 6, 0, 1.1);
      var km = r < 0 ? 0 : (r < 3 ? ease(r / 3) : (r < 18 ? 1 : (r < 23 ? 1 - ease((r - 18) / 5) : 0)));
      if (km > 0) { D.aim = { x: rm.x + rm.w * 0.82, y: rm.y + rm.h * 0.12, k: km, side: L.side }; sideWing(D, L, def, 70 * km); D.pose.look = L.side; D.pose.lean = 3 * km * L.side; }
      if (r >= 19 && r < 40) { var a3 = hop(D, ((r - 19) / 10) % 1, 0.4); bothWings(D, def, 70 * a3.h + 20); if (a3.h > 0.45) happyEyes = true; }
    } else if (part === 'year') {
      A.digits = model.digits.length; A.rolls = [];
      for (var q = 0; q < model.digits.length; q++) { var st0 = TS + BEAT * q + 6, p = clamp((f - st0) / 8, 0, 1); A.rolls.push(parseInt(model.digits.charAt(q), 10) * ease(p) * (p >= 1 ? 1 : 1)); }
      A.bounce = r >= 0 && r < 6 ? Math.sin(r / 6 * PI) : 0;
      if (r >= 2 && r < 18) { var a4 = hop(D, ((r - 2) / 8) % 1, 0.5); bothWings(D, def, 100 * a4.h + 10); if (a4.h > 0.45) happyEyes = true; }
    } else if (part === 'weather') {
      weatherReact(D, L, def, model.weather, r, o, A);
      if (hasCard(model)) {
        A.card = ease(clamp((r - CARD_AT) / 6, 0, 1));
        A.rows = model.rows.map(function (w, i) { return clamp((r - rowAt(i)) / 5, 0, 1); });
        var fr0 = feelsAt(model);
        if (model.feelsClass && r >= fr0) {   // the body now answers to Feels like; what was put on for the weather (scarf, umbrella, glasses) stays on
          var keep = { scarf: D.scarf, umbrella: D.umbrella, glasses: D.glasses }, fresh = newD(), k0;
          for (k0 in fresh) D[k0] = fresh[k0]; D.happy = false;
          D.umbrella = keep.umbrella; D.glasses = keep.glasses;
          if (D.umbrella > 0) sideWing(D, L, def, 60 * D.umbrella);
          tempReact(D, L, def, model.feelsClass, r - fr0 + 20, A);
          D.scarf = D.scarf || keep.scarf;
        }
      }
    } else if (part === 'temp') {
      A.fill = ease(clamp((r - 2) / 24, 0, 1)); A.cls = model.cls; A.landed = r >= 26;
      tempReact(D, L, def, model.cls, r, A);
    } else {
      A.pop = ease(clamp(r / 4, 0, 1)); A.move = ease(clamp((r - 8) / 10, 0, 1)); A.check = clamp((r - 18) / 4, 0, 1.1); A.cardAlive = r >= 0;
      if (r >= 14 && r < 40) { var w2 = Math.sin((r - 14) * 1.0); if (def && def.wings === 1) D.pose.wingA = 120 + 22 * w2; else if (def && def.wings === 2) { D.pose.wingB = 135 + 24 * w2; } D.pose.head = 6; D.pose.lean = 2 * Math.sin((r - 14) * 1.0 - 1.5); happyEyes = true; D.pose.hop = 0.1 * (Math.abs(Math.sin((r - 14) * 0.5))); }
    }
    // breathing when standing still
    var b = X.breathOf((idle % 24) / 24, 1); D.dy += 0.9 * b; D.sy *= 1 + 0.011 * b;
    // eyes
    var ey = X.eyeNew();
    if (D.shape) ey.shape = D.shape;
    if (happyEyes || D.happy) { ey.shape = 'happy'; ey.blink = false; }
    if (D.wide) { ey.open = 1.25; ey.pupilScale = 0.6; }
    if (D.squint) { var sq = X.eyePreset('squint'), kq; for (kq in sq) ey[kq] = sq[kq]; }
    if (D.sad) { var sd = X.eyePreset('sad'), ks; for (ks in sd) ey[ks] = sd[ks]; }
    if (D.pdx !== null) { ey.pupilDX = D.pdx; ey.pupilDY = D.dyp; } else if (D.dyp) { ey.pupilDY = D.dyp; ey.pupilDX = 0; }
    var sc = X.base(); sc.pose = D.pose; sc.sx = D.sx; sc.sy = D.sy; sc.dy = D.dy; sc.jit = D.jit;
    sc.eyes = X.finishEyes(ey, sc, o.blink !== undefined ? o.blink : ((idle % 32 >= 10 && idle % 32 <= 12) ? [0.45, 0, 0.45][idle % 32 - 10] : 1));
    if (D.aim) sc.aim = { x: D.aim.x, y: D.aim.y, k: D.aim.k, side: D.aim.side, long: true };
    if (D.glasses > 0) sc.glasses = D.glasses;
    if (D.emote) sc.emote = { id: D.emote, k: 1, s: 1 + 0.05 * Math.sin(idle * 0.7), y: 1.5 * Math.sin(idle * 0.6 + 1.3) };
    P.scene = sc;
    return P;
  };

  function weatherReact(D, L, def, w, r, o, A) {
    var rr = Math.max(0, r);
    if (r < 0) return;
    if (w === 'sunny') { var g = clamp((r - 12) / 4, 0, 1.15); if (g > 0) { D.glasses = X.outBack(g / 1.0) > 1 ? 1 : Math.min(1, X.outBack(g)); D.glasses = Math.min(1.15, X.outBack(clamp((r - 12) / 4, 0, 1))); D.pose.head = 6 * ease(clamp((r - 16) / 4, 0, 1)); } if (r >= 20) { var a = X.hopAt(clamp((r - 20) / 12, 0, 1)); D.pose.hop = 0.18 * a.h; D.sx *= a.sx; D.sy *= a.sy; } if (r >= 16) bothWings(D, def, 20); D.dyp = -0.2; D.pdx = 0; }
    else if (w === 'cloudy') { D.pose.head = 10 * ease(clamp(r / 6, 0, 1)); D.dyp = -0.9; D.pdx = 0.3 * Math.sin(r * 0.2); D.pose.look = Math.sin(r * 0.15) > 0 ? 1 : 0; }
    else if (w === 'rainy') { D.umbrella = ease(clamp((r - 6) / 6, 0, 1)); D.pose.lean = 2; D.happy = r >= 14; sideWing(D, L, def, 60 * D.umbrella); }
    else if (w === 'snowy') { D.scarf = r >= 8; D.jit = (r >= 12 && r % 2) ? 0.45 : (r >= 12 ? -0.45 : 0); D.pose.bend = 4; D.pose.head = -3; D.pdx = 0; D.dyp = -0.5; bothWings(D, def, 14); }
    else if (w === 'windy') { var wl = ease(clamp(r / 8, 0, 1)); D.pose.lean = -14 * wl + 3 * Math.sin(r * 0.8); D.pose.head = -6 * wl; D.jit = r % 2 ? 0.35 : -0.3; bothWings(D, def, 28 * wl + 10 * Math.sin(r * 0.9)); D.pdx = 0.9; D.squint = true; }
    else if (w === 'stormy') { D.wide = true; D.jit = r % 2 ? 0.4 : -0.4; D.pose.bend = 6; bothWings(D, def, 40 + 8 * Math.sin(r)); D.pdx = 0; D.dyp = -0.8; }
    else if (w === 'thunder') { var a2 = X.hopAt(clamp((r - 3) / 9, 0, 1)); if (r >= 3 && r < 12) { D.pose.hop = 0.6 * a2.h; D.sx *= a2.sx; D.sy *= a2.sy; } bothWings(D, def, r >= 3 ? 70 : 0); D.wide = true; D.emote = r >= 4 ? 'exclaim' : ''; D.jit = (r >= 12 && r % 2) ? 0.3 : 0; D.pdx = 0; D.dyp = -0.8; }
    else if (w === 'lightning') { D.wide = r >= 6; D.pose.bend = -4; bothWings(D, def, r >= 10 ? 40 : 0); D.pose.head = -6; D.emote = r >= 10 ? 'exclaim' : ''; D.pdx = 0; D.dyp = -0.8; if (r >= 10 && r < 16) { var a3 = X.hopAt(clamp((r - 10) / 6, 0, 1)); D.pose.hop = 0.3 * a3.h; D.sx *= a3.sx; D.sy *= a3.sy; } }
    else if (w === 'rainbow') { if (r >= 14) { var a4 = hop(D, clamp((r - 14) / 20, 0, 3) % 1, 0.5); bothWings(D, def, 90 * a4.h + 20); } D.happy = r >= 12; D.pdx = 0; D.dyp = -0.6; }
    else if (w === 'foggy') { D.squint = true; D.pose.head = 8; D.pose.look = Math.sin(r * 0.15) > 0 ? 1 : -1; D.pdx = 0.4 * Math.sin(r * 0.15); D.dyp = 0; D.pose.bend = 5; }
    else if (w === 'hot outside') { D.emote = r >= 6 ? 'sweat' : ''; D.fan = r >= 8; D.pose.bend = 6; D.pose.head = -8; D.squint = false; D.pdx = 0; D.dyp = 0.2; D.sad = false; sideWing(D, L, def, 52 + 12 * Math.sin(r * 1.2)); }
    else if (w === 'cold outside') { D.puffs = r >= 6; D.emote = r >= 4 ? 'shiver' : ''; D.jit = r % 2 ? 0.55 : -0.55; D.pose.bend = 8; D.pose.head = -4; bothWings(D, def, 12); D.pdx = 0; D.dyp = 0.2; D.sad = true; }
  }
  function tempReact(D, L, def, cls, r, A) {
    if (r < 0) return;
    if (cls === 'hot') { if (r >= 18) { D.emote = 'sweat'; D.fan = true; D.pose.bend = 6; D.pose.head = -8; sideWing(D, L, def, 52 + 12 * Math.sin(r * 1.2)); D.dyp = 0.2; D.pdx = 0; } }
    else if (cls === 'warm') { if (r >= 20) { var a = hop(D, ((r - 20) / 10) % 1, 0.4); bothWings(D, def, 60 * a.h + 14); D.happy = true; } }
    else if (cls === 'cool') { if (r >= 18) { D.scarf = true; D.pose.bend = 3; D.pose.head = 4; bothWings(D, def, 10); D.dyp = -0.2; D.pdx = 0; } }
    else { if (r >= 18) { D.puffs = true; D.emote = 'shiver'; D.jit = r % 2 ? 0.55 : -0.55; D.pose.bend = 8; D.pose.head = -4; bothWings(D, def, 12); D.sad = true; D.pdx = 0; D.dyp = 0.2; D.scarf = true; } }
  }

  /* ---------- drawing ---------- */
  function rr(c, x, y, w, h, r) { SK.roundRect(c, x, y, w, h, r); }
  function pad(c) { return c; }
  function drawChromeButton(c, x, y, w, h, fill, text, tcol, fs) {
    c.fillStyle = fill; rr(c, x, y, w, h, h * 0.2); c.fill(); c.strokeStyle = '#6b7480'; c.lineWidth = Math.max(0.8, h * 0.03); c.stroke();
    c.fillStyle = tcol || INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, text, x + w / 2, y + h * 0.54, w * 0.9, fs);
  }
  /* one VOICE tile: a rounded tile with the picture over a bold label, in cut paper (hard offset shadow; pressed in = it drops, loses its shadow and the outline gets heavier) */
  function drawVTile(c, tl, x, y, w, h, press, lw) {
    var d = Math.min(lw.drop || lw.mid * 0.7, w * 0.05), rad = w * 0.12, p = press, lwv = p >= 0.5 ? lw.heavy * 0.8 : lw.mid * 0.8;
    if (p < 0.5) { c.fillStyle = 'rgba(42,35,80,0.35)'; rr(c, x + d, y + d, w, h, rad); c.fill(); c.fillStyle = '#c99a63'; rr(c, x + d * 0.5, y + d * 0.5, w, h, rad); c.fill(); }
    x += p * d; y += p * d;
    c.fillStyle = tl.color; c.strokeStyle = INK; c.lineWidth = lwv; c.lineJoin = 'round'; rr(c, x, y, w, h, rad); c.fill(); c.stroke();
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (tl.icon) {
      var s = Math.min(w * 0.7, h * 0.56); ART.icon(c, tl.icon, x + (w - s) / 2, y + h * 0.07, s, tl.arg);
      ART.fitText(c, tl.label, x + w / 2, y + h * 0.8, w * 0.93, Math.max(6, w * 0.2));
    } else ART.fitText(c, tl.label, x + w / 2, y + h * 0.52, w * 0.9, tl.big ? w * 0.5 : Math.max(7, w * 0.26));
  }
  function drawChrome(c, L, P) {
    var S = L.S, m = P.model, lw = L.lw, top = L.top, i;
    // the message bar and its six buttons
    var gap = L.g * 1.2, msgW = top.w * 0.34, bw = (top.w - msgW - gap * 6) / 6;
    function bar(w) { c.fillStyle = '#ffffff'; rr(c, top.x, top.y, w, top.h, top.h * 0.16); c.fill(); c.strokeStyle = '#6b7480'; c.lineWidth = Math.max(0.8, top.h * 0.03); c.stroke(); }
    var barW = msgW;
    if (P.wide && P.msg) { c.font = '700 ' + top.h * 0.5 + 'px ' + FONT; var over = c.measureText(P.msg).width + top.h * 0.5 - msgW; if (over > 0) barW = msgW + Math.min(6, Math.ceil(over / (bw + gap))) * (bw + gap); }   // a long sentence: the message window stretches over whole buttons
    bar(msgW);
    var btn = [['Close', '#b9e6d6', INK], ['Forms', '#e9c0a8', '#b0896a'], ['ABC', '#ffe08a', INK], ['Send', '#eacfb0', '#b6a08a'], ['Delete', '#ffd9a0', INK], ['Clear', '#ffb3b3', INK]];
    btn.forEach(function (b, k) { drawChromeButton(c, top.x + msgW + gap + k * (bw + gap), top.y, bw, top.h, b[1], b[0], b[2], top.h * 0.34); });
    // the words in the message bar
    if (barW > msgW) bar(barW);
    c.save(); rr(c, top.x, top.y, barW, top.h, top.h * 0.16); c.clip();
    c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle';
    if (P.msg) { var fs0 = top.h * (P.wide ? 0.5 : 0.55); c.font = '700 ' + fs0 + 'px ' + FONT; var tw = c.measureText(P.msg).width, px = fs0; while (tw > barW - top.h * 0.5 + 0.5 && px > 6) { px -= 1; c.font = '700 ' + px + 'px ' + FONT; tw = c.measureText(P.msg).width; } c.fillText(P.msg, top.x + top.h * 0.25, top.y + top.h * 0.54); }
    else { c.fillStyle = '#a9a9b8'; c.font = '400 ' + top.h * 0.28 + 'px ' + FONT; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText('Learner 1', top.x + msgW - top.h * 0.2, top.y + top.h * 0.88); }
    c.restore();
    // the orange row: the gear, the word chips, the category, the camera
    var o = L.orow; c.fillStyle = ORANGE; rr(c, o.x, o.y, o.w, o.h, o.h * 0.14); c.fill(); c.strokeStyle = '#c47320'; c.lineWidth = Math.max(0.8, o.h * 0.03); c.stroke();
    ART.icon(c, 'gear', o.x + o.h * 0.1, o.y + o.h * 0.1, o.h * 0.8);
    var cx = o.x + o.h * 1.0, camW = o.h * 1.5, lab = m.category;
    c.font = '700 ' + o.h * 0.34 + 'px ' + FONT; var lw2 = lab ? c.measureText(lab).width + o.h * 0.4 : 0, limit = o.x + o.w - camW - lw2 - o.h * 0.3;
    if (m.chips) WORDCHIPS.forEach(function (w) {
      c.font = '700 ' + o.h * 0.36 + 'px ' + FONT; var cw = Math.max(o.h * 0.8, c.measureText(w).width + o.h * 0.4);
      if (cx + cw > limit) return;
      c.fillStyle = '#f8f5ff'; rr(c, cx, o.y + o.h * 0.14, cw, o.h * 0.72, o.h * 0.14); c.fill(); c.strokeStyle = '#6d5bd0'; c.lineWidth = Math.max(0.9, o.h * 0.045); c.stroke();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(w, cx + cw / 2, o.y + o.h * 0.52); cx += cw + o.h * 0.14;
    });
    if (lab) { c.fillStyle = '#a36220'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.font = '700 ' + o.h * 0.34 + 'px ' + FONT; c.fillText(lab, o.x + o.w - camW - o.h * 0.2, o.y + o.h * 0.52); }
    c.fillStyle = '#cfe3f7'; rr(c, o.x + o.w - camW - o.h * 0.08, o.y + o.h * 0.1, camW, o.h * 0.8, o.h * 0.12); c.fill(); c.strokeStyle = '#6b7480'; c.lineWidth = Math.max(0.8, o.h * 0.03); c.stroke();
    ART.icon(c, 'camera', o.x + o.w - camW * 0.5 - o.h * 0.08 - o.h * 0.27, o.y + o.h * 0.26, o.h * 0.54);
    // the grid: empty gray cells, the tiles, and the Back tile
    var total = L.cols * L.rows, backIdx = Math.ceil(12 / L.cols) * L.cols;   // Back sits at the start of the row below the tiles
    for (i = 0; i < total; i++) {
      var ce = L.cell(i), tl = m.tiles[i], d = L.lw.drop || 1.2 * L.s;
      if (tl && i < 12) drawVTile(c, tl, ce.x, ce.y, ce.w, ce.h, P.press[i] || 0, lw);
      else if (i === backIdx) { drawVTile(c, { label: 'Back', color: BACK, icon: 'back' }, ce.x, ce.y, ce.w, ce.h, 0, lw); }
      else { c.fillStyle = EMPTY; rr(c, ce.x, ce.y, ce.w, ce.h, ce.w * 0.1); c.fill(); }
    }
    if (P.ring) { var tr = L.cell(P.ring.tile); c.strokeStyle = INK; c.lineWidth = Math.max(1, lw.mid * (1.6 - 0.9 * P.ring.k)); c.beginPath(); c.arc(tr.x + tr.w / 2 + 1.2 * L.s, tr.y + tr.h / 2 + 1.2 * L.s, tr.w * (0.5 + 0.3 * P.ring.k), 0, 6.2832); c.stroke(); }
    if (P.fly) {
      var from = L.cell(P.fly.tile), k = ease(P.fly.k), tx = top.x + top.h * 0.1, ty = top.y + top.h * 0.1, tw2 = top.h * 0.8;
      var fx = lerp(from.x, tx, k), fy = lerp(from.y, ty, k) - Math.sin(k * PI) * L.H * 0.04, fw = lerp(from.w, tw2, k), fh = lerp(from.h, tw2, k);
      drawVTile(c, m.tiles[P.fly.tile], fx, fy, fw, fh, 0, lw);
    }
  }

  function drawTablet(c, L, P, st) {
    var T = L.T, N = Math.min(L.W, L.H);
    var pads = { ed: st.edge === 'cardboard' ? Math.max(3, N * 0.018) : 0, sh: st.shadow ? Math.max(2, N * 0.012) : 0 };
    if (pads.ed > 0 || pads.sh > 0) {
      var tm = SK.workCanvas('citab' + L.W + 'x' + L.H, L.W, L.H), tc = tm.getContext('2d');
      tc.fillStyle = '#fff'; rr(tc, T.x, T.y, T.w, T.h, L.W * 0.035); tc.fill();
      SK.paperLayers(c, tm, L.W, L.H, pads);
    }
    c.fillStyle = INK; rr(c, T.x, T.y, T.w, T.h, L.W * 0.035); c.fill();
    c.fillStyle = PAGE; rr(c, L.S.x, L.S.y, L.S.w, L.S.h, L.W * 0.02); c.fill();
    c.save(); rr(c, L.S.x, L.S.y, L.S.w, L.S.h, L.W * 0.02); c.clip();
    drawChrome(c, L, P);
    c.restore();
  }

  /* ---------- the props ---------- */
  function shadowRect(c, x, y, w, h, d) { c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(x + d, y + d, w, h); }
  function dateInfo(ci, delta) {
    var base = new Date(); var dow = ci.dow, off = ((dow - base.getDay()) % 7 + 7) % 7; if (off > 3) off -= 7;
    var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off + (delta || 0)); return { d: d, dow: d.getDay() };
  }
  function drawDayProp(c, L, P) {
    var r = P.rect.day, A = P.A, lw = L.lw.mid, ci = P.model.ci, nw = dateInfo(ci, 0), old = dateInfo(ci, -1), ay = A.r < 0 ? 0 : A.r;
    var infoNew = { mon: ART.MON3[nw.d.getMonth()], year: nw.d.getFullYear(), num: nw.d.getDate(), name: A.landed ? ART.DAYS[nw.dow] : null };
    var infoOld = { mon: ART.MON3[old.d.getMonth()], year: old.d.getFullYear(), num: old.d.getDate(), name: ART.DAYS[old.dow] };
    // the pad: a cardboard back with the stack of pages behind
    c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(r.x + lw * 2, r.y + lw * 2, r.w, r.h);
    c.fillStyle = '#c99a63'; c.fillRect(r.x - 3 * L.s, r.y - 3 * L.s, r.w + 6 * L.s, r.h + 8 * L.s); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(r.x - 3 * L.s, r.y - 3 * L.s, r.w + 6 * L.s, r.h + 8 * L.s);
    c.fillStyle = '#e6dcc4'; c.fillRect(r.x + 2 * L.s, r.y + 3 * L.s, r.w, r.h);
    ART.dayPage(c, r.x, r.y, r.w, r.h, infoNew, lw);
    if (A.drop > 0 && !A.landed) {
      var y0 = r.y + r.h * 0.83 - r.h * 1.0 * (1 - ease(A.drop)), over = A.drop > 0.7 ? Math.sin((A.drop - 0.7) / 0.3 * PI) * 0.05 * r.h : 0;
      ART.nameStrip(c, r.x + r.w / 2, Math.min(y0 + over * 0, r.y + r.h * 0.83 + over), r.w * 0.88, r.h * 0.18, ART.DAYS[nw.dow], lw);
    }
    if (A.landed) { var sq = A.r < 25 ? Math.sin((A.r - 21) / 4 * PI) * 0.015 : 0; if (sq) { c.save(); c.translate(r.x + r.w / 2, r.y + r.h); c.scale(1 + sq, 1 - sq); c.translate(-(r.x + r.w / 2), -(r.y + r.h)); c.restore(); } }
    // the old page, until it is torn away
    if (A.tear < 1 && A.r < 20) {
      var p = A.tear; c.save(); c.translate(r.x, r.y); c.rotate(p * 70 * PI / 180); c.translate(-p * r.w * 0.05, p * p * L.P.h * 0.9); c.translate(-r.x, -r.y);
      c.save(); c.translate(0, 0); ART.dayPage(c, r.x, r.y, r.w, r.h, infoOld, lw); c.restore(); c.restore();
    }
  }
  function drawMonthProp(c, L, P) {
    var r = P.rect.month, A = P.A, lw = L.lw.mid, ci = P.model.ci, year = parseInt(ci.year, 10) || new Date().getFullYear(), now = new Date(), tm = ci.month, i;
    var pages = [(tm + 9) % 12, (tm + 10) % 12, (tm + 11) % 12, tm];
    c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(r.x + lw * 2, r.y + lw * 2, r.w, r.h);
    // the hanger
    c.fillStyle = '#c99a63'; c.fillRect(r.x - 2 * L.s, r.y - 4 * L.s, r.w + 4 * L.s, 6 * L.s); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(r.x - 2 * L.s, r.y - 4 * L.s, r.w + 4 * L.s, 6 * L.s);
    var lit = function (mo) { return (mo === now.getMonth() && year === now.getFullYear()) ? now.getDate() : 0; };
    var pop = A.landed ? A.pop : 0;
    var yAt = function (mo) { return mo < tm ? year - (tm - mo > 6 ? 0 : 0) : year; };
    ART.monthPage(c, r.x, r.y, r.w, r.h, tm, year, lit(tm), lw);
    if (!A.landed || pop < 1.05) {
      // the target page's own prop pops in at the end: cover it with the page art until then
      if (A.r < 17) { c.fillStyle = MONTH_BG(tm); c.fillRect(r.x + lw, r.y + lw, r.w - 2 * lw, r.h * 0.4 - lw); c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo(r.x, r.y + r.h * 0.4); c.lineTo(r.x + r.w, r.y + r.h * 0.4); c.stroke(); }
    }
    if (A.landed) {
      var ps = Math.max(0.01, X.outBack(clamp((A.r - 17) / 6, 0, 1))); c.fillStyle = MONTH_BG(tm); c.fillRect(r.x + lw, r.y + lw, r.w - 2 * lw, r.h * 0.4 - lw);
      ART.monthProp(c, ART.MONTH_THEME[tm].prop, r.x + r.w / 2, r.y + r.h * 0.2, Math.min(r.w * 0.46, r.h * 0.3) * ps, lw * 0.9);
    }
    for (i = 2; i >= 0; i--) {
      var st0 = 3 + 5 * i, fp = clamp((A.r - st0) / 4, 0, 1); if (fp >= 1) continue;
      var sc = 1 - ease(fp); c.save(); c.translate(0, r.y); c.scale(1, Math.max(0.02, sc)); c.translate(0, -r.y);
      ART.monthPage(c, r.x, r.y - fp * 0, r.w, r.h, pages[i], yAt(pages[i]), lit(pages[i]), lw); c.restore();
    }
  }
  function MONTH_BG(m) { return ART.MONTH_THEME[m].bg; }
  function drawYearProp(c, L, P) {
    var r = P.rect.odo, A = P.A, lw = L.lw.mid, n = A.digits, i, bs = A.bounce ? 1 + 0.03 * A.bounce : 1;
    c.save(); c.translate(r.x + r.w / 2, r.y + r.h); c.scale(1 / bs * (1 + 0.02 * (bs - 1)), bs); c.translate(-(r.x + r.w / 2), -(r.y + r.h));
    c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, r.x + lw * 2, r.y + lw * 2, r.w, r.h, r.h * 0.12); c.fill();
    c.fillStyle = '#c99a63'; rr(c, r.x, r.y, r.w, r.h, r.h * 0.12); c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.2; c.stroke();
    c.fillStyle = '#e6dcc4'; c.fillRect(r.x + r.w * 0.04, r.y + r.h * 0.07, r.w * 0.92, r.h * 0.12);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, 'YEAR', r.x + r.w / 2, r.y + r.h * 0.135, r.w * 0.5, r.h * 0.1);
    var ww = r.w * 0.19, wh = r.h * 0.6, gap = r.w * 0.03, tot = n * ww + (n - 1) * gap, x0 = r.x + (r.w - tot) / 2, y0 = r.y + r.h * 0.26;
    for (i = 0; i < n; i++) {
      var x = x0 + i * (ww + gap), v = A.rolls[i];
      c.fillStyle = '#fffdf8'; rr(c, x, y0, ww, wh, ww * 0.1); c.fill();
      c.save(); rr(c, x, y0, ww, wh, ww * 0.1); c.clip();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + wh * 0.8 + 'px ' + FONT;
      for (var k = -1; k <= 10; k++) { var yy = y0 + wh / 2 + (k - v) * wh * 0.95; if (yy > y0 - wh && yy < y0 + 2 * wh) c.fillText(String(k % 10 < 0 ? 9 : k % 10), x + ww / 2, yy + wh * 0.04); }
      c.fillStyle = 'rgba(42,35,80,0.14)'; c.fillRect(x, y0, ww, wh * 0.12); c.fillRect(x, y0 + wh * 0.88, ww, wh * 0.12);
      c.restore(); c.strokeStyle = INK; c.lineWidth = lw; rr(c, x, y0, ww, wh, ww * 0.1); c.stroke();
      c.beginPath(); c.moveTo(x, y0 + wh / 2); c.lineTo(x + ww, y0 + wh / 2); c.lineWidth = lw * 0.5; c.stroke();
    }
    c.restore();
  }
  function drawThermoProp(c, L, P) {
    var r = P.rect.thermo, A = P.A, lw = L.lw.mid, m = P.model, ci = m.ci, unit = ci.unit === 'C' ? 'C' : 'F', v = m.value, lo = unit === 'C' ? -20 : -10, hi = unit === 'C' ? 45 : 110;
    var lvl = clamp((v - lo) / (hi - lo), 0.04, 1) * A.fill + 0.02 * (1 - A.fill), col = A.cls === 'hot' ? '#e4002b' : (A.cls === 'warm' ? '#f2903f' : (A.cls === 'cool' ? '#5fb8a0' : '#3b8fd9'));
    var tx = L.P.x + L.P.w * 0.2, ty = r.y, th = r.h, tw = r.w * 1.05;
    c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, tx - tw / 2 + lw * 2, ty + lw * 2, tw, th, tw / 2); c.fill(); c.beginPath(); c.arc(tx + lw * 2, ty + th + tw * 0.35 + lw * 2, tw * 0.85, 0, 6.2832); c.fill();
    ART.thermo(c, tx, ty, th, tw, col, lvl, lw * 1.2);
    // ticks
    c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle';
    var step = unit === 'C' ? 10 : 20, vv;
    for (vv = lo + (unit === 'C' ? 0 : 10); vv <= hi; vv += step) { var yy = ty + th - th * clamp((vv - lo) / (hi - lo), 0, 1); c.beginPath(); c.moveTo(tx + tw / 2, yy); c.lineTo(tx + tw / 2 + tw * 0.4, yy); c.stroke(); c.font = '700 ' + tw * 0.38 + 'px ' + FONT; c.fillText(String(vv), tx + tw / 2 + tw * 0.5, yy); }
    // the number card
    var cw = L.P.w * 0.44, cy = ty + th * 0.12, chh = L.P.h * 0.36, shown = Math.round(m.value * A.fill);
    var px = L.P.x + L.P.w * 0.46; shadowRect(c, px, cy, cw, chh, lw * 2); c.fillStyle = '#fffdf8'; c.fillRect(px, cy, cw, chh); c.strokeStyle = INK; c.lineWidth = lw * 1.2; c.strokeRect(px, cy, cw, chh);
    c.fillStyle = col; c.fillRect(px, cy, cw, chh * 0.2); c.strokeRect(px, cy, cw, chh * 0.2);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, shown + '°' + unit, px + cw / 2, cy + chh * 0.6, cw * 0.86, chh * 0.5);
    if (A.landed) { var wd = { hot: 'HOT', warm: 'WARM', cool: 'COOL', cold: 'COLD' }[A.cls]; var pop = X.outBack(clamp((A.r - 26) / 5, 0, 1)); c.save(); c.translate(px + cw / 2, cy + chh * 1.28); c.scale(pop, pop); ART.nameStrip(c, 0, 0, cw * 0.7, chh * 0.3, wd, lw); c.restore(); }
  }
  function drawPocketProp(c, L, P) {
    var r = P.rect.chart, A = P.A, lw = L.lw.mid, m = P.model, name = m.name, i;
    c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(r.x + lw * 2, r.y + lw * 2, r.w, r.h);
    c.fillStyle = '#c99a63'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = INK; c.lineWidth = lw * 1.2; c.strokeRect(r.x, r.y, r.w, r.h);
    c.fillStyle = '#fffdf8'; c.fillRect(r.x + r.w * 0.05, r.y + r.h * 0.05, r.w * 0.9, r.h * 0.17); c.strokeRect(r.x + r.w * 0.05, r.y + r.h * 0.05, r.w * 0.9, r.h * 0.17);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, 'Here today', r.x + r.w / 2, r.y + r.h * 0.135, r.w * 0.7, r.h * 0.12);
    var cols = 3, rows = 3, pw = r.w * 0.27, ph = r.h * 0.2, gx = (r.w * 0.9 - cols * pw) / (cols - 1), gy = (r.h * 0.7 - rows * ph) / (rows - 1), px0 = r.x + r.w * 0.05, py0 = r.y + r.h * 0.27;
    function pocketPos(k) { return { x: px0 + (k % cols) * (pw + gx), y: py0 + Math.floor(k / cols) * (ph + gy) }; }
    var p0 = pocketPos(0), cardW = pw * 0.92, cardH = ph * 0.78;
    function pocket(k, front) {
      var p = pocketPos(k);
      if (!front) { c.fillStyle = '#fffdf8'; c.fillRect(p.x, p.y, pw, ph); c.strokeStyle = INK; c.lineWidth = lw * 0.9; c.strokeRect(p.x, p.y, pw, ph); }
      else { c.fillStyle = '#d3e9f8'; c.fillRect(p.x, p.y + ph * 0.55, pw, ph * 0.45); c.strokeStyle = INK; c.lineWidth = lw * 0.9; c.strokeRect(p.x, p.y + ph * 0.55, pw, ph * 0.45); }
    }
    for (i = 0; i < cols * rows; i++) pocket(i, false);
    // the card: a name on a paper card with a stick under it. It starts big in front of the chart, then slides into the first pocket behind its front flap.
    var big = { x: r.x + r.w / 2, y: r.y + r.h * 0.6, w: r.w * 0.62, h: r.h * 0.3 }, small = { x: p0.x + pw / 2, y: p0.y + ph * 0.3, w: pw * 0.9, h: ph * 0.5 };
    var k2 = A.move, pop = A.pop, cx = lerp(big.x, small.x, k2), cy = lerp(big.y, small.y, k2), cw = lerp(big.w, small.w, k2), ch = lerp(big.h, small.h, k2), inside = A.move > 0.5;
    function card() {
      var sc = k2 < 1 ? Math.max(0.02, X.outBack(pop)) : 1, sw = cw * 0.16, shh = ch * 0.5;
      c.save(); c.translate(cx, cy); c.scale(sc, sc);
      c.fillStyle = '#e6c58f'; c.fillRect(-sw / 2, ch / 2 - lw, sw, shh); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(-sw / 2, ch / 2 - lw, sw, shh);
      c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, -cw / 2 + lw * 1.5, -ch / 2 + lw * 1.5, cw, ch, ch * 0.16); c.fill();
      c.fillStyle = '#fff3a8'; rr(c, -cw / 2, -ch / 2, cw, ch, ch * 0.16); c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.1; c.stroke();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, name, 0, ch * 0.04, cw * 0.86, ch * 0.5);
      c.restore();
    }
    if (inside) {
      if (A.r >= 0) card();
      for (i = 0; i < cols * rows; i++) pocket(i, true);
    } else {
      for (i = 1; i < cols * rows; i++) pocket(i, true);
      if (A.r >= 0) card();
    }
    if (A.check > 0) { var ck = X.outBack(clamp(A.check, 0, 1)), cs = ph * 0.9 * ck; ART.icon(c, 'check', p0.x + pw - cs * 0.55, p0.y - cs * 0.45, cs); }
  }

  function drawWeatherProp(c, L, P) {
    var full = P.rect.win, slide = P.A.card || 0, Q = { x: full.x, y: full.y, w: full.w * (1 - 0.45 * slide), h: full.h }, A = P.A, lw = L.lw.mid, w = P.model.weather, r = Math.max(0, A.r), f = P.f, i, s = L.s;
    var sky = { sunny: '#9fd8f2', cloudy: '#b9d4e8', rainy: '#8fa7bd', snowy: '#cfe0ee', windy: '#cfe9f7', stormy: '#59627f', thunder: '#59627f', lightning: '#59627f', rainbow: '#bfe3f7', foggy: '#d5dae0', 'hot outside': '#ffcf8a', 'cold outside': '#cfe3f7' }[w];
    c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(Q.x + lw * 2, Q.y + lw * 2, Q.w, Q.h);
    c.save(); c.beginPath(); c.rect(Q.x, Q.y, Q.w, Q.h); c.clip();
    c.fillStyle = sky; c.fillRect(Q.x, Q.y, Q.w, Q.h);
    var gnd = Q.y + Q.h * 0.86, cx = Q.x + Q.w / 2, cl = lw * 0.9;
    function ground(col) { c.fillStyle = col; c.fillRect(Q.x, gnd, Q.w, Q.h - (gnd - Q.y)); c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo(Q.x, gnd); c.lineTo(Q.x + Q.w, gnd); c.stroke(); }
    function frac(x) { return x - Math.floor(x); }
    if (w === 'sunny') {
      var R = Q.h * 0.17, sy = lerp(Q.y + Q.h + R * 2, Q.y + Q.h * 0.4, ease(clamp(r / 16, 0, 1)));
      ART.sun(c, cx, sy, R, Math.floor(r / 2) * PI / 16, cl, true); ground('#9fd98f');
    } else if (w === 'cloudy') {
      [[0.3, 0.3, 1.0, 0], [0.62, 0.22, 0.8, 4], [0.45, 0.5, 1.2, 8], [0.8, 0.45, 0.7, 12]].forEach(function (k) {
        var p = ease(clamp((r - k[3]) / 28, 0, 1)), x = Q.x + Q.w * (lerp(-0.3, k[0], p) + 0.0035 * Math.max(0, r - 30)), y = Q.y + Q.h * k[1], sz = Q.h * 0.14 * k[2];
        ART.cloud(c, x, y + sz * 0.5, sz, '#ffffff', cl);
      }); ground('#9fd98f');
    } else if (w === 'rainy' || w === 'stormy') {
      var dark = w === 'stormy';
      ART.cloud(c, cx - Q.w * 0.2, Q.y + Q.h * 0.3, Q.h * 0.2, dark ? '#3d4460' : '#c6cdd8', cl); ART.cloud(c, cx + Q.w * 0.22, Q.y + Q.h * 0.24, Q.h * 0.16, dark ? '#4d5470' : '#d7dde6', cl);
      if (r >= 3) for (i = 0; i < 18; i++) { var yy = Q.y + Q.h * 0.32 + ((r * Q.h * 0.06 + i * 53 * s) % (Q.h * 0.54)), xx = Q.x + Q.w * (0.06 + frac(i * 0.382) * 0.88); ART.drop(c, xx, yy, Q.h * 0.016, '#4aa3df', cl * 0.7); }
      ground(dark ? '#5f8f6a' : '#9fd98f');
    } else if (w === 'snowy') {
      ART.cloud(c, cx - Q.w * 0.15, Q.y + Q.h * 0.28, Q.h * 0.2, '#eef3f9', cl); ART.cloud(c, cx + Q.w * 0.25, Q.y + Q.h * 0.22, Q.h * 0.15, '#f7fafd', cl);
      ground('#ffffff');
      if (r >= 3) for (i = 0; i < 16; i++) { var fy = Q.y + Q.h * 0.3 + ((r * Q.h * 0.022 + frac(i * 0.7548 + 0.11) * Q.h * 0.62) % (Q.h * 0.62)), fx = Q.x + Q.w * (0.06 + frac(i * 0.618) * 0.88) + Math.sin(r * 0.25 + i) * Q.w * 0.02; ART.flake(c, fx, fy, Q.h * (0.034 + (i % 3) * 0.008), '#ffffff', cl * 1.1); }
    } else if (w === 'windy') {
      ground('#9fd98f');
      for (i = 0; i < 5; i++) { var sxp = Q.x + ((r * Q.w * 0.06 + i * Q.w * 0.31) % (Q.w * 1.3)) - Q.w * 0.1, syp = Q.y + Q.h * (0.14 + i * 0.15); c.strokeStyle = INK; c.lineWidth = cl * 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(sxp - Q.w * 0.18, syp); c.lineTo(sxp, syp); c.arc(sxp, syp - Q.h * 0.035, Q.h * 0.035, PI / 2, -PI * 0.6, true); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = cl * 3; c.beginPath(); c.moveTo(sxp - Q.w * 0.18, syp); c.lineTo(sxp, syp); c.arc(sxp, syp - Q.h * 0.035, Q.h * 0.035, PI / 2, -PI * 0.6, true); c.stroke(); }
      var lx = Q.x + Q.w * (((r * 0.03) + 0.1) % 1.15) - Q.w * 0.05, ly = Q.y + Q.h * 0.55 + Math.sin(r * 0.4) * Q.h * 0.12;
      c.save(); c.translate(lx, ly); c.rotate(r * 0.45); c.beginPath(); c.moveTo(-Q.h * 0.11, 0); c.quadraticCurveTo(0, -Q.h * 0.08, Q.h * 0.11, 0); c.quadraticCurveTo(0, Q.h * 0.08, -Q.h * 0.11, 0); ART.shape(c, '#4cb860', cl * 1.4); c.restore();
    } else if (w === 'thunder' || w === 'lightning') {
      var shake = (w === 'thunder' && r >= 2) ? ((f % 2) ? 5 * s : -5 * s) : 0, ccx = cx + shake;
      ART.cloud(c, ccx - Q.w * 0.12, Q.y + Q.h * 0.36, Q.h * 0.24, '#2f3550', cl); ART.cloud(c, ccx + Q.w * 0.2, Q.y + Q.h * 0.3, Q.h * 0.18, '#3d4460', cl);
      ground('#5f8f6a');
      if (w === 'thunder' && r >= 2) {
        var set = Math.floor(r / 3) % 2, bx = ccx, by = Q.y + Q.h * 0.28;
        for (i = 0; i < 8; i++) { var an = (i / 8) * 2 * PI + (set ? PI / 8 : 0), r0 = Q.h * 0.3, r1 = Q.h * (0.4 + 0.04 * (i % 2)); c.strokeStyle = INK; c.lineWidth = cl * 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(bx + Math.cos(an) * r0 * 1.2, by + Math.sin(an) * r0); c.lineTo(bx + Math.cos(an) * r1 * 1.4, by + Math.sin(an) * r1); c.stroke(); c.strokeStyle = '#ffd84a'; c.lineWidth = cl * 1.5; c.stroke(); }
      }
      if (w === 'lightning') { var bh = Q.h * 0.56, dp = ease(clamp((r - 6) / 6, 0, 1)); if (r >= 6) { c.save(); c.beginPath(); c.rect(Q.x, Q.y, Q.w, gnd - Q.y); c.clip(); ART.bolt(c, cx + Q.w * 0.04, Q.y + Q.h * 0.32 - bh * (1 - dp), bh, '#ffd84a', cl * 1.4); c.restore(); } }
      if (w === 'thunder' && r < 2) { /* a still cloud */ }
    } else if (w === 'rainbow') {
      ground('#9fd98f');
      var cols2 = ['#e4002b', '#f2903f', '#ffd84a', '#5fc06a', '#4a8fe0', '#8a5fd0'], sweep = PI + PI * ease(clamp((r - 3) / 18, 0, 1)), rx = cx, ry = gnd, R0 = slide ? lerp(Q.h * 0.74, Math.min(Q.h * 0.74, Q.w * 0.47), slide) : Q.h * 0.74, bw = R0 * 0.1;
      if (r >= 3) for (i = 0; i < cols2.length; i++) { c.beginPath(); c.arc(rx, ry, R0 - i * bw, PI, sweep); c.strokeStyle = INK; c.lineWidth = bw + cl * 1.6; c.lineCap = 'butt'; c.stroke(); }
      if (r >= 3) for (i = 0; i < cols2.length; i++) { c.beginPath(); c.arc(rx, ry, R0 - i * bw, PI, sweep); c.strokeStyle = cols2[i]; c.lineWidth = bw; c.stroke(); }
      var cp = X.outBack(clamp((r - 16) / 6, 0, 1)); if (r >= 16) { ART.cloud(c, rx - R0 - bw * 0.3, gnd + Q.h * 0.02, Q.h * 0.12 * cp, '#ffffff', cl); ART.cloud(c, rx + R0 - bw * 2, gnd + Q.h * 0.02, Q.h * 0.12 * cp, '#ffffff', cl); }
    } else if (w === 'foggy') {
      ground('#b9c2cc'); [[0.12, 0.35, 0.14], [0.34, 0.25, 0.12], [0.62, 0.4, 0.16], [0.84, 0.3, 0.1]].forEach(function (b) { c.fillStyle = '#a2abb8'; c.fillRect(Q.x + Q.w * b[0], gnd - Q.h * b[1], Q.w * b[2], Q.h * b[1]); });
      for (i = 0; i < 5; i++) { var dir = i % 2 ? -1 : 1, sl = ((r * (1.2 + i * 0.25) * dir * s * 2.2 + i * 90 * s) % (Q.w + 260 * s)); if (sl < 0) sl += Q.w + 260 * s; var fx2 = Q.x + sl - 200 * s, fy = Q.y + Q.h * (0.2 + i * 0.14); c.beginPath(); rr(c, fx2, fy, Q.w * 0.5, Q.h * 0.075, Q.h * 0.04); c.fillStyle = '#f4f5f7'; c.fill(); c.strokeStyle = '#aab3bf'; c.lineWidth = cl * 0.7; c.stroke(); }
    } else if (w === 'hot outside') {
      ground('#e8c27a'); var Rh = Q.h * 0.2; ART.sun(c, Q.x + Q.w * 0.25, Q.y + Q.h * 0.32, Rh, Math.floor(r / 2) * PI / 16, cl, true);
      for (i = 0; i < 4; i++) { var dy = ((r * Q.h * 0.04 + i * 60 * s) % (Q.h * 0.5)); ART.drop(c, Q.x + Q.w * (0.55 + i * 0.1), Q.y + Q.h * 0.25 + dy, Q.h * 0.016, '#4aa3df', cl * 0.7); }
    } else if (w === 'cold outside') {
      ground('#ffffff'); ART.flake(c, Q.x + Q.w * 0.25, Q.y + Q.h * 0.34, Q.h * 0.17, '#6cb8f0', cl * 1.2);
      for (i = 0; i < 8; i++) { var fy2 = Q.y + Q.h * 0.1 + ((r * Q.h * 0.02 + i * 47 * s) % (Q.h * 0.72)); ART.flake(c, Q.x + Q.w * (0.4 + frac(i * 0.618) * 0.55), fy2, Q.h * 0.032, '#ffffff', cl * 1.1); }
    }
    c.restore();
    c.strokeStyle = INK; c.lineWidth = lw * 1.4; c.strokeRect(Q.x, Q.y, Q.w, Q.h);
    if (slide > 0) drawForecast(c, L, P, full);
  }
  /* the paper forecast card beside the window: a row for each number, popping in one at a time */
  function drawForecast(c, L, P, full) {
    var lw = L.lw.mid, rows = P.model.rows, k = P.A.card, w = full.w * 0.42, x = lerp(L.W + 8 * L.s, full.x + full.w - w, k), y = full.y, h = full.h * (L.portrait ? 1 : 0.74), i;   // square: stay above the umbrella and the hops
    c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, x + lw * 2, y + lw * 2, w, h, w * 0.06); c.fill();
    c.fillStyle = '#c99a63'; rr(c, x, y, w, h, w * 0.06); c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.3; c.stroke();
    var pad = w * 0.045, rh = (h - pad * 4) / 3, y0 = y + (h - rows.length * rh - (rows.length - 1) * pad) / 2;
    for (i = 0; i < rows.length; i++) {
      var p = P.A.rows[i]; if (p <= 0) continue;
      var row = rows[i], ry = y0 + i * (rh + pad), rx = x + pad, rw = w - 2 * pad, sc = Math.max(0.05, X.outBack(p));
      c.save(); c.translate(rx + rw / 2, ry + rh / 2); c.scale(sc, sc); c.translate(-rw / 2, -rh / 2);
      c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, lw * 1.4, lw * 1.4, rw, rh, rh * 0.12); c.fill();
      c.fillStyle = '#fffdf8'; rr(c, 0, 0, rw, rh, rh * 0.12); c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
      var is = Math.min(rh * 0.92, rw * 0.36); ART.icon(c, 'wx-' + row.id, rw * 0.02, (rh - is) / 2, is);
      var tx = (is + rw * 0.03 + rw) / 2, tw = rw - is - rw * 0.07;
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
      ART.fitText(c, row.value + '°', tx, rh * 0.4, tw, rh * 0.56);
      ART.fitText(c, row.label, tx, rh * 0.8, tw, rh * 0.2);
      c.restore();
    }
  }

  /* Dibs's own props: sunglasses on the face, an umbrella, a fan, breath puffs, confetti, and the scarf */
  SK.drawGlasses = function (c, look, k) {
    var set = SK.EYE_DEFS[look.kind]; if (!set) return;
    var dy = (1 - Math.min(1, k)) * -26 + (k > 1 ? (k - 1) * 6 : 0);
    c.save(); c.translate(0, dy); c.lineJoin = 'round'; c.lineCap = 'round';
    var es = set.eyes, i;
    if (es.length === 2) { c.strokeStyle = '#1d1a2e'; c.lineWidth = 3; c.beginPath(); c.moveTo(es[0].x + es[0].R, es[0].y); c.lineTo(es[1].x - es[1].R, es[1].y); c.stroke(); c.beginPath(); c.moveTo(es[0].x - es[0].R, es[0].y); c.lineTo(es[0].x - es[0].R - 8, es[0].y - 2); c.moveTo(es[1].x + es[1].R, es[1].y); c.lineTo(es[1].x + es[1].R + 8, es[1].y - 2); c.stroke(); }
    for (i = 0; i < es.length; i++) { var e = es[i], R = e.R * 1.28; c.beginPath(); c.rect(e.x - R, e.y - R * 0.8, R * 2, R * 1.6); c.fillStyle = '#1d1a2e'; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.stroke(); c.fillStyle = '#6a63a8'; c.fillRect(e.x - R * 0.7, e.y - R * 0.55, R * 0.6, R * 0.28); }
    c.restore();
  };
  function headPos(L, look, P) {
    var def = look.def, ht = def.headTop, u = L.u, x = P.charX + (ht[0] - 50) * u * 0.6, y = L.baseY - (def.base - ht[1]) * u;
    return { x: x, y: y, u: u };
  }
  function drawUmbrella(c, L, look, P, k) {
    var h = headPos(L, look, P), u = L.u, R = 44 * u * (0.25 + 0.75 * k), top = h.y - 15 * u, lw = L.lw.mid;
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = lw * 1.7; c.beginPath(); c.moveTo(h.x, top); c.lineTo(h.x, h.y + 22 * u); c.arc(h.x - 6 * u, h.y + 22 * u, 6 * u, 0, PI); c.stroke();
    c.strokeStyle = '#c99a63'; c.lineWidth = lw * 0.7; c.stroke();
    c.beginPath(); c.moveTo(h.x - R, top + 6 * u); c.quadraticCurveTo(h.x - R, top - 30 * u * k, h.x, top - 30 * u * k); c.quadraticCurveTo(h.x + R, top - 30 * u * k, h.x + R, top + 6 * u);
    var sc = R / 3; for (var i = 3; i >= -2; i--) c.quadraticCurveTo(h.x + (i - 0.5) * sc * 0.9 + sc * 0.0, top + 14 * u * k, h.x + (i - 1) * sc, top + 6 * u);
    c.closePath(); c.fillStyle = '#e4002b'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.2; c.stroke();
    c.restore();
  }
  function drawFan(c, L, look, P, r) {
    var h = headPos(L, look, P), u = L.u, lw = L.lw.mid, ang = Math.sin(r * 1.3) * 0.5, px = h.x + L.side * -40 * u, py = h.y + 38 * u;
    c.save(); c.translate(px, py); c.rotate(-0.9 * (L.side) * -1 + ang);
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 30 * u, -PI * 0.95, -PI * 0.05); c.closePath(); c.fillStyle = '#ffd84a'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.1; c.stroke();
    for (var i = 1; i < 6; i++) { var a = -PI * 0.95 + i * PI * 0.9 / 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 30 * u, Math.sin(a) * 30 * u); c.lineWidth = lw * 0.6; c.stroke(); }
    c.restore();
  }
  function drawPuffs(c, L, look, P, r) {
    var h = headPos(L, look, P), u = L.u, lw = L.lw.mid;
    for (var i = 0; i < 3; i++) {
      var age = (r + i * 5) % 15, k = age / 15, x = h.x + L.side * -(14 + 38 * k) * u, y = h.y + 24 * u - 22 * k * u, rad = (3.5 + 7 * k) * u;
      c.beginPath(); c.arc(x, y, rad, 0, 6.2832); c.fillStyle = k > 0.8 ? '#e9f1f8' : '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 0.9; c.stroke();
    }
  }
  var CONF = ['#fff3a8', '#c9edc2', '#c6e0f7', '#e0d0f3', '#f9cddd', '#fddcb2'];
  function drawConfetti(c, W, H, ph, s) {
    for (var i = 0; i < 26; i++) {
      var s1 = ((i * 97) % 101) / 101, s2 = ((i * 53) % 89) / 89, s3 = ((i * 31) % 43) / 43, y = (s2 * 0.4 + ph * 1.1) * H - H * 0.1, x = s1 * W + Math.sin((ph + s3) * 12.56) * W * 0.03, sz = 11 * s * (0.8 + s3 * 0.6);
      c.save(); c.translate(x, y); c.rotate(ph * 6 * (i % 2 ? 1 : -1) + i); c.fillStyle = CONF[i % CONF.length]; c.strokeStyle = INK; c.lineWidth = Math.max(1.2, 1.5 * s); c.fillRect(-sz / 2, -sz * 0.3, sz, sz * 0.6); c.strokeRect(-sz / 2, -sz * 0.3, sz, sz * 0.6); c.restore();
    }
  }

  /* the title card that opens and closes every clip: a paper sheet that rolls up (and down at the end) */
  function drawCard(c, L, P) {
    var cov = P.cover; if (cov <= 0) return;
    var W = L.W, H = L.H, y0 = -(1 - cov) * H, lw = L.lw;
    c.save(); c.translate(0, y0);
    c.fillStyle = 'rgba(42,35,80,0.3)'; c.fillRect(0, H, W, 6 * L.s);
    c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#c99a63'; c.fillRect(0, H - 9 * L.s, W, 9 * L.s); c.fillStyle = INK; c.fillRect(0, H - 3 * L.s, W, 3 * L.s);
    var tile = { label: SK.CI_PARTS.filter(function (p) { return p[0] === P.part; })[0][1].toLowerCase(), color: BLUE, icon: { day: 'cal', month: 'cal', year: 'cal', weather: 'sun', temp: 'hot', attend: 'check' }[P.part], arg: { day: 2, month: 11, year: 3 }[P.part] };
    var ts = Math.min(W * 0.4, H * 0.22); drawVTile(c, tile, W / 2 - ts / 2, H * 0.3 - ts * 0.3, ts, ts, 0, { mid: lw.mid * 1.4, heavy: lw.heavy * 1.4, drop: 2.2 * L.s });
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    var words = P.model.question.split(' '), lines = [], cur = '', i; c.font = '700 ' + W * 0.1 + 'px ' + FONT;
    for (i = 0; i < words.length; i++) { var t2 = cur ? cur + ' ' + words[i] : words[i]; if (cur && c.measureText(t2).width > W * 0.84) { lines.push(cur); cur = words[i]; } else cur = t2; }
    lines.push(cur); lines.forEach(function (ln, k) { c.fillText(ln, W / 2, H * 0.55 + k * W * 0.125); });
    c.restore();
  }

  function drawProp(c, L, P) {
    var part = P.part;
    c.save();
    if (part === 'day') drawDayProp(c, L, P); else if (part === 'month') drawMonthProp(c, L, P); else if (part === 'year') drawYearProp(c, L, P); else if (part === 'weather') drawWeatherProp(c, L, P); else if (part === 'temp') drawThermoProp(c, L, P); else drawPocketProp(c, L, P);
    c.restore();
  }
  /* draws one picture of the check-in. looks = {plain, scarf} */
  SK.drawCheckin = function (cv, W, H, looks, P, st) {
    var c = cv.getContext('2d'), L = P.L, look = (P.A && P.scarfOn(looks)) ? (looks.scarf || looks.plain) : looks.plain;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    var tr = st.backdrop === 'none';
    if (!tr) SK.drawBackdrop(c, W, H, st.backdrop || 'classroom', { bare: true });
    drawProp(c, L, P);
    drawTablet(c, L, P, st);
    if (P.D.confetti >= 0) drawConfetti(c, W, H, P.D.confetti, L.s);
    if (look) SK.drawModel(c, W, H, look, P.scene, P.charX, L.baseY, L.u, st);
    if (look && P.D.umbrella > 0) drawUmbrella(c, L, look, P, P.D.umbrella);
    if (look && P.D.fan) drawFan(c, L, look, P, P.A.r);
    if (look && P.D.puffs) drawPuffs(c, L, look, P, P.A.r);
    if (!tr) drawCard(c, L, P);
  };

  /* handles for the Segments mode (js/sk-seg.js); the check-in itself is unchanged */
  SK.ciKit = { newD: newD, sideWing: sideWing, bothWings: bothWings, hop: hop, drawVTile: drawVTile, drawTablet: drawTablet, drawConfetti: drawConfetti, drawChrome: drawChrome, drawUmbrella: drawUmbrella, drawFan: drawFan, drawPuffs: drawPuffs, TS: TS, BEAT: BEAT };
  // which look to draw: the scarf one once it is put on
  var ciState0 = SK.ciState;
  SK.ciState = function (model, L, t, o) { var P = ciState0(model, L, t, o); P.scarfOn = function (looks) { return !!(P.D.scarf && looks && looks.scarf); }; return P; };

  /* ---------- the whole check-in video ----------
     One title card at the start and one at the end. In between, the backdrop and the character stay put: the question slides across a paper banner,
     the tablet stays and only its screen dissolves to the next page, the last answer's picture slides out while the next one slides in,
     and the character looks over at the board. Times are counted in 12ths of a second; the slides and dissolves move on every video frame,
     the poses still step 12 a second. */
  var W_HOLD = 14, W_ROLL = 6, W_TR = 7, W_END = 12, W_LEAD = 2;
  SK.ciWhole = function (models) {
    var at = W_HOLD + W_ROLL, segs = models.map(function (m, i) {
      var a = TS - W_LEAD, b = rs(m) + rlen(m) + W_END, sg = { m: m, a: a, b: b, at: at };
      at += b - a + (i < models.length - 1 ? W_TR : 0); return sg;
    });
    return { segs: segs, outro: at, frames: at + W_ROLL + W_HOLD, seconds: (at + W_ROLL + W_HOLD) / FPS };
  };
  /* what is on screen at time t (seconds): {i: part, tr: null or 0..1 through the change to the next part, cover: the title card, moving: redraw every video frame} */
  function wholeAt(plan, t) {
    var g = clamp(t * FPS, 0, plan.frames - 0.001), i = 0, segs = plan.segs, tr = null, cover = 0;
    while (i < segs.length - 1 && g >= segs[i + 1].at) i++;
    var end = segs[i].at + (segs[i].b - segs[i].a);
    if (i < segs.length - 1 && g >= end) tr = clamp((g - end) / W_TR, 0, 1);
    if (g < W_HOLD) cover = 1; else if (g < W_HOLD + W_ROLL) cover = 1 - ease((g - W_HOLD) / W_ROLL);
    else if (g >= plan.outro + W_ROLL) cover = 1; else if (g >= plan.outro) cover = ease((g - plan.outro) / W_ROLL);
    return { g: g, i: i, tr: tr, cover: cover, moving: tr !== null || (cover > 0 && cover < 1) };
  }
  SK.ciWholeKey = function (plan, t) { var a = wholeAt(plan, t); return a.moving ? 't' + t.toFixed(4) : 'f' + Math.floor(a.g + 1e-6); };

  function drawTitle(c, L, ci, cover, reduced) {
    if (cover <= 0) return;
    var W = L.W, H = L.H, lw = L.lw, d = dateInfo(ci, 0).d;
    c.save();
    if (reduced) c.globalAlpha = cover; else c.translate(0, -(1 - cover) * H);
    c.fillStyle = 'rgba(42,35,80,0.3)'; c.fillRect(0, H, W, 6 * L.s);
    c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#c99a63'; c.fillRect(0, H - 9 * L.s, W, 9 * L.s); c.fillStyle = INK; c.fillRect(0, H - 3 * L.s, W, 3 * L.s);
    var ts = Math.min(W * 0.4, H * 0.22); drawVTile(c, { label: 'today', color: BLUE, icon: 'today' }, W / 2 - ts / 2, H * 0.3 - ts * 0.3, ts, ts, 0, { mid: lw.mid * 1.4, heavy: lw.heavy * 1.4, drop: 2.2 * L.s });
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    ART.fitText(c, 'Morning', W / 2, H * 0.53, W * 0.86, W * 0.13);
    ART.fitText(c, 'check-in', W / 2, H * 0.53 + W * 0.15, W * 0.86, W * 0.13);
    ART.fitText(c, ART.DAYS[d.getDay()] + ', ' + SK.CI_MONTHS[d.getMonth()] + ' ' + d.getDate(), W / 2, H * 0.53 + W * 0.33, W * 0.86, W * 0.065);
    c.restore();
  }
  function drawBanner(c, L, text, dx, alpha) {
    var B = L.banner, lw = L.lw.mid;
    c.save(); c.translate(dx, 0); c.globalAlpha = alpha;
    c.fillStyle = 'rgba(42,35,80,0.28)'; rr(c, B.x + lw * 2.4, B.y + lw * 2.4, B.w, B.h, B.h * 0.16); c.fill();
    c.fillStyle = '#c99a63'; rr(c, B.x + lw, B.y + lw, B.w, B.h, B.h * 0.16); c.fill();
    c.fillStyle = '#fbf6ea'; rr(c, B.x, B.y, B.w, B.h, B.h * 0.16); c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 1.3; c.stroke();
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; ART.fitText(c, text, B.x + B.w / 2, B.y + B.h * 0.53, B.w * 0.9, B.h * 0.46);
    c.restore();
  }
  /* the character and what goes with it (glasses are in the scene; the umbrella, fan, breath puffs and scarf are separate pieces) */
  function drawActor(c, W, H, L, looks, fig, st) {
    var look = looks.plain; if (!look) return;
    if (fig.scarf >= 0.999 && looks.scarf) look = looks.scarf;
    SK.drawModel(c, W, H, look, fig.scene, fig.P.charX, L.baseY, L.u, st);
    if (fig.scarf > 0 && fig.scarf < 0.999 && looks.scarf) {   // the scarf comes off (or goes on) softly
      var sv = SK.workCanvas('ciscarf' + W + 'x' + H, W, H); SK.drawModel(sv.getContext('2d'), W, H, looks.scarf, fig.scene, fig.P.charX, L.baseY, L.u, st);
      c.save(); c.globalAlpha = fig.scarf; c.drawImage(sv, 0, 0); c.restore();
    }
    if (fig.umbrella > 0) drawUmbrella(c, L, look, fig.P, fig.umbrella);
    if (fig.fan > 0) { c.save(); c.globalAlpha = fig.fan; drawFan(c, L, look, fig.P, fig.r); c.restore(); }
    if (fig.puffs > 0) { c.save(); c.globalAlpha = fig.puffs; drawPuffs(c, L, look, fig.P, fig.r); c.restore(); }
  }
  function figure(P) { return { P: P, scene: P.scene, scarf: P.D.scarf ? 1 : 0, umbrella: P.D.umbrella, fan: P.D.fan ? 1 : 0, puffs: P.D.puffs ? 1 : 0, r: P.A.r }; }
  /* from the end of one answer to the start of the next: the pose eases over, and the character takes a small look at the board on the way */
  function between(a, b, k, L, reduced) {
    var sc = X.base(), e = ease(k), look = reduced ? 0 : Math.sin(k * PI), key, sa = a.scene, sb = b.scene;
    for (key in sa.pose) sc.pose[key] = lerp(sa.pose[key], sb.pose[key] || 0, e);
    sc.sx = lerp(sa.sx, sb.sx, e); sc.sy = lerp(sa.sy, sb.sy, e); sc.dy = lerp(sa.dy, sb.dy, e); sc.jit = lerp(sa.jit, 0, Math.min(1, k * 2));
    sc.pose.head += -6 * look * (L.side < 0 ? 1 : -1); sc.pose.lean += 2.5 * look * L.side; if (look > 0.4) sc.pose.look = L.side;
    var eyes = {}, src = k < 0.5 ? sa.eyes : sb.eyes; for (key in src) eyes[key] = src[key];
    if (look > 0.4) { eyes.pupilDX = L.side * 0.8; eyes.pupilDY = -0.35; }
    sc.eyes = eyes;
    if (sa.glasses && k < 0.7) sc.glasses = sa.glasses * (1 - ease(k / 0.7));
    if (sa.emote && k < 0.5) sc.emote = { id: sa.emote.id, k: 1, s: sa.emote.s * (1 - ease(k * 2) * 0.9), y: sa.emote.y };
    var A = figure(a), B = figure(b), out = 1 - ease(clamp(k / 0.6, 0, 1));
    return { P: a, scene: sc, scarf: lerp(A.scarf, B.scarf, e), umbrella: A.umbrella * out, fan: A.fan * out, puffs: A.puffs * out, r: A.r };
  }
  /* one picture of the whole video at time t. looks = {plain, scarf}. o.reduced: no slides or rolls, only soft fades */
  SK.drawWhole = function (cv, W, H, looks, plan, t, st, o) {
    o = o || {};
    var c = cv.getContext('2d'), L = SK.ciLayout(W, H, true), w = wholeAt(plan, t), sg = plan.segs[w.i], idle = Math.floor(w.g + 1e-6), reduced = !!o.reduced;
    function state(s, frame, blink) { return SK.ciState(s.m, L, (frame + 0.02) / FPS, { look: looks.plain && { def: looks.plain.def }, raw: true, idle: idle, blink: blink }); }
    var frame = Math.min(sg.b - 1, sg.a + Math.max(0, idle - sg.at)), P, nx = null, fig;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    SK.drawBackdrop(c, W, H, st.backdrop || 'classroom', { bare: true });
    if (w.tr === null) {
      P = state(sg, frame); fig = figure(P);
      drawProp(c, L, P);
      drawBanner(c, L, sg.m.question, 0, 1);
      drawTablet(c, L, P, st);
      if (P.D.confetti >= 0) drawConfetti(c, W, H, P.D.confetti, L.s);
    } else {
      var k = w.tr, sec = k * W_TR / FPS, next = plan.segs[w.i + 1], end = sg.at + sg.b - sg.a;
      var step = clamp((idle - Math.round(end) + 1) / W_TR, 0, 1), blink = step > 0.3 && step < 0.72 ? (step > 0.4 && step < 0.6 ? 0 : 0.45) : undefined;
      var moving = state(sg, sg.b + (idle - Math.round(end)));   // the old picture keeps moving while it leaves
      P = state(sg, sg.b - 1, blink); nx = state(next, next.a, blink);
      // the pictures: the old one slides off and fades, the new one comes in over it
      var tot = W_TR / FPS, out = ease(clamp(sec / (tot * 0.7), 0, 1)), inn = ease(clamp((sec - tot * 0.3) / (tot * 0.7), 0, 1)), far = reduced ? 0 : L.P.w * 0.4;
      var piece = function (name, state1, dx, alpha) {
        if (alpha <= 0.005) return;
        var wc = SK.workCanvas(name + W + 'x' + H, W, H); drawProp(wc.getContext('2d'), L, state1);
        c.save(); c.globalAlpha = alpha; c.drawImage(wc, dx, 0); c.restore();
      };
      piece('ciold', moving, -far * out, 1 - out);
      piece('cinew', nx, far * (1 - inn), inn);
      var b = ease(clamp(sec / 0.5, 0, 1));
      if (reduced) { drawBanner(c, L, sg.m.question, 0, 1 - b); drawBanner(c, L, next.m.question, 0, b); }
      else { drawBanner(c, L, sg.m.question, -b * W, 1); drawBanner(c, L, next.m.question, (1 - b) * W, 1); }
      // the tablet stays; its new page dissolves in over the old one
      drawTablet(c, L, P, st);
      var mix = ease(clamp((sec - 0.14) / 0.3, 0, 1));
      if (mix > 0) {
        var tv = SK.workCanvas('cipage' + W + 'x' + H, W, H), tc = tv.getContext('2d'), S = L.S;
        tc.save(); rr(tc, S.x, S.y, S.w, S.h, L.W * 0.02); tc.clip(); tc.fillStyle = PAGE; tc.fillRect(S.x, S.y, S.w, S.h); drawChrome(tc, L, nx); tc.restore();
        c.save(); c.globalAlpha = mix; c.drawImage(tv, 0, 0); c.restore();
      }
      fig = between(P, nx, step, L, reduced);
    }
    drawActor(c, W, H, L, looks, fig, st);
    drawTitle(c, L, sg.m.ci, w.cover, reduced);
  };
})();
