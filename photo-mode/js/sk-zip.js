/* DIBS Stickers: a small ZIP writer. Files are stored, not compressed (PNG, GIF and MP4 do not shrink anyway), with CRC32. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var T = null;
  function crc32(u8) {
    if (!T) { T = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); T[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) crc = T[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  SK.crc32 = crc32;
  function utf8(s) {
    if (window.TextEncoder) return new TextEncoder().encode(s);
    var e = unescape(encodeURIComponent(s)), a = new Uint8Array(e.length);
    for (var i = 0; i < e.length; i++) a[i] = e.charCodeAt(i);
    return a;
  }
  function toBytes(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(new Uint8Array(r.result)); };
      r.onerror = function () { rej(r.error); };
      r.readAsArrayBuffer(blob);
    });
  }
  /* A zip that is built one file at a time, so a long PNG sequence never has to sit in memory twice. Blobs are kept as blobs.
     var z = SK.zipBuilder(); z.add('name', blobOrBytesOrString).then(...); ...; z.finish() -> Blob. Add files one after another (wait for each). */
  SK.zipBuilder = function () {
    var now = new Date(), parts = [], central = [], offset = 0, count = 0;
    var dtime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var ddate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    function h16(v) { return [v & 255, (v >> 8) & 255]; }
    function h32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    return {
      add: function (nm, data) {
        var src = typeof data === 'string' ? utf8(data) : data, p = (src instanceof Uint8Array) ? Promise.resolve(src) : toBytes(src);
        return p.then(function (bytes) {
          var name = utf8(nm), crc = crc32(bytes), len = bytes.length;
          var head = new Uint8Array([0x50, 0x4B, 3, 4].concat(h16(20), h16(0x0800), h16(0), h16(dtime), h16(ddate), h32(crc), h32(len), h32(len), h16(name.length), h16(0)));
          parts.push(head, name, (src instanceof Uint8Array) ? src : src);
          central.push(new Uint8Array([0x50, 0x4B, 1, 2].concat(h16(20), h16(20), h16(0x0800), h16(0), h16(dtime), h16(ddate), h32(crc), h32(len), h32(len), h16(name.length), h16(0), h16(0), h16(0), h16(0), h32(0), h32(offset))), name);
          offset += head.length + name.length + len; count++;
        });
      },
      finish: function () {
        var cdSize = 0; central.forEach(function (q) { cdSize += q.length; });
        var end = new Uint8Array([0x50, 0x4B, 5, 6].concat(h16(0), h16(0), h16(count), h16(count), h32(cdSize), h32(offset), h16(0)));
        return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
      }
    };
  };

  /* Reads a zip made by this writer (or any zip whose files are stored; deflated ones where the browser has DecompressionStream).
     SK.readZip(blob) -> Promise of { 'name': Uint8Array }. */
  SK.readZip = function (blob) {
    function u16(d, i) { return d[i] | (d[i + 1] << 8); }
    function u32(d, i) { return (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24)) >>> 0; }
    function slice(a, b) { return toBytes(blob.slice(a, b)); }
    var tail = Math.min(blob.size, 66000);
    return slice(blob.size - tail, blob.size).then(function (t) {
      var e = -1, i;
      for (i = t.length - 22; i >= 0; i--) if (t[i] === 0x50 && t[i + 1] === 0x4B && t[i + 2] === 5 && t[i + 3] === 6) { e = i; break; }
      if (e < 0) throw new Error('This is not a take file.');
      var n = u16(t, e + 10), cdSize = u32(t, e + 12), cdOff = u32(t, e + 16);
      return slice(cdOff, cdOff + cdSize).then(function (cd) {
        var entries = [], p = 0, k;
        for (k = 0; k < n; k++) {
          var nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32);
          var nm = ''; for (i = 0; i < nl; i++) nm += String.fromCharCode(cd[p + 46 + i]);
          try { nm = decodeURIComponent(escape(nm)); } catch (x) {}
          entries.push({ name: nm, method: u16(cd, p + 10), csize: u32(cd, p + 20), off: u32(cd, p + 42) });
          p += 46 + nl + xl + cl;
        }
        var out = {};
        return entries.reduce(function (chain, en) {
          return chain.then(function () {
            return slice(en.off, en.off + 30).then(function (lh) {
              var start = en.off + 30 + u16(lh, 26) + u16(lh, 28);
              return slice(start, start + en.csize).then(function (raw) {
                if (en.method === 0) { out[en.name] = raw; return; }
                if (en.method === 8 && window.DecompressionStream) {
                  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (ab) { out[en.name] = new Uint8Array(ab); });
                }
                throw new Error('This take file is compressed in a way this browser cannot open.');
              });
            });
          });
        }, Promise.resolve()).then(function () { return out; });
      });
    });
  };
  /* files: [{name: 'stickers/512/a.png', data: Blob | Uint8Array | string}]. Returns a promise of a Blob. */
  SK.makeZip = function (files) {
    var now = new Date();
    var dtime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var ddate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    return Promise.all(files.map(function (f) {
      if (typeof f.data === 'string') return Promise.resolve(utf8(f.data));
      if (f.data instanceof Uint8Array) return Promise.resolve(f.data);
      return toBytes(f.data);
    })).then(function (bytes) {
      var parts = [], central = [], offset = 0;
      function h16(v) { return [v & 255, (v >> 8) & 255]; }
      function h32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
      files.forEach(function (f, i) {
        var name = utf8(f.name), data = bytes[i], crc = crc32(data);
        var head = new Uint8Array([0x50, 0x4B, 3, 4].concat(h16(20), h16(0x0800), h16(0), h16(dtime), h16(ddate), h32(crc), h32(data.length), h32(data.length), h16(name.length), h16(0)));
        parts.push(head, name, data);
        var cd = new Uint8Array([0x50, 0x4B, 1, 2].concat(h16(20), h16(20), h16(0x0800), h16(0), h16(dtime), h16(ddate), h32(crc), h32(data.length), h32(data.length), h16(name.length), h16(0), h16(0), h16(0), h16(0), h32(0), h32(offset)));
        central.push(cd, name);
        offset += head.length + name.length + data.length;
      });
      var cdSize = 0; central.forEach(function (p) { cdSize += p.length; });
      var end = new Uint8Array([0x50, 0x4B, 5, 6].concat(h16(0), h16(0), h16(files.length), h16(files.length), h32(cdSize), h32(offset), h16(0)));
      return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
    });
  };
})();
