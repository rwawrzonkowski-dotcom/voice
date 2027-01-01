/* DIBS Puppet Studio: dance mode. The beat (a tempo you type, tap or find in a song), the moves, the backup dancers and the song audio.
   Time in a take is in seconds from the first frame, and the beats are at k * 60 / bpm exactly from there (the take starts on a beat).
   A song is played so that the song's own first beat (song.offset seconds into the song) lands on that first beat.
   The dance is a pure function of time and the list of move events, so the leader, the backups and every export draw the same thing:
   PP.dance.overlay(ps, t, D) adds the beat bob and the move on top of a puppet state, and PP.dance.backupState draws a backup dancer from the same events.
   D = { bpm, events: [{ b: beat number the move starts on, m: move id, n: 1, 2 or 4 beats, dir: 1 or -1 }], echo: false | true }.
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var PP = window.PP = window.PP || {}, DN = PP.dance = {};
  var PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  /* 0 to 1 and back: rises over r beats at the start and falls over r beats at the end, flat between */
  function trap(s, L, r) { r = Math.min(r, L / 2); return sm(Math.min(s / r, (L - s) / r)); }

  DN.MOVES = [
    { id: 'step', name: 'Step', act: 'dstep' }, { id: 'spin', name: 'Spin', act: 'dspin' }, { id: 'arms', name: 'Arms up', act: 'darms' }, { id: 'hop', name: 'Hop', act: 'dhop' },
    { id: 'wiggle', name: 'Wiggle', act: 'dwiggle' }, { id: 'point', name: 'Point', act: 'dpoint' }, { id: 'clap', name: 'Clap', act: 'dclap' }, { id: 'slide', name: 'Slide', act: 'dslide' }
  ];
  /* the word moves of Daily Dance. A separate list: DN.MOVES drives the controller buttons. An event may carry hold: true to keep its pose to the end. */
  DN.WORD_MOVES = [
    { id: 'freeze', name: 'Freeze' }, { id: 'nod', name: 'Nod' }, { id: 'shake', name: 'Shake' }, { id: 'lookmove', name: 'Look' }, { id: 'wave', name: 'Wave' }, { id: 'shrug', name: 'Shrug' },
    { id: 'reach', name: 'Reach' }, { id: 'munch', name: 'Munch' }, { id: 'sip', name: 'Sip' }, { id: 'crouch', name: 'Crouch' }, { id: 'open', name: 'Open' }, { id: 'together', name: 'Together' }
  ];
  DN.moveName = function (id) {
    var all = DN.MOVES.concat(DN.WORD_MOVES), i;
    for (i = 0; i < all.length; i++) if (all[i].id === id) return all[i].name;
    return id;
  };
  DN.LENGTHS = [1, 2, 4];
  DN.MIN_BPM = 40; DN.MAX_BPM = 240;
  DN.clampBpm = function (b) { b = +b; return isFinite(b) ? Math.round(clamp(b, DN.MIN_BPM, DN.MAX_BPM) * 10) / 10 : 120; };
  DN.period = function (bpm) { return 60 / bpm; };
  /* the first beat boundary strictly after time t (in seconds), as a beat number */
  DN.nextBeat = function (t, bpm) { var x = t / (60 / bpm); var k = Math.ceil(x - 1e-9); if (k - x < 1e-9) k = Math.ceil(x + 1e-9); return k; };
  function copy(ps) { var o = {}, k; for (k in ps) o[k] = ps[k]; if (o.lift === undefined) o.lift = 0; if (o.spin === undefined) o.spin = 0; return o; }
  function eventAt(D, tb) {
    var ev = null, i, e;
    for (i = 0; i < D.events.length; i++) { e = D.events[i]; if (e.b <= tb + 1e-9 && (!ev || e.b >= ev.b)) ev = e; }
    return ev && tb < ev.b + ev.n - 1e-9 ? ev : null;
  }

  /* the dance on a puppet state, at time t. Returns a new state. */
  DN.overlay = function (ps, t, D) {
    var P = 60 / D.bpm, tb = t / P, f = tb - Math.floor(tb), o = copy(ps);
    var ev = eventAt(D, tb);
    var kick = Math.pow(Math.max(0, 1 - f * 2), 2), bob = ev && ev.hold ? 1 - sm(tb - (ev.b + ev.n - 1)) : 1;   // a held ending settles over its last beat
    o.bend += 7 * kick * bob; o.lift += 0.07 * Math.sin(PI * f) * bob; o.head += 2.5 * Math.cos(2 * PI * f) * bob; o.wa += 7 * Math.sin(PI * f) * bob; o.wb += 7 * Math.sin(PI * f) * bob;
    if (!ev) return o;
    var L = ev.n, s = Math.max(0, tb - ev.b), u = s / L, fb = s - Math.floor(s), k = Math.floor(s), d = ev.dir || 1, sgn = (k % 2 === 0 ? 1 : -1) * d, w = Math.sin(PI * fb), e = trap(s, L, 0.3), a;
    switch (ev.m) {
      case 'step':
        o.x += 0.2 * sgn * w; o.lean += 8 * sgn * w; o.lift += 0.05 * w; o.wa += 28 * (sgn > 0 ? w : 0); o.wb += 28 * (sgn < 0 ? w : 0); o.head += 4 * sgn * w; break;
      case 'spin':
        o.spin = sm(u) * 0.9999; o.lift += 0.34 * Math.sin(PI * clamp(u * 1.15, 0, 1)); o.wa += 70 * e; o.wb += 70 * e; o.bend += 10 * Math.pow(Math.max(0, 1 - (1 - u) * L * 2.5), 2); break;
      case 'arms':
        if (ev.hold) e = sm(s / 0.3);
        a = (ev.hold ? 108 : 138) * e + 10 * Math.sin(4 * PI * s) * e * bob;   // a held ending keeps the wings beside the head, where they show
        o.wa += a; o.wb += a; o.lift += 0.06 * w * bob; o.bend += 5 * Math.pow(Math.max(0, 1 - fb * 2), 2) * bob; o.head += 3 * Math.sin(2 * PI * s) * bob; break;
      case 'hop':
        o.lift += 0.5 * Math.pow(w, 0.85); o.bend += 12 * Math.pow(Math.max(0, 1 - fb * 3), 2) + 4 * Math.pow(Math.max(0, fb - 0.8) / 0.2, 2); o.wa += 42 * w; o.wb += 42 * w; break;
      case 'wiggle':
        a = Math.sin(4 * PI * s); o.lean += 11 * a * trap(s, L, 0.2); o.head += -9 * Math.sin(4 * PI * s - 0.7) * e; o.wa += (38 + 28 * a) * e; o.wb += (38 - 28 * a) * e; o.lift += 0.03 * Math.abs(a); break;
      case 'point':
        o.wb += (sgn > 0 ? 128 : 8) * e; o.wa += (sgn > 0 ? 8 : 128) * e; o.lean += -6 * sgn * e; o.head += 9 * sgn * e; o.bend += 6 * Math.pow(Math.max(0, 1 - fb * 2), 2); o.lift += 0.04 * w; break;
      case 'clap':
        a = 0.5 + 0.5 * Math.cos(4 * PI * s); o.wa += (6 + 58 * a) * e + 8 * (1 - e); o.wb += (6 + 58 * a) * e + 8 * (1 - e); o.bend += 5 * (1 - a) * e; o.head += 2 * Math.sin(2 * PI * s); o.lift += 0.03 * w; break;
      case 'slide':
        o.x += 0.34 * d * Math.sin(PI * u); o.lean += 9 * d * Math.sin(2 * PI * u) * 0.6; o.bend += 4; o.wa += 20 * trap(s, L, 0.4); o.wb += 20 * trap(s, L, 0.4); break;
      default: return wordMove(ev, ps, o, s, L, fb, sgn, e);
    }
    return o;
  };

  /* from one state to another, k 0..1, on the numbers a move changes */
  var POSE = ['x', 'head', 'look', 'px', 'py', 'lid', 'mouth', 'wa', 'wb', 'lean', 'bend', 'lift'];
  function mix(a, b, k) { var o = copy(a), i, n; for (i = 0; i < POSE.length; i++) { n = POSE[i]; o[n] = (a[n] || 0) + ((b[n] || 0) - (a[n] || 0)) * k; } return o; }
  /* the word moves. ps is the state without the bob, o the state with it, e the envelope that is 0 at both ends of the event. */
  function wordMove(ev, ps, o, s, L, fb, sgn, e) {
    var w = Math.sin(PI * fb), a, b, c, t;
    switch (ev.m) {
      case 'freeze':   // the bob stops completely: snap into a wide pose and hold it dead still
        t = copy(ps); t.wa = 76; t.wb = 76; t.head = 0; t.bend = -5; t.lean = 0; t.lid = 0; t.px = 0; t.py = 0; t.look = 0; t.mouth = 0.35; t.lift = 0;
        return mix(o, t, Math.min(sm(s / 0.15), ev.hold ? 1 : sm((L - s) / 0.12)));
      case 'nod':
        a = Math.pow(w, 0.7) * e; o.bend += 26 * a; o.head += 4 * sgn * a; o.py += 0.8 * a; o.lid = Math.max(o.lid, 0.45 * a); o.wa += 14 * e; o.wb += 14 * e; break;
      case 'shake':
        a = Math.sin(2 * PI * s) * e; o.head += 17 * a; o.look += clamp(1.6 * a, -1, 1); o.px += 0.7 * a; o.lean -= 4 * a; o.x += 0.05 * a; o.wa += 30 * e; o.wb += 30 * e; break;
      case 'lookmove':   // a beat to one side, a beat to the other, a wing shading the brow
        a = trap(fb, 1, 0.22) * e; o.look += sgn * a; o.px += sgn * a; o.head += 10 * sgn * a; o.lean += 9 * sgn * a; o.bend += 5 * a;
        if (sgn > 0) { o.wb += 112 * a; o.wa += 10 * a; } else { o.wa += 112 * a; o.wb += 10 * a; }
        break;
      case 'wave':
        a = Math.sin(4 * PI * s); o.wb += (102 + 30 * a) * e; o.wa += 8 * e; o.head += (8 + 3 * a) * e; o.lean -= 5 * e; o.lift += 0.05 * w * e; o.mouth = Math.max(o.mouth, 0.35 * e); break;
      case 'shrug':
        a = trap(fb, 1, 0.25) * e; o.wa += 84 * a; o.wb += 84 * a; o.head += 14 * sgn * a; o.lift += 0.14 * a; o.py -= 0.6 * a; o.bend -= 4 * a; o.mouth = Math.max(o.mouth, 0.2 * a); break;
      case 'reach':   // out and up, then pulled in to the chest, once a beat
        a = trap(fb, 0.62, 0.2) * e; b = trap(clamp(fb - 0.58, 0, 0.42), 0.42, 0.15) * e;
        o.wa += 104 * a - 30 * b; o.wb += 104 * a - 30 * b; o.bend += -8 * a + 15 * b; o.lift += 0.1 * a; o.lid = Math.max(o.lid, 0.8 * b); break;
      case 'munch':   // two bites a beat
        a = (0.5 - 0.5 * Math.cos(4 * PI * s)) * e; o.mouth = Math.max(o.mouth, a); o.bend += 11 * (1 - a) * e; o.head += 4 * sgn * w * e; o.wa += 34 * e + 16 * (1 - a) * e; o.wb += 34 * e + 16 * (1 - a) * e; break;
      case 'sip':   // a beat of drinking with the head back and a wing up, a beat of "ahh"
        c = Math.floor(s) % 2;
        a = trap(fb, 1, 0.22) * e;
        if (!c && L > 1) { o.bend -= 17 * a; o.head += 11 * a; o.wb += 108 * a; o.mouth = Math.max(o.mouth, 0.65 * a); o.lid = Math.max(o.lid, 0.5 * a); }
        else { o.bend += 3 * a; o.head -= 7 * a; o.mouth = Math.max(o.mouth, a); o.lid = Math.max(o.lid, 0.9 * a); o.wa += 32 * a; o.wb += 32 * a; }
        break;
      case 'crouch':   // down deep, then pop up
        a = trap(clamp(fb, 0, 0.55), 0.55, 0.2) * e; b = Math.sin(PI * clamp((fb - 0.48) / 0.52, 0, 1)) * e;
        o.bend += 27 * a - 4 * b; o.lift += 0.48 * b; o.wa += -4 * a + 92 * b; o.wb += -4 * a + 92 * b; o.head -= 5 * a; break;
      case 'open':   // every two beats: wings shut at the sides, then swing wide and hold
        t = s % 2; c = sm((t - 0.7) / 0.25) * (1 - sm((t - 1.8) / 0.2));
        o.wa += (-12 + 122 * c) * e; o.wb += (-12 + 122 * c) * e; o.bend += (11 * (1 - c) - 7 * c) * e; o.lift += 0.1 * c * e; o.mouth = Math.max(o.mouth, 0.5 * c * e); break;
      case 'together':   // lean side to side with one wing out
        a = trap(fb, 1, 0.3) * e; o.lean += 13 * sgn * a; o.head += 7 * sgn * a; o.x += 0.09 * sgn * a; o.wa += sgn < 0 ? 98 * a : 12 * a; o.wb += sgn > 0 ? 98 * a : 12 * a; break;
    }
    return o;
  }

  /* a backup dancer: standing where x says, doing the leader's moves at the same time, or one beat later (echo) */
  DN.backupState = function (t, D, x, z, i) {
    var ps = PP.newState(), tt = D.echo ? t - 60 / D.bpm : t, bl;
    ps.x = x; ps.z = z; ps.face = -1;
    bl = ((t * 0.37 + i * 1.3) % 3.1);
    ps.lid = bl < 0.18 ? Math.sin(bl / 0.18 * PI) : 0;
    return DN.overlay(ps, tt, D);
  };
  /* where the backups stand: left and right of the leader, a little behind */
  DN.BACKUP_POS = [{ x: -0.9, z: 0.64 }, { x: 0.9, z: 0.64 }];
  DN.LEADER_Z = 0.92;

  /* ---------- tap tempo ---------- */
  DN.tapper = function () {
    var taps = [];
    return {
      tap: function (nowMs) {
        if (taps.length && nowMs - taps[taps.length - 1] > 2000) taps = [];
        taps.push(nowMs); if (taps.length > 8) taps.shift();
        if (taps.length < 2) return null;
        return DN.clampBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
      },
      reset: function () { taps = []; }
    };
  };

  /* ---------- the song: decode and find the tempo, all in this page ---------- */
  DN.MAX_SONG_SEC = 600;
  DN.decodeSong = function (file) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return new Promise(function (res, rej) {
      if (!OAC) return rej(new Error('This browser cannot read song files.'));
      var fr = new FileReader();
      fr.onload = function () {
        var oc = new OAC(2, 44100, 44100), done = false;
        function ok(b) { if (done) return; done = true; if (b.duration > DN.MAX_SONG_SEC) return rej(new Error('That song is longer than ' + DN.MAX_SONG_SEC / 60 + ' minutes. Use a shorter file.')); res(b); }
        function bad() { if (!done) { done = true; rej(new Error('This browser could not read that song. A WAV or MP3 file is the safest.')); } }
        try { var p = oc.decodeAudioData(fr.result, ok, bad); if (p && p.then) p.then(ok, bad); } catch (e) { bad(); }
      };
      fr.onerror = function () { rej(new Error('That file could not be read.')); };
      fr.readAsArrayBuffer(file);
    });
  };
  /* the onset strength of a song, 200 times a second: how much louder the low end and the high end got since the last slice */
  function onsetEnv(buf) {
    var sr = buf.sampleRate, hop = Math.round(sr / 200), n = Math.floor(buf.length / hop), ch = Math.min(2, buf.numberOfChannels), data = [], c, i, j;
    for (c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    var low = new Float32Array(n), hi = new Float32Array(n), lp = 0, px = 0, al = 2 * PI * 150 / sr, x, el, eh;
    al = al / (1 + al);
    for (i = 0; i < n; i++) {
      el = 0; eh = 0;
      for (j = i * hop; j < (i + 1) * hop; j++) {
        x = data[0][j]; if (ch > 1) x = (x + data[1][j]) * 0.5;
        lp += al * (x - lp); el += lp * lp; eh += (x - px) * (x - px); px = x;
      }
      low[i] = Math.log(1 + 3e4 * el / hop); hi[i] = Math.log(1 + 3e4 * eh / hop);
    }
    var env = new Float32Array(n), d;
    for (i = 1; i < n; i++) { d = low[i] - low[i - 1]; env[i] = (d > 0 ? d : 0); d = hi[i] - hi[i - 1]; env[i] += (d > 0 ? d : 0) * 0.5; }
    return { env: env, h: hop / sr };
  }
  /* fold the onsets over one beat period: returns { score, bins } where a sharp spike means that period is the beat */
  function fold(env, h, nFrames, bpm, nb) {
    var P = 60 / bpm, bins = new Float32Array(nb), i, ph, b, tot = 0, v, sc = 0, w;
    for (i = 0; i < nFrames; i++) {
      v = env[i]; if (v <= 0) continue;
      ph = (i * h) % P / P * nb; b = Math.floor(ph); w = ph - b;
      bins[b % nb] += v * (1 - w); bins[(b + 1) % nb] += v * w; tot += v;
    }
    if (tot <= 0) return { score: 0, bins: bins };
    for (b = 0; b < nb; b++) { v = bins[b] + 0.5 * (bins[(b + 1) % nb] + bins[(b + nb - 1) % nb]); sc += v * v; }
    return { score: nb * sc / (tot * tot * 2.25), bins: bins, tot: tot };
  }
  /* -> { bpm (one decimal), offset (seconds into the song where a beat falls, 0 or more), conf 0..1 } or null when there is no beat to find */
  DN.detect = function (buf) {
    var o = onsetEnv(buf), env = o.env, h = o.h, n = env.length, i;
    if (n < 400) return null;
    var win1 = Math.min(n, Math.round(30 / h)), win2 = Math.min(n, Math.round(120 / h)), best = 0, bestB = 0, bpm, sc, mean = 0, cnt = 0, p, prior;
    for (bpm = 60; bpm <= 180; bpm += 0.05) {
      sc = fold(env, h, win1, bpm, Math.max(8, Math.round(60 / bpm * 100))).score;
      prior = Math.exp(-0.5 * Math.pow(Math.log(bpm / 120) / Math.LN2 / 1.0, 2));
      p = sc * prior; mean += sc; cnt++;
      if (p > best) { best = p; bestB = bpm; }
    }
    if (!bestB) return null;
    var fine = bestB, fb = 0;
    for (bpm = bestB - 0.2; bpm <= bestB + 0.2; bpm += 0.004) { sc = fold(env, h, win2, bpm, Math.max(8, Math.round(60 / bpm * 100))).score; if (sc > fb) { fb = sc; fine = bpm; } }
    var nb = Math.max(8, Math.round(60 / fine * 200)), F = fold(env, h, win2, fine, nb), bi = 0, bv = -1, v;
    for (i = 0; i < nb; i++) { v = F.bins[i] + 0.5 * (F.bins[(i + 1) % nb] + F.bins[(i + nb - 1) % nb]); if (v > bv) { bv = v; bi = i; } }
    var P = 60 / fine, off = (bi + 0.5) / nb * P;
    return { bpm: Math.round(fine * 10) / 10, offset: Math.round(off * 1000) / 1000, conf: clamp((fb / Math.max(1e-6, mean / cnt) - 1) / 8, 0, 1) };
  };

  /* ---------- audio: the click, and the song for an export ---------- */
  DN.click = function (ac, when, accent) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(0.28, when + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    o.connect(g); g.connect(ac.destination); o.start(when); o.stop(when + 0.06);
  };
  /* the song (starting at its first beat, song.offset seconds in), and the voice if there is one, as one 44.1 kHz stereo buffer n / 30 seconds long */
  DN.mixSong = function (song, voiceBuf, n) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, len = Math.max(1, Math.round(n / PP.FPS * 44100));
    return new Promise(function (resolve, reject) {
      try {
        var oc = new OAC(2, len, 44100), src = oc.createBufferSource(), g = oc.createGain(), off = song.offset || 0;
        src.buffer = song.buf; g.gain.value = voiceBuf ? 0.7 : 1; src.connect(g); g.connect(oc.destination);
        if (off >= 0) src.start(0, off); else src.start(-off, 0);
        if (voiceBuf) { var v = oc.createBufferSource(); v.buffer = voiceBuf; v.connect(oc.destination); v.start(0); }
        var p = oc.startRendering(); oc.oncomplete = function (e) { resolve(e.renderedBuffer); };
        if (p && p.then) p.then(resolve, reject);
      } catch (e) { reject(e); }
    });
  };
})();
