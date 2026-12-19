/* DIBS Episode Engine: getting shots ready and drawing the episode. Every frame is drawn from data, the same way for the preview and the export:
   a script shot from EP.script.frameOf, a live shot from its starred take (PP.frameOf), a storyboard shot from its picture (cover fit, a slow push in),
   then the captions, then the effects, and between two shots a cut, a fade or a paper wipe.
   Plain ES5 in an IIFE. Nothing is fetched.
   EP.run.prepare(shot) -> Promise<rt>   rt = { sig, baked, take, overs, dur, voices, warnings }. Anything that changes the data makes a new rt.
   EP.run.drawEpisode(ctx, W, H, T)      draws the episode at T seconds (everything must be prepared; use EP.run.prepareAll first) */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, RN = EP.run = {};
  var PP = window.PP, S = EP.S;
  var FPS = 30, INK = '#2a2350', PAPER = '#fffdf8', FONT = 'Lexend, "Atkinson Hyperlegible", system-ui, sans-serif';
  var rts = {}, ver = 0, takes = {};
  var GCO = { normal: 'source-over', screen: 'screen', multiply: 'multiply', add: 'lighter' };

  function cnv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  RN.version = function () { return ver; };

  /* ---------- the signature: what a shot's timing and frames depend on ---------- */
  function sigOf(shot, aspect) {
    return JSON.stringify([aspect, shot.source, shot.cast, shot.script, shot.tail, shot.trimIn, shot.trimOut, shot.board, (shot.source === 'board' || (shot.source === 'live' && !shot.star)) ? shot.dur : 0, shot.star, shot.over, shot.voice.map(function (v) { return [v.asset, v.line, v.offset, v.dur, v.vol]; }), shot.takes.map(function (t) { return t.id; })]);
  }
  RN.peek = function (shot) { var r = rts[shot.id]; return r && r.ready ? r : null; };
  var pend = {};
  RN.invalidateAll = function () { rts = {}; pend = {}; takes = {}; ver++; frozen = {}; thumbs = {}; EP.assets && EP.assets.forgetAll && EP.assets.forgetAll(); };
  var pendingTimer = 0;
  /* the data changed: shots whose signature moved get prepared again, and the screen is told */
  RN.changed = function () {
    ver++; frozen = {}; thumbs = {};
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(function () { RN.prepareAll().then(function () { EP.emit('prepared'); }); }, 120);
  };

  function takeOf(id) {
    var b = S.blobs[id]; if (!b) return Promise.resolve(null);
    var m = takes[id]; if (m && m.blob === b) return m.p;
    m = takes[id] = { blob: b }; m.p = PP.readTake(b).then(function (t) { return t; }, function () { return null; });
    return m.p;
  }
  RN.takeOf = takeOf;
  RN.forgetTake = function (id) { delete takes[id]; };

  /* ---------- preparing one shot ---------- */
  RN.prepare = function (shot) {
    var ep = S.ep, sig = sigOf(shot, ep.aspect), old = rts[shot.id], pd = pend[shot.id];
    if (pd && pd.sig === sig) return pd.promise;
    if (old && old.sig === sig && old.ready) return old.promise;
    var rt = { sig: sig, ready: false, baked: null, take: null, overs: {}, dur: shot.dur, voices: [], warnings: [], voiceBuf: {} };
    pend[shot.id] = rt;   // the last finished one stays in use until this one is ready
    rt.promise = build(shot, rt).then(function () { return rt; }, function (e) { rt.error = e; return rt; }).then(function () {
      rt.ready = true;
      if (pend[shot.id] === rt) { delete pend[shot.id]; rts[shot.id] = rt; if (rt.dur > 0.1) shot.dur = Math.round(rt.dur * 1000) / 1000; }
      return rt;
    });
    return rt.promise;
  };
  function build(shot, rt) {
    var ep = S.ep, jobs = [PP.loadLooks(shot.cast), PP.ready(shot.set)], overIds = Object.keys(shot.over);
    if (shot.source === 'live' && shot.star) jobs.push(takeOf(shot.star).then(function (t) { rt.take = t; }));
    overIds.forEach(function (k) { jobs.push(takeOf(shot.over[k]).then(function (t) { if (t) rt.overs[k] = t; })); });
    // every voice clip decoded once, so its true length is known
    var vclips = shot.voice.slice();
    vclips.forEach(function (v) { jobs.push(EP.audio.bufferOfAsset(v.asset).then(function (b) { rt.voiceBuf[v.id] = b; })); });
    return Promise.all(jobs).then(function () {
      var kinds = shot.cast.slice();
      [rt.take].concat(Object.keys(rt.overs).map(function (k) { return rt.overs[k]; })).forEach(function (t) { if (t) kinds = kinds.concat(PP.takeKinds(t)); });
      return PP.loadLooks(kinds);
    }).then(function () {
      var dur;
      if (shot.source === 'script') {
        var parsed = EP.script.parse(shot.script, shot.cast), voices = {};
        vclips.forEach(function (v) {
          var b = rt.voiceBuf[v.id]; if (!b || !(v.line > 0)) return;
          var d = v.dur > 0 ? Math.min(v.dur, b.duration) : b.duration;
          voices[v.line] = { dur: d, mouth: EP.script.mouthFromVoice(b, Math.ceil(d * FPS)) };
        });
        rt.parsed = parsed; rt.warnings = parsed.warnings.slice();
        rt.baked = EP.script.bake(parsed, { aspect: ep.aspect, tail: shot.tail, voices: voices });
        rt.base = rt.baked.duration - shot.tail; dur = rt.baked.duration;
      } else if (shot.source === 'live') {
        if (rt.take) dur = Math.max(0.2, rt.take.n / FPS - shot.trimIn - shot.trimOut);
        else dur = shot.dur || 3;
      } else dur = shot.dur || 4;
      rt.dur = Math.max(0.2, dur);
      // the sounds of this shot, in seconds from its start
      rt.voices = [];
      vclips.forEach(function (v) {
        var b = rt.voiceBuf[v.id]; if (!b) return;
        var st = v.offset || 0;
        if (shot.source === 'script' && v.line > 0 && rt.baked) { rt.baked.speech.forEach(function (sp) { if (sp.line === v.line && !rt._seen) { st = sp.start; rt._seen = 1; } }); rt._seen = 0; }
        rt.voices.push({ key: v.asset, blob: S.blobs[v.asset], start: st, off: 0, len: v.dur > 0 ? Math.min(v.dur, b.duration) : b.duration, vol: v.vol });
      });
      if (rt.take && rt.take.voice && rt.take.voice.blob) {
        var st2 = (rt.take.voice.offsetMs || 0) / 1000 - shot.trimIn, off = 0;
        if (st2 < 0) { off = -st2; st2 = 0; }
        rt.voices.push({ key: 'take:' + shot.star, blob: rt.take.voice.blob, start: st2, off: off, len: 3600, vol: 1, openLen: true });
      }
      Object.keys(rt.overs).forEach(function (k) { var t = rt.overs[k]; if (t && t.voice && t.voice.blob) rt.voices.push({ key: 'take:' + shot.over[k], blob: t.voice.blob, start: (t.voice.offsetMs || 0) / 1000 - (shot.source === 'live' ? shot.trimIn : 0), off: 0, len: 3600, vol: 1, openLen: true }); });
      // the real length of a take's voice
      return Promise.all(rt.voices.map(function (v) { return v.openLen ? EP.audio.buffer(v.key, v.blob).then(function (b) { v.len = b ? Math.max(0, b.duration - v.off) : 0; }) : null; }));
    });
  }
  RN.prepareAll = function () {
    var l = EP.shotList(), assets = EP.assets ? EP.assets.loadAll() : Promise.resolve();
    return assets.then(function () { return Promise.all(l.map(function (e) { return RN.prepare(e.shot); })); }).then(function () { return l.length; });
  };

  /* ---------- the picture of a shot at a time ---------- */
  function swapIn(f, who, ps) {
    var i;
    for (i = 0; i < f.slots.length; i++) if (f.slots[i].kind === who.kind && (f.slots[i].color || 0) === (who.color || 0)) { f.slots[i] = { kind: who.kind, color: who.color || 0, ps: ps }; return; }
    f.slots.push({ kind: who.kind, color: who.color || 0, ps: ps });
  }
  /* the puppets (and framing, caption) of a shot at t seconds from its start */
  RN.frameState = function (shot, rt, t) {
    var f, i, k, i0 = Math.max(0, Math.round(t * FPS));
    if (shot.source === 'script' && rt.baked) f = EP.script.frameOf(rt.baked, i0);
    else if (shot.source === 'live' && rt.take) { f = PP.frameOf(rt.take, Math.min(rt.take.n - 1, i0 + Math.round(shot.trimIn * FPS))); f.framing = shot.framing; f.caption = null; }
    else { f = { t: t, slots: [], framing: shot.framing, caption: null }; shot.cast.forEach(function (c, n) { var ps = PP.newState(); if (shot.cast.length > 1) { ps.x = (n - (shot.cast.length - 1) / 2) * 0.6; ps.face = ps.x > 0 ? -1 : 1; } f.slots.push({ kind: c.kind, color: c.color || 0, ps: ps }); }); }
    for (k in rt.overs) {
      var ot = rt.overs[k], cast = shot.cast[+k]; if (!ot || !cast) continue;
      var oi = Math.min(ot.n - 1, i0 + (shot.source === 'live' ? Math.round(shot.trimIn * FPS) : 0));
      var row = ot.slots[0].data[Math.min(oi, ot.slots[0].data.length - 1)];
      swapIn(f, cast, PP.fromArray(row));
    }
    f.t = t;
    return f;
  };
  function wrapLines(c, text, maxW) {
    var out = [], paras = String(text || '').split(/\n/), i, j, words, cur, t;
    for (i = 0; i < paras.length; i++) {
      words = paras[i].split(/\s+/).filter(Boolean); cur = '';
      for (j = 0; j < words.length; j++) { t = cur ? cur + ' ' + words[j] : words[j]; if (cur && c.measureText(t).width > maxW) { out.push(cur); cur = words[j]; } else cur = t; }
      if (cur) out.push(cur);
    }
    return out;
  }
  /* the cardboard caption: paper, ink outline, a hard shadow */
  RN.drawCaption = function (ctx, W, H, text) {
    if (!text) return;
    var tall = H > W, fs = Math.round((tall ? 0.034 : 0.056) * H), line = Math.round(fs * 1.25), pad = Math.round(fs * 0.55), bw = Math.max(2, Math.round(fs * 0.12)), sh = Math.round(fs * 0.14);
    ctx.save(); ctx.font = '700 ' + fs + 'px ' + FONT; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    var lines = wrapLines(ctx, text, W * 0.82 - pad * 2).slice(0, 4), widest = 0, i;
    for (i = 0; i < lines.length; i++) widest = Math.max(widest, ctx.measureText(lines[i]).width);
    var bwid = widest + pad * 2, bh = lines.length * line + pad * 1.2, x = (W - bwid) / 2, y = H - bh - H * (tall ? 0.09 : 0.07);
    ctx.fillStyle = INK; ctx.fillRect(x + sh, y + sh, bwid, bh);
    ctx.fillStyle = PAPER; ctx.fillRect(x, y, bwid, bh);
    ctx.lineWidth = bw; ctx.strokeStyle = INK; ctx.strokeRect(x, y, bwid, bh);
    ctx.fillStyle = INK;
    for (i = 0; i < lines.length; i++) ctx.fillText(lines[i], W / 2, y + pad * 0.6 + line * (i + 0.5));
    ctx.restore();
  };
  RN.drawBoard = function (ctx, W, H, shot, t, dur) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fbf6ea'; ctx.fillRect(0, 0, W, H);
    var rec = shot.board ? EP.assets.get(shot.board) : null;
    if (!rec) { ctx.fillStyle = INK; ctx.font = '700 ' + Math.round(H * 0.05) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('No storyboard picture', W / 2, H / 2); return; }
    var push = 1 + 0.06 * Math.min(1, Math.max(0, t / Math.max(0.5, dur))), k = Math.max(W / rec.w, H / rec.h) * push, w = rec.w * k, h = rec.h * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rec.img, 0, 0, rec.w, rec.h, (W - w) / 2, (H - h) / 2, w, h);
  };
  RN.drawOverlays = function (ctx, W, H, shot, t) {
    var i;
    for (i = 0; i < shot.overlays.length; i++) {
      var ov = shot.overlays[i];
      if (t < ov.start || (ov.end > 0 && t >= ov.end)) continue;
      var rec = EP.assets.get(ov.asset); if (!rec) continue;
      var fr = EP.assets.frameAt(rec, t - ov.start, ov.loop), k = Math.min(W / rec.w, H / rec.h) * ov.scale, w = rec.w * k, h = rec.h * k;
      ctx.save(); ctx.globalAlpha = ov.opacity; ctx.globalCompositeOperation = GCO[ov.blend] || 'source-over'; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(rec.img, fr.sx, fr.sy, rec.w, rec.h, ov.x * W - w / 2, ov.y * H - h / 2, w, h);
      ctx.restore();
    }
  };
  /* one shot, at t seconds from its start, on ctx (W by H) */
  RN.drawShot = function (ctx, W, H, shot, rt, t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!rt) { ctx.fillStyle = '#fbf6ea'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = INK; ctx.font = '700 ' + Math.round(H * 0.045) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('Getting ready...', W / 2, H / 2); return; }
    t = Math.max(0, Math.min(rt.dur - 1 / 60, t));
    if (shot.source === 'board') RN.drawBoard(ctx, W, H, shot, t, rt.dur);
    else {
      var f = RN.frameState(shot, rt, t);
      PP.drawFrame(ctx, W, H, f, null, { set: shot.set, framing: f.framing || shot.framing, solid: true });
      if (f.caption) RN.drawCaption(ctx, W, H, f.caption);
    }
    RN.drawOverlays(ctx, W, H, shot, t);
  };

  /* ---------- between shots ---------- */
  RN.transitionLen = function (kind) { return kind === 'fade' ? 0.5 : kind === 'paper wipe' ? 0.6 : 0; };
  var frozen = {}, scratch = {}, thumbs = {};
  function scratchOf(name, W, H) { var k = name + W + 'x' + H; return scratch[k] || (scratch[k] = cnv(W, H)); }
  function lastFrame(prev, W, H) {
    var key = prev.shot.id + '|' + W + 'x' + H, c = frozen[key];
    if (!c) {
      var ks = Object.keys(frozen); if (ks.length > 3) delete frozen[ks[0]];
      c = cnv(W, H); var rt = RN.peek(prev.shot);
      RN.drawShot(c.getContext('2d'), W, H, prev.shot, rt, rt ? rt.dur - 1 / FPS : 0);
      frozen[key] = c;
    }
    return c;
  }
  function seeded(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  /* the torn paper edge: a ragged line down the picture; x0 is where it is now */
  function tornPath(ctx, x0, H, jag, side) {
    var n = 28, i;
    ctx.beginPath(); ctx.moveTo(side < 0 ? -jag * 4 : x0 + 2 * jag, -2);
    ctx.lineTo(x0 + (seeded(0) - 0.5) * jag, -2);
    for (i = 1; i <= n; i++) ctx.lineTo(x0 + (seeded(i * 3) - 0.5) * jag * 2, H * i / n);
    ctx.lineTo(side < 0 ? -jag * 4 : x0 + 2 * jag, H + 2); ctx.closePath();
  }
  function paperWipe(ctx, W, H, from, to, p) {
    var jag = Math.max(6, Math.min(W, H) * 0.018), ease = p * p * (3 - 2 * p), x = -jag * 3 + ease * (W + jag * 6), band = Math.max(10, W * 0.025);
    ctx.drawImage(from, 0, 0);
    ctx.save(); tornPath(ctx, x, H, jag, -1); ctx.clip(); ctx.drawImage(to, 0, 0); ctx.restore();
    // the paper strip along the torn edge, with a hard shadow and an ink line
    var n = 28, i;
    function strip() {
      ctx.beginPath(); ctx.moveTo(x - band, -2); ctx.lineTo(x + (seeded(0) - 0.5) * jag, -2);
      for (i = 1; i <= n; i++) ctx.lineTo(x + (seeded(i * 3) - 0.5) * jag * 2, H * i / n);
      ctx.lineTo(x - band, H + 2); ctx.closePath();
    }
    ctx.save(); ctx.translate(jag * 0.7, 0); ctx.fillStyle = 'rgba(42,35,80,0.35)'; strip(); ctx.fill(); ctx.restore();
    ctx.save(); strip(); ctx.fillStyle = PAPER; ctx.fill();
    ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.005); ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.moveTo(x + (seeded(0) - 0.5) * jag, -2); for (i = 1; i <= n; i++) ctx.lineTo(x + (seeded(i * 3) - 0.5) * jag * 2, H * i / n); ctx.stroke();
    ctx.restore();
  }

  /* ---------- the whole episode at T seconds ---------- */
  RN.itemAt = function (lay, T) {
    var items = lay.items, i; if (!items.length) return -1;
    for (i = items.length - 1; i >= 0; i--) if (T >= items[i].start - 1e-6) return i;
    return 0;
  };
  RN.drawEpisode = function (ctx, W, H, T, lay) {
    lay = lay || EP.layout();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var idx = RN.itemAt(lay, T);
    if (idx < 0) { ctx.fillStyle = '#fbf6ea'; ctx.fillRect(0, 0, W, H); return; }
    var it = lay.items[idx], t = T - it.start, rt = RN.peek(it.shot), prev = idx > 0 ? lay.items[idx - 1] : null;
    var tr = prev ? prev.shot.transition : 'cut', d = Math.min(RN.transitionLen(tr), it.dur * 0.5);
    if (prev && tr !== 'cut' && d > 0 && t < d) {
      var A = lastFrame(prev, W, H), B = scratchOf('b', W, H), p = t / d;
      RN.drawShot(B.getContext('2d'), W, H, it.shot, rt, t);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (tr === 'fade') { ctx.drawImage(A, 0, 0); ctx.globalAlpha = p; ctx.drawImage(B, 0, 0); ctx.globalAlpha = 1; }
      else paperWipe(ctx, W, H, A, B, p);
      return;
    }
    RN.drawShot(ctx, W, H, it.shot, rt, t);
  };

  /* ---------- small pictures of shots for the lists and the timeline ---------- */
  RN.thumb = function (shot, w) {
    var rt = RN.peek(shot); if (!rt) return null;
    var key = shot.id + '|' + rt.sig + '|' + ver + '|' + w, hit = thumbs[key];
    if (hit) return hit.url || null;
    thumbs[key] = { url: null };
    queue.push(function () {
      var sz = EP.S.ep.aspect === '16:9' ? { w: w, h: Math.round(w * 9 / 16) } : { w: w, h: Math.round(w * 16 / 9) }, c = cnv(sz.w, sz.h);
      var live = PP.fast, lc = PP.layerCache; PP.fast = true; PP.layerCache = null;
      try { RN.drawShot(c.getContext('2d'), sz.w, sz.h, shot, rt, Math.min(4, rt.dur / 2)); thumbs[key].url = c.toDataURL('image/jpeg', 0.8); } catch (e) {} finally { PP.fast = live; PP.layerCache = lc; }
      EP.emit('thumb');
    });
    pump();
    return null;
  };
  var queue = [], pumping = false;
  function pump() { if (pumping) return; pumping = true; setTimeout(function () { pumping = false; var fn = queue.shift(); if (fn) { fn(); if (queue.length) pump(); } }, 30); }
  RN.thumbKey = function () { return ver; };
})();
