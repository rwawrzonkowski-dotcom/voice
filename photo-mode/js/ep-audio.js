/* DIBS Episode Engine: sound. Decodes every audio file once (and keeps the AudioBuffer), lists every sound of the episode on one timeline
   (voices at their shot, music, sound effects), mixes any window of it with an OfflineAudioContext (for the export), plays it live (for the preview),
   and records a voice from the microphone. Plain ES5 in an IIFE. Nothing is fetched.
   A sound = { key, kind 'voice'|'music'|'sfx', blob, start (seconds in the episode), off (seconds into the file), len (seconds played), vol, fadeIn, fadeOut }. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, AU = EP.audio = {};
  var ATS = 44100;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, AC = window.AudioContext || window.webkitAudioContext;
  var cache = {};   // key -> Promise<AudioBuffer|null>

  function blobBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsArrayBuffer(blob); });
  }
  /* the AudioBuffer (44.1 kHz) of a blob, decoded once for this key. Resolves null when the file cannot be read as sound. */
  AU.buffer = function (key, blob) {
    if (!OAC) return Promise.resolve(null);
    if (cache[key]) return cache[key];
    cache[key] = blobBuffer(blob).then(function (ab) {
      var oc = new OAC(2, 1, ATS);
      return new Promise(function (res, rej) { var p = oc.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    }).then(function (b) { return b; }, function () { return null; });
    return cache[key];
  };
  AU.forget = function (key) { delete cache[key]; };
  AU.forgetAll = function () { cache = {}; };
  AU.bufferOfAsset = function (id) { var b = EP.S.blobs[id]; return b ? AU.buffer(id, b) : Promise.resolve(null); };

  /* ---------- every sound of the episode ---------- */
  /* EP.run gives the voices of every shot (rt.voices, seconds from the start of the shot). */
  AU.sources = function (ep) {
    ep = ep || EP.S.ep;
    var out = [], lay = EP.layout(ep);
    lay.items.forEach(function (it) {
      var rt = EP.run && EP.run.peek(it.shot); if (!rt || !rt.voices) return;
      rt.voices.forEach(function (v) {
        var len = Math.min(v.len, Math.max(0, it.dur - v.start)); if (len <= 0.01 && v.len > 0.01) return;
        out.push({ key: v.key, kind: 'voice', blob: v.blob, start: it.start + v.start, off: v.off || 0, len: len, vol: v.vol == null ? 1 : v.vol, fadeIn: 0.01, fadeOut: 0.03 });
      });
    });
    ['music', 'sfx'].forEach(function (tk) {
      ep.tracks[tk].forEach(function (c) {
        var blob = EP.S.blobs[c.asset], a = ep.assets[c.asset]; if (!blob) return;
        var full = a && a.dur ? a.dur : 0, len = c.dur > 0 ? c.dur : (full || 0);
        out.push({ key: c.asset, kind: tk, blob: blob, start: c.start, off: 0, len: len || 3600, vol: c.vol, fadeIn: c.fadeIn, fadeOut: c.fadeOut, open: !len });
      });
    });
    return out;
  };
  /* make sure the buffers a list of sounds needs are decoded; sets the true length of a sound that has none yet */
  AU.ready = function (list) {
    return Promise.all(list.map(function (s) {
      return AU.buffer(s.key, s.blob).then(function (b) {
        s.buf = b; if (b && s.open) s.len = Math.max(0, b.duration - s.off);
        if (b && s.len > b.duration - s.off) s.len = Math.max(0, b.duration - s.off);
      });
    })).then(function () { return list; });
  };
  AU.endOf = function (list) { var m = 0; list.forEach(function (s) { if (s.buf) m = Math.max(m, s.start + s.len); }); return m; };

  /* the gain of a sound at t seconds into it */
  function gainAt(s, t) {
    var g = s.vol, fi = Math.max(0, s.fadeIn), fo = Math.max(0, s.fadeOut);
    if (fi > 0 && t < fi) g *= Math.max(0, t / fi);
    if (fo > 0 && t > s.len - fo) g *= Math.max(0, (s.len - t) / fo);
    return g;
  }
  /* put every sound that touches [from, to] on an audio context. base: the context time that matches `from`. */
  function schedule(ctx, dest, list, from, to, base) {
    var made = [];
    list.forEach(function (s) {
      if (!s.buf || s.len <= 0) return;
      var s0 = s.start, s1 = s.start + s.len, a = Math.max(s0, from), b = Math.min(s1, to);
      if (b - a <= 0.001) return;
      var src = ctx.createBufferSource(), g = ctx.createGain(), when = base + (a - from), t0 = a - s0, t1 = b - s0;
      src.buffer = s.buf; src.connect(g); g.connect(dest);
      var pts = [t0], x;
      [s.fadeIn, s.len - s.fadeOut].forEach(function (p) { if (p > t0 + 0.0005 && p < t1 - 0.0005) pts.push(p); });
      pts.push(t1); pts.sort(function (p, q) { return p - q; });
      g.gain.setValueAtTime(gainAt(s, pts[0]), when);
      for (x = 1; x < pts.length; x++) g.gain.linearRampToValueAtTime(gainAt(s, pts[x]), base + (s0 + pts[x] - from));
      src.start(when, s.off + t0, b - a);
      made.push(src);
    });
    return made;
  }
  /* mix the seconds [start, start + secs] of a list of sounds (already ready) into a stereo 44.1 kHz AudioBuffer; null when nothing plays there */
  AU.mixWindow = function (list, start, secs) {
    var any = list.some(function (s) { return s.buf && s.len > 0 && s.start < start + secs && s.start + s.len > start; });
    if (!any || !OAC) return Promise.resolve(null);
    var len = Math.max(1, Math.round(secs * ATS)), oc = new OAC(2, len, ATS);
    schedule(oc, oc.destination, list, start, start + secs, 0);
    return new Promise(function (res, rej) { var p = oc.startRendering(); oc.oncomplete = function (e) { res(e.renderedBuffer); }; if (p && p.then) p.then(res, rej); });
  };
  /* the audioWindow EP.exportMp4 and EP.exportWav want. It decodes what it needs once, then mixes window by window. */
  AU.windowFn = function (ep) {
    var list = null;
    return function (start, secs) {
      var p = list ? Promise.resolve(list) : AU.ready(AU.sources(ep)).then(function (l) { list = l; return l; });
      return p.then(function (l) { return AU.mixWindow(l, start, secs); });
    };
  };
  AU.hasSound = function (ep) { return AU.sources(ep || EP.S.ep).length > 0; };

  /* ---------- the preview: real time ---------- */
  var live = { ctx: null, nodes: [], master: null };
  AU.play = function (list, from) {
    AU.stop();
    if (!AC) return null;
    if (!live.ctx) { try { live.ctx = new AC(); } catch (e) { return null; } }
    var ctx = live.ctx; if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    var base = ctx.currentTime + 0.05;
    live.master = ctx.createGain(); live.master.connect(ctx.destination);
    live.nodes = schedule(ctx, live.master, list, from, 1e9, base);
    return { ctx: ctx, base: base, from: from, now: function () { return from + (ctx.currentTime - base); } };
  };
  AU.stop = function () {
    live.nodes.forEach(function (n) { try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} });
    live.nodes = [];
    if (live.master) { try { live.master.disconnect(); } catch (e) {} live.master = null; }
  };

  /* ---------- the microphone: record a voice ---------- */
  var mic = { stream: null, ac: null, an: null, buf: null };
  AU.micOpen = function () {
    if (mic.stream) return Promise.resolve(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }).then(function (st) {
      mic.stream = st;
      try { mic.ac = new AC(); var src = mic.ac.createMediaStreamSource(st); mic.an = mic.ac.createAnalyser(); mic.an.fftSize = 1024; mic.buf = new Float32Array(mic.an.fftSize); src.connect(mic.an); } catch (e) { mic.an = null; }
      return true;
    }, function () { return false; });
  };
  AU.micClose = function () { if (mic.stream) mic.stream.getTracks().forEach(function (t) { t.stop(); }); if (mic.ac) { try { mic.ac.close(); } catch (e) {} } mic.stream = null; mic.ac = null; mic.an = null; };
  AU.micLevel = function () {
    if (!mic.an) return 0;
    var s = 0, i; try { mic.an.getFloatTimeDomainData(mic.buf); } catch (e) { return 0; }
    for (i = 0; i < mic.buf.length; i++) s += mic.buf[i] * mic.buf[i];
    return Math.sqrt(s / mic.buf.length);
  };
  AU.micOn = function () { return !!mic.stream; };
  /* start recording; resolves { stop() -> Promise<Blob|null> } or null when there is no microphone */
  AU.record = function () {
    return AU.micOpen().then(function (ok) {
      if (!ok || !window.MediaRecorder) return null;
      var mime = PP.pickAudioMime ? PP.pickAudioMime() : '', chunks = [], rc;
      try { rc = mime ? new MediaRecorder(mic.stream, { mimeType: mime }) : new MediaRecorder(mic.stream); } catch (e) { return null; }
      mime = rc.mimeType || mime;
      rc.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rc.start(500);
      return { mime: mime, stop: function () { return new Promise(function (res) { rc.onstop = function () { var b = new Blob(chunks, { type: mime || 'audio/webm' }); res(b.size > 200 ? b : null); }; try { rc.stop(); } catch (e) { res(null); } }); } };
    });
  };
})();
