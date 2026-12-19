/* DIBS Episode Engine: pictures that come in from Procreate Pocket (or anywhere): PSD, PNG, JPEG, GIF, APNG and numbered PNG frames.
   Reads a file into "pending" items (a picture and what it will be used for), keeps the chosen ones as assets of the episode
   (one PNG each; an animated one is a PNG sheet of frames in a grid), and puts them to use: a backdrop or floor of a shot's set, a prop in a set
   (own-picture props, the same as the Set maker's), an effect over a shot, or a storyboard shot. Plain ES5 in an IIFE. Nothing is fetched.
   A pending item = { name, use 'backdrop'|'floor'|'prop'|'fx'|'board'|'skip', layer 'back'|'middle'|'front', canvas (the picture), frames: [{ canvas, dur ms }] (animated), blend, opacity, note, from } */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, AS = EP.assets = {};
  var PP = window.PP;
  var MAX_SIDE = 2048, MAX_FRAMES = 120, SHEET_SIDE = 8192, SHEET_PIXELS = 80e6;
  AS.USES = [['backdrop', 'Backdrop'], ['floor', 'Floor'], ['prop', 'Prop'], ['fx', 'Effect'], ['board', 'Storyboard'], ['skip', 'Skip']];
  var BLEND_OF = { 'scrn': 'screen', 'mul ': 'multiply', 'lddg': 'add' };

  function cnv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function toBlob(cv, type, q) { return new Promise(function (res) { cv.toBlob(res, type || 'image/png', q); }); }
  function fit(src, max) {
    var w = src.width, h = src.height, k = Math.min(1, max / Math.max(w, h));
    if (k >= 1) return src;
    var c = cnv(w * k, h * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
  }
  AS.fit = fit;
  function hasAlpha(cv) {
    var c = cnv(Math.min(64, cv.width), Math.min(64, cv.height)), x = c.getContext('2d'); x.drawImage(cv, 0, 0, c.width, c.height);
    var d = x.getImageData(0, 0, c.width, c.height).data, i, n = 0;
    for (i = 3; i < d.length; i += 4) if (d[i] < 250) n++;
    return n > d.length / 4 * 0.04;
  }

  /* ---------- reading a PSD into items ---------- */
  function compose(doc, layers) {
    var cv = cnv(doc.width, doc.height), x = cv.getContext('2d');
    (function walk(list) {
      list.forEach(function (l) {
        if (l.visible === false) return;
        if (l.group) { walk(l.children || []); return; }
        if (!l.canvas) return;
        x.globalAlpha = (l.opacity == null ? 255 : l.opacity) / 255;
        x.globalCompositeOperation = l.blend === 'mul ' ? 'multiply' : l.blend === 'scrn' ? 'screen' : l.blend === 'lddg' ? 'lighter' : 'source-over';
        x.drawImage(l.canvas, l.left || 0, l.top || 0);
      });
    })(layers);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    return cv;
  }
  function itemFrom(cv, name, cl, extra) {
    var it = { name: cl.name || name || 'Picture', use: cl.use || 'skip', layer: cl.layer || 'middle', canvas: cv, frames: null, blend: 'normal', opacity: 1, note: '', from: name };
    if (extra) for (var k in extra) it[k] = extra[k];
    return it;
  }
  AS.readPsd = function (ab, fileName) {
    return EP.psd.read(ab).then(function (doc) {
      var items = [], base = String(fileName || '').replace(/\.[^.]*$/, '');
      function anyClassified(g) { return (g.children || []).some(function (c) { return EP.psd.classify(c.name).use || (c.group && anyClassified(c)); }); }
      (function walk(list) {
        list.slice().reverse().forEach(function (l) {   // top layer first
          var cl = EP.psd.classify(l.name), hidden = l.visible === false;
          if (l.group) {
            if (cl.use && !anyClassified(l)) { var gc = compose(doc, [l]); items.push(itemFrom(gc, l.name, cl, { hidden: hidden })); }
            else walk(l.children || []);
            return;
          }
          if (!l.canvas) return;
          var cv;
          if (cl.use === 'prop') { cv = l.canvas; if ((l.left || 0) || (l.top || 0) || l.opacity < 255) { cv = cnv(l.canvas.width, l.canvas.height); var px = cv.getContext('2d'); px.globalAlpha = l.opacity / 255; px.drawImage(l.canvas, 0, 0); } }
          else { cv = compose(doc, [l]); }
          var it = itemFrom(cv, l.name, cl, { hidden: hidden, blend: BLEND_OF[l.blend] || 'normal', opacity: (l.opacity == null ? 255 : l.opacity) / 255 });
          if (!cl.use) it.note = 'The name "' + l.name + '" does not say what this is.';
          items.push(it);
        });
      })(doc.layers);
      items.forEach(function (it) { if (it.hidden) { it.use = 'skip'; it.note = (it.note ? it.note + ' ' : '') + 'This layer was hidden in Pocket.'; } });
      return { items: items, size: { w: doc.width, h: doc.height }, warnings: doc.warnings || [], source: base };
    });
  };

  /* ---------- reading pictures ---------- */
  function loadImage(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); res(im); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That picture could not be opened.')); };
      im.src = url;
    });
  }
  function isApng(u8) { var i, n = Math.min(u8.length - 8, 4096); for (i = 8; i < n; i++) if (u8[i] === 0x61 && u8[i + 1] === 0x63 && u8[i + 2] === 0x54 && u8[i + 3] === 0x4c) return true; return false; }
  /* GIF and APNG into frames with ImageDecoder; without it only the first frame is read, and the item says so */
  function decodeAnimated(file, ab, type) {
    if (typeof window.ImageDecoder !== 'function') return Promise.reject(new Error('no ImageDecoder'));
    var dec = new window.ImageDecoder({ data: ab, type: type }), frames = [];
    return dec.tracks.ready.then(function () {
      var n = Math.min(dec.tracks.selectedTrack.frameCount || 1, MAX_FRAMES), i = 0;
      function next() {
        if (i >= n) return frames;
        return dec.decode({ frameIndex: i }).then(function (r) {
          var vf = r.image, c = cnv(vf.displayWidth || vf.codedWidth, vf.displayHeight || vf.codedHeight);
          c.getContext('2d').drawImage(vf, 0, 0); frames.push({ canvas: c, dur: Math.max(20, Math.round((vf.duration || 100000) / 1000)) });
          try { vf.close(); } catch (e) {} i++; return next();
        });
      }
      return next();
    }).then(function (f) { try { dec.close(); } catch (e) {} return f; });
  }
  function guessUse(name, cv) {
    var cl = EP.psd.classify(String(name).replace(/\.[^.]*$/, ''));
    if (cl.use) return cl;
    return { use: hasAlpha(cv) ? 'prop' : 'backdrop', name: String(name).replace(/\.[^.]*$/, ''), layer: 'middle' };
  }
  /* one picture file -> { items } */
  AS.readPicture = function (file) {
    var type = file.type || '', nm = file.name || 'Picture';
    return file.arrayBuffer().then(function (ab) {
      var u8 = new Uint8Array(ab), animated = type === 'image/gif' || (type === 'image/png' && isApng(u8)) || /\.gif$/i.test(nm);
      function still(note) {
        return loadImage(new Blob([ab], { type: type || 'image/png' })).then(function (im) {
          var c = cnv(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0);
          var cl = guessUse(nm, c), it = itemFrom(fit(c, MAX_SIDE), nm, cl);
          if (animated) { it.use = it.use === 'backdrop' || it.use === 'prop' ? 'fx' : it.use; it.note = note; }
          return { items: [it], warnings: [] };
        });
      }
      if (!animated) return still('');
      return decodeAnimated(file, ab, type || 'image/gif').then(function (frames) {
        if (frames.length < 2) return still('');
        var cl = EP.psd.classify(nm.replace(/\.[^.]*$/, '')), it = itemFrom(frames[0].canvas, nm, { use: cl.use || 'fx', name: cl.name || nm.replace(/\.[^.]*$/, ''), layer: 'middle' }, { frames: frames });
        return { items: [it], warnings: [] };
      }, function () { return still('This browser cannot read the moving frames, so only the first picture was taken.'); });
    });
  };
  /* numbered names like spark1.png, spark2.png ... -> one list per name, in order; the rest alone */
  function groupNumbered(files) {
    var groups = {}, rest = [];
    files.forEach(function (f) {
      var m = /^(.*?)[\s_\-.]*(\d+)\.(png|jpe?g|webp)$/i.exec(f.name || '');
      if (m && !/psd$/i.test(f.name)) { var k = m[1].toLowerCase(); (groups[k] = groups[k] || { name: m[1] || 'Frames', list: [] }).list.push({ n: +m[2], f: f }); } else rest.push(f);
    });
    var out = { anim: [], single: rest };
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if (g.list.length >= 2) { g.list.sort(function (a, b) { return a.n - b.n; }); out.anim.push({ name: g.name.replace(/[\s_\-.]+$/, '') || 'Frames', files: g.list.map(function (x) { return x.f; }) }); }
      else g.list.forEach(function (x) { out.single.push(x.f); });
    });
    return out;
  }
  /* any mix of files from the file picker or a drop -> { items, notes } */
  AS.readFiles = function (files) {
    files = Array.prototype.slice.call(files);
    var items = [], notes = [], psds = files.filter(function (f) { return /\.psd$/i.test(f.name); }), pics = files.filter(function (f) { return !/\.psd$/i.test(f.name) && /^image\//.test(f.type || 'image/' + (f.name.split('.').pop() || '')) || /\.(png|jpe?g|gif|webp|apng)$/i.test(f.name); });
    var g = groupNumbered(pics.filter(function (f) { return !/\.gif$/i.test(f.name); }));
    pics.filter(function (f) { return /\.gif$/i.test(f.name); }).forEach(function (f) { g.single.push(f); });
    var p = Promise.resolve();
    psds.forEach(function (f) { p = p.then(function () { return f.arrayBuffer().then(function (ab) { return AS.readPsd(ab, f.name); }).then(function (r) { r.items.forEach(function (it) { it.file = f.name; items.push(it); }); (r.warnings || []).forEach(function (w) { notes.push(f.name + ': ' + w); }); }, function (e) { notes.push(f.name + ': ' + (e && e.message || 'could not be read')); }); }); });
    g.anim.forEach(function (a) {
      p = p.then(function () {
        return Promise.all(a.files.slice(0, MAX_FRAMES).map(function (f) { return loadImage(f).then(function (im) { var c = cnv(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); return { canvas: c, dur: 83 }; }); })).then(function (frames) {
          var cl = EP.psd.classify(a.name);
          items.push(itemFrom(frames[0].canvas, a.name, { use: cl.use || 'fx', name: cl.name || a.name, layer: 'middle' }, { frames: frames, note: frames.length + ' numbered pictures put together as one moving effect.' }));
        }, function (e) { notes.push(a.name + ': ' + (e && e.message || 'could not be read')); });
      });
    });
    g.single.forEach(function (f) { p = p.then(function () { return AS.readPicture(f).then(function (r) { r.items.forEach(function (it) { it.file = f.name; items.push(it); }); }, function (e) { notes.push(f.name + ': ' + (e && e.message || 'could not be read')); }); }); });
    return p.then(function () { return { items: items, notes: notes }; });
  };

  /* ---------- keeping them as assets ---------- */
  /* frames: [{ canvas, dur }] -> a sheet canvas and its numbers */
  function sheetOf(frames) {
    var n = frames.length, fw = frames[0].canvas.width, fh = frames[0].canvas.height, k = 1, cols, rows;
    if (n === 1) { var one = fit(frames[0].canvas, MAX_SIDE); return { cv: one, w: one.width, h: one.height, fw: one.width, fh: one.height, cols: 1, n: 1 }; }
    for (;;) {
      var cw = Math.max(1, Math.round(fw * k)), ch = Math.max(1, Math.round(fh * k));
      cols = Math.ceil(Math.sqrt(n * ch / cw)); cols = Math.max(1, Math.min(n, cols)); rows = Math.ceil(n / cols);
      if (cols * cw <= SHEET_SIDE && rows * ch <= SHEET_SIDE && cols * cw * rows * ch <= SHEET_PIXELS) break;
      k *= 0.85; if (k < 0.05) break;
    }
    var w = Math.max(1, Math.round(fw * k)), h = Math.max(1, Math.round(fh * k)), cv = cnv(cols * w, rows * h), x = cv.getContext('2d'), i;
    x.imageSmoothingQuality = 'high';
    for (i = 0; i < n; i++) x.drawImage(frames[i].canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    return { cv: cv, w: w, h: h, fw: w, fh: h, cols: cols, n: n };
  }
  /* an item -> an asset in the open episode (a checkpoint is made by the caller). Resolves the asset. */
  AS.keep = function (it, kind) {
    var ep = EP.S.ep, frames = it.frames && it.frames.length > 1 ? it.frames.slice(0, MAX_FRAMES) : [{ canvas: it.canvas, dur: 100 }];
    var sh = sheetOf(frames), id = EP.uid();
    return toBlob(sh.cv, 'image/png').then(function (blob) {
      EP.putBlob(id, blob);
      ep.assets[id] = { id: id, kind: kind || it.use, name: String(it.name || 'Picture').slice(0, 60), mime: 'image/png', w: sh.w, h: sh.h, fw: sh.fw, fh: sh.fh, frames: sh.n, cols: sh.cols, durs: frames.map(function (f) { return f.dur || 100; }), layer: it.layer || 'middle', size: blob.size, dur: 0 };
      return ep.assets[id];
    });
  };

  /* ---------- reading an asset back as something to draw ---------- */
  var recs = {};   // id -> { blob, img, ... }
  AS.load = function (id) {
    var a = EP.S.ep && EP.S.ep.assets[id], b = EP.S.blobs[id];
    if (!a || !b) return Promise.resolve(null);
    var r = recs[id];
    if (r && r.blob === b) return r.promise;
    r = recs[id] = { blob: b, rec: null };
    r.promise = loadImage(b).then(function (im) {
      var total = 0; a.durs.forEach(function (d) { total += d; });
      r.rec = { id: id, img: im, w: a.fw || im.naturalWidth, h: a.fh || im.naturalHeight, frames: a.frames || 1, cols: a.cols || 1, durs: a.durs, total: Math.max(1, total) };
      return r.rec;
    }, function () { return null; });
    return r.promise;
  };
  AS.get = function (id) { var r = recs[id]; return r && r.rec ? r.rec : null; };
  AS.loadAll = function () { var ids = Object.keys(EP.S.ep.assets).filter(function (k) { return EP.S.ep.assets[k].kind !== 'audio' && EP.S.ep.assets[k].kind !== 'take'; }); return Promise.all(ids.map(AS.load)); };
  AS.forgetAll = function () { recs = {}; };
  /* the picture to draw for an asset at a time (seconds into the effect, looping or holding the last frame) */
  AS.frameAt = function (rec, t, loop) {
    if (!rec || rec.frames < 2) return { sx: 0, sy: 0 };
    var ms = t * 1000, i = 0, acc = 0;
    if (loop) ms = ms % rec.total; else ms = Math.min(ms, rec.total - 1);
    for (i = 0; i < rec.frames; i++) { acc += rec.durs[i] || 100; if (ms < acc) break; }
    i = Math.min(i, rec.frames - 1);
    return { sx: (i % rec.cols) * rec.w, sy: Math.floor(i / rec.cols) * rec.h };
  };
  /* the first picture of an asset as a canvas, at most max px on the long side */
  AS.firstFrame = function (id, max) {
    var rec = AS.get(id); if (!rec) return null;
    var k = Math.min(1, (max || 800) / Math.max(rec.w, rec.h)), c = cnv(rec.w * k, rec.h * k), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(rec.img, 0, 0, rec.w, rec.h, 0, 0, c.width, c.height); return c;
  };

  /* ---------- putting them to use (the caller makes the checkpoint) ---------- */
  AS.useBackdrop = function (shot, id) {
    return AS.load(id).then(function () {
      var f = AS.firstFrame(id, 1600); if (!f) return false;
      var c = cnv(f.width, f.height), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(f, 0, 0);
      shot.set.wallPic = c.toDataURL('image/jpeg', 0.88); shot.set.wall = 'pic'; return true;
    });
  };
  AS.useFloor = function (shot, id) {
    return AS.load(id).then(function () {
      var f = AS.firstFrame(id, 1600); if (!f) return false;
      shot.set.floorPic = f.toDataURL('image/png'); shot.set.floor = 'pic'; return true;
    });
  };
  AS.addProp = function (shot, id) {
    return AS.load(id).then(function () {
      var f = AS.firstFrame(id, 800), a = EP.S.ep.assets[id]; if (!f) return false;
      var pid = EP.uid(), layer = a.layer || 'middle';
      shot.set.pics[pid] = { u: f.toDataURL('image/png'), w: f.width, h: f.height, name: String(a.name || 'Prop').slice(0, 24) };
      shot.set.props.push({ id: EP.uid(), kind: 'pic:' + pid, x: 0.5, y: layer === 'back' ? 0.62 : layer === 'front' ? 0.95 : 0.88, scale: 1, flip: false, layer: layer });
      return true;
    });
  };
  AS.addOverlay = function (shot, id, opts) {
    opts = opts || {};
    shot.overlays.push({ id: EP.uid(), asset: id, blend: opts.blend || 'normal', opacity: opts.opacity == null ? 1 : opts.opacity, start: 0, end: 0, x: 0.5, y: 0.5, scale: 1, loop: true });
  };
  AS.newBoardShot = function (id, name) {
    var s = EP.newShot({ source: 'board', name: name || '' }); s.board = id; s.dur = 4; return s;
  };
  /* what to do with every item the person kept. sel: the shot the pictures go to (may be null). Resolves a short plain summary. */
  AS.commit = function (items) {
    var ep = EP.S.ep, cur = EP.curShot(), shot = cur ? cur.shot : null, done = [], p = Promise.resolve(), pendingBoards = [];
    EP.checkpoint();
    items.forEach(function (it) {
      if (!it.use || it.use === 'skip') return;
      p = p.then(function () {
        return AS.keep(it, it.use).then(function (a) {
          if (it.use === 'backdrop' && shot) return AS.useBackdrop(shot, a.id).then(function () { done.push('backdrop ' + a.name); });
          if (it.use === 'floor' && shot) return AS.useFloor(shot, a.id).then(function () { done.push('floor ' + a.name); });
          if (it.use === 'prop' && shot) return AS.addProp(shot, a.id).then(function () { done.push('prop ' + a.name); });
          if (it.use === 'fx' && shot) { AS.addOverlay(shot, a.id, { blend: it.blend, opacity: it.opacity }); done.push('effect ' + a.name); return null; }
          if (it.use === 'board') { pendingBoards.push(a); done.push('storyboard ' + a.name); return null; }
          done.push(it.use + ' ' + a.name + ' (kept in the library)');
        });
      });
    });
    return p.then(function () {
      if (pendingBoards.length) {
        var sc = cur ? cur.scene : ep.scenes[ep.scenes.length - 1], at = cur ? sc.shots.indexOf(cur.shot) + 1 : sc.shots.length;
        pendingBoards.forEach(function (a, i) { var s = AS.newBoardShot(a.id, a.name); sc.shots.splice(at + i, 0, s); if (!EP.S.sel || (cur === null && i === 0)) EP.S.sel = s.id; });
      }
      EP.S.changed = true; if (EP.run && EP.run.changed) EP.run.changed();
      EP.emit('assets');
      return done;
    });
  };
})();
