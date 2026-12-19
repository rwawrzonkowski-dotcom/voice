/* DIBS Episode Engine: the typed script. A short script of plain lines turns into puppet frames: the same PP.FIELDS numbers a live take has,
   30 frames a second, so PP.drawFrame plays and exports them exactly like a take. Ported from the useful parts of the old Movie Maker script language.
   Plain ES5 in an IIFE. Nothing is fetched. It needs only PP.FIELDS, DP.PUPPETS and (for the off-stage spots) PP.sizeFor / PP.unitFor; the rest has fallbacks, so it runs under Node too.

   The lines (blank lines and lines that start with # are ignored; names are the puppet names, any case):
     Dibs: Hello there!            speech: the mouth flaps through the syllables for about 2.6 words a second (at least 0.8 s)
     Dibs & Wacker: Hi!            both speak at the same time
     Dibs walks to left|center|right|Wacker      walks (walk steps and eased x)
     Dibs enters from left|right   walks in from off stage (not on stage before that)
     Dibs exits left|right         walks off stage (gone after that)
     Dibs hops   Dibs waves   Dibs turns around   Dibs looks at Wacker
     Dibs feels love|mad|laugh|confused|sad      an emote
     Hold 2                        wait two seconds
     Camera: wide|medium|close [on Dibs]
     Caption: words on screen      (Caption: off clears it)
   Lines run one after another; the only way to do two things at once is & (names before a verb, or before the colon of a speech line).

   API:
     EP.script.parse(text, castKinds) -> { lines: [line], warnings: [{ line, msg }], cast: [{ kind, color }] }
        castKinds: optional array of kinds ('dibs') or { kind, color }; without it every puppet may be used and the cast is whoever the script names.
        line = { n (line number, from 1), raw, type: 'say'|'walk'|'enter'|'exit'|'hop'|'wave'|'look'|'turn'|'emote'|'hold'|'camera'|'caption', who: [kinds], ... }
     EP.script.bake(parsed, opts) -> { fps: 30, n, aspect, duration, slots: [{ kind, color, data: [[PP.FIELDS numbers]], vis: [0|1 per frame] }],
        camera: [{ framing, target }] one per frame (target is a kind or null), captions: [{ start, end, text }] seconds,
        speech: [{ slot, kind, start, end, text, line }] seconds }
        opts: { aspect: '9:16' | '16:9' (default '9:16', decides where off stage is), tail: seconds after the last line (default 0.6),
                voices: { <line number>: { dur: seconds, mouth: Float32Array of mouth values per frame from the line start } } so a line with a voice clip lasts as long as the clip
                and the mouth follows it (see mouthFromVoice) }
        Puppets that have not entered yet, or have left, stand off stage (x beyond -1..1; PP.place allows up to 6), so data alone is a valid take.
     EP.script.takeOf(baked, extra) -> a PP take { fps, n, aspect, backdrop, slots: [{ kind, color, data }], voice: null } plus any fields in extra (set, backdrop, voice ...)
     EP.script.frameOf(baked, i) -> { t, slots: [{ kind, color, ps }], framing, target, caption } for PP.drawFrame(ctx, W, H, f, null, { set, framing: f.framing }).
        Puppets off stage are left out and the camera target comes first (the close framing follows the first puppet).
     EP.script.mouthFromVoice(audioBuffer, n) -> Float32Array(n) mouth 0..1 per frame (a smoothed loudness envelope; audioBuffer may also be { sampleRate, data|l })
     EP.script.names(castKinds) -> the names the script accepts, for help text
     EP.script.EXAMPLE -> a short working script */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {};
  var SC = EP.script = {};
  var FPS = 30, WPS = 2.6, MIN_SAY = 0.8, SAY_GAP = 0.2;
  var FALLBACK_FIELDS = ['x', 'z', 'face', 'head', 'look', 'px', 'py', 'lid', 'mouth', 'wa', 'wb', 'hop', 'ph', 'walk', 'lean', 'bend', 'em', 'emt', 'lift', 'spin'];
  var EMOTE_IDS = { love: 'heart', heart: 'heart', mad: 'steam', angry: 'steam', laugh: 'laugh', happy: 'laugh', confused: 'question', sad: 'tears' };
  var EMOTE_LIST = ['heart', 'steam', 'laugh', 'question', 'tears'];
  var FRAMINGS = ['wide', 'medium', 'close'];

  function fields() { return (window.PP && window.PP.FIELDS) || FALLBACK_FIELDS; }
  function emoteList() { return (window.PP && window.PP.EMOTES) || EMOTE_LIST; }
  function puppets() { return (window.DP && window.DP.PUPPETS) || {}; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smoothstep(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  /* ---------- names ---------- */
  function castOf(castKinds) {
    var all = puppets(), list = [], seen = {};
    (castKinds || []).forEach(function (c) {
      var k = typeof c === 'string' ? c : c && c.kind;
      if (k && all[k] && !seen[k]) { seen[k] = 1; list.push({ kind: k, color: (c && c.color) || 0 }); }
    });
    return list;
  }
  function nameTable(castKinds) {
    var all = puppets(), t = {}, limited = castKinds && castKinds.length ? castOf(castKinds) : null, k;
    function add(kind) { t[kind.toLowerCase()] = kind; if (all[kind] && all[kind].name) t[String(all[kind].name).toLowerCase()] = kind; }
    if (limited) limited.forEach(function (c) { add(c.kind); });
    else for (k in all) add(k);
    return t;
  }
  SC.names = function (castKinds) {
    var all = puppets(), l = castKinds && castKinds.length ? castOf(castKinds).map(function (c) { return c.kind; }) : Object.keys(all);
    return l.map(function (k) { return all[k] && all[k].name || k; });
  };

  /* ---------- the parser ---------- */
  function splitNames(s) { return s.split(/\s*(?:&|,|\band\b)\s*/i).filter(function (x) { return x; }); }
  function words(s) { var m = String(s).match(/[A-Za-z0-9\u00c0-\u024f']+/g); return m ? m.length : 0; }

  SC.parse = function (text, castKinds) {
    var lines = [], warnings = [], cast = castOf(castKinds), table = nameTable(castKinds), fixed = !!(castKinds && castKinds.length);
    var src = String(text == null ? '' : text).split(/\r\n|\r|\n/), i;
    function warn(n, msg) { warnings.push({ line: n, msg: 'Line ' + n + ': ' + msg }); }
    function useKind(k) { if (!cast.some(function (c) { return c.kind === k; })) cast.push({ kind: k, color: 0 }); }
    function who(n, s) {
      var names = splitNames(s), out = [], bad = null;
      names.forEach(function (nm) {
        var k = table[nm.toLowerCase().replace(/^the\s+/, '')];
        if (k) { if (out.indexOf(k) < 0) out.push(k); } else if (!bad) bad = nm;
      });
      if (bad || !out.length) {
        var known = SC.names(castKinds).join(', ');
        warn(n, 'I do not know "' + (bad || s) + '"' + (fixed ? ' in this shot' : '') + '. The names I know are ' + known + '.');
        return null;
      }
      out.forEach(useKind);
      return out;
    }
    for (i = 0; i < src.length; i++) {
      var n = i + 1, raw = src[i], t = raw.trim(), m;
      if (!t || t.charAt(0) === '#') continue;
      /* Hold 2 */
      if ((m = /^hold\b\s*(.*)$/i.exec(t))) {
        var sec = parseFloat(m[1]);
        if (!(sec > 0) || sec > 600) { warn(n, '"Hold" needs a number of seconds, like Hold 2.'); continue; }
        lines.push({ n: n, raw: raw, type: 'hold', who: [], secs: sec }); continue;
      }
      /* Camera: wide */
      if ((m = /^camera\s*:\s*(.*)$/i.exec(t))) {
        var cm = /^(wide|medium|close)(?:\s+(?:on|at|follows?|following)\s+(.+))?$/i.exec(m[1].trim());
        if (!cm) { warn(n, 'The camera can be wide, medium or close, like "Camera: close on Dibs".'); continue; }
        var tg = null;
        if (cm[2]) { tg = table[cm[2].trim().toLowerCase()]; if (!tg) { warn(n, 'I do not know who "' + cm[2].trim() + '" is for the camera. The names I know are ' + SC.names(castKinds).join(', ') + '.'); continue; } useKind(tg); }
        lines.push({ n: n, raw: raw, type: 'camera', who: [], framing: cm[1].toLowerCase(), target: tg }); continue;
      }
      /* Caption: words */
      if ((m = /^caption\s*:\s*(.*)$/i.exec(t))) {
        var ct = m[1].trim();
        lines.push({ n: n, raw: raw, type: 'caption', who: [], text: /^(off|none|clear)$/i.test(ct) || !ct ? null : ct }); continue;
      }
      /* Dibs: words */
      if ((m = /^([^:]+?)\s*:\s*(.+)$/.exec(t))) {
        var w = who(n, m[1]);
        if (w) lines.push({ n: n, raw: raw, type: 'say', who: w, text: m[2].trim(), words: words(m[2]) });
        continue;
      }
      /* Dibs walks to ... */
      if ((m = /^(.+?)\s+(walks?|enters?|exits?|hops?|waves?|looks?|turns?|feels?)\b\s*(.*)$/i.exec(t))) {
        var verb = m[2].toLowerCase().replace(/s$/, ''), rest = m[3].trim().replace(/[.!]+$/, ''), subj = who(n, m[1]), rm;
        if (!subj) continue;
        if (verb === 'walk') {
          rm = /^(?:to\s+)?(?:the\s+)?(.+)$/i.exec(rest);
          var to = rm && rm[1].toLowerCase();
          if (!to) { warn(n, 'Where does it walk? Try "' + m[1] + ' walks to left", center, right, or another name.'); continue; }
          if (to === 'centre' || to === 'middle') to = 'center';
          if (to !== 'left' && to !== 'center' && to !== 'right') {
            var other = table[to];
            if (!other) { warn(n, 'I do not know where "' + rm[1] + '" is. Walk to left, center, right, or one of ' + SC.names(castKinds).join(', ') + '.'); continue; }
            useKind(other); to = other;
          }
          lines.push({ n: n, raw: raw, type: 'walk', who: subj, to: to, toKind: to !== 'left' && to !== 'center' && to !== 'right' }); continue;
        }
        if (verb === 'enter') {
          rm = /^(?:from\s+)?(?:the\s+)?(left|right)$/i.exec(rest);
          if (!rm) { warn(n, 'Enter from which side? Try "' + m[1] + ' enters from left" or right.'); continue; }
          lines.push({ n: n, raw: raw, type: 'enter', who: subj, side: rm[1].toLowerCase() }); continue;
        }
        if (verb === 'exit') {
          rm = /^(?:to\s+)?(?:the\s+)?(left|right)?$/i.exec(rest);
          if (!rm) { warn(n, 'Exit to which side? Try "' + m[1] + ' exits left" or right.'); continue; }
          lines.push({ n: n, raw: raw, type: 'exit', who: subj, side: rm[1] ? rm[1].toLowerCase() : null }); continue;
        }
        if (verb === 'hop' || verb === 'wave') { lines.push({ n: n, raw: raw, type: verb === 'hop' ? 'hop' : 'wave', who: subj }); continue; }
        if (verb === 'turn') {
          if (rest && !/^around$/i.test(rest)) { warn(n, 'Try "' + m[1] + ' turns around".'); continue; }
          lines.push({ n: n, raw: raw, type: 'turn', who: subj }); continue;
        }
        if (verb === 'look') {
          rm = /^at\s+(?:the\s+)?(.+)$/i.exec(rest);
          var at = rm && table[rm[1].toLowerCase()];
          if (!at) { warn(n, 'Look at whom? Try "' + m[1] + ' looks at ' + (SC.names(castKinds)[0] || 'Dibs') + '".'); continue; }
          useKind(at); lines.push({ n: n, raw: raw, type: 'look', who: subj, at: at }); continue;
        }
        if (verb === 'feel') {
          var em = EMOTE_IDS[rest.toLowerCase()];
          if (!em) { warn(n, 'I know these feelings: love, mad, laugh, confused, sad. Try "' + m[1] + ' feels love".'); continue; }
          lines.push({ n: n, raw: raw, type: 'emote', who: subj, emote: em }); continue;
        }
      }
      warn(n, 'I did not understand "' + (t.length > 40 ? t.slice(0, 40) + '...' : t) + '". Start with a name and a colon to speak (Dibs: Hello!), or a name and a word like walks, hops, waves.');
    }
    return { lines: lines, warnings: warnings, cast: cast };
  };

  /* ---------- the sound of speech ---------- */
  function syllables(word) {
    var w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 1;
    var m = w.match(/[aeiouy]+/g), n = m ? m.length : 1;
    if (n > 1 && /[^aeiouy]e$/.test(w) && !/le$/.test(w)) n--;
    return Math.max(1, n);
  }
  function hash(a, b) { var v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }
  /* mouth values for a spoken line, one per frame from its start */
  function speechMouth(text, dur, seed) {
    var ws = String(text).split(/\s+/).filter(function (x) { return x; }), units = [], i, j, s, total = 0, nf = Math.ceil(dur * FPS) + 1, out = new Float32Array(nf);
    ws.forEach(function (wd, wi) {
      s = syllables(wd);
      for (j = 0; j < s; j++) units.push({ open: true, w: 1, a: 0.5 + 0.45 * hash(wi * 7 + j, seed) });
      units.push({ open: false, w: /[,.;:!?]$/.test(wd) ? 0.9 : 0.3 });   // a gap between words, longer after punctuation
    });
    units.forEach(function (u) { total += u.w; });
    var T = Math.max(0.1, dur - 0.1), ut = T / (total || 1), pos = 0;
    var starts = units.map(function (u) { var st = pos; pos += u.w * ut; return st; });
    var f, t, k;
    for (f = 0; f < nf; f++) {
      t = f / FPS; k = 0;
      /* binary search would do; the lists are short */
      for (i = 0; i < units.length; i++) { if (t >= starts[i]) k = i; else break; }
      var u = units[k];
      if (t >= T || !u || !u.open) { out[f] = 0; continue; }
      var q = (t - starts[k]) / (u.w * ut);
      out[f] = u.a * Math.pow(Math.sin(Math.PI * clamp(q, 0, 1)), 0.6);
    }
    return out;
  }

  /* ---------- the stage ---------- */
  function stageSize(aspect) {
    var PP = window.PP;
    if (PP && PP.sizeFor) return PP.sizeFor(aspect);
    return aspect === '16:9' ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 };
  }
  /* the x that puts a puppet fully off stage on a side (-1 left, 1 right): the middle of its card is half a stage plus most of a puppet away */
  function offstageX(side, aspect) {
    var sz = stageSize(aspect), PP = window.PP, u = PP && PP.unitFor ? PP.unitFor(sz.w, sz.h) : Math.min(sz.w * 0.62, sz.h * 0.5) / 100;
    var range = Math.max(1, sz.w / 2 - 45 * u);
    return side * (sz.w / 2 + 62 * u) / range;
  }
  function homeXs(n) {
    if (n === 1) return [0];
    var out = [], i, span = n === 2 ? 0.5 : 0.8;
    for (i = 0; i < n; i++) out.push(-span + 2 * span * i / (n - 1));
    return out;
  }

  /* ---------- baking ---------- */
  SC.bake = function (parsed, opts) {
    opts = opts || {};
    var aspect = opts.aspect === '16:9' ? '16:9' : '9:16', tail = opts.tail == null ? 0.6 : opts.tail, voices = opts.voices || {};
    var cast = parsed.cast.slice(), nS = cast.length, idx = {}, s, i, k;
    cast.forEach(function (c, j) { idx[c.kind] = j; });
    var homes = homeXs(nS), sched = [], ev = [];
    var firstEnter = {};                                            // a puppet whose first line is "enters" starts off stage
    parsed.lines.forEach(function (L) { L.who.forEach(function (kd) { if (!(kd in firstEnter)) firstEnter[kd] = (L.type === 'enter' ? L.side : false); }); if (L.type === 'walk' && L.toKind && !(L.to in firstEnter)) firstEnter[L.to] = false; });
    for (s = 0; s < nS; s++) {
      var side0 = firstEnter[cast[s].kind];
      var x0 = side0 ? offstageX(side0 === 'left' ? -1 : 1, aspect) : homes[s];
      sched.push({ x: x0, face: homes[s] < 0 ? 1 : (homes[s] > 0 ? -1 : -1), vis: !side0, home: homes[s] });
      ev.push([]);
    }
    var t = 0, camEv = [], capEv = [], speech = [];
    /* on stage a puppet crosses half the stage in a second; the part of a walk that is off stage is covered 6 times faster */
    function walkTime(a, b) {
      var lo = Math.min(a, b), hi = Math.max(a, b), on = Math.max(0, Math.min(hi, 1) - Math.max(lo, -1));
      return clamp(on / 0.5 + (hi - lo - on) / 3, 0.6, 8);
    }
    function moveTo(si, x1, t0, extraFace) {
      var st = sched[si], dir = x1 > st.x ? 1 : -1, dur = walkTime(st.x, x1);
      if (Math.abs(x1 - st.x) < 0.02) return 0;
      ev[si].push({ type: 'move', t0: t0, t1: t0 + dur, x0: st.x, x1: x1, face: dir });
      st.x = x1; st.face = dir; if (extraFace) st.face = extraFace;
      return dur;
    }
    parsed.lines.forEach(function (L) {
      var adv = 0, d, si, j;
      switch (L.type) {
        case 'hold': adv = L.secs; break;
        case 'camera': camEv.push({ t: t, framing: L.framing, target: L.target }); break;
        case 'caption': capEv.push({ t: t, text: L.text }); break;
        case 'say': {
          var v = voices[L.n], dur = v && v.dur > 0 ? v.dur : Math.max(MIN_SAY, L.words / WPS);
          L.who.forEach(function (kd) {
            si = idx[kd];
            var mouth = v && v.mouth ? v.mouth : speechMouth(L.text, dur, si + 1);
            ev[si].push({ type: 'say', t0: t, t1: t + dur, mouth: mouth });
            speech.push({ slot: si, kind: kd, start: t, end: t + dur, text: L.text, line: L.n });
          });
          adv = dur + SAY_GAP; break;
        }
        case 'walk':
          L.who.forEach(function (kd) {
            si = idx[kd]; var x1, st = sched[si];
            if (!st.vis) { st.vis = true; ev[si].push({ type: 'vis', t0: t, v: 1 }); }
            if (L.to === 'left') x1 = -0.7; else if (L.to === 'right') x1 = 0.7; else if (L.to === 'center') x1 = 0;
            else {
              var o = sched[idx[L.to]], dirTo = o.x >= st.x ? 1 : -1;
              x1 = clamp(o.x - dirTo * 0.45, -1, 1);
              if (L.to === kd) x1 = st.x;
            }
            d = moveTo(si, x1, t); if (!d) d = 0.3;
            adv = Math.max(adv, d);
          });
          adv = adv + 0.1; break;
        case 'enter':
          L.who.forEach(function (kd) {
            si = idx[kd]; var st = sched[si], ox = offstageX(L.side === 'left' ? -1 : 1, aspect);
            if (st.vis && Math.abs(st.x - ox) > 0.5) { /* already on stage: walk out of view first is not wanted; just place at the edge */ }
            st.x = ox; ev[si].push({ type: 'place', t0: t, x: ox }); ev[si].push({ type: 'vis', t0: t, v: 1 }); st.vis = true;
            d = moveTo(si, st.home, t); adv = Math.max(adv, d || 0.3);
          });
          adv += 0.1; break;
        case 'exit':
          L.who.forEach(function (kd) {
            si = idx[kd]; var st = sched[si], sd = L.side || (st.x < 0 ? 'left' : 'right'), ox = offstageX(sd === 'left' ? -1 : 1, aspect);
            d = moveTo(si, ox, t); adv = Math.max(adv, d || 0.3); st.vis = false;
            ev[si].push({ type: 'vis', t0: t + d, v: 0 });
          });
          adv += 0.1; break;
        case 'hop': L.who.forEach(function (kd) { ev[idx[kd]].push({ type: 'hop', t0: t, t1: t + 0.75 }); }); adv = 0.85; break;
        case 'wave': L.who.forEach(function (kd) { ev[idx[kd]].push({ type: 'wave', t0: t, t1: t + 1.6 }); }); adv = 1.7; break;
        case 'turn': L.who.forEach(function (kd) { ev[idx[kd]].push({ type: 'turn', t0: t, t1: t + 0.6 }); }); adv = 0.7; break;
        case 'emote': L.who.forEach(function (kd) { ev[idx[kd]].push({ type: 'emote', t0: t, t1: t + 2.3, id: emoteList().indexOf(L.emote) + 1 }); }); adv = 1.5; break;
        case 'look':
          L.who.forEach(function (kd) {
            si = idx[kd]; var st = sched[si], o = sched[idx[L.at]], dir = o.x >= st.x ? 1 : -1;
            ev[si].push({ type: 'look', t0: t, v: dir }); st.face = dir;
          });
          adv = 0.4; break;
      }
      t += adv;
      void j;
    });
    var total = t, lastEnd = 0;
    ev.forEach(function (l) { l.forEach(function (e) { var en = e.t1 || e.t0; if (en > lastEnd) lastEnd = en; }); });
    total = Math.max(total, lastEnd) + tail; total = Math.max(total, 1);
    var n = Math.ceil(total * FPS);
    /* off stage spots are used while a puppet is not there */
    var F = fields(), fi = {}; F.forEach(function (f, j) { fi[f] = j; });
    var slots = [];
    for (s = 0; s < nS; s++) slots.push({ kind: cast[s].kind, color: cast[s].color || 0, data: new Array(n), vis: new Array(n) });
    /* automatic blinks: a blink every 2.2 to 5.4 seconds, a little different for each puppet */
    var blinks = cast.map(function (c, j) { var arr = [], tt = 1.0 + hash(j, 3) * 1.8, q = 0; while (tt < total + 6) { arr.push(tt); q++; tt += 2.2 + hash(j * 31 + q, 9) * 3.2; } return arr; });

    function stateAt(si, tm, ps) {
      var list = ev[si], e, x = sched0[si].x, face = sched0[si].face, vis = sched0[si].vis ? 1 : 0, turned = 0, walkSec = 0, walkAmt = 0;
      var lookFrom = 0, lookTo = 0, lookT0 = -9, mouth = 0, hop = -1, wave = 0, em = 0, emt = 0, spin = 0, z = 1, j, lk;
      for (j = 0; j < list.length; j++) {
        e = list[j]; if (e.t0 > tm) break;
        switch (e.type) {
          case 'place': x = e.x; break;
          case 'vis': vis = e.v; break;
          case 'move': {
            var u = (tm - e.t0) / (e.t1 - e.t0), done = tm >= e.t1;
            x = done ? e.x1 : e.x0 + (e.x1 - e.x0) * smoothstep(u);
            face = e.face; turned = 0; lookFrom = lookTo = 0; lookT0 = -9;
            walkSec += (done ? e.t1 : tm) - e.t0;
            if (!done) walkAmt = Math.min(1, (tm - e.t0) / 0.1, (e.t1 - tm) / 0.12 + 0.0001);
            break;
          }
          case 'say': if (tm < e.t1) { var fr = Math.round((tm - e.t0) * FPS); mouth = e.mouth[Math.min(fr, e.mouth.length - 1)] || 0; } break;
          case 'hop': if (tm < e.t1) hop = (tm - e.t0) / 0.75; break;
          case 'wave': if (tm < e.t1) { var wu = (tm - e.t0) / (e.t1 - e.t0), env = smoothstep(wu / 0.15) * smoothstep((1 - wu) / 0.2); wave = env * (115 + 30 * Math.sin((tm - e.t0) * Math.PI * 2 * 2.4)); } break;
          case 'turn': {
            var tu = (tm - e.t0) / (e.t1 - e.t0);
            if (tm >= e.t1) { turned = 1 - turned; face = -face; }
            else spin = 0.5 * smoothstep(tu);
            break;
          }
          case 'emote': if (tm < e.t1) { em = e.id; emt = tm - e.t0; } break;
          case 'look': {
            lk = lookFrom + (lookTo - lookFrom) * smoothstep((tm - lookT0) / 0.25);
            lookFrom = lk; lookTo = e.v; lookT0 = e.t0; face = e.v; break;
          }
        }
      }
      var look = lookT0 < -1 ? 0 : lookFrom + (lookTo - lookFrom) * smoothstep((tm - lookT0) / 0.25);
      var side = !!(puppets()[cast[si].kind] && puppets()[cast[si].kind].side), wings = puppets()[cast[si].kind] ? puppets()[cast[si].kind].wings : 2;
      if (turned && !side) spin = 0.5;                       // a card that has turned shows its back; a side-on puppet just flips to face the other way
      if (turned && side) { /* face already flipped */ }
      /* blink */
      var lid = 0, bl = blinks[si], b;
      for (b = 0; b < bl.length; b++) { if (bl[b] > tm) break; if (tm - bl[b] < 0.2) lid = Math.sin((tm - bl[b]) / 0.2 * Math.PI); }
      var ph = walkSec * 1.25, sway = Math.sin(tm * Math.PI * 2 / 4.3 + si * 1.7), sway2 = Math.sin(tm * Math.PI * 2 / 5.3 + si);
      var wv = wave ? wave : 0, wa = 0, wb = 0;
      if (wv) { if (wings >= 2) wb = wv; else wa = wv; }
      ps.x = round3(x); ps.z = z; ps.face = face; ps.head = round3(look * 14 + sway * 1.6 + (wv ? 5 : 0)); ps.look = round3(look); ps.px = round3(look * 0.55); ps.py = 0;
      ps.lid = round3(lid); ps.mouth = round3(mouth); ps.wa = round3(wa); ps.wb = round3(wb); ps.hop = hop < 0 ? -1 : round3(hop); ps.ph = round3(ph); ps.walk = round3(walkAmt);
      ps.lean = round3(0.6 * sway2); ps.bend = round3(mouth * 3); ps.em = em; ps.emt = round3(emt); ps.lift = 0; ps.spin = round3(spin);
      return vis;
    }
    var sched0 = cast.map(function (c, j) { var side = firstEnter[c.kind]; return { x: side ? offstageX(side === 'left' ? -1 : 1, aspect) : homes[j], face: homes[j] < 0 ? 1 : -1, vis: !side }; });
    var ps = {}, row, gone = Math.abs(offstageX(1, aspect)) - 0.01;
    for (i = 0; i < n; i++) {
      var tm = i / FPS;
      for (s = 0; s < nS; s++) {
        var v = stateAt(s, tm, ps);
        row = new Array(F.length);
        for (k = 0; k < F.length; k++) row[k] = ps[F[k]];
        slots[s].data[i] = row; slots[s].vis[i] = v && Math.abs(ps.x) < gone ? 1 : 0;   // off stage counts as gone
      }
    }
    /* camera and captions per frame */
    var camera = new Array(n), ci = 0, cur = { framing: 'wide', target: null };
    camEv.sort(function (a, b) { return a.t - b.t; });
    for (i = 0; i < n; i++) {
      while (ci < camEv.length && camEv[ci].t <= i / FPS + 1e-9) { cur = { framing: camEv[ci].framing, target: camEv[ci].target }; ci++; }
      camera[i] = cur;
    }
    var captions = [], open = null;
    capEv.forEach(function (c) {
      if (open) { open.end = c.t; captions.push(open); open = null; }
      if (c.text) open = { start: c.t, end: total, text: c.text };
    });
    if (open) captions.push(open);
    return { fps: FPS, n: n, aspect: aspect, duration: n / FPS, slots: slots, camera: camera, captions: captions, speech: speech };
  };

  /* a PP take around the baked frames; extra: { set, backdrop, voice ... } */
  SC.takeOf = function (baked, extra) {
    var take = { fps: FPS, n: baked.n, aspect: baked.aspect, backdrop: 'classroom', slots: baked.slots.map(function (s) { return { kind: s.kind, color: s.color, data: s.data }; }), voice: null }, k;
    for (k in (extra || {})) take[k] = extra[k];
    return take;
  };
  SC.frameOf = function (baked, i) {
    var PP = window.PP, F = fields(), j = Math.max(0, Math.min(baked.n - 1, i)), slots = [], cam = baked.camera[j], lead = null, s, k;
    for (s = 0; s < baked.slots.length; s++) {
      var sl = baked.slots[s]; if (!sl.vis[j]) continue;
      var row = sl.data[j], ps = {};
      if (PP && PP.fromArray) ps = PP.fromArray(row); else for (k = 0; k < F.length; k++) ps[F[k]] = row[k] || 0;
      var it = { kind: sl.kind, color: sl.color, ps: ps };
      if (cam.target && sl.kind === cam.target) lead = it; else slots.push(it);
    }
    if (lead) slots.unshift(lead);
    var tm = j / FPS, caption = null;
    baked.captions.forEach(function (c) { if (tm >= c.start && tm < c.end) caption = c.text; });
    return { t: tm, slots: slots, framing: cam.framing, target: cam.target, caption: caption };
  };

  /* ---------- the mouth from a voice ---------- */
  /* a loudness envelope per frame: root mean square over a 1/30 s window, quiet noise cut, scaled so the loud parts open wide, opens quickly and closes a little slower */
  SC.mouthFromVoice = function (buf, n) {
    var sr, data, chs = [], c;
    if (buf && buf.getChannelData) { sr = buf.sampleRate; for (c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c)); }
    else if (buf && (buf.data || buf.l)) { sr = buf.sampleRate || 44100; chs.push(buf.data || buf.l); if (buf.r) chs.push(buf.r); }
    else return new Float32Array(n || 0);
    var len = chs[0].length, frames = n || Math.ceil(len / sr * FPS), out = new Float32Array(frames), f, i, w = sr / FPS, rms = new Float32Array(frames), peak = 0;
    for (f = 0; f < frames; f++) {
      var a = Math.floor(f * w), b = Math.min(len, Math.floor((f + 1) * w)), sum = 0, cnt = 0;
      for (c = 0; c < chs.length; c++) for (i = a; i < b; i++) { sum += chs[c][i] * chs[c][i]; cnt++; }
      rms[f] = cnt ? Math.sqrt(sum / cnt) : 0;
    }
    var sorted = Array.prototype.slice.call(rms).sort(function (x, y) { return x - y; });
    peak = sorted[Math.floor(sorted.length * 0.95)] || 0;
    var floor = Math.max(0.004, sorted[Math.floor(sorted.length * 0.2)] * 1.5 || 0);
    if (peak <= floor) return out;
    var cur = 0;
    for (f = 0; f < frames; f++) {
      var v = clamp((rms[f] - floor) / (peak - floor), 0, 1.15);
      v = Math.min(1, Math.pow(v, 0.7) * 0.95);
      cur = v > cur ? cur + (v - cur) * 0.8 : cur + (v - cur) * 0.5;
      out[f] = cur < 0.04 ? 0 : cur;
    }
    return out;
  };

  SC.EXAMPLE = [
    '# A short scene. Lines run one after another.',
    'Camera: wide',
    'Dibs enters from left',
    'Wacker enters from right',
    'Dibs: Hi Wacker! Ready for the show?',
    'Wacker: You bet I am.',
    'Dibs walks to Wacker',
    'Dibs & Wacker: Let us go!',
    'Wacker feels laugh',
    'Dibs hops',
    'Caption: A good day in Chicago',
    'Hold 1',
    'Dibs exits left'
  ].join('\n');
})();
