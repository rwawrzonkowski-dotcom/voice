/* DIBS Stickers: our own GIF89a encoder. No library, no network, no dithering.
   Palette by median cut over 5 bit colors from every frame, 255 colors plus one see-through index when asked.
   Frames are encoded a few at a time with setTimeout, so it works from file:// and the page stays alive. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};

  /* ---------- palette: median cut on a 32768 bin histogram ---------- */
  function Histogram() {
    this.n = new Uint32Array(32768); this.r = new Float64Array(32768); this.g = new Float64Array(32768); this.b = new Float64Array(32768);
  }
  Histogram.prototype.add = function (d, step) {
    var n = this.n, R = this.r, G = this.g, B = this.b, len = d.length;
    for (var i = 0; i < len; i += 4 * step) {
      if (d[i + 3] < 128) continue;
      var k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
      n[k]++; R[k] += d[i]; G[k] += d[i + 1]; B[k] += d[i + 2];
    }
  };
  /* returns an array of [r,g,b] with at most `count` entries */
  Histogram.prototype.palette = function (count) {
    var n = this.n, R = this.r, G = this.g, B = this.b, bins = [], k;
    for (k = 0; k < 32768; k++) if (n[k]) bins.push(k);
    if (!bins.length) return [[255, 255, 255]];
    function box(list) {
      var rmin = 31, rmax = 0, gmin = 31, gmax = 0, bmin = 31, bmax = 0, total = 0;
      for (var i = 0; i < list.length; i++) {
        var q = list[i], r = q >> 10, g = (q >> 5) & 31, b = q & 31;
        if (r < rmin) rmin = r; if (r > rmax) rmax = r; if (g < gmin) gmin = g; if (g > gmax) gmax = g; if (b < bmin) bmin = b; if (b > bmax) bmax = b;
        total += n[q];
      }
      var dr = rmax - rmin, dg = gmax - gmin, db = bmax - bmin;
      return { list: list, axis: (dg >= dr && dg >= db) ? 1 : (dr >= db ? 0 : 2), range: Math.max(dr, dg, db), total: total };
    }
    var boxes = [box(bins)];
    while (boxes.length < count) {
      // split the box with the most pixels (weighted by its spread) that still has more than one color
      var bi = -1, best = -1;
      for (var i = 0; i < boxes.length; i++) {
        var bx = boxes[i];
        if (bx.list.length < 2) continue;
        var score = bx.total * (1 + bx.range);
        if (score > best) { best = score; bi = i; }
      }
      if (bi < 0) break;
      var b0 = boxes[bi], ax = b0.axis;
      var sh = ax === 0 ? 10 : (ax === 1 ? 5 : 0);
      b0.list.sort(function (x, y) { return ((x >> sh) & 31) - ((y >> sh) & 31); });
      var half = b0.total / 2, acc = 0, cut = 1;
      for (var j = 0; j < b0.list.length - 1; j++) { acc += n[b0.list[j]]; cut = j + 1; if (acc >= half) break; }
      boxes.splice(bi, 1, box(b0.list.slice(0, cut)), box(b0.list.slice(cut)));
    }
    return boxes.map(function (bx) {
      var cr = 0, cg = 0, cb = 0, cn = 0;
      for (var i = 0; i < bx.list.length; i++) { var q = bx.list[i]; cr += R[q]; cg += G[q]; cb += B[q]; cn += n[q]; }
      return [Math.round(cr / cn), Math.round(cg / cn), Math.round(cb / cn)];
    });
  };
  /* nearest palette entry for each 5 bit color, found once and kept: no dithering, same input always gives the same index */
  function makeMapper(pal, offset, hist) {
    var lut = new Int16Array(32768).fill(-1);
    return function (r, g, b) {
      var k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3), v = lut[k];
      if (v >= 0) return v;
      var cr = hist.n[k] ? hist.r[k] / hist.n[k] : (r >> 3 << 3) + 4, cg = hist.n[k] ? hist.g[k] / hist.n[k] : (g >> 3 << 3) + 4, cb = hist.n[k] ? hist.b[k] / hist.n[k] : (b >> 3 << 3) + 4;
      var bd = 1e12, bi = 0;
      for (var i = 0; i < pal.length; i++) {
        var p = pal[i], dr = p[0] - cr, dg = p[1] - cg, db = p[2] - cb, d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
        if (d < bd) { bd = d; bi = i; if (d === 0) break; }
      }
      return (lut[k] = bi + offset);
    };
  }

  /* ---------- LZW ---------- */
  var TABLE = null;
  function lzw(indices, out) {
    var minCode = 8, clear = 256, eoi = 257, next = 258, size = 9;
    if (!TABLE) TABLE = new Int32Array(4096 * 256);
    TABLE.fill(0);
    var cur = 0, bits = 0, block = [], i;
    function put(code) {
      cur |= code << bits; bits += size;
      while (bits >= 8) { block.push(cur & 255); cur >>= 8; bits -= 8; if (block.length === 255) { out.push(255); for (var q = 0; q < 255; q++) out.push(block[q]); block.length = 0; } }
    }
    out.push(minCode);
    put(clear);
    var prefix = indices[0];
    for (i = 1; i < indices.length; i++) {
      var k = indices[i], key = prefix * 256 + k, hit = TABLE[key];
      if (hit) { prefix = hit; continue; }
      put(prefix);
      if (next < 4096) {
        TABLE[key] = next++;
        if (next - 1 === (1 << size) && size < 12) size++;   // the code just added needs one more bit from now on
      } else {
        put(clear); TABLE.fill(0); next = 258; size = 9;
      }
      prefix = k;
    }
    put(prefix);
    put(eoi);
    if (bits > 0) { block.push(cur & 255); }
    if (block.length) { out.push(block.length); for (var z = 0; z < block.length; z++) out.push(block[z]); }
    out.push(0);
  }

  /* ---------- the file ---------- */
  /* opts: {width, height, frames: count, getFrame(i) -> Uint8ClampedArray RGBA, delays: [cs,...] or delay (cs), transparent: bool,
            onProgress(0..1), isCancelled() }
     returns a promise of a Blob (image/gif). */
  SK.encodeGif = function (opts) {
    var W = opts.width, H = opts.height, N = opts.frames, transparent = !!opts.transparent;
    return new Promise(function (resolve, reject) {
      var hist = new Histogram(), frames = [], i = 0;
      function cancelled() { return opts.isCancelled && opts.isCancelled(); }
      function progress(p) { if (opts.onProgress) opts.onProgress(p); }
      function fail(e) { reject(e); }
      /* pass 1: draw every frame and learn the colors */
      function pass1() {
        try {
          var t0 = Date.now();
          while (i < N && Date.now() - t0 < 60) {
            if (cancelled()) return reject(new Error('cancelled'));
            var d = opts.getFrame(i);
            hist.add(d, 1);
            frames.push(d); i++;
          }
          progress(0.5 * i / N);
          if (i < N) return setTimeout(pass1, 0);
          pal = hist.palette(255);
          setTimeout(pass2, 0);
        } catch (e) { fail(e); }
      }
      var pal, mapper, out = [], j = 0, prev = null;
      function u16(v) { out.push(v & 255, (v >> 8) & 255); }
      function pass2() {
        try {
          if (j === 0) {
            var off = 1;
            mapper = makeMapper(pal, off, hist);
            var ct = [];
            ct.push(0, 0, 0);
            for (var p = 0; p < pal.length; p++) ct.push(pal[p][0], pal[p][1], pal[p][2]);
            while (ct.length < 768) ct.push(0, 0, 0);
            var s = 'GIF89a'; for (var c = 0; c < 6; c++) out.push(s.charCodeAt(c));
            u16(W); u16(H); out.push(0xF7, 0, 0);       // global color table, 8 bits, 256 entries
            for (c = 0; c < 768; c++) out.push(ct[c]);
            // loop forever
            out.push(0x21, 0xFF, 11); 'NETSCAPE2.0'.split('').forEach(function (ch) { out.push(ch.charCodeAt(0)); });
            out.push(3, 1, 0, 0, 0);
          }
          var t0 = Date.now();
          while (j < N && Date.now() - t0 < 60) {
            if (cancelled()) return reject(new Error('cancelled'));
            var d = frames[j], idx = new Uint8Array(W * H), px = 0;
            for (var q = 0; q < d.length; q += 4, px++) {
              idx[px] = (transparent && d[q + 3] < 128) ? 0 : mapper(d[q], d[q + 1], d[q + 2]);
            }
            frames[j] = null;
            var delay = opts.delays ? opts.delays[j] : (opts.delay || 8);
            var fx = 0, fy = 0, fw = W, fh = H, data = idx, flags;
            if (transparent) flags = (2 << 2) | 1;          // clear to see-through before the next picture
            else {
              flags = (1 << 2) | 1;                         // leave the picture, index 0 means "no change here"
              if (prev) {
                // only what changed since the last picture, in a box, with 0 for pixels that stayed the same
                var x0 = W, y0 = H, x1 = -1, y1 = -1, x, y, o;
                for (y = 0; y < H; y++) { o = y * W; for (x = 0; x < W; x++) if (idx[o + x] !== prev[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
                if (x1 < 0) { fx = 0; fy = 0; fw = 1; fh = 1; data = new Uint8Array([0]); }
                else {
                  fx = x0; fy = y0; fw = x1 - x0 + 1; fh = y1 - y0 + 1; data = new Uint8Array(fw * fh);
                  for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) { var a = (fy + y) * W + fx + x; data[y * fw + x] = idx[a] === prev[a] ? 0 : idx[a]; }
                }
              }
              prev = idx;
            }
            out.push(0x21, 0xF9, 4, flags, delay & 255, (delay >> 8) & 255, 0, 0);
            out.push(0x2C); u16(fx); u16(fy); u16(fw); u16(fh); out.push(0);
            lzw(data, out);
            j++;
          }
          progress(0.5 + 0.5 * j / N);
          if (j < N) return setTimeout(pass2, 0);
          out.push(0x3B);
          resolve(new Blob([new Uint8Array(out)], { type: 'image/gif' }));
        } catch (e) { fail(e); }
      }
      pass1();
    });
  };
})();
