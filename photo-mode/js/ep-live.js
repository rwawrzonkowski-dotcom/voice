/* DIBS Episode Engine: live takes. Play the puppets of a shot with the controller (or the keyboard) right on the stage, and record it.
   "Record live take" records the whole cast: the puppets you play from the controller, the others stand where they are (or play from the starred take).
   "Overdub" records ONE puppet while the others play from the script or the starred take. Same controls and same numbers as Puppet Studio (PP.stepSlot, PP.FIELDS),
   so a take plays back and exports like any other. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, LV = EP.live = {};
  var PP = window.PP, S = EP.S;
  var MAX_FRAMES = PP.FPS * 600;
  var st = null;   // the session, or null

  LV.active = function () { return !!st; };
  LV.mode = function () { return st ? st.mode : 'off'; };
  LV.info = function () { return st ? { mode: st.mode, who: st.who, over: st.over, secs: st.rec ? st.rec.frames / PP.FPS : 0, count: st.countN, padCount: st.padCount, mic: st.useMic, micOk: st.micOk, base: !!st.base } : null; };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function merge(p, kb) {
    var o = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, walk: false, pressed: {} };
    [p, kb].forEach(function (s) {
      if (!s) return;
      o.lx += s.lx; o.ly += s.ly; o.rx += s.rx; o.ry += s.ry; o.lt = Math.max(o.lt, s.lt); o.rt = Math.max(o.rt, s.rt);
      if (s.held && s.held.walk) o.walk = true; for (var k in s.pressed) o.pressed[k] = true;
    });
    o.lx = clamp(o.lx, -1, 1); o.ly = clamp(o.ly, -1, 1); o.rx = clamp(o.rx, -1, 1); o.ry = clamp(o.ry, -1, 1);
    return o;
  }
  function press(sl, pr) {
    if (pr.toggle) sl.mode = sl.mode === 'face' ? 'arms' : 'face';
    if (pr.hop) PP.hop(sl); if (pr.emote) PP.nextEmote(sl);
    if (pr.eup) PP.emote(sl, 'heart'); if (pr.eright) PP.emote(sl, 'laugh'); if (pr.edown) PP.emote(sl, 'tears'); if (pr.eleft) PP.emote(sl, 'question');
    if (pr.recenter) PP.recenter(sl); if (pr.reseteyes) PP.resetEyes(sl);
  }

  /* opts = { who: [cast numbers you play], overdub: bool, mic: bool, onChange(), draw(f, shot) -> paints a frame on the stage }. Resolves when ready. */
  LV.start = function (shot, opts) {
    if (st) LV.stop(true);
    var who = (opts.who && opts.who.length ? opts.who : [0]).slice(0, 2).filter(function (i) { return shot.cast[i]; });
    if (!who.length) who = [0];
    return EP.run.prepare(shot).then(function (rt) {
      var slots = who.map(function (i, n) {
        var sl = PP.newSlot(shot.cast[i].kind, shot.cast[i].color || 0);
        var f0 = EP.run.frameState(shot, rt, 0), mine = null;
        f0.slots.forEach(function (s) { if (s.kind === sl.kind) mine = s; });
        if (opts.overdub && mine) sl.ps = Object.assign(PP.newState(), mine.ps);
        else if (shot.cast.length > 1) { sl.ps.x = (i - (shot.cast.length - 1) / 2) * 0.6; sl.ps.face = sl.ps.x > 0 ? -1 : 1; }
        return sl;
      });
      st = { shot: shot, rt: rt, who: who, over: !!opts.overdub, slots: slots, mode: 'live', acc: 0, last: 0, steps: 0, rec: null, countT: 0, countN: 0, useMic: !!opts.mic, micOk: false, recorder: null, opts: opts, raf: 0, padCount: 0,
        base: (shot.source === 'script' && rt.baked) || (shot.source === 'live' && rt.take) ? true : false };
      PP.keyboardOn = true;
      PP.loadLooks(shot.cast);
      var go = opts.mic ? EP.audio.micOpen().then(function (ok) { st.micOk = ok; }) : Promise.resolve();
      return go.then(function () { st.raf = requestAnimationFrame(tick); notify(); return true; });
    });
  };
  function notify() { if (st && st.opts.onChange) st.opts.onChange(); }
  LV.stop = function (quiet) {
    if (!st) return;
    cancelAnimationFrame(st.raf);
    if (st.recorder) { try { st.recorder.stop(); } catch (e) {} }
    var o = st.opts; st = null; PP.keyboardOn = false;
    if (!quiet && o.onChange) o.onChange();
    if (!quiet && o.onStop) o.onStop();
  };
  LV.record = function () {
    if (!st) return;
    if (st.mode === 'live') {
      st.mode = 'count'; st.countT = 3; st.countN = 3; st.acc = 0; notify();
    } else if (st.mode === 'count') { st.mode = 'live'; notify(); }
    else if (st.mode === 'rec') finish();
  };

  function baseFrame(t) {
    var sh = st.shot, rt = st.rt, f;
    // the others: the script, or the starred take, with the puppets you play left out
    if (sh.source === 'script' || (sh.source === 'live' && rt.take)) { f = EP.run.frameState(sh, rt, t); f.slots = f.slots.filter(function (s) { return !st.slots.some(function (m) { return m.kind === s.kind; }); }); return f; }
    f = { t: t, slots: [] };
    sh.cast.forEach(function (c, i) {
      if (st.who.indexOf(i) >= 0) return;
      var ps = PP.newState(); ps.x = (i - (sh.cast.length - 1) / 2) * 0.6; ps.face = ps.x > 0 ? -1 : 1; f.slots.push({ kind: c.kind, color: c.color || 0, ps: ps });
    });
    return f;
  }
  function baseLen() { var sh = st.shot, rt = st.rt; if (sh.source === 'script' && rt.baked) return rt.baked.n; if (sh.source === 'live' && rt.take) return rt.take.n; return 0; }

  function tick(now) {
    if (!st) return;
    st.raf = requestAnimationFrame(tick);
    var dtReal = st.last ? (now - st.last) / 1000 : 1 / 60; st.last = now;
    var inputs = PP.poll(), p1 = inputs.pads[0] || null, p2 = inputs.pads[1] || null;
    if (inputs.pads.length !== st.padCount) { st.padCount = inputs.pads.length; notify(); }
    var in0 = merge(p1, inputs.kb), in1 = p2 ? merge(p2, null) : null;
    if (in0.pressed.record) LV.record();
    press(st.slots[0], in0.pressed); if (st.slots[1] && in1) press(st.slots[1], in1.pressed);
    var dt = Math.min(dtReal, st.mode === 'rec' ? 2 : 0.1), voice = st.useMic && st.micOk && st.slots[0] ? Math.max(0, Math.min(1, (EP.audio.micLevel() - 0.012) / 0.1)) : 0;
    st.acc += dt;
    while (st.acc >= PP.STEP) {
      st.acc -= PP.STEP;
      PP.stepSlot(st.slots[0], { lx: in0.lx, ly: in0.ly, rx: in0.rx, ry: in0.ry, lt: in0.lt, rt: in0.rt, walk: in0.walk, voice: voice }, PP.STEP);
      if (st.slots[1]) PP.stepSlot(st.slots[1], in1 ? { lx: in1.lx, ly: in1.ly, rx: in1.rx, ry: in1.ry, lt: in1.lt, rt: in1.rt, walk: in1.walk, voice: 0 } : { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, walk: false, voice: 0 }, PP.STEP);
      if (st.mode === 'rec') {
        st.steps++;
        if (st.steps % 2 === 0) { push(); if (st.rec.frames >= MAX_FRAMES || (baseLen() && st.rec.frames >= baseLen())) { finish(); return; } }
      }
    }
    if (st.mode === 'count') {
      st.countT -= dtReal;
      var n = Math.ceil(st.countT);
      if (n !== st.countN && st.countT > 0) { st.countN = n; notify(); }
      if (st.countT <= 0) begin();
    }
    var t = st.mode === 'rec' ? st.rec.frames / PP.FPS : 0, f = baseFrame(t);
    st.slots.forEach(function (s) { f.slots.push({ kind: s.kind, color: s.color, ps: s.ps }); });
    f.t = t;
    if (st.opts.draw) st.opts.draw(f, st.shot, st.mode === 'count' ? st.countN : 0);
    if (st.mode === 'rec' && st.opts.onTime && st.steps % 6 === 0) st.opts.onTime(t);
  }
  function begin() {
    st.mode = 'rec'; st.steps = 0; st.acc = 0;
    st.rec = { frames: 0, data: st.slots.map(function () { return []; }), full: [] };
    if (st.useMic && st.micOk) EP.audio.record().then(function (r) { if (st) st.recorder = r; });
    notify();
  }
  function push() {
    var t = st.rec.frames / PP.FPS, i;
    for (i = 0; i < st.slots.length; i++) st.rec.data[i].push(PP.toArray(st.slots[i].ps));
    if (!st.over) {   // a whole-cast take also holds the puppets you do not play
      var b = baseFrame(t);
      st.shot.cast.forEach(function (c, ci) {
        if (st.who.indexOf(ci) >= 0) return;
        var row = null; b.slots.forEach(function (s) { if (s.kind === c.kind && (s.color || 0) === (c.color || 0) && !row) row = PP.toArray(s.ps); });
        if (!row) { var ps = PP.newState(); ps.x = (ci - (st.shot.cast.length - 1) / 2) * 0.6; ps.face = ps.x > 0 ? -1 : 1; ps.x = 9; row = PP.toArray(ps); }   // off stage when the script has it off stage
        (st.rec.full[ci] = st.rec.full[ci] || []).push(row);
      });
    }
    st.rec.frames++;
  }
  function finish() {
    if (!st || st.mode !== 'rec') return;
    var s = st, r = s.rec, shot = s.shot, rc = s.recorder, o = s.opts, over = s.over;
    s.mode = 'saving'; notify();
    function save(blob) {
      if (r.frames < 6) { LV.stop(true); if (o.onStop) o.onStop('That was too short. Try again.'); return; }
      var slots = [], i;
      if (over) slots.push({ kind: s.slots[0].kind, color: s.slots[0].color, data: r.data[0] });
      else shot.cast.forEach(function (c, ci) { var k = s.who.indexOf(ci); slots.push({ kind: c.kind, color: c.color || 0, data: k >= 0 ? r.data[k] : r.full[ci] }); });
      var take = { fps: PP.FPS, n: r.frames, aspect: S.ep.aspect, backdrop: 'classroom', set: null, slots: slots, voice: null };
      if (blob) take.voice = { blob: blob, mime: blob.type, ext: PP.extOfMime(blob.type), offsetMs: 0 };
      PP.takeFile(take).then(function (file) {
        var id = EP.uid();
        EP.checkpoint(); EP.putBlob(id, file);
        shot.takes.push({ id: id, n: r.frames, at: Date.now(), voice: !!blob, who: over ? s.who[0] : -1 });
        if (over) shot.over[s.who[0]] = id; else { shot.star = id; shot.source = 'live'; shot.trimIn = 0; shot.trimOut = 0; }
        EP.run.forgetTake(id); EP.run.changed(); S.changed = true;
        LV.stop(true);
        if (o.onStop) o.onStop('Saved. This take is now the one in the episode.');
        EP.emit('edit');
      }, function (e) { LV.stop(true); if (o.onStop) o.onStop('Could not save the take: ' + (e && e.message || e)); });
    }
    if (rc) rc.stop().then(save, function () { save(null); }); else save(null);
  }
})();
