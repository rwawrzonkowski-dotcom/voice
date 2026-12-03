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
