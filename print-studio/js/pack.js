// Writes Bambu Studio friendly 3MF files and zips, with no libraries.
(function (root) {
  'use strict';
  var CRC = new Uint32Array(256).map(function (_, n) { for (var k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  function crc(u) { var c = 0xffffffff; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  async function deflate(u) { return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); }
  async function zip(files) { // [{name, data: string|Uint8Array}]
    var parts = [], dir = [], off = 0, enc = new TextEncoder();
    for (var f of files) {
      var raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data, name = enc.encode(f.name), comp = await deflate(raw), sum = crc(raw);
      var head = function (sig, central) {
        var h = new DataView(new ArrayBuffer(central ? 46 : 30)), p = 0;
        var u16 = function (v) { h.setUint16(p, v, true); p += 2; }, u32 = function (v) { h.setUint32(p, v, true); p += 4; };
        u32(sig); if (central) u16(20); u16(20); u16(0x800); u16(8); u16(0); u16(0x5b9d); u32(sum); u32(comp.length); u32(raw.length); u16(name.length); u16(0);
        if (central) { u16(0); u16(0); u16(0); u32(0); u32(off); }
        return new Uint8Array(h.buffer);
      };
      var local = head(0x04034b50, false);
      dir.push(head(0x02014b50, true), name); parts.push(local, name, comp); off += local.length + name.length + comp.length;
    }
    var dlen = dir.reduce(function (a, b) { return a + b.length; }, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, dlen, true); end.setUint32(16, off, true);
    var all = parts.concat(dir, [new Uint8Array(end.buffer)]), out = new Uint8Array(off + dlen + 22), p = 0;
    all.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  // objects: [{name, x, y, parts:[{name, slot (1-4), mesh}]}]  positions are on a 256 mm bed
  function threeMF(objects) {
    var id = 0, res = [], build = [], cfg = [];
    objects.forEach(function (o) {
      var kids = [];
      o.parts.forEach(function (p) {
        if (!p.mesh.t.length) return;
        var i = ++id, v = p.mesh.v.map(function (q) { return '<vertex x="' + +q[0].toFixed(3) + '" y="' + +q[1].toFixed(3) + '" z="' + +q[2].toFixed(3) + '"/>'; }).join('');
        var t = p.mesh.t.map(function (q) { return '<triangle v1="' + q[0] + '" v2="' + q[1] + '" v3="' + q[2] + '"/>'; }).join('');
        res.push('<object id="' + i + '" type="model"><mesh><vertices>' + v + '</vertices><triangles>' + t + '</triangles></mesh></object>');
        kids.push({ id: i, name: p.name, slot: p.slot });
      });
      var a = ++id;
      res.push('<object id="' + a + '" type="model" name="' + esc(o.name) + '"><components>' + kids.map(function (k) { return '<component objectid="' + k.id + '"/>'; }).join('') + '</components></object>');
      build.push('<item objectid="' + a + '" transform="1 0 0 0 1 0 0 0 1 ' + o.x.toFixed(3) + ' ' + o.y.toFixed(3) + ' 0" printable="1"/>');
      cfg.push('<object id="' + a + '"><metadata key="name" value="' + esc(o.name) + '"/><metadata key="extruder" value="' + kids[0].slot + '"/>' +
        kids.map(function (k) { return '<part id="' + k.id + '" subtype="normal_part"><metadata key="name" value="' + esc(k.name) + '"/><metadata key="extruder" value="' + k.slot + '"/></part>'; }).join('') + '</object>');
    });
    var head = '<?xml version="1.0" encoding="UTF-8"?>\n';
    return zip([
      { name: '[Content_Types].xml', data: head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>' },
      { name: '_rels/.rels', data: head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>' },
      { name: '3D/3dmodel.model', data: head + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">VOICE Print Studio</metadata><resources>' + res.join('') + '</resources><build>' + build.join('') + '</build></model>' },
      { name: 'Metadata/model_settings.config', data: head + '<config>' + cfg.join('') + '</config>' }
    ]);
  }
  var api = { zip: zip, threeMF: threeMF, crc: crc };
  if (typeof module !== 'undefined') module.exports = api; else root.Pack = api;
})(typeof window !== 'undefined' ? window : globalThis);
