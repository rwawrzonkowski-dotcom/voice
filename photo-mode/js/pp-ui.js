/* DIBS Puppet Studio: the page. Live puppets, record, review, the save sheet, controls and remap. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, PP = window.PP;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var KINDS = DP.PUPPET_LIST;
  var MAX_FRAMES = 3 * 60 * PP.FPS;

  /* ---------- settings (kept in this browser) ---------- */
  var DEFAULTS = { aspect: '9:16', backdrop: 'classroom', mic: true, follow: false, gain: 1, panel: 'puppets', dance: null, kinds: [{ kind: 'dibs', color: 0 }, { kind: 'wacker', color: 0 }] };
  var S = JSON.parse(JSON.stringify(DEFAULTS));
  try {
    var sv = JSON.parse(localStorage.getItem('dibs-puppet-settings') || 'null');
    if (sv && typeof sv === 'object') {
      ['aspect', 'backdrop', 'mic', 'follow', 'gain', 'panel', 'dance'].forEach(function (k) { if (k in sv) S[k] = sv[k]; });
      if (sv.kinds && sv.kinds.length === 2) S.kinds = sv.kinds;
    }
  } catch (e) {}
  if (S.aspect !== '16:9') S.aspect = '9:16';
  if (!PP.isWall(S.backdrop)) S.backdrop = 'classroom';
  S.kinds.forEach(function (k, i) { if (!DP.PUPPETS[k.kind]) S.kinds[i] = DEFAULTS.kinds[i]; });
  if (['puppets', 'set', 'show', 'dance', 'voice', 'pad', 'take'].indexOf(S.panel) < 0) S.panel = 'puppets';
  function persist() { try { localStorage.setItem('dibs-puppet-settings', JSON.stringify(S)); } catch (e) {} }
  PP.loadMap();

  /* ---------- state ---------- */
  var mode = 'live';                  // live, count, rec, review
  var slots = [PP.newSlot(S.kinds[0].kind, S.kinds[0].color), null];
  var take = null, kept = false, rec = null, pb = { pos: 0, start: 0, playing: true, audio: null, url: '' };
  var acc = 0, last = 0, steps = 0, countdownT = 0, countN = 0;
  var mic = { stream: null, ac: null, an: null, buf8: null, bufF: null, level: 0, env: 0, state: 'off' };
  var padNames = {}, padCount = 0, lastPads = { pads: [], kb: null }, tapQ = {}, held = { mouth: false, blink: false };
  var thumbs = {}, perf = { ms: 0, q: 1, w: 0, h: 0, fps: 0 };
  var recorder = null, recChunks = [], recMime = '', job = null;
  var dirtyHud = '';
  /* the set on stage: the working set while live, the take's own set while reviewing a take */
  var wset = PP.newSet(''); wset.wall = S.backdrop;
  function curSet() { return (mode === 'review' && take && take.set) ? take.set : wset; }

  /* ---------- small helpers ---------- */
  var toastTimer = 0;
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3200);
  }
  function say(msg, warn) { var m = $('msg'); m.textContent = msg || ''; m.className = 'msg' + (warn ? ' warn' : ''); }
  function fmtTime(sec) { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60); }
  function bytesText(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function kindName(k) { return DP.PUPPETS[k].name; }
  function otherKind(i) { var o = slots[1 - i]; return o ? o.kind : ''; }

  /* ---------- the stage on the screen ---------- */
  var pv = $('pv'), pctx = pv.getContext('2d'), stage = $('stage');
  function aspectRatio() { return (mode === 'review' && take ? take.aspect : S.aspect) === '16:9' ? 16 / 9 : 9 / 16; }
  function layoutStage() {
    if (SV.fullscreen()) return sizeCanvas();
    var wrap = stage.parentNode, r = aspectRatio(), availW = wrap.clientWidth || 360, vh = window.innerHeight, small = window.innerWidth < 900;
    var landscapePhone = vh < 520 && window.innerWidth > vh;
    var maxH = landscapePhone ? vh - 120 : (small ? Math.min(vh * 0.62, 700) : vh - 270);
    maxH = Math.max(220, maxH);
    var w = Math.min(availW, maxH * r), h = w / r;
    stage.style.width = Math.round(w) + 'px'; stage.style.height = Math.round(h) + 'px';
    sizeCanvas();
  }
  function sizeCanvas() {
    var cw = stage.clientWidth, ch = stage.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2), q = perf.q;
    if (SV.fullscreen()) {      // the show window: the stage as large as the screen allows, in its own shape, centered
      var r = aspectRatio(), fw = Math.min(window.innerWidth, window.innerHeight * r), fh = fw / r;
      cw = fw; ch = fh; pv.style.width = Math.round(fw) + 'px'; pv.style.height = Math.round(fh) + 'px';
    } else if (pv.style.width) { pv.style.width = ''; pv.style.height = ''; }
    var w = Math.max(160, Math.round(cw * dpr * q)), h = Math.max(160, Math.round(ch * dpr * q)), cap = 1280, m = Math.max(w, h);
    if (m > cap) { w = Math.round(w * cap / m); h = Math.round(h * cap / m); }
    if (pv.width !== w || pv.height !== h) { pv.width = w; pv.height = h; }
    perf.w = w; perf.h = h;
  }
  window.addEventListener('resize', layoutStage);
  if (window.ResizeObserver) new ResizeObserver(function () { sizeCanvas(); }).observe(stage);

  /* ---------- the microphone ---------- */
  function ensureMic() {
    if (mic.stream) return Promise.resolve(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('This browser cannot use a microphone here. The take will have no voice.', true); return Promise.resolve(false); }
    mic.state = 'asking'; renderBar();
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }).then(function (st) {
      mic.stream = st; mic.state = 'on';
      var AC = window.AudioContext || window.webkitAudioContext;
      try {
        mic.ac = new AC(); var src = mic.ac.createMediaStreamSource(st); mic.an = mic.ac.createAnalyser(); mic.an.fftSize = 1024; src.connect(mic.an);
        mic.bufF = mic.an.getFloatTimeDomainData ? new Float32Array(mic.an.fftSize) : null; mic.buf8 = new Uint8Array(mic.an.fftSize);
        if (mic.ac.state === 'suspended') mic.ac.resume();
      } catch (e) { mic.an = null; }
      renderBar(); renderPanel();
      return true;
    }, function () {
      mic.state = 'denied'; renderBar(); renderPanel();
      say('The microphone is blocked. Allow it in the browser address bar to record your voice. You can still record without it.', true);
      return false;
    });
  }
  function stopMic() {
    if (mic.stream) mic.stream.getTracks().forEach(function (t) { t.stop(); });
    if (mic.ac) { try { mic.ac.close(); } catch (e) {} }
    mic.stream = null; mic.ac = null; mic.an = null; mic.state = 'off'; mic.level = 0; mic.env = 0;
  }
  function readLevel() {
    if (!mic.an) { mic.level = 0; return; }
    if (mic.ac && mic.ac.state === 'suspended') { try { mic.ac.resume(); } catch (e) {} }
    var sum = 0, i, n;
    try {
      if (mic.bufF) { mic.an.getFloatTimeDomainData(mic.bufF); n = mic.bufF.length; for (i = 0; i < n; i++) sum += mic.bufF[i] * mic.bufF[i]; }
      else { mic.an.getByteTimeDomainData(mic.buf8); n = mic.buf8.length; for (i = 0; i < n; i++) { var v = (mic.buf8[i] - 128) / 128; sum += v * v; } }
    } catch (e) { return; }
    mic.level = Math.sqrt(sum / n);
    // an envelope for the mouth: quick to open, slower to close
    var target = clamp((mic.level * S.gain - 0.012) / 0.1, 0, 1);
    mic.env += (target - mic.env) * (target > mic.env ? 0.6 : 0.25);
  }

  /* ---------- player and pad bookkeeping ---------- */
  function mergeInput(p, kb, touchOn) {
    var o = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, walk: false, pressed: {} }, k;
    [p, kb].forEach(function (s) {
      if (!s) return;
      o.lx += s.lx; o.ly += s.ly; o.rx += s.rx; o.ry += s.ry; o.lt = Math.max(o.lt, s.lt); o.rt = Math.max(o.rt, s.rt);
      if (s.held && s.held.walk) o.walk = true;
      for (k in s.pressed) o.pressed[k] = true;
    });
    if (touchOn) { if (held.mouth) o.rt = 1; if (held.blink) o.lt = 1; for (k in tapQ) o.pressed[k] = true; tapQ = {}; }
    o.lx = clamp(o.lx, -1, 1); o.ly = clamp(o.ly, -1, 1); o.rx = clamp(o.rx, -1, 1); o.ry = clamp(o.ry, -1, 1);
    return o;
  }
  function changeKind(i, dir) {
    var sl = i < 0 ? null : slots[i]; if (!sl) return;
    var at = KINDS.indexOf(sl.kind), n = KINDS.length, nk, t;
    for (t = 1; t <= n; t++) { nk = KINDS[(at + dir * t + n * 4) % n]; if (nk !== otherKind(i)) break; }
    setKind(i, nk, 0);
  }
  function setKind(i, kind, color) {
    PP.loadLooks([{ kind: kind, color: color }]).then(function () {
      if (mode === 'review' && take) { if (take.slots[i]) { take.slots[i].kind = kind; take.slots[i].color = color; } }
      else if (slots[i]) { slots[i].kind = kind; slots[i].color = color; }
      S.kinds[i] = { kind: kind, color: color }; persist(); renderPanel(); SV.castChanged();
    }, function () { say('Could not draw that character.', true); });
  }
  function applyPressed(i, sl, pr, canSwap) {
    if (pr.toggle) { sl.mode = sl.mode === 'face' ? 'arms' : 'face'; toast('Player ' + (i + 1) + ': ' + (sl.mode === 'face' ? 'Face (head and eyes)' : 'Arms (left stick left arm, right stick right arm)')); }
    if (pr.hop) PP.hop(sl);
    if (pr.emote) PP.nextEmote(sl);
    if (pr.eup) PP.emote(sl, 'heart'); if (pr.eright) PP.emote(sl, 'laugh'); if (pr.edown) PP.emote(sl, 'tears'); if (pr.eleft) PP.emote(sl, 'question');
    if (pr.recenter) PP.recenter(sl);
    if (pr.reseteyes) PP.resetEyes(sl);
    if (canSwap && pr.prev) changeKind(i, -1);
    if (canSwap && pr.next) changeKind(i, 1);
  }
  function joinPlayer2() {
    var k = S.kinds[1].kind; if (k === slots[0].kind) k = KINDS[(KINDS.indexOf(k) + 1) % KINDS.length];
    PP.loadLooks([{ kind: k, color: S.kinds[1].color }]).then(function () {
      if (slots[1]) return;
      slots[1] = PP.newSlot(k, S.kinds[1].color); slots[1].ps.x = 0.45; slots[0].ps.x = Math.min(slots[0].ps.x, -0.45); slots[1].ps.face = -1;
      toast('Player 2 joined as ' + kindName(k)); renderPanel(); SV.castChanged();
    });
  }

  var DU = PP.danceui, DN = PP.dance, SV = PP.showui;
  function dOn() { return DU.on() && mode !== 'review'; }
  /* keys and buttons that mean something else in dance mode */
  var DANCE_OFF = ['hop', 'emote', 'toggle', 'eup', 'edown', 'eleft', 'eright', 'recenter', 'reseteyes'];

  /* ---------- the loop ---------- */
  var frameNo = 0, tMs = [];
  /* each part of a frame runs on its own, so a problem in one (a picture still loading, a panel) never stops the controller being read */
  var loopErr = '';
  function guard(name, fn) { try { fn(); } catch (e) { var m = name + ': ' + (e && e.message || e); if (m !== loopErr) { loopErr = m; if (window.console) console.error('Puppet Studio ' + m); } } }
  var looping = false;
  function startLoop() { if (!looping) { looping = true; requestAnimationFrame(loop); } }
  function loop(now) {
    requestAnimationFrame(loop);
    var dtReal = last ? (now - last) / 1000 : 1 / 60; last = now;
    var inputs = { pads: [], kb: null };
    guard('controller', function () { inputs = PP.poll(); });
    lastPads = inputs;
    guard('pads', function () { trackPads(inputs); });
    guard('mic', readLevel);
    guard('puppets', function () { if (mode === 'review') playbackTick(now); else simTick(dtReal, inputs); });
    var t0 = performance.now();
    guard('drawing', render);
    var ms = performance.now() - t0;
    tMs.push(ms); if (tMs.length > 30) tMs.shift();
    if (++frameNo % 30 === 0) guard('quality', adaptQuality);
    guard('status', updateLive);
  }
  /* Chrome and Safari announce a controller once a button is pressed; make sure the loop is running and the panels say so */
  window.addEventListener('gamepadconnected', function (e) { startLoop(); if (e && e.gamepad && !padNames[e.gamepad.index]) toast('Controller found: ' + shortId(e.gamepad.id)); });
  window.addEventListener('gamepaddisconnected', function () { guard('pads', function () { renderPanel(); renderBar(); }); });
  function trackPads(inputs) {
    var n = inputs.pads.length;
    inputs.pads.forEach(function (p) { if (!padNames[p.index]) { padNames[p.index] = p.id; toast('Controller connected: ' + shortId(p.id)); } });
    Object.keys(padNames).forEach(function (k) { if (!inputs.pads.some(function (p) { return String(p.index) === k; })) { toast('Controller disconnected: ' + shortId(padNames[k]), 4000); delete padNames[k]; } });
    if (n !== padCount) { padCount = n; renderPanel(); renderBar(); updateTouch(); }
  }
  function shortId(id) { return String(id).replace(/\s*\(.*$/, '').slice(0, 40) || 'controller'; }

  function simTick(dtReal, inputs) {
    var p1 = inputs.pads[0] || null, p2 = inputs.pads[1] || null;
    var in0 = mergeInput(p1, inputs.kb, !p1), dance = dOn();
    if (dance) {
      DU.press(in0.pressed); DANCE_OFF.forEach(function (k) { delete in0.pressed[k]; }); in0.walk = false;
      slots.forEach(function (sl) { if (sl) sl.mode = 'face'; });
    }
    // the keys and buttons that belong to the whole page
    if (in0.pressed.record) toggleRecord();
    if (in0.pressed.backdrop && !SV.fullscreen()) nextBackdrop();
    var live = mode === 'live';
    var in1 = p2 ? mergeInput(p2, null, false) : null;
    if (in1 && dance) { DANCE_OFF.forEach(function (k) { delete in1.pressed[k]; }); in1.walk = false; }
    if (p2 && !slots[1] && live && p2.pressed.hop) joinPlayer2();
    applyPressed(0, slots[0], in0.pressed, mode === 'live');
    if (slots[1] && in1) applyPressed(1, slots[1], in1.pressed, mode === 'live');
    var dt = mode === 'rec' ? Math.min(dtReal, 2) : Math.min(dtReal, 0.1);
    acc += dt;
    var voice = S.follow && mic.an ? mic.env : 0;
    while (acc >= PP.STEP) {
      acc -= PP.STEP;
      PP.stepSlot(slots[0], { lx: in0.lx, ly: in0.ly, rx: in0.rx, ry: in0.ry, lt: in0.lt, rt: in0.rt, walk: in0.walk, voice: voice }, PP.STEP);
      if (slots[1]) PP.stepSlot(slots[1], in1 ? { lx: in1.lx, ly: in1.ly, rx: in1.rx, ry: in1.ry, lt: in1.lt, rt: in1.rt, walk: in1.walk, voice: 0 } : { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, walk: false, voice: 0 }, PP.STEP);
      if (dance && mode !== 'count') DU.step(PP.STEP);
      if (mode === 'rec') {
        steps++;
        if (steps % 2 === 0) pushFrame();
        if (rec.frames >= MAX_FRAMES) { stopRecording(); break; }
      }
    }
    if (mode === 'count') {
      countdownT -= dtReal;
      var Pd = dance ? 60 / DU.bpm() : 1, n = Math.ceil(countdownT / Pd);
      if (dance) { DU.setClock(countdownT > 90 ? 0 : -countdownT); DU.pump(); }
      if (countdownT <= 0) beginRecording();
      else if (n !== countN && countdownT < 90) { countN = n; $('count').textContent = String(n); }
    }
    if (mode === 'rec') $('recTime').textContent = fmtTime(rec.frames / PP.FPS);
  }

  /* ---------- recording ---------- */
  function toggleRecord() {
    if (mode === 'live') startRecordFlow();
    else if (mode === 'count') cancelCountdown();
    else if (mode === 'rec') stopRecording();
    else toast('Press Retake to record again, or Keep to save this take.');
  }
  function startRecordFlow() {
    if (mode !== 'live') return;
    say('');
    var p = S.mic ? ensureMic() : Promise.resolve(false);
    mode = 'count'; renderBar();
    DU.stopPreview();
    p.then(function () {
      if (mode !== 'count') return;
      var lead = dOn() ? 3 * 60 / DU.bpm() : 3;
      countdownT = lead; countN = 0; $('count').hidden = false; $('count').textContent = '3'; acc = 0;
      if (dOn()) { DU.reset(-lead); DU.startAudio(lead); }
    });
    countdownT = 99;   // wait for the microphone question before counting
  }
  function cancelCountdown() { DU.stopAudio(); mode = 'live'; $('count').hidden = true; renderBar(); }
  function beginRecording() {
    $('count').hidden = true;
    mode = 'rec'; steps = 0; acc = 0;
    if (dOn()) DU.setClock(0);
    rec = { dance: dOn(), frames: 0, slots: slots.filter(function (s) { return s; }).map(function (s) { return { kind: s.kind, color: s.color, data: [] }; }), t0: performance.now() };
    recorder = null; recChunks = []; recMime = '';
    if (S.mic && mic.stream && window.MediaRecorder) {
      try {
        recMime = PP.pickAudioMime();
        recorder = recMime ? new MediaRecorder(mic.stream, { mimeType: recMime }) : new MediaRecorder(mic.stream);
        recMime = recorder.mimeType || recMime;
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
        recorder.start(500);
      } catch (e) { recorder = null; say('The voice could not be recorded here. The take will have no voice.', true); }
    }
    $('recbar').hidden = false; $('recTime').textContent = '0:00'; renderBar();
  }
  function pushFrame() {
    var i, live = slots.filter(function (s) { return s; });
    for (i = 0; i < live.length; i++) rec.slots[i].data.push(PP.toArray(rec.dance ? DU.out(live[i].ps, rec.frames / PP.FPS) : live[i].ps));
    rec.frames++;
  }
  function stopRecording() {
    if (mode !== 'rec') return;
    var r = rec, rc = recorder;
    mode = 'review'; $('recbar').hidden = true; kept = false;
    take = { fps: PP.FPS, n: r.frames, aspect: S.aspect, backdrop: wset.wall, set: PP.cloneSet(wset), slots: r.slots, voice: null, _audio: null, dance: r.dance ? DU.snapshot() : null, _shot: SV.activeId() };
    DU.stopAudio();
    if (take.n < 2) { toast('That was too short. Try again.'); take = null; mode = 'live'; layoutStage(); renderBar(); renderPanel(); return; }
    function finish(blob) {
      if (blob && blob.size > 200) take.voice = { blob: blob, mime: recMime || blob.type, ext: PP.extOfMime(recMime || blob.type), offsetMs: 0 };
      startPlayback(0); renderBar(); renderPanel();
    }
    if (rc && rc.state !== 'inactive') { rc.onstop = function () { finish(new Blob(recChunks, { type: recMime || 'audio/webm' })); }; try { rc.stop(); } catch (e) { finish(null); } }
    else finish(null);
    layoutStage(); renderBar(); renderPanel();
  }
  function retake() {
    stopPlayback(); take = null; kept = false; mode = 'live'; recorder = null;
    layoutStage(); renderBar(); renderPanel();
  }

  /* ---------- playing a take back ---------- */
  function startPlayback(pos) {
    stopPlayback();
    pb.pos = pos || 0; pb.playing = true; pb.start = performance.now() - pb.pos * 1000;
    if (take && take.dance && take.dance._song) DU.playReview(pb.pos);
    if (take && take.voice) {
      try {
        pb.url = URL.createObjectURL(take.voice.blob); pb.audio = new Audio(); pb.audio.src = pb.url; pb.audio.currentTime = pb.pos;
        var pr = pb.audio.play(); if (pr && pr.catch) pr.catch(function () { toast('Press Play to hear the voice.'); pb.audio.pause(); pb.playing = false; renderBar(); });
      } catch (e) { pb.audio = null; }
    }
  }
  function stopPlayback() {
    DU.stopReview();
    if (pb.audio) { try { pb.audio.pause(); } catch (e) {} pb.audio = null; }
    if (pb.url) { try { URL.revokeObjectURL(pb.url); } catch (e) {} pb.url = ''; }
  }
  function setPlaying(on) {
    if (!take) return;
    pb.playing = on;
    if (take && take.dance && take.dance._song) { if (on) DU.playReview(pb.pos); else DU.stopReview(); }
    if (on) { pb.start = performance.now() - pb.pos * 1000; if (pb.audio) { try { pb.audio.currentTime = pb.pos; var pr = pb.audio.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} } }
    else if (pb.audio) { try { pb.audio.pause(); } catch (e) {} }
    renderBar();
  }
  function playbackTick(now) {
    if (!take) return;
    var dur = take.n / PP.FPS;
    if (pb.playing) {
      pb.pos = (pb.audio && !pb.audio.paused && pb.audio.currentTime > 0) ? pb.audio.currentTime : (now - pb.start) / 1000;
      if (pb.pos >= dur) { pb.pos = 0; pb.start = now; if (take.dance && take.dance._song) DU.playReview(0); if (pb.audio) { try { pb.audio.currentTime = 0; pb.audio.play(); } catch (e) {} } }
    }
    var sl = $('seek'); if (sl) { sl.value = Math.round(pb.pos / dur * 1000); }
    var tt = $('tm'); if (tt) tt.textContent = fmtTime(pb.pos) + ' / ' + fmtTime(dur);
    // the input is ignored in review, but still read so the buttons feel alive
    var inputs = lastPads, p1 = inputs.pads[0], kb = inputs.kb, pr = {};
    [p1, kb].forEach(function (s) { if (s && s.pressed) for (var k in s.pressed) pr[k] = true; });
    if (pr.backdrop && !SV.fullscreen()) nextBackdrop();
    if (pr.record) toast('Press Retake to record again, or Keep to save this take.');
  }

  /* ---------- drawing ---------- */
  function frameForScreen() {
    if (mode === 'review' && take) { var i = Math.min(take.n - 1, Math.floor(pb.pos * PP.FPS)); return PP.frameOf(take, Math.max(0, i)); }
    if (dOn()) return { t: performance.now() / 1000, slots: DU.drawSlots(slots, DU.clock(), DU.dd(), DU.settings().bk) };
    return { t: performance.now() / 1000, slots: slots.map(function (s) { return s ? { kind: s.kind, color: s.color, ps: s.ps } : null; }) };
  }
  function render() {
    var f = frameForScreen(), ed = PP.setui.editing();
    try { PP.drawFrame(pctx, pv.width, pv.height, f, null, { set: curSet(), placed: ed ? PP.setui.placed : null, framing: ed ? 'wide' : SV.framing(mode === 'review' && take ? take._shot : '') }); } catch (e) { /* a character still loading */ }
    if (ed) PP.setui.overlay(pctx, pv.width, pv.height);
  }
  function adaptQuality() {
    var avg = 0, i; for (i = 0; i < tMs.length; i++) avg += tMs[i]; avg /= Math.max(1, tMs.length);
    perf.ms = avg;
    var q = perf.q;
    if (avg > 24 && q > 0.4) q = Math.max(0.4, q * 0.8); else if (avg < 9 && q < 1) q = Math.min(1, q * 1.15);
    if (q !== perf.q) { perf.q = q; sizeCanvas(); }
  }
  PP.perf = perf;

  /* ---------- the bar under the stage ---------- */
  function renderBar() {
    var b = $('bar'), h = '';
    if (mode === 'live') {
      h = '<button type="button" class="btn primary rec" id="recBtn"><span class="dot"></span> Record</button>' +
        '<button type="button" class="chip" id="micBtn" aria-pressed="' + (S.mic ? 'true' : 'false') + '">' + micLabel() + '</button>';
    } else if (mode === 'count') {
      h = '<button type="button" class="btn" id="recBtn">Cancel</button><span class="tm">Get ready</span>';
    } else if (mode === 'rec') {
      h = '<button type="button" class="btn primary rec" id="recBtn"><span class="sq"></span> Stop</button><span class="tm">Press Menu or R to stop. Up to 3 minutes.</span>';
    } else {
      h = '<button type="button" class="btn" id="playBtn">' + (pb.playing ? 'Pause' : 'Play') + '</button>' +
        '<input type="range" id="seek" min="0" max="1000" value="0" aria-label="Position in the take" style="flex:1 1 120px;min-width:90px">' +
        '<span class="tm" id="tm"></span>' +
        '<button type="button" class="btn" id="retakeBtn">' + (kept ? 'Record a new take' : 'Retake') + '</button>' +
        (take && take._shot && !take._stored ? '<button type="button" class="btn primary" id="keepShotBtn">Keep take for this shot</button>' : '<button type="button" class="btn primary" id="keepBtn">' + (kept ? 'Save' : 'Keep and save') + '</button>');
    }
    b.innerHTML = h;
    var q = function (id) { return $(id); };
    if (q('recBtn')) q('recBtn').onclick = toggleRecord;
    if (q('micBtn')) q('micBtn').onclick = function () {
      S.mic = !S.mic; persist();
      if (S.mic) ensureMic(); else stopMic();
      renderBar(); renderPanel();
    };
    if (q('playBtn')) q('playBtn').onclick = function () { setPlaying(!pb.playing); };
    if (q('seek')) q('seek').oninput = function () { var d = take.n / PP.FPS; pb.pos = this.value / 1000 * d; pb.start = performance.now() - pb.pos * 1000; if (pb.audio) { try { pb.audio.currentTime = pb.pos; } catch (e) {} } if (pb.playing && take.dance && take.dance._song) DU.playReview(pb.pos); };
    if (q('retakeBtn')) q('retakeBtn').onclick = retake;
    if (q('keepShotBtn')) q('keepShotBtn').onclick = function () { SV.keepTake(take); };
    if (q('keepBtn')) q('keepBtn').onclick = function () { kept = true; renderBar(); openSave(); };
    var bd = '', i;
    PP.BACKDROPS.forEach(function (d) { bd += '<button type="button" class="chip" data-bd="' + d.id + '" aria-pressed="' + (curSet().wall === d.id || (d.id === 'chi-river' && curSet().wall === 'chi-river-green')) + '">' + d.name + '</button>'; });
    $('bdChips').innerHTML = bd;
    var cur = mode === 'review' && take ? take.aspect : S.aspect;
    $('shChips').innerHTML = ['9:16', '16:9'].map(function (a) { return '<button type="button" class="chip" data-asp="' + a + '" aria-pressed="' + (cur === a) + '">' + a + '</button>'; }).join('');
    void i; PP.setui.renderBar();
  }
  function micLabel() { return mic.state === 'asking' ? 'Mic: asking' : (mic.state === 'denied' ? 'Mic: blocked' : (S.mic ? 'Mic: on' : 'Mic: off')); }
  function nextBackdrop() {
    var cur = curSet().wall === 'chi-river-green' ? 'chi-river' : curSet().wall, i = -1;
    PP.BACKDROPS.forEach(function (d, k) { if (d.id === cur) i = k; });
    var nx = PP.BACKDROPS[(i + 1) % PP.BACKDROPS.length];
    setBackdrop(nx.id);
    toast('Backdrop: ' + nx.name);
  }
  function setBackdrop(id) { curSet().wall = id; if (mode === 'review' && take) take.backdrop = id; S.backdrop = id; persist(); setChanged(); renderBar(); renderPanel(); }
  function setAspect(a) { if (mode === 'review' && take) take.aspect = a; S.aspect = a; persist(); renderBar(); layoutStage(); SV.aspectChanged(a); }
  $('bdChips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && b.getAttribute('data-bd')) setBackdrop(b.getAttribute('data-bd')); });
  $('shChips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && b.getAttribute('data-asp')) setAspect(b.getAttribute('data-asp')); });

  /* on-screen buttons for a phone without a controller */
  function updateTouch() {
    var coarse = false; try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    $('touch').hidden = !(padCount === 0 && coarse && mode !== 'review');
    var want = dOn() ? 'dance' : 'plain';
    if ($('touch').getAttribute('data-kind') !== want) {
      $('touch').setAttribute('data-kind', want);
      $('touch').innerHTML = want === 'dance'
        ? '<button type="button" class="btn" data-hold="mouth">Mouth (hold)</button><button type="button" class="btn" data-hold="blink">Blink (hold)</button>' + DN.MOVES.map(function (m) { return '<button type="button" class="btn" data-tap="' + m.act + '">' + m.name + '</button>'; }).join('') + '<button type="button" class="btn" data-tap="dtap">Tap tempo</button>'
        : '<button type="button" class="btn" data-hold="mouth">Mouth (hold)</button><button type="button" class="btn" data-hold="blink">Blink (hold)</button><button type="button" class="btn" data-tap="hop">Hop</button><button type="button" class="btn" data-tap="emote">Emote</button>';
    }
  }
  $('touch').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var h = b.getAttribute('data-hold'), t = b.getAttribute('data-tap');
    if (h) { held[h] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) {} }
    if (t) tapQ[t] = true;
    e.preventDefault();
  });
  function relBtn(e) { var b = e.target.closest('button'); if (!b) return; var h = b.getAttribute('data-hold'); if (h) { held[h] = false; b.classList.remove('on'); } }
  $('touch').addEventListener('pointerup', relBtn); $('touch').addEventListener('pointercancel', relBtn);

  /* the badges on the stage: which mode each player is in */
  function updateLive() {
    var parts = [], i, sl;
    if (mode !== 'review') {
      for (i = 0; i < 2; i++) { sl = slots[i]; if (!sl) continue; parts.push('<span>' + (slots[1] ? 'P' + (i + 1) + ' ' : '') + (lastWalking(i) ? 'Walking' : (sl.mode === 'face' ? 'Face' : 'Arms')) + '</span>'); }
    }
    var html = parts.join('');
    if (html !== dirtyHud) { dirtyHud = html; $('hud').innerHTML = html; }
    if (mode === 'review' && take && take.dance) DU.light(pb.pos, take.dance.bpm, true);
    else DU.light(DU.clock(), DU.bpm(), dOn());
    DU.updateHint(); SV.tick();
    var pnl = S.panel;
    if (pnl === 'voice') { var m = $('lvl'); if (m) m.style.width = Math.round(clamp(mic.level * S.gain / 0.15, 0, 1) * 100) + '%'; }
    if (pnl === 'pad') updateDiagram();
  }
  function lastWalking(i) { var p = lastPads.pads[i] || (i === 0 ? lastPads.kb : null); return !!(p && p.held && p.held.walk); }

  /* ---------- the panel ---------- */
  var TABS = [['puppets', 'Puppets'], ['set', 'Set'], ['show', 'Show'], ['dance', 'Dance'], ['voice', 'Voice'], ['pad', 'Controller'], ['take', 'Take']];
  function renderTabs() {
    $('panelTabs').innerHTML = TABS.map(function (t) { return '<button type="button" class="chip" role="tab" data-panel="' + t[0] + '" aria-pressed="' + (S.panel === t[0]) + '" aria-selected="' + (S.panel === t[0]) + '">' + t[1] + '</button>'; }).join('');
  }
  $('panelTabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.panel = b.getAttribute('data-panel'); persist(); PP.setui.reset(); renderTabs(); renderPanel(); PP.setui.renderBar(); });

  function thumbOf(kind, color) {
    var key = kind + ':' + color; if (thumbs[key]) return thumbs[key];
    var look = PP.look(kind, color); if (!look || !look.parts.head) return '';
    var c = document.createElement('canvas'); c.width = c.height = 96;
    SK.drawCut(c.getContext('2d'), look.parts.head, 48, 48, 92, 92, {});
    thumbs[key] = c.toDataURL('image/png'); return thumbs[key];
  }
  function charPicker(i, kind, color) {
    var h = '<div class="chars" data-slot="' + i + '">';
    KINDS.forEach(function (k) {
      var t = thumbOf(k, k === kind ? color : 0), taken = !(mode === 'review') && otherKind(i) === k;
      h += '<button type="button" class="chip" data-kind="' + k + '" aria-pressed="' + (k === kind) + '"' + (taken ? ' disabled' : '') + '>' + (t ? '<img alt="" width="46" height="46" src="' + t + '">' : '<span style="height:46px"></span>') + kindName(k) + '</button>';
    });
    h += '</div>';
    var def = DP.PUPPETS[kind];
    if (def.colors && def.colors.length) {
      h += '<div class="colors" data-slot="' + i + '" role="group" aria-label="Color">';
      def.colors.forEach(function (c, ci) { h += '<button type="button" class="chip sw" data-color="' + ci + '" aria-pressed="' + (ci === color) + '" aria-label="' + esc(c.name) + '"><span class="swatch" style="background:' + c.sw + '"></span></button>'; });
      h += '</div>';
    }
    return h;
  }
  function renderPanel() {
    var p = $('panel'), h = '', i;
    renderTabs();
    if (S.panel === 'show') {
      h = SV.panelHtml();
    } else if (S.panel === 'set') {
      h = PP.setui.panelHtml();
    } else if (S.panel === 'dance') {
      h = DU.panelHtml();
    } else if (S.panel === 'puppets') {
      var list = (mode === 'review' && take) ? take.slots : slots.filter(function (s) { return s; });
      list.forEach(function (sl, idx) {
        h += '<div class="plrow"><h3>' + (list.length > 1 || (mode !== 'review' && padCount > 1) ? 'Player ' + (idx + 1) : 'Puppet') + '</h3>' + (idx === 1 && mode !== 'review' ? '<button type="button" class="btn small" id="dropP2">Remove</button>' : '') + '</div>';
        h += charPicker(idx, sl.kind, sl.color);
      });
      if (mode === 'review') h += '<p class="help">Pick another character to draw this take again with them. The take file keeps the choice.</p>';
      else if (!slots[1]) h += '<p class="help">' + (padCount > 1 ? 'Player 2: press A on the second controller to join.' : 'Player 2: connect a second controller and press A on it to join with a second puppet.') + '</p>';
    } else if (S.panel === 'voice') {
      h += '<h3>Microphone</h3><div class="sw"><button type="button" class="chip" id="micBtn2" aria-pressed="' + (S.mic ? 'true' : 'false') + '">' + micLabel() + '</button><span class="help">Records your voice with the take.</span></div>';
      h += '<div class="meter" aria-hidden="true"><i id="lvl"></i></div><p class="help">' + (mic.stream ? 'The bar moves when the microphone hears you.' : 'The microphone starts when you press Mic or Record the first time.') + '</p>';
      h += '<h3>Mouth</h3><div class="sw"><button type="button" class="chip" id="folBtn" aria-pressed="' + S.follow + '">Mouth follows my voice</button></div>';
      h += '<p class="help">The mouth opens with how loud you are. The right trigger still works, and the wider of the two wins.</p>';
      h += '<label class="lab" for="gain">Voice strength</label><input type="range" id="gain" min="0.5" max="4" step="0.1" value="' + S.gain + '">';
      if (!window.MediaRecorder) h += '<p class="note">This browser cannot record the voice. Takes will have no sound.</p>';
    } else if (S.panel === 'pad') {
      h += '<p class="help" id="padStatus">' + padStatusText() + '</p>';
      h += '<div class="pad">' + diagramSvg() + '</div>';
      h += '<table class="keys"><tbody><tr><th>A</th><td>Hop</td></tr><tr><th>B</th><td>Emote (love, mad, laugh, confused)</td></tr><tr><th>X (hold)</th><td>Walk: left stick moves, up and down go back and forward</td></tr><tr><th>Y</th><td>Switch the sticks between face and arms</td></tr><tr><th>D-pad</th><td>Love, laugh, sad, confused</td></tr><tr><th>LB, RB</th><td>Other character</td></tr><tr><th>Menu</th><td>Record or stop</td></tr><tr><th>View</th><td>Next backdrop</td></tr></tbody></table>';
      h += '<h3>Dance mode</h3><p class="help">With Dance mode on (Dance tab), these buttons play moves on the beat instead.</p>' + DU.mapHtml();
      h += '<div class="row"><button type="button" class="btn" id="remapOpen">Change buttons</button><button type="button" class="btn" id="helpOpen">Keyboard keys</button></div>';
      h += '<p class="perf" id="perf"></p>';
    } else {
      if (take) {
        var dur = take.n / PP.FPS;
        h += '<h3>Your take</h3><p>' + fmtTime(dur) + ' long, ' + take.n + ' frames at 30 a second' + (take.voice ? ', with your voice.' : ', no voice.') + '</p>';
        h += '<div class="row"><button type="button" class="btn primary" id="saveOpen">Save</button><button type="button" class="btn" id="retakeP">Retake</button></div>';
      } else h += '<p>Record a take, press Keep, and it can be saved as a video, a transparent picture set, a voice file or a take file.</p>';
      h += '<div class="exgrp"><h3>Open a take file</h3><p class="help">Load a .dibstake saved earlier to draw it again with another backdrop, shape or character.</p><button type="button" class="btn" id="openBtn">Open take</button></div>';
    }
    p.innerHTML = h;
    var q = $;
    if (q('micBtn2')) q('micBtn2').onclick = function () { S.mic = !S.mic; persist(); if (S.mic) ensureMic(); else stopMic(); renderBar(); renderPanel(); };
    if (q('folBtn')) q('folBtn').onclick = function () { S.follow = !S.follow; persist(); if (S.follow) ensureMic(); renderPanel(); };
    if (q('gain')) q('gain').oninput = function () { S.gain = parseFloat(this.value); persist(); };
    if (q('remapOpen')) q('remapOpen').onclick = openRemap;
    if (q('helpOpen')) q('helpOpen').onclick = openHelp;
    if (q('saveOpen')) q('saveOpen').onclick = function () { kept = true; renderBar(); openSave(); };
    if (q('retakeP')) q('retakeP').onclick = retake;
    if (q('openBtn')) q('openBtn').onclick = function () { $('openFile').click(); };
    if (q('dropP2')) q('dropP2').onclick = function () { slots[1] = null; slots[0].ps.x = 0; renderPanel(); SV.castChanged(); };
    void i;
    if (S.panel === 'set') PP.setui.afterRender();
    if (S.panel === 'show') SV.afterRender();
  }
  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var grp = b.closest('[data-slot]'); if (!grp) return;
    var i = parseInt(grp.getAttribute('data-slot'), 10), sl = (mode === 'review' && take) ? take.slots[i] : slots[i]; if (!sl) return;
    if (b.getAttribute('data-kind')) setKind(i, b.getAttribute('data-kind'), 0);
    else if (b.getAttribute('data-color') !== null) setKind(i, sl.kind, parseInt(b.getAttribute('data-color'), 10));
  });
  function padStatusText() {
    if (!padCount) {
      if (!navigator.getGamepads) return 'This browser cannot read controllers. Try Chrome or Edge on a computer. The keyboard works too (see Keyboard keys).';
      return 'No controller found. Connect an Xbox controller with Bluetooth or a cable, click this page once, then press any button on the controller. The keyboard works too (see Keyboard keys).' + (loopErr ? ' Problem seen: ' + loopErr : '');
    }
    return lastPads.pads.map(function (p, i) { return 'Player ' + (i + 1) + ': ' + shortId(p.id); }).join('. ') + '.';
  }
  function diagramSvg() {
    var ink = '#2a2350';
    function btn(id, x, y, t) { return '<circle id="d-' + id + '" cx="' + x + '" cy="' + y + '" r="11" fill="#fffdf8" stroke="' + ink + '" stroke-width="2.5"/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle">' + t + '</text>'; }
    return '<svg viewBox="0 0 360 214" role="img" aria-label="Controller. Left stick, right stick, triggers and buttons light up when you use them.">' +
      '<path d="M72 54C42 54 22 122 28 160C32 192 64 198 82 172L100 150L260 150L278 172C296 198 328 192 332 160C338 122 318 54 288 54Z" fill="#fffdf8" stroke="' + ink + '" stroke-width="3"/>' +
      '<rect id="d-lt" x="44" y="12" width="82" height="24" rx="7" fill="#fffdf8" stroke="' + ink + '" stroke-width="2.5"/><text x="85" y="29" text-anchor="middle" id="t-lt">LT blink</text>' +
      '<rect id="d-rt" x="234" y="12" width="82" height="24" rx="7" fill="#fffdf8" stroke="' + ink + '" stroke-width="2.5"/><text x="275" y="29" text-anchor="middle">RT mouth</text>' +
      '<rect id="d-lb" x="52" y="39" width="66" height="9" rx="4" fill="#fffdf8" stroke="' + ink + '" stroke-width="2"/><rect id="d-rb" x="242" y="39" width="66" height="9" rx="4" fill="#fffdf8" stroke="' + ink + '" stroke-width="2"/>' +
      '<circle cx="96" cy="88" r="25" fill="#fffdf8" stroke="' + ink + '" stroke-width="2.5"/><circle id="d-ls" cx="96" cy="88" r="10" fill="' + ink + '"/><text x="96" y="127" text-anchor="middle" id="t-ls">Head</text>' +
      '<circle cx="222" cy="126" r="25" fill="#fffdf8" stroke="' + ink + '" stroke-width="2.5"/><circle id="d-rs" cx="222" cy="126" r="10" fill="' + ink + '"/><text x="222" y="170" text-anchor="middle" id="t-rs">Eyes</text>' +
      '<path id="d-dp" d="M132 112h12v10h10v12h-10v10h-12v-10h-10v-12h10z" fill="#fffdf8" stroke="' + ink + '" stroke-width="2.5"/><text x="138" y="170" text-anchor="middle">D-pad</text>' +
      btn('y', 268, 64, 'Y') + btn('x', 246, 86, 'X') + btn('b', 290, 86, 'B') + btn('a', 268, 108, 'A') +
      '<text x="180" y="86" text-anchor="middle" id="t-mode" style="font-size:13px">Face</text></svg>';
  }
  function updateDiagram() {
    var svg = document.querySelector('.pad svg'); if (!svg) return;
    var p = lastPads.pads[0] || lastPads.kb, sl = slots[0]; if (!p || !sl) return;
    function lit(id, on) { var e = svg.querySelector('#d-' + id); if (e) e.setAttribute('fill', on ? '#fff3a8' : '#fffdf8'); }
    var h = p.held || {}, ls = svg.querySelector('#d-ls'), rs = svg.querySelector('#d-rs');
    ls.setAttribute('cx', 96 + p.lx * 14); ls.setAttribute('cy', 88 + p.ly * 14); rs.setAttribute('cx', 222 + p.rx * 14); rs.setAttribute('cy', 126 + p.ry * 14);
    lit('lt', p.lt > 0.2); lit('rt', p.rt > 0.2); lit('a', h.hop); lit('b', h.emote); lit('x', h.walk); lit('y', h.toggle); lit('lb', h.prev); lit('rb', h.next);
    var walking = !!h.walk, face = sl.mode === 'face';
    var tl = walking ? 'Walk' : (face ? 'Head' : 'Left arm'), tr = walking ? 'Eyes' : (face ? 'Eyes' : 'Right arm');
    svg.querySelector('#t-ls').textContent = tl; svg.querySelector('#t-rs').textContent = tr;
    svg.querySelector('#t-mode').textContent = walking ? 'Walking' : (face ? 'Face' : 'Arms');
    var pf = $('perf'); if (pf) pf.textContent = 'Drawing ' + perf.w + ' by ' + perf.h + ', ' + perf.ms.toFixed(1) + ' ms a frame';
    var st = $('padStatus'); if (st) { var tx = padStatusText(); if (st.textContent !== tx) st.textContent = tx; }
  }

  /* ---------- sheets: controls and remap ---------- */
  function openModal(id) { $(id).hidden = false; }
  function closeModal(id) { $(id).hidden = true; }
  function openHelp() {
    var h = '<h3>Controller</h3><table class="keys"><tbody>' + PP.ACTIONS.map(function (a) { return '<tr><th>' + PP.BUTTON_NAMES[PP.map[a.id]] + '</th><td>' + a.name + '</td></tr>'; }).join('') + '<tr><th>Left stick</th><td>Head turn and tilt, or the left arm, or walking while the walk button is held</td></tr><tr><th>Right stick</th><td>Eyes, or the right arm</td></tr></tbody></table>';
    h += '<h3>Keyboard</h3><table class="keys"><tbody>' + PP.KEYS.map(function (k) { return '<tr><th>' + esc(k[0]) + '</th><td>' + esc(k[1]) + '</td></tr>'; }).join('') + '</tbody></table>';
    h += '<p class="help">Player 2 joins by pressing A on a second controller.</p>';
    $('helpBody').innerHTML = h; openModal('helpModal'); $('helpClose').focus();
  }
  $('helpBtn').addEventListener('click', openHelp);
  $('helpClose').addEventListener('click', function () { closeModal('helpModal'); });
  $('remapBtn').addEventListener('click', function () { closeModal('helpModal'); openRemap(); });
  var listening = null;
  function openRemap() { listening = null; renderRemap(); openModal('remapModal'); $('rmClose').focus(); }
  function renderRemap() {
    $('rmList').innerHTML = PP.ACTIONS.map(function (a) {
      var isL = listening === a.id;
      return '<span>' + esc(a.name) + '</span><b>' + (isL ? 'Press a button' : PP.BUTTON_NAMES[PP.map[a.id]]) + '</b><button type="button" class="btn" data-act="' + a.id + '">' + (isL ? 'Cancel' : 'Change') + '</button>';
    }).join('');
  }
  $('rmList').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var id = b.getAttribute('data-act');
    if (listening === id) { listening = null; renderRemap(); return; }
    listening = id; renderRemap();
    var mine = id;
    PP.nextButton(function () { return listening !== mine || $('remapModal').hidden; }).then(function (idx) {
      if (idx < 0 || listening !== mine) return;
      PP.map[mine] = idx; PP.saveMap(); listening = null; renderRemap(); renderPanel();
    });
  });
  $('rmReset').addEventListener('click', function () { PP.resetMap(); listening = null; renderRemap(); renderPanel(); });
  $('rmClose').addEventListener('click', function () { listening = null; closeModal('remapModal'); });

  /* ---------- saving ---------- */
  var sheet = { aspect: '9:16', bg: 'scene', keep: true, sound: 'tiktok' }, aacOk = null;
  function openSave() {
    if (!take) return;
    sheet.aspect = take.aspect; if (sheet.bg !== 'green') sheet.bg = 'scene';
    $('svInfo').textContent = fmtTime(take.n / PP.FPS) + ', ' + take.n + ' frames at 30 a second' + (take.voice ? ', with your voice.' : ', no voice.');
    renderSave(); openModal('saveModal'); $('svClose').focus();
    if (aacOk === null) PP.aacSupported().then(function (ok) { aacOk = ok; renderSave(); });
  }
  function renderSave() {
    if (!take) return;
    var bd = PP.BACKDROPS.filter(function (d) { return d.id === take.backdrop; })[0], sz = PP.sizeFor(sheet.aspect), h = '';
    var sg = take.dance && take.dance._song, snd = !!sg && sheet.sound === 'song';
    if (take.dance) {
      h += '<div class="exgrp"><h3>Sound in the video</h3><div class="grp" role="group" aria-label="Sound in the video" style="justify-content:flex-start"><button type="button" class="chip" data-snd="tiktok" aria-pressed="' + (!snd) + '">TikTok ready (silent, add the sound in TikTok)</button><button type="button" class="chip" data-snd="song" aria-pressed="' + snd + '"' + (sg ? '' : ' disabled') + '>With my song</button></div>';
      h += '<p class="help">' + (snd ? 'The song starts on its first beat, at the first frame, and is mixed with your voice if you recorded one. ' + (aacOk === false ? 'This browser cannot put sound into an MP4, so you get a silent MP4 and the song-timed .wav to use with it.' : '') : 'The video keeps the beat at exactly ' + take.dance.bpm + ' BPM from the first frame, so the sound you pick in TikTok lines up when you start it on its first beat.') + (sg ? '' : ' To use a song, load one in the Dance tab before you record.') + '</p></div>';
    }
    h += '<div class="exgrp"><h3>Video (MP4)</h3>';
    h += '<div class="grp" role="group" aria-label="Video shape" style="justify-content:flex-start"><button type="button" class="chip" data-sa="9:16" aria-pressed="' + (sheet.aspect === '9:16') + '">Vertical 9:16, 1080 by 1920</button><button type="button" class="chip" data-sa="16:9" aria-pressed="' + (sheet.aspect === '16:9') + '">Wide 16:9, 1920 by 1080</button></div>';
    h += '<div class="grp" role="group" aria-label="Video background" style="justify-content:flex-start;margin-top:8px"><button type="button" class="chip" data-sb="scene" aria-pressed="' + (sheet.bg === 'scene') + '">' + (bd && bd.id !== 'none' ? esc(bd.name) + ' backdrop' : 'Cream paper') + '</button><button type="button" class="chip" data-sb="green" aria-pressed="' + (sheet.bg === 'green') + '">Green screen</button></div>';
    if (take.set && take.set.props.length) h += '<div class="grp" role="group" aria-label="Props" style="justify-content:flex-start;margin-top:8px"><button type="button" class="chip" data-keep="1" aria-pressed="' + sheet.keep + '">Keep props (' + take.set.props.length + ')</button><span class="help" style="align-self:center">For the green screen and the transparent pictures: the wall and floor go, the props stay.</span></div>';
    h += '<div class="exrow"><button type="button" class="btn primary" id="exMp4"' + (SK.mp4.supported() ? '' : ' disabled') + '>Make MP4</button><span class="help">' + (SK.mp4.supported() ? 'Steady 30 frames a second, ready for TikTok and Instagram. ' + sz.w + ' by ' + sz.h + '.' : 'This browser cannot make MP4 files here. Use the picture set or the video with sound below.') + '</span></div>';
    if ((take.voice || snd) && aacOk === false) h += '<p class="note">This browser cannot put sound into an MP4 itself. The MP4 will have no sound. Save the voice file too and add it in your editor, or make a video with sound (it plays the take once while it records).</p><div class="exrow"><button type="button" class="btn" id="exReal">Make video with sound (plays once)</button></div>';
    h += '</div>';
    h += '<div class="exgrp"><h3>Transparent</h3><div class="exrow"><button type="button" class="btn" id="exPng">Pictures (.zip)</button><span class="help">One PNG per frame with a see-through background, 30 fps, plus the voice and a how-to for Final Cut, Premiere and DaVinci Resolve. ' + sz.w + ' by ' + sz.h + '.</span></div></div>';
    h += '<div class="exgrp"><h3>Voice and take</h3><div class="exrow"><button type="button" class="btn" id="exWav"' + (take.voice || snd ? '' : ' disabled') + '>' + (snd ? 'Song and voice (.wav)' : 'Voice (.wav)') + '</button><button type="button" class="btn" id="exTake">Take file (.dibstake)</button></div><p class="help">The take file keeps every move and your voice. Open it later to draw it again with another backdrop, shape or character.</p></div>';
    $('svBody').innerHTML = h;
  }
  $('svBody').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.getAttribute('data-snd')) { sheet.sound = b.getAttribute('data-snd'); renderSave(); return; }
    if (b.getAttribute('data-sa')) { sheet.aspect = b.getAttribute('data-sa'); renderSave(); return; }
    if (b.getAttribute('data-keep')) { sheet.keep = !sheet.keep; renderSave(); return; }
    if (b.getAttribute('data-sb')) { sheet.bg = b.getAttribute('data-sb'); renderSave(); return; }
    var id = b.id;
    if (id === 'exMp4') doMp4(false); else if (id === 'exReal') doMp4(true); else if (id === 'exPng') doPng(); else if (id === 'exWav') doWav(); else if (id === 'exTake') doTake();
  });
  $('svClose').addEventListener('click', function () { closeModal('saveModal'); });

  function showProgress(title, text) { $('prTitle').textContent = title; $('prText').textContent = text || ''; $('prBar').value = 0; $('progressModal').hidden = false; }
  function setProgress(p, text) { $('prBar').value = Math.round(p * 100); if (text) $('prText').textContent = text; }
  $('prCancel').addEventListener('click', function () { if (job) job.cancelled = true; });
  function endJob() { $('progressModal').hidden = true; job = null; }
  function audioFor() {
    var sg = take.dance && take.dance._song && sheet.sound === 'song' ? take.dance._song : null, key = sg ? 'song' : 'voice';
    if (!take.voice && !sg) return Promise.resolve(null);
    if (!take._audio || take._audioKey !== key) {
      take._audioKey = key;
      take._audio = (take.voice ? PP.decodeVoice(take.voice, take.n) : Promise.resolve(null)).then(function (v) {
        if (!sg) return v;
        return DN.mixSong({ buf: sg.buf, offset: take.dance.offset }, v, take.n).then(null, function () { return v; });
      });
    }
    return take._audio;
  }
  function stamp() { return 'dibs-puppet'; }
  function doMp4(realtime) {
    if (job) return;
    var asp = sheet.aspect, sz = PP.sizeFor(asp), green = sheet.bg === 'green';
    job = { cancelled: false };
    showProgress(realtime ? 'Recording with sound' : 'Making your video', sz.w + ' by ' + sz.h + ', ' + take.n + ' frames' + (realtime ? '. It plays once while it records, so keep this page open.' : ', 30 a second. Keep this page open.'));
    audioFor().then(function (audio) {
      var o = { aspect: asp, bg: green ? 'green' : null, solid: !green && take.set.wall === 'none', props: green ? sheet.keep : true, audio: audio, onProgress: function (p) { setProgress(p); }, isCancelled: function () { return job && job.cancelled; } };
      return (realtime ? PP.exportRealtime(take, o) : PP.exportMp4(take, o)).then(function (r) { return { r: r, audio: audio }; });
    }).then(function (x) {
      var r = x.r; endJob();
      var name = stamp() + (sheet.bg === 'green' ? '-green' : '') + '-' + asp.replace(':', 'x'), ext = realtime ? (/mp4/.test(r.blob.type) ? 'mp4' : 'webm') : 'mp4';
      var help = sheet.bg === 'green' ? 'Put this in CapCut, iMovie or any editor and key out the green (#00B140).' : 'Ready to post to TikTok or Instagram.';
      var extra = null;
      var songMode = !!(take.dance && take.dance._song && sheet.sound === 'song');
      if (x.audio && !r.audio) { help += songMode ? ' This MP4 is silent, because this browser cannot put sound into an MP4. Save the song .wav below: it starts at the same moment as the first frame, so put both in your editor.' : ' This file has no sound, because this browser cannot add it. Save the voice below and add it in your editor.'; extra = 'wav'; }
      else if (take.dance && !songMode && !x.audio) help = 'Silent on purpose, with the beat locked to ' + take.dance.bpm + ' BPM. In TikTok add your sound and start it on its first beat.';
      else if (x.audio && !r.voice && !realtime) { help += ' The voice could not be read in this browser, so the sound is silent. Save the voice file instead.'; extra = 'wav'; }
      showResult({ blob: r.blob, type: r.blob.type || 'video/mp4', name: name, ext: ext, kind: 'video', info: r.w + ' by ' + r.h + ', ' + fmtTime(take.n / PP.FPS) + ', ' + bytesText(r.blob.size) + ', ' + ext.toUpperCase() + (x.audio && r.audio ? ', with sound' : ', no sound'), help: help, extra: extra });
    }, function (e) {
      var c = e && e.code; endJob();
      if (c === 'cancelled') return say('Cancelled.');
      if (c === 'unsupported') return say('This browser cannot make MP4 video here. Make the picture set or the live recording instead.', true);
      say('Could not make the video: ' + (e && e.message || e), true);
    });
  }
  function doPng() {
    if (job) return;
    var sz = PP.sizeFor(sheet.aspect);
    job = { cancelled: false };
    showProgress('Making the pictures', sz.w + ' by ' + sz.h + ', ' + take.n + ' pictures with a see-through background.');
    audioFor().then(function (audio) {
      return PP.exportPngZip(take, { aspect: sheet.aspect, props: sheet.keep, audio: audio, onProgress: function (p) { setProgress(p); }, isCancelled: function () { return job && job.cancelled; } });
    }).then(function (r) {
      endJob();
      showResult({ blob: r.blob, type: 'application/zip', name: stamp() + '-frames-' + sheet.aspect.replace(':', 'x'), ext: 'zip', kind: 'file', info: r.frames + ' pictures, ' + r.w + ' by ' + r.h + ', 30 fps, ' + bytesText(r.blob.size) + ', ZIP', help: 'Unzip it, then import the frames folder as an image sequence at 30 fps. The README.txt inside says how for Final Cut, Premiere and DaVinci Resolve.' });
    }, function (e) { endJob(); if (e && e.code === 'cancelled') return say('Cancelled.'); say('Could not make the pictures: ' + (e && e.message || e), true); });
  }
  function doWav() {
    audioFor().then(function (audio) {
      if (!audio) return say('The voice could not be read in this browser.', true);
      var b = PP.wavBlob(audio);
      var sm = !!(take.dance && take.dance._song && sheet.sound === 'song');
      showResult({ blob: b, type: 'audio/wav', name: stamp() + (sm ? '-song' : '-voice'), ext: 'wav', kind: 'file', info: fmtTime(take.n / PP.FPS) + ', 44.1 kHz stereo, ' + bytesText(b.size) + ', WAV', help: 'It starts at the same moment as the first frame of the video.' });
    });
  }
  function doTake() {
    PP.takeFile(take).then(function (b) {
      showResult({ blob: b, type: 'application/zip', name: stamp(), ext: 'dibstake', kind: 'file', info: bytesText(b.size) + ', take file', help: 'Keep this file. Open take in Puppet Studio loads it again.' });
    }, function (e) { say('Could not make the take file: ' + (e && e.message || e), true); });
  }

  /* ---------- results ---------- */
  var cur = null, lastUrl = '';
  function canShareFile(file) { try { return !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } }
  function showResult(r) {
    cur = r;
    if (lastUrl) { try { URL.revokeObjectURL(lastUrl); } catch (e) {} }
    lastUrl = URL.createObjectURL(r.blob);
    $('resTitle').textContent = r.kind === 'video' ? 'Your video' : (r.kind === 'image' ? 'Your picture' : 'Ready to save');
    $('resBox').innerHTML = r.kind === 'video' ? '<video controls loop playsinline src="' + lastUrl + '"></video>' : (r.kind === 'image' ? '<img alt="The finished picture" src="' + lastUrl + '">' : '');
    $('resBox').hidden = r.kind !== 'video' && r.kind !== 'image';
    $('resInfo').textContent = r.info; $('resHelp').textContent = r.help || '';
    var dl = $('resDownload'); dl.href = lastUrl; dl.setAttribute('download', r.name + '.' + r.ext);
    var file = null; try { file = new File([r.blob], r.name + '.' + r.ext, { type: r.type }); } catch (e) {}
    var sh = $('resShare'); sh.hidden = !(file && canShareFile(file)); sh._file = file; dl.textContent = sh.hidden ? 'Save' : 'Download';
    $('resExtra').hidden = r.extra !== 'wav';
    $('saveModal').hidden = true; $('resultModal').hidden = false; $('resClose').focus();
  }
  $('resClose').addEventListener('click', function () { $('resultModal').hidden = true; var v = $('resBox').querySelector('video'); if (v) v.pause(); if (take) openSave(); });
  $('resShare').addEventListener('click', function () { var f = $('resShare')._file; if (f && navigator.share) navigator.share({ files: [f], title: 'DIBS puppet' }).catch(function () {}); });
  $('resExtra').addEventListener('click', function () {
    $('resultModal').hidden = true; doWav();
  });

  /* ---------- opening a take file ---------- */
  $('openFile').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = ''; if (!f) return;
    say('Opening the take.');
    PP.readTake(f).then(function (t) {
      var sj = t.dance && t.dance._songBlob ? DN.decodeSong(t.dance._songBlob).then(function (buf) { t.dance._song = { name: t.dance.song ? t.dance.song.name : 'song', size: t.dance._songBlob.size, file: t.dance._songBlob, buf: buf, det: null, offset: t.dance.offset }; }, function () {}) : Promise.resolve();
      return Promise.all([PP.loadLooks(PP.takeKinds(t)), sj]).then(function () {
        if (mode === 'rec' || mode === 'count') return say('Stop recording first.', true);
        stopPlayback(); take = t; take._audio = null; kept = true; mode = 'review'; S.aspect = t.aspect; persist(); PP.setui.reset(); PP.ready(t.set);
        say('Take opened. Pick another backdrop, shape or character, then Save.');
        layoutStage(); startPlayback(0); renderBar(); renderPanel();
      });
    }, function (e) { say(e && e.message || 'Could not open that file.', true); });
  });

  /* ---------- the rest ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') ['helpModal', 'remapModal', 'saveModal', 'resultModal'].forEach(function (id) { if (!$(id).hidden) { $(id).hidden = true; listening = null; } });
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && pb.audio) { try { pb.audio.pause(); } catch (e) {} } });

  /* the Set tab: hooks, and the working set kept in this browser between visits */
  var saveT = 0;
  function setChanged() {
    clearTimeout(saveT);
    saveT = setTimeout(function () { if (curSet() === wset) { PP.sets.put(wset, PP.sets.WORK).then(null, function (e) { toast(e.message, 5000); }); SV.stageChanged(); } }, 700);
  }
  PP.setui.init({ pv: pv, getSet: curSet, panel: function () { return S.panel; }, mode: function () { return mode; }, toast: toast, say: say, renderPanel: renderPanel, changed: function () { setChanged(); } });
  PP.onPropLoaded = function () { };
  DU.init({
    S: S, mode: function () { return mode; }, take: function () { return take; }, panel: function () { return S.panel; }, persist: persist, toast: toast, say: say, renderPanel: renderPanel,
    danceToggled: function () {
      if (DU.on()) { PP.loadLooks(DU.settings().bk.kinds); DU.reset(0); if (DU.settings().bk.on) fixLeader(true); layoutStage(); }
      else fixLeader(false);
      updateTouch(); renderBar(); renderPanel();
    },
    backupsChanged: function () {
      var bk = DU.bk(); PP.loadLooks(bk.kinds).then(function () { renderPanel(); });
      if (mode !== 'review') fixLeader(DU.on() && bk.on);
    }
  });
  /* with backups on the leader stands a little closer in, so three puppets fit */
  function fixLeader(on) { var s = slots[0]; if (!s) return; if (on) { s.ps.z = DN.LEADER_Z; s.ps.x = 0; } else if (s.ps.z === DN.LEADER_Z) s.ps.z = 1; }
  /* the Show tab: what it can ask of this page */
  function applyStage(set, cast, aspect) {
    if (aspect && aspect !== S.aspect) { S.aspect = aspect; persist(); }
    return PP.loadLooks(cast).then(function () {
      if (mode !== 'live') return;
      var s = PP.cloneSet(set), i;
      wset.wall = s.wall; wset.wallPic = s.wallPic; wset.floor = s.floor; wset.floorY = s.floorY; wset.pics = s.pics; wset.props = s.props; wset._bg = null; PP.invalidateBg(); S.backdrop = s.wall;
      slots[0] = PP.newSlot(cast[0].kind, cast[0].color || 0); slots[1] = cast[1] ? PP.newSlot(cast[1].kind, cast[1].color || 0) : null;
      if (slots[1]) { slots[0].ps.x = -0.45; slots[1].ps.x = 0.45; slots[1].ps.face = -1; }
      for (i = 0; i < 2; i++) if (cast[i]) S.kinds[i] = { kind: cast[i].kind, color: cast[i].color || 0 };
      persist(); PP.setui.reset(); PP.ready(wset); layoutStage(); renderBar(); renderPanel();
    }, function () { say('Could not draw that puppet.', true); });
  }
  function reviewTake(t) {
    if (mode === 'rec' || mode === 'count') return say('Stop recording first.', true);
    PP.loadLooks(PP.takeKinds(t)).then(function () {
      stopPlayback(); take = t; take._audio = null; kept = true; mode = 'review'; S.aspect = t.aspect; PP.setui.reset(); PP.ready(t.set);
      layoutStage(); startPlayback(0); renderBar(); renderPanel();
    });
  }
  function leaveReview() { if (mode === 'review') retake(); }
  SV.init({
    S: S, mode: function () { return mode; }, panel: function () { return S.panel; }, getSet: function () { return wset; }, getSlots: function () { return slots; }, pads: function () { return lastPads.pads; },
    applyStage: applyStage, reviewTake: reviewTake, leaveReview: leaveReview, toast: toast, say: say, renderPanel: renderPanel, renderBar: renderBar, layoutStage: layoutStage,
    setAspect: function (a) { setAspect(a); }, showResult: showResult,
    startJob: function () { if (job) return false; job = { cancelled: false }; return true; }, showProgress: showProgress, setProgress: setProgress, endJob: endJob, cancelled: function () { return !!(job && job.cancelled); }
  });
  PP.sets.get(PP.sets.WORK).then(function (w) {
    if (mode !== 'live') return;
    wset.wall = w.wall; wset.wallPic = w.wallPic; wset.floor = w.floor; wset.floorY = w.floorY; wset.pics = w.pics; wset.props = w.props; wset._bg = null; PP.invalidateBg(); S.backdrop = w.wall; renderBar(); renderPanel();
  }, function () {});
  layoutStage(); renderBar(); renderPanel(); updateTouch();
  // the loop starts right away so the controller is read even before every picture has loaded
  startLoop();
  PP.loadLooks(S.kinds.map(function (k) { return k; }).slice(0, 1)).then(function () {
    // the other characters in the background, so the pictures in Puppets fill in
    PP.loadLooks(KINDS.map(function (k) { return { kind: k, color: 0 }; })).then(function () { renderPanel(); });
  }, function (e) { say('Could not draw the puppets: ' + (e && e.message || e), true); });

  /* a few handles for tests */
  window.PPUI = { showResult: showResult, get set() { return curSet(); }, get wset() { return wset; }, get result() { return cur; }, get mode() { return mode; }, get slots() { return slots; }, get take() { return take; }, S: S, perf: perf, startRecordFlow: startRecordFlow, stopRecording: stopRecording, toggleRecord: toggleRecord, retake: retake, openSave: openSave, setSheet: function (a, b, c) { if (a) sheet.aspect = a; if (b) sheet.bg = b; if (c) sheet.sound = c; }, mic: mic, DU: DU, setKind: setKind, joinPlayer2: joinPlayer2, doMp4: doMp4, doPng: doPng, doWav: doWav, doTake: doTake, getPos: function () { return pb.pos; } };

  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) window.addEventListener('load', function () {
    var hadSw = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadSw && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
})();
