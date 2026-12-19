/* DIBS Episode Engine: the Procreate Pocket bridge. A small, own PSD writer and reader (no libraries, nothing fetched).
   PSD is what Procreate Pocket opens and shares with layers, so frames, storyboards and set kits go to Pocket as layered PSD files and come back the same way.
   Plain ES5 in an IIFE. The pixel work also runs without a page (Node tests), so a layer's pixels may be a canvas or a plain { width, height, data } RGBA object.

   The doc, the same shape going in (write) and coming out (read):
     doc = { width, height, layers: [layer], composite: optional canvas or { width, height, data }, warnings: [text] (read only) }
     layer = { name, canvas | image { width, height, data: RGBA bytes, not premultiplied }, left, top, opacity 0..255, visible, blend (PSD key: 'norm', 'scrn', 'mul ', 'lddg' ...) }
           or a group { name, group: true, children: [layer], opacity, visible, blend: 'pass' | 'norm' ... }
     The layers array is in drawing order: the FIRST layer is the BOTTOM one (this is also the order inside a PSD file), and the last is on top. Children the same.
   API:
     EP.psd.write(doc) -> Blob (8 bit RGB plus alpha, RLE layers, 'luni' names, groups as 'lsct' folders, merged picture; the composite is drawn from the visible layers when not given)
     EP.psd.writeBytes(doc) -> Uint8Array (the same bytes, used by tests)
     EP.psd.read(arrayBuffer) -> Promise<doc> (version 1, RGB 8 bit; layer compression raw, RLE, zip, zip with prediction; groups, names, visibility, opacity, blend, offsets.
        Every read layer has .image and, when a page is there, .canvas, plus left, top, width, height. Adjustment layers and anything unsupported are skipped, with a line in doc.warnings.)
     EP.psd.classify(layerName) -> { use: 'backdrop' | 'floor' | 'prop' | 'fx' | 'board' | null, name, layer: 'back' | 'middle' | 'front' }
        Rules (case does not matter): BG, FLOOR, 'PROP name [@back|@front]', 'FX name', BOARD. Anything else gives use null.
     EP.psd.frameDoc({ set, frame, w, h }) -> Promise<doc>  a frame (a set plus puppet states, as PP.drawFrame takes them) as layers: group BG (BG wall, FLOOR), 'PROP name' per prop,
        one layer per character named after it, in the same drawing order PP.drawFrame uses. Always the wide framing.
     EP.psd.storyboardDoc(frameCanvas, notesText, w, h) -> doc  layers 'frame', an empty 'sketch', 'notes'
     EP.psd.setKitDoc(w, h) -> doc  an empty 'paint' layer and a faint 'guides' layer (floor line, the safe area of the other shape of video, title safe)
     EP.psd.flatten(doc) -> { width, height, data }  the composite as plain pixels (what write() uses when doc.composite is missing) */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {};
  var PSD = EP.psd = {};

  /* ---------- small helpers ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hasDoc() { return typeof document !== 'undefined' && document && document.createElement; }
  function toBytes(ab) { return ab && ab.buffer && ab.byteLength !== undefined && ab.byteOffset !== undefined ? new Uint8Array(ab.buffer, ab.byteOffset, ab.byteLength) : new Uint8Array(ab); }
  function canvasOf(img) {
    if (!hasDoc()) return null;
    var cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    var c = cv.getContext('2d'); c.putImageData(img.data instanceof Uint8ClampedArray ? new ImageData(img.data, img.width, img.height) : new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
    return cv;
  }
  /* the pixels of a layer or composite: { width, height, data } or null */
  function pixels(src) {
    if (!src) return null;
    if (src.image && src.image.data) return src.image;
    if (src.data && src.width && src.height) return src;
    var cv = src.canvas || (src.getContext ? src : null);
    if (cv && cv.getContext) {
      if (!cv.width || !cv.height) return null;
      var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      return { width: d.width, height: d.height, data: d.data };
    }
    return null;
  }
  function newImage(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  function str4(s) { var o = [], i; for (i = 0; i < 4; i++) o.push(s.charCodeAt(i) || 32); return o; }

  /* ---------- bytes out ---------- */
  function Out(cap) { this.b = new Uint8Array(cap || 1024); this.n = 0; }
  Out.prototype.need = function (k) {
    if (this.n + k <= this.b.length) return;
    var nb = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); nb.set(this.b.subarray(0, this.n)); this.b = nb;
  };
  Out.prototype.u8 = function (v) { this.need(1); this.b[this.n++] = v & 255; return this; };
  Out.prototype.u16 = function (v) { this.need(2); this.b[this.n++] = (v >> 8) & 255; this.b[this.n++] = v & 255; return this; };
  Out.prototype.u32 = function (v) { this.need(4); this.b[this.n++] = (v >>> 24) & 255; this.b[this.n++] = (v >>> 16) & 255; this.b[this.n++] = (v >>> 8) & 255; this.b[this.n++] = v & 255; return this; };
  Out.prototype.str = function (s) { for (var i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); return this; };
  Out.prototype.bytes = function (u8) { this.need(u8.length); this.b.set(u8, this.n); this.n += u8.length; return this; };
  Out.prototype.zero = function (k) { this.need(k); this.n += k; return this; };
  Out.prototype.pad = function (m) { while (this.n % m) this.u8(0); return this; };
  Out.prototype.at32 = function (pos, v) { this.b[pos] = (v >>> 24) & 255; this.b[pos + 1] = (v >>> 16) & 255; this.b[pos + 2] = (v >>> 8) & 255; this.b[pos + 3] = v & 255; };
  Out.prototype.done = function () { return this.b.subarray(0, this.n); };

  /* PackBits of a plane (w by h bytes): { counts: row sizes, data } */
  function packPlane(p, w, h) {
    var counts = new Uint16Array(h), out = new Uint8Array(h * (w + (w >> 7) + 2)), o = 0, y, i, j, r, row, start;
    for (y = 0; y < h; y++) {
      row = y * w; start = o; i = 0;
      while (i < w) {
        if (i + 1 < w && p[row + i] === p[row + i + 1]) {
          r = 2; while (i + r < w && r < 128 && p[row + i + r] === p[row + i]) r++;
          out[o++] = 257 - r; out[o++] = p[row + i]; i += r;
        } else {
          j = i; while (j < w && j - i < 128 && !(j + 1 < w && p[row + j] === p[row + j + 1])) j++;
          out[o++] = j - i - 1; for (r = i; r < j; r++) out[o++] = p[row + r]; i = j;
        }
      }
      counts[y] = o - start;
    }
    return { counts: counts, data: out.subarray(0, o) };
  }
  /* one channel as the bytes of a layer channel: compression 1, row sizes, data */
  function channelBytes(img, ci, x0, y0, w, h) {
    var plane = new Uint8Array(w * h), x, y, s = img.width * 4;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) plane[y * w + x] = img.data[(y0 + y) * s + (x0 + x) * 4 + ci];
    var pk = packPlane(plane, w, h), o = new Out(2 + h * 2 + pk.data.length);
    o.u16(1); for (y = 0; y < h; y++) o.u16(pk.counts[y]);
    return o.bytes(pk.data).done();
  }

  /* ---------- names, blocks ---------- */
  function pascal(name) {
    var s = '', i, c;
    for (i = 0; i < name.length && s.length < 255; i++) { c = name.charCodeAt(i); s += c < 128 ? name.charAt(i) : '?'; }
    var o = new Out(); o.u8(s.length).str(s); o.pad(4); return o.done();
  }
  function block(key, data) {
    var o = new Out(); o.str('8BIM').str(key); var len = data.length; while (len % 4) len++;
    o.u32(len).bytes(data); o.zero(len - data.length); return o.done();
  }
  function luni(name) {
    var o = new Out(); o.u32(name.length); for (var i = 0; i < name.length; i++) o.u16(name.charCodeAt(i)); o.u16(0); return block('luni', o.done());
  }
  function lsct(type, blend) {
    var o = new Out(); o.u32(type); if (blend) o.str('8BIM').str(blend); return block('lsct', o.done());
  }

  /* ---------- the layer list, flattened to file order (bottom first) ---------- */
  function fileLayers(layers, W, H, out, warn) {
    var i, l, img, x0, y0, x1, y1, x, y, a, ok;
    for (i = 0; i < layers.length; i++) {
      l = layers[i];
      if (l.group) {
        out.push({ rec: 'divider', name: '</Layer group>' });
        fileLayers(l.children || [], W, H, out, warn);
        out.push({ rec: 'folder', name: l.name || 'Group', visible: l.visible !== false, opacity: l.opacity == null ? 255 : l.opacity, blend: l.blend && l.blend !== 'pass' ? l.blend : 'pass', open: l.open !== false });
        continue;
      }
      img = pixels(l);
      var L = { rec: 'pixel', name: l.name || 'Layer', visible: l.visible !== false, opacity: l.opacity == null ? 255 : clamp(Math.round(l.opacity), 0, 255), blend: (l.blend || 'norm') };
      /* crop to the canvas and to the part that is not see-through */
      x0 = y0 = 0; x1 = y1 = 0; ok = false;
      if (img) {
        var lx = Math.round(l.left || 0), ly = Math.round(l.top || 0), minx = Math.max(0, -lx), miny = Math.max(0, -ly), maxx = Math.min(img.width, W - lx), maxy = Math.min(img.height, H - ly);
        var bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1, s = img.width * 4;
        for (y = miny; y < maxy; y++) {
          for (x = minx; x < maxx; x++) { a = img.data[y * s + x * 4 + 3]; if (a) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; ok = true; } }
        }
        if (ok) { x0 = bx0; y0 = by0; x1 = bx1 + 1; y1 = by1 + 1; L.left = lx + x0; L.top = ly + y0; }
      }
      if (ok) { L.img = img; L.sx = x0; L.sy = y0; L.w = x1 - x0; L.h = y1 - y0; }
      else { L.left = 0; L.top = 0; L.w = W; L.h = H; L.blank = true; }   // an empty layer is kept as a full blank layer, so Pocket shows a real layer to paint on
      out.push(L);
    }
  }

  function layerRecord(L, W, H) {
    var rec = new Out(256), chans, data = [], i, left = 0, top = 0, w = 0, h = 0, ids = [-1, 0, 1, 2];
    if (L.rec === 'pixel') {
      left = L.left; top = L.top; w = L.w; h = L.h;
      if (L.blank) {
        var plane = new Uint8Array(w * h), pk = packPlane(plane, w, h);
        var o0 = new Out(2 + h * 2 + pk.data.length); o0.u16(1); for (i = 0; i < h; i++) o0.u16(pk.counts[i]); o0.bytes(pk.data);
        var blank = o0.done();
        chans = [blank, blank, blank, blank];
      } else chans = [channelBytes(L.img, 3, L.sx, L.sy, w, h), channelBytes(L.img, 0, L.sx, L.sy, w, h), channelBytes(L.img, 1, L.sx, L.sy, w, h), channelBytes(L.img, 2, L.sx, L.sy, w, h)];
    } else {
      chans = [new Uint8Array([0, 0]), new Uint8Array([0, 0]), new Uint8Array([0, 0]), new Uint8Array([0, 0])];   // folders and dividers: no pixels
    }
    rec.u32(top).u32(left).u32(top + h).u32(left + w).u16(4);
    for (i = 0; i < 4; i++) { rec.u16(ids[i] & 0xffff).u32(chans[i].length); }
    var blend = L.rec === 'divider' ? 'norm' : L.blend;
    var opacity = L.rec === 'divider' ? 255 : L.opacity, vis = L.rec === 'divider' ? true : L.visible;
    rec.str('8BIM').str(String.fromCharCode.apply(null, str4(blend))).u8(opacity).u8(0).u8(8 | (vis ? 0 : 2)).u8(0);
    var extra = new Out(128);
    extra.u32(0).u32(0);                       // no mask, no blending ranges
    extra.bytes(pascal(L.name));
    extra.bytes(luni(L.name));
    if (L.rec === 'divider') extra.bytes(lsct(3));
    else if (L.rec === 'folder') extra.bytes(lsct(L.open ? 1 : 2, blend));
    var eb = extra.done();
    rec.u32(eb.length).bytes(eb);
    data = chans;
    return { rec: rec.done(), data: data };
  }

  /* ---------- compositing (plain pixels, so it works anywhere) ---------- */
  function blendPix(mode, s, d) {
    switch (mode) {
      case 'mul ': return s * d / 255;
      case 'scrn': return 255 - (255 - s) * (255 - d) / 255;
      case 'lddg': return Math.min(255, s + d);
      case 'dark': return Math.min(s, d);
      case 'lite': return Math.max(s, d);
      case 'diff': return Math.abs(s - d);
      case 'over': return d < 128 ? 2 * s * d / 255 : 255 - 2 * (255 - s) * (255 - d) / 255;
      default: return s;
    }
  }
  function drawOnto(dst, W, H, img, left, top, opacity, mode) {
    var x, y, sa, da, oa, k, di, si, s = img.width * 4, ox = Math.max(0, -left), oy = Math.max(0, -top), mx = Math.min(img.width, W - left), my = Math.min(img.height, H - top);
    var op = opacity, d = dst.data, c;
    for (y = oy; y < my; y++) {
      for (x = ox; x < mx; x++) {
        si = y * s + x * 4; sa = img.data[si + 3] / 255 * op; if (!sa) continue;
        di = ((top + y) * W + left + x) * 4; da = d[di + 3] / 255; oa = sa + da * (1 - sa);
        for (k = 0; k < 3; k++) {
          var sc = img.data[si + k], dc = d[di + k];
          c = mode === 'norm' || mode === 'pass' ? sc : (da > 0 ? sc * (1 - da) + blendPix(mode, sc, dc) * da : sc);
          d[di + k] = oa > 0 ? (c * sa + dc * da * (1 - sa)) / oa : 0;
        }
        d[di + 3] = oa * 255;
      }
    }
  }
  function flattenInto(dst, W, H, layers, vis, mult) {
    var i, l;
    for (i = 0; i < layers.length; i++) {
      l = layers[i];
      if (l.visible === false || !vis) continue;
      var op = (l.opacity == null ? 255 : l.opacity) / 255 * mult;
      if (l.group) { flattenInto(dst, W, H, l.children || [], true, op); continue; }
      var img = pixels(l); if (!img) continue;
      drawOnto(dst, W, H, img, Math.round(l.left || 0), Math.round(l.top || 0), op, l.blend || 'norm');
    }
  }
  PSD.flatten = function (doc) {
    var img = newImage(doc.width, doc.height);
    flattenInto(img, doc.width, doc.height, doc.layers || [], true, 1);
    return img;
  };

  /* ---------- the writer ---------- */
  PSD.writeBytes = function (doc) {
    var W = doc.width | 0, H = doc.height | 0;
    if (W < 1 || H < 1 || W > 30000 || H > 30000) throw new Error('The picture size is not allowed for a PSD file.');
    var list = [], warn = [];
    fileLayers(doc.layers || [], W, H, list, warn);
    var recs = list.map(function (L) { return layerRecord(L, W, H); });
    var o = new Out(1 << 20), i, j;
    /* header */
    o.str('8BPS').u16(1).zero(6).u16(4).u32(H).u32(W).u16(8).u16(3);
    o.u32(0);                                   // colour mode data: none
    o.u32(0);                                   // image resources: none
    /* layer and mask information */
    var secPos = o.n; o.u32(0);
    var infoPos = o.n; o.u32(0);
    if (recs.length) {
      o.u16((-recs.length) & 0xffff);           // negative: the first alpha channel of the merged picture holds transparency
      for (i = 0; i < recs.length; i++) o.bytes(recs[i].rec);
      for (i = 0; i < recs.length; i++) for (j = 0; j < recs[i].data.length; j++) o.bytes(recs[i].data[j]);
      if ((o.n - infoPos - 4) % 2) o.u8(0);
    }
    o.at32(infoPos, o.n - infoPos - 4);
    o.u32(0);                                   // global layer mask info: none
    o.at32(secPos, o.n - secPos - 4);
    /* the merged picture */
    var comp = pixels(doc.composite);
    if (comp && (comp.width !== W || comp.height !== H)) comp = null;
    if (!comp) comp = PSD.flatten(doc);
    o.u16(1);
    var planes = [], c, pk, total = 0, x, n = W * H;
    for (c = 0; c < 4; c++) {
      var plane = new Uint8Array(n); for (x = 0; x < n; x++) plane[x] = comp.data[x * 4 + c];
      pk = packPlane(plane, W, H); planes.push(pk);
    }
    for (c = 0; c < 4; c++) for (i = 0; i < H; i++) o.u16(planes[c].counts[i]);
    for (c = 0; c < 4; c++) o.bytes(planes[c].data);
    void total;
    return o.done();
  };
  PSD.write = function (doc) { return new Blob([PSD.writeBytes(doc)], { type: 'image/vnd.adobe.photoshop' }); };

  /* ---------- the reader ---------- */
  function In(buf) { this.b = buf; this.p = 0; this.dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); }
  In.prototype.u8 = function () { return this.b[this.p++]; };
  In.prototype.u16 = function () { var v = this.dv.getUint16(this.p); this.p += 2; return v; };
  In.prototype.i16 = function () { var v = this.dv.getInt16(this.p); this.p += 2; return v; };
  In.prototype.u32 = function () { var v = this.dv.getUint32(this.p); this.p += 4; return v; };
  In.prototype.i32 = function () { var v = this.dv.getInt32(this.p); this.p += 4; return v; };
  In.prototype.str = function (n) { var s = '', i; for (i = 0; i < n; i++) s += String.fromCharCode(this.b[this.p + i]); this.p += n; return s; };
  In.prototype.skip = function (n) { this.p += n; };

  function unpackRle(b, p, counts, w, h) {
    var out = new Uint8Array(w * h), y, o, end, n, v, k;
    for (y = 0; y < h; y++) {
      o = y * w; end = p + counts[y]; var ro = 0;
      while (p < end && ro < w) {
        n = b[p++]; if (n > 127) n -= 256;
        if (n >= 0) { for (k = 0; k <= n && ro < w; k++) out[o + ro++] = b[p++]; }
        else if (n !== -128) { v = b[p++]; for (k = 0; k < 1 - n && ro < w; k++) out[o + ro++] = v; }
      }
      p = end;
    }
    return out;
  }
  function inflate(u8) {
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('This browser cannot open zip compressed PSD layers.'));
    var ds = new DecompressionStream('deflate'), w = ds.writable.getWriter();
    w.write(u8); w.close();
    var rd = ds.readable.getReader(), parts = [], total = 0;
    return (function pump() {
      return rd.read().then(function (r) {
        if (r.done) { var o = new Uint8Array(total), k = 0; parts.forEach(function (c) { o.set(c, k); k += c.length; }); return o; }
        parts.push(r.value); total += r.value.length; return pump();
      });
    })();
  }
  /* the bytes of one channel of a layer, w by h. Resolves to a Uint8Array (w * h). */
  function readChannel(b, p, len, w, h) {
    if (w <= 0 || h <= 0) return Promise.resolve(new Uint8Array(0));
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength), comp = dv.getUint16(p), q = p + 2, rest = len - 2, y;
    if (comp === 0) return Promise.resolve(b.subarray(q, q + w * h));
    if (comp === 1) {
      var counts = new Uint16Array(h); for (y = 0; y < h; y++) counts[y] = dv.getUint16(q + y * 2);
      return Promise.resolve(unpackRle(b, q + h * 2, counts, w, h));
    }
    if (comp === 2 || comp === 3) {
      return inflate(b.subarray(q, q + rest)).then(function (raw) {
        if (comp === 3) { var x; for (y = 0; y < h; y++) for (x = 1; x < w; x++) raw[y * w + x] = (raw[y * w + x] + raw[y * w + x - 1]) & 255; }
        return raw;
      });
    }
    return Promise.reject(new Error('unknown compression ' + comp));
  }
  function utf16(b, p, n) { var s = '', i; for (i = 0; i < n; i++) s += String.fromCharCode((b[p + i * 2] << 8) | b[p + i * 2 + 1]); return s; }

  PSD.read = function (arrayBuffer) {
    return readPsd(arrayBuffer).then(null, function (e) { throw e && e.name === 'RangeError' ? new Error('This PSD file looks damaged or cut short.') : e; });
  };
  function readPsd(arrayBuffer) {
    return new Promise(function (resolve, reject) {
      var b = toBytes(arrayBuffer), r = new In(b), warnings = [];
      if (b.length < 30 || r.str(4) !== '8BPS') return reject(new Error('This is not a PSD file.'));
      var ver = r.u16(); if (ver !== 1) return reject(new Error('Only normal PSD files can be opened (this one is a big PSB file).'));
      r.skip(6); var nch = r.u16(), H = r.u32(), W = r.u32(), depth = r.u16(), mode = r.u16();
      if (depth !== 8) return reject(new Error('Only 8 bit PSD files can be opened. In Procreate Pocket, export as PSD (it is 8 bit).'));
      if (mode !== 3) return reject(new Error('Only RGB PSD files can be opened.'));
      r.skip(r.u32()); r.skip(r.u32());
      var secLen = r.u32(), secEnd = r.p + secLen, recs = [], jobs = [];
      if (secLen > 0) {
        var infoLen = r.u32(), infoEnd = r.p + infoLen;
        if (infoLen > 0) {
          var count = Math.abs(r.i16()), i, j;
          for (i = 0; i < count; i++) {
            var L = { top: r.i32(), left: r.i32(), bottom: r.i32(), right: r.i32(), chans: [] }, nc = r.u16();
            for (j = 0; j < nc; j++) L.chans.push({ id: r.i16(), len: r.u32() });
            r.skip(4); L.blend = r.str(4); L.opacity = r.u8(); r.u8(); var flags = r.u8(); r.u8();
            L.visible = !(flags & 2);
            var extraLen = r.u32(), extraEnd = r.p + extraLen;
            r.skip(r.u32()); r.skip(r.u32());
            var nl = r.u8(); L.name = r.str(nl); var padTo = ((nl + 1 + 3) & ~3) - (nl + 1); r.skip(padTo);
            L.sect = -1;
            while (r.p + 12 <= extraEnd) {
              var sig = r.str(4), key = r.str(4), bl = r.u32(), bp = r.p;
              if (sig !== '8BIM' && sig !== '8B64') break;
              if (key === 'luni') { var cn = r.u32(); L.name = utf16(b, r.p, cn); }
              else if (key === 'lsct' || key === 'lsdk') {
                L.sect = r.u32();
                if (bl >= 12) { r.str(4); var bk = r.str(4); if (L.sect > 0) L.groupBlend = bk; }
              }
              r.p = bp + bl;
            }
            r.p = extraEnd; recs.push(L);
          }
          /* channel image data follows, layer after layer */
          for (i = 0; i < recs.length; i++) {
            (function (L) {
              var w = L.right - L.left, h = L.bottom - L.top, parts = [];
              L.chans.forEach(function (c) { parts.push({ id: c.id, p: r.p, len: c.len }); r.p += c.len; });
              L.pending = parts; L.w = w; L.h = h;
            })(recs[i]);
          }
        }
        r.p = infoEnd;
      }
      /* the merged picture, for flat files and as the doc's composite */
      var tail = secEnd, composite = null;
      function readComposite() {
        try {
          var q = tail, dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
          if (q + 2 > b.length) return Promise.resolve(null);
          var comp = dv.getUint16(q), n = W * H, ch = Math.min(nch, 4), planes = [], c;
          q += 2;
          var img = newImage(W, H), d = img.data;
          for (j = 0; j < n; j++) d[j * 4 + 3] = 255;
          if (comp === 0) { for (c = 0; c < ch; c++) { for (j = 0; j < n; j++) d[j * 4 + (c === 3 ? 3 : c)] = b[q + c * n + j]; } return Promise.resolve(img); }
          if (comp === 1) {
            var pos = q + ch * H * 2;
            for (c = 0; c < ch; c++) {
              var counts = new Uint16Array(H), y, tot = 0;
              for (y = 0; y < H; y++) { counts[y] = dv.getUint16(q + (c * H + y) * 2); tot += counts[y]; }
              planes.push(unpackRle(b, pos, counts, W, H)); pos += tot;
            }
            for (c = 0; c < ch; c++) for (j = 0; j < n; j++) d[j * 4 + c] = planes[c][j];
            return Promise.resolve(img);
          }
        } catch (e) { warnings.push('The merged picture could not be read.'); }
        return Promise.resolve(null);
      }
      /* decode every layer, then build the tree */
      var decoded = recs.map(function (L) {
        if (L.sect > 0 || L.w <= 0 || L.h <= 0) return Promise.resolve();
        var planes = {};
        return Promise.all(L.pending.map(function (c) {
          if (c.id < -1 || c.id > 2) return null;                  // a layer mask: not used
          return readChannel(b, c.p, c.len, L.w, L.h).then(function (pl) { planes[c.id] = pl; });
        })).then(function () {
          var img = newImage(L.w, L.h), n = L.w * L.h, k, d = img.data;
          for (k = 0; k < n; k++) { d[k * 4] = planes[0] ? planes[0][k] : 0; d[k * 4 + 1] = planes[1] ? planes[1][k] : 0; d[k * 4 + 2] = planes[2] ? planes[2][k] : 0; d[k * 4 + 3] = planes[-1] ? planes[-1][k] : 255; }
          L.image = img;
        }, function (e) { warnings.push('The layer "' + L.name + '" was skipped (' + (e && e.message || 'unreadable') + ').'); });
      });
      Promise.all(decoded).then(readComposite).then(function (comp) {
        composite = comp;
        var root = [], stack = [], cur = root, k, L;
        for (k = 0; k < recs.length; k++) {
          L = recs[k];
          if (L.sect === 3) { var g = { name: '', group: true, children: [], opacity: 255, visible: true, blend: 'pass', left: 0, top: 0 }; cur.push(g); stack.push(cur); cur = g.children; continue; }
          if (L.sect === 1 || L.sect === 2) {
            if (!stack.length) { warnings.push('A folder end was missing its start; it was skipped.'); continue; }
            var parent = stack.pop(), grp = parent[parent.length - 1];
            grp.name = L.name; grp.opacity = L.opacity; grp.visible = L.visible; grp.blend = L.groupBlend || L.blend; grp.open = L.sect === 1;
            cur = parent; continue;
          }
          if (!L.image) {
            if (L.w > 0 && L.h > 0) continue;                      // pixels that could not be read: already in the warnings
            warnings.push('"' + L.name + '" has no pixels (an adjustment, shape or empty layer) and was skipped.');
            continue;
          }
          var layer = { name: L.name, image: L.image, left: L.left, top: L.top, width: L.w, height: L.h, opacity: L.opacity, visible: L.visible, blend: L.blend };
          layer.canvas = canvasOf(L.image);
          cur.push(layer);
        }
        while (stack.length) { cur = stack.pop(); }             // a missing folder start leaves the group named by its divider
        root.forEach(function nameFix(g) { if (g.group && !g.name) g.name = 'Group'; });
        resolve({ width: W, height: H, layers: root, composite: composite, warnings: warnings });
      }).then(null, reject);
    });
  }

  /* ---------- layer names decide the use ---------- */
  PSD.classify = function (layerName) {
    var raw = String(layerName == null ? '' : layerName).replace(/\s+/g, ' ').trim(), m;
    var out = { use: null, name: raw, layer: 'middle' };
    if ((m = /^bg(?:\s+(.*))?$/i.exec(raw))) { out.use = 'backdrop'; out.name = m[1] || 'wall'; return out; }
    if ((m = /^floor(?:\s+(.*))?$/i.exec(raw))) { out.use = 'floor'; out.name = m[1] || 'floor'; return out; }
    if ((m = /^board(?:\s+(.*))?$/i.exec(raw))) { out.use = 'board'; out.name = m[1] || 'board'; return out; }
    if ((m = /^fx\s+(.+)$/i.exec(raw))) { out.use = 'fx'; out.name = m[1].trim(); return out; }
    if ((m = /^prop\s+(.+)$/i.exec(raw))) {
      var nm = m[1].trim(), t = /\s*@(back|front)\s*$/i.exec(nm);
      if (t) { out.layer = t[1].toLowerCase(); nm = nm.slice(0, t.index).trim(); }
      out.use = 'prop'; out.name = nm || 'prop'; return out;
    }
    return out;
  };

  /* ---------- documents for Pocket ---------- */
  function copyCanvas(cv, W, H) {
    if (!cv) return null;
    var o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; o.getContext('2d').drawImage(cv, 0, 0);
    void W; void H; return o;
  }
  function blankLayer(name, W, H) { return { name: name, image: newImage(W, H), left: 0, top: 0, opacity: 255, visible: true, blend: 'norm' }; }

  /* a frame as layers. o = { set, frame: { t, slots: [{ kind, color, ps }] }, w, h } */
  PSD.frameDoc = function (o) {
    var PP = window.PP, DP = window.DP, W = o.w, H = o.h, set = o.set, f = o.frame || { t: 0, slots: [] };
    var kinds = f.slots.map(function (s) { return { kind: s.kind, color: s.color }; });
    return Promise.all([PP.loadLooks(kinds), PP.ready(set)]).then(function () {
      var wasFast = PP.fast; PP.fast = false;                           // the full die-cut, as in an export
      try {
        var layers = [], bg = [], wallSet = Object.create(set), floorSet = Object.create(set), wcv, fcv;
        wallSet.floor = 'none'; floorSet.wall = 'none';
        wcv = PP.bgCanvas(wallSet, W, H, {}); fcv = PP.bgCanvas(floorSet, W, H, {});
        if (wcv) bg.push({ name: 'BG wall', canvas: copyCanvas(wcv), left: 0, top: 0, opacity: 255, visible: true, blend: 'norm' });
        if (fcv) bg.push({ name: 'FLOOR', canvas: copyCanvas(fcv), left: 0, top: 0, opacity: 255, visible: true, blend: 'norm' });
        layers.push({ name: 'BG', group: true, children: bg, opacity: 255, visible: true, blend: 'pass' });
        var back = [], mid = [], front = [], used = {};
        (set.props || []).forEach(function (pr) {
          var g = PP.propGeom(W, H, pr, set); if (!g) return;
          var it = { t: 0, pr: pr, g: g, y: pr.y };
          (pr.layer === 'back' ? back : (pr.layer === 'front' ? front : mid)).push(it);
        });
        f.slots.forEach(function (s) { if (s && s.ps) mid.push({ t: 1, slot: s, y: PP.depthY(s.ps.z) }); });
        function byY(a, b) { return a.y - b.y || a.t - b.t; }
        back.sort(byY); mid.sort(byY); front.sort(byY);
        function uniq(n) { used[n] = (used[n] || 0) + 1; return used[n] > 1 ? n + ' ' + used[n] : n; }
        [back, mid, front].forEach(function (list, li) {
          list.forEach(function (it) {
            var L;
            if (it.t === 1) {
              L = PP.puppetLayer(W, H, it.slot, f.t, null);
              if (!L || L.x >= W || L.y >= H || L.x + L.cv.width <= 0 || L.y + L.cv.height <= 0) return;   // off stage or off the picture: no layer
              var nm = DP.PUPPETS[it.slot.kind] ? DP.PUPPETS[it.slot.kind].name : it.slot.kind;
              layers.push({ name: uniq(nm), canvas: copyCanvas(L.cv), left: L.x, top: L.y, opacity: 255, visible: true, blend: 'norm' });
            } else {
              L = PP.propLayer(W, H, it.pr, set, it.g);
              if (!L || L.x >= W || L.y >= H || L.x + L.cv.width <= 0 || L.y + L.cv.height <= 0) return;
              var def = it.g.def;
              layers.push({ name: uniq('PROP ' + (def.name || def.id) + (li === 0 ? ' @back' : (li === 2 ? ' @front' : ''))), canvas: copyCanvas(L.cv), left: L.x, top: L.y, opacity: 255, visible: true, blend: 'norm' });
            }
          });
        });
        return { width: W, height: H, layers: layers };
      } finally { PP.fast = wasFast; }
    });
  };

  /* wrap text into lines that fit a width (canvas measureText) */
  function wrapLines(c, text, maxW) {
    var out = [], paras = String(text || '').split(/\r?\n/);
    paras.forEach(function (p) {
      var words = p.split(/\s+/), line = '';
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (line && c.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  /* a storyboard page: the frame picture, an empty sketch layer to draw on, and the notes as text on a band */
  PSD.storyboardDoc = function (frameCanvas, notesText, w, h) {
    var layers = [], fl = { name: 'frame', left: 0, top: 0, opacity: 255, visible: true, blend: 'norm' };
    if (frameCanvas && hasDoc() && frameCanvas.getContext) {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var c = cv.getContext('2d');
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.drawImage(frameCanvas, 0, 0, w, h); fl.canvas = cv;
    } else if (frameCanvas && frameCanvas.data) fl.image = frameCanvas;
    else fl.image = newImage(w, h);
    layers.push(fl);
    layers.push(blankLayer('sketch', w, h));
    var nl = { name: 'notes', left: 0, top: 0, opacity: 255, visible: true, blend: 'norm' };
    if (hasDoc() && notesText) {
      var nc = document.createElement('canvas'); nc.width = w; nc.height = h; var n = nc.getContext('2d'), fs = Math.max(18, Math.round(Math.min(w, h) * 0.034));
      n.font = '700 ' + fs + 'px Arial, Helvetica, sans-serif'; n.textBaseline = 'top';
      var lines = wrapLines(n, notesText, w * 0.88).slice(0, 12), bh = lines.length * fs * 1.3 + fs, by = h - bh - fs * 0.6;
      n.fillStyle = 'rgba(251,246,234,0.88)'; n.fillRect(w * 0.04, by, w * 0.92, bh);
      n.fillStyle = '#2a2350'; lines.forEach(function (ln, i) { n.fillText(ln, w * 0.06, by + fs * 0.5 + i * fs * 1.3); });
      nl.canvas = nc;
    } else nl.image = newImage(w, h);
    layers.push(nl);
    return { width: w, height: h, layers: layers };
  };

  /* plain pixel drawing for the guides: a horizontal or vertical dashed line and a rectangle outline in one colour */
  function seg(img, x0, y0, x1, y1, dash, rgba) {
    var x, y, t = 0, W = img.width, H = img.height, th = Math.max(2, Math.round(Math.min(W, H) / 540));
    var horiz = y0 === y1, a = horiz ? Math.min(x0, x1) : Math.min(y0, y1), z = horiz ? Math.max(x0, x1) : Math.max(y0, y1), k, q, i;
    for (k = a; k <= z; k++) {
      t++; if (dash && (Math.floor(t / dash) % 2)) continue;
      for (q = 0; q < th; q++) {
        x = horiz ? k : x0 + q; y = horiz ? y0 + q : k;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        i = (y * W + x) * 4; img.data[i] = rgba[0]; img.data[i + 1] = rgba[1]; img.data[i + 2] = rgba[2]; img.data[i + 3] = rgba[3];
      }
    }
  }
  function box(img, l, t, r, b, dash, rgba) { seg(img, l, t, r, t, dash, rgba); seg(img, l, b, r, b, dash, rgba); seg(img, l, t, l, b, dash, rgba); seg(img, r, t, r, b, dash, rgba); }
  /* a set kit: paint on 'paint', keep 'guides' for the floor line and the safe areas, hide guides before sending back */
  PSD.setKitDoc = function (w, h) {
    var g = newImage(w, h), floorY = (window.PP && window.PP.newSet ? window.PP.newSet('').floorY : 0.74) || 0.74, fy = Math.round(h * floorY), dash = Math.max(10, Math.round(Math.min(w, h) / 60));
    var pink = [228, 0, 43, 110], blue = [0, 120, 200, 110], gray = [42, 35, 80, 90];
    seg(g, 0, fy, w - 1, fy, dash, pink);                                               // where the puppets' feet stand
    var tx = Math.round(w * 0.05), ty = Math.round(h * 0.05);
    box(g, tx, ty, w - 1 - tx, h - 1 - ty, dash, gray);                                 // title safe, 5 percent in
    var other = w >= h ? 9 / 16 : 16 / 9;                                               // the other shape of video, centred
    var ow, oh;
    if (w >= h) { oh = h; ow = Math.round(h * other); } else { ow = w; oh = Math.round(w / other); }
    box(g, Math.round((w - ow) / 2), Math.round((h - oh) / 2), Math.round((w + ow) / 2) - 1, Math.round((h + oh) / 2) - 1, dash, blue);
    var layers = [blankLayer('paint', w, h), { name: 'guides', image: g, left: 0, top: 0, opacity: 140, visible: true, blend: 'norm' }];
    return { width: w, height: h, layers: layers };
  };
})();
