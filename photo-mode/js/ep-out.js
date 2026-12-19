/* DIBS Episode Engine: making the files. One MP4 of the whole episode (EP.exportMp4 does the encoding), a zip of one MP4 per scene, the whole mix as a .wav,
   and a timer for the speed pass. Plain ES5 in an IIFE. Nothing is fetched.
   Quality: 'fast' cuts each puppet with the quicker die-cut (PP.fast) and keeps every finished puppet while its numbers stay the same (PP.layerCache);
   'best' uses the full die-cut for every frame, exactly like Puppet Studio's own exports. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, OUT = EP.out = {};
  var PP = window.PP, SK = window.SK, S = EP.S;
  var FPS = 30;

  OUT.sizeOf = function (aspect, res) {
    var long = res === '1080p' ? 1920 : 1280, short = res === '1080p' ? 1080 : 720;
    return aspect === '16:9' ? { w: long, h: short } : { w: short, h: long };
  };
  /* turn the speed settings on for one job, and give back a function that puts everything back */
  function settings(w, h, quality) {
    var was = { fast: PP.fast, max: PP.fastMax, lc: PP.layerCache };
    PP.fast = quality === 'fast'; PP.fastMax = quality === 'fast' ? 100000 : was.max;
    PP.layerCache = quality === 'fast' ? PP.newLayerCache(200e6) : null;
    var lc = PP.layerCache;
    return { stats: function () { return lc ? { hits: lc.hits, misses: lc.misses } : null; }, restore: function () { PP.fast = was.fast; PP.fastMax = was.max; PP.layerCache = was.lc; } };
  }
  OUT.framesOf = function (secs) { return Math.max(1, Math.ceil(Math.min(secs, EP.LIMITS.max) * FPS)); };

  function ready() { return EP.run.prepareAll().then(function () { return EP.audio.ready(EP.audio.sources(S.ep)); }); }

  /* o = { res '720p'|'1080p', quality 'fast'|'best', onProgress(p, eta), isCancelled(), fileHandle } -> the EP.exportMp4 result plus { w, h, secs, ms, stats } */
  OUT.mp4 = function (o) {
    var ep = S.ep, sz = OUT.sizeOf(ep.aspect, o.res), lay = EP.layout(ep), n = OUT.framesOf(lay.total), t0 = Date.now(), cfg;
    return ready().then(function () {
      cfg = settings(sz.w, sz.h, o.quality);
      return EP.exportMp4({
        width: sz.w, height: sz.h, frames: n, fileHandle: o.fileHandle || null, onProgress: o.onProgress, isCancelled: o.isCancelled,
        audioWindow: EP.audio.windowFn(ep),
        draw: function (i, ctx) { EP.run.drawEpisode(ctx, sz.w, sz.h, i / FPS, lay); }
      });
    }).then(function (r) { var st = cfg.stats(); cfg.restore(); r.w = sz.w; r.h = sz.h; r.secs = n / FPS; r.ms = Date.now() - t0; r.stats = st; return r; }, function (e) { if (cfg) cfg.restore(); throw e; });
  };

  /* one MP4 per scene, in a zip with a shot list -> { blob, files } */
  OUT.sceneZip = function (o) {
    var ep = S.ep, sz = OUT.sizeOf(ep.aspect, o.res), lay = EP.layout(ep), z = SK.zipBuilder(), files = [], cfg, si = 0, scenes = [];
    ep.scenes.forEach(function (sc, i) {
      var its = lay.items.filter(function (it) { return it.si === i; }); if (!its.length) return;
      var a = its[0].start, b = its[its.length - 1].start + its[its.length - 1].dur; scenes.push({ sc: sc, i: i, a: a, b: b });
    });
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return ready().then(function () {
      cfg = settings(sz.w, sz.h, o.quality);
      var wf = EP.audio.windowFn(ep);
      function next() {
        if (si >= scenes.length) return null;
        var s = scenes[si++], idx = si - 1, n = Math.max(1, Math.ceil((s.b - s.a) * FPS));
        return EP.exportMp4({
          width: sz.w, height: sz.h, frames: n, isCancelled: o.isCancelled,
          onProgress: function (p) { if (o.onProgress) o.onProgress((idx + p) / scenes.length, 'Scene ' + (s.i + 1) + ' of ' + ep.scenes.length); },
          audioWindow: function (start, secs) { return wf(s.a + start, secs); },
          draw: function (i, ctx) { EP.run.drawEpisode(ctx, sz.w, sz.h, s.a + i / FPS, lay); }
        }).then(function (r) { var name = pad(s.i + 1) + '-' + EP.slug(s.sc.name || 'scene') + '.mp4'; files.push({ name: name, bytes: r.blob.size, secs: n / FPS, audio: r.audio }); return z.add(name, r.blob); }).then(next);
      }
      return next();
    }).then(function () {
      var txt = ep.name + '\n\nOne MP4 for every scene, in order. ' + sz.w + ' by ' + sz.h + ', 30 frames a second.\n\n' + files.map(function (f) { return f.name + '  ' + EP.fmt(f.secs) + (f.audio ? '' : '  (no sound in this file)'); }).join('\n') + '\n';
      return z.add('scenes.txt', txt);
    }).then(function () { cfg.restore(); return { blob: z.finish(), files: files }; }, function (e) { if (cfg) cfg.restore(); throw e; });
  };

  OUT.wav = function (o) {
    var lay = EP.layout(S.ep), secs = Math.min(lay.total, EP.LIMITS.max);
    return ready().then(function () { return EP.exportWav({ secs: secs, audioWindow: EP.audio.windowFn(S.ep), onProgress: o && o.onProgress, isCancelled: o && o.isCancelled }); });
  };

  /* the speed test: draw n frames from `from` seconds in, no encoding. -> { ms per frame, hits, misses } */
  OUT.timeFrames = function (o) {
    var ep = S.ep, sz = OUT.sizeOf(ep.aspect, o.res), lay = EP.layout(ep), cv = document.createElement('canvas'), ctx, cfg, i = 0, t0, n = o.frames;
    cv.width = sz.w; cv.height = sz.h; ctx = cv.getContext('2d');
    return EP.run.prepareAll().then(function () {
      cfg = settings(sz.w, sz.h, o.quality);
      t0 = performance.now();
      function step() {
        if (i >= n) return null;
        EP.run.drawEpisode(ctx, sz.w, sz.h, (o.from || 0) + i / FPS, lay); i++;
        return i % 10 === 0 ? new Promise(function (r) { setTimeout(r, 0); }).then(step) : step();
      }
      return step();
    }).then(function () { var ms = (performance.now() - t0) / n, st = cfg.stats(); cfg.restore(); return { msPerFrame: Math.round(ms * 10) / 10, size: sz.w + 'x' + sz.h, quality: o.quality, stats: st }; }, function (e) { if (cfg) cfg.restore(); throw e; });
  };
})();
