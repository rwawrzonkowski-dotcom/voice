/* Node test for js/ep-psd.js: writes a PSD with three layers and a group, checks the file structure byte by byte, reads it back and compares names, groups,
   offsets and pixels. Also reads a hand-made zip compressed file (zip with and without prediction) and checks classify().
   Run: node photo-mode/tools/test-psd.js */
'use strict';
var fs = require('fs'), vm = require('vm'), path = require('path'), zlib = require('zlib'), assert = require('assert');
var win = {};
var ctx = vm.createContext({ window: win, Blob: Blob, Uint8Array: Uint8Array, DecompressionStream: DecompressionStream, Promise: Promise, Uint8ClampedArray: Uint8ClampedArray, console: console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/ep-psd.js'), 'utf8'), ctx, { filename: 'ep-psd.js' });
var P = win.EP.psd, pass = 0;
function ok(c, m) { assert.ok(c, m); pass++; console.log('  ok  ' + m); }
function eq(a, b, m) { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); pass++; console.log('  ok  ' + m); }

function img(w, h, fn) { var d = new Uint8ClampedArray(w * h * 4), x, y, p; for (y = 0; y < h; y++) for (x = 0; x < w; x++) { p = fn(x, y); d.set(p, (y * w + x) * 4); } return { width: w, height: h, data: d }; }
var W = 40, H = 30;
var wall = img(W, H, function (x, y) { return [200, 180 + (x % 7), 90, 255]; });                              // a full opaque wall with a little noise
var prop = img(12, 10, function (x, y) { return (x > 1 && x < 10 && y > 0 && y < 9) ? [10, 20 + x, 30 + y, x === 5 ? 128 : 255] : [0, 0, 0, 0]; });   // see-through border, a half see-through column
var puppet = img(8, 8, function (x, y) { return x < 4 ? [255, 0, 0, 255] : [0, 0, 255, 255]; });             // long runs and changes, for the RLE
var doc = { width: W, height: H, layers: [
  { name: 'BG', group: true, children: [{ name: 'BG wall', image: wall, left: 0, top: 0, opacity: 255, visible: true, blend: 'norm' }], opacity: 255, visible: true, blend: 'pass' },
  { name: 'PROP Desk @back', image: prop, left: 20, top: 11, opacity: 200, visible: true, blend: 'mul ' },
  { name: 'Wacker é☺', image: puppet, left: 5, top: 6, opacity: 255, visible: false, blend: 'norm' },
  { name: 'sketch', image: img(W, H, function () { return [0, 0, 0, 0]; }), left: 0, top: 0 }
] };

console.log('write');
var bytes = P.writeBytes(doc);
var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
function s4(p) { return String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]); }
eq(s4(0), '8BPS', 'signature'); eq(dv.getUint16(4), 1, 'version 1'); eq(dv.getUint16(12), 4, 'four channels'); eq(dv.getUint32(14), H, 'height'); eq(dv.getUint32(18), W, 'width');
eq(dv.getUint16(22), 8, '8 bit'); eq(dv.getUint16(24), 3, 'RGB mode');
var p = 26; eq(dv.getUint32(p), 0, 'no colour mode data'); p += 4; eq(dv.getUint32(p), 0, 'no image resources'); p += 4;
var secLen = dv.getUint32(p); p += 4; var secEnd = p + secLen;
var infoLen = dv.getUint32(p); p += 4; var infoEnd = p + infoLen;
ok(infoLen % 2 === 0, 'layer info length is even');
ok(infoEnd + 4 === secEnd, 'layer and mask section = layer info + global mask length (' + secLen + ')');
eq(dv.getUint32(infoEnd), 0, 'global layer mask info is empty');
var count = dv.getInt16(p); p += 2;
eq(count, -6, 'layer count: 4 layers + group folder + divider, negative for transparency');
/* walk the records, check every length, collect channel sizes */
var recs = [], i, j;
for (i = 0; i < 6; i++) {
  var top = dv.getInt32(p), left = dv.getInt32(p + 4), bot = dv.getInt32(p + 8), right = dv.getInt32(p + 12), nc = dv.getUint16(p + 16); p += 18;
  var ch = []; for (j = 0; j < nc; j++) { ch.push({ id: dv.getInt16(p), len: dv.getUint32(p + 2) }); p += 6; }
  eq(s4(p), '8BIM', 'record ' + i + ' blend signature'); var blend = s4(p + 4), opacity = bytes[p + 8], flags = bytes[p + 10]; p += 12;
  var extra = dv.getUint32(p); p += 4; var ee = p + extra;
  eq(dv.getUint32(p), 0, 'record ' + i + ' no layer mask'); eq(dv.getUint32(p + 4), 0, 'record ' + i + ' no blending ranges'); p += 8;
  var nl = bytes[p]; var pname = String.fromCharCode.apply(null, bytes.subarray(p + 1, p + 1 + nl)); p += ((1 + nl + 3) & ~3);
  var blocks = {}; while (p < ee) { var key = s4(p + 4), bl = dv.getUint32(p + 8); eq(s4(p), '8BIM', 'record ' + i + ' block ' + key + ' signature'); blocks[key] = p + 12; ok(bl % 4 === 0, 'block ' + key + ' length is a multiple of 4'); p += 12 + bl; }
  eq(p, ee, 'record ' + i + ' extra data length matches its blocks');
  recs.push({ top: top, left: left, bottom: bot, right: right, ch: ch, blend: blend, opacity: opacity, flags: flags, pname: pname, blocks: blocks });
}
var order = recs.map(function (r) { return r.blocks.lsct ? dv.getUint32(r.blocks.lsct) : '-'; }).join(',');
eq(order, '3,-,1,-,-,-', 'file order is bottom first: divider, BG wall, open folder BG, desk, puppet, sketch');
eq(recs[0].pname, '</Layer group>', 'divider name');
eq(recs[2].pname, 'BG', 'folder name (pascal)');
eq(recs[3].blend, 'mul ', 'blend key kept'); eq(recs[3].opacity, 200, 'opacity kept');
eq(recs[4].flags & 2, 2, 'hidden flag set on the hidden layer'); eq(recs[3].flags & 2, 0, 'visible layer has no hidden flag');
eq(recs[4].pname, 'Wacker ??', 'pascal name is plain ASCII where it must be');
ok(!!recs[4].blocks.luni && dv.getUint32(recs[4].blocks.luni) === 9, 'luni block holds the 9 character name');
/* trimmed to the part that is not see-through: the prop has a 1 or 2 px empty border */
eq(recs[3].left, 22, 'prop trimmed on the left (20 + 2)'); eq(recs[3].top, 12, 'prop trimmed on top (11 + 1)'); eq(recs[3].right - recs[3].left, 8, 'prop width 8'); eq(recs[3].bottom - recs[3].top, 8, 'prop height 8');
eq(recs[5].right - recs[5].left, W, 'an empty layer is written as a blank full layer');
/* channel data */
var sum = 0; recs.forEach(function (r) { r.ch.forEach(function (c) { sum += c.len; }); });
ok(p + sum === infoEnd || p + sum + 1 === infoEnd, 'channel data sizes add up to the layer info length');
var q = p; recs.forEach(function (r, k) { r.ch.forEach(function (c) { var comp = dv.getUint16(q); if (r.right > r.left) eq(comp, 1, 'rec ' + k + ' channel ' + c.id + ' is RLE'); q += c.len; }); });
/* the merged picture */
var m = secEnd; eq(dv.getUint16(m), 1, 'merged picture is RLE');
var rows = 0, tot = 0; for (i = 0; i < 4 * H; i++) tot += dv.getUint16(m + 2 + i * 2);
eq(m + 2 + 4 * H * 2 + tot, bytes.length, 'merged picture row sizes add up to the end of the file');

console.log('read back');
var done = false;
P.read(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)).then(function (back) {
  eq(back.width, W, 'width'); eq(back.height, H, 'height');
  eq(back.layers.length, 4, 'four top level layers'); eq(back.warnings.length, 0, 'no warnings');
  var g = back.layers[0];
  ok(g.group && g.name === 'BG' && g.children.length === 1, 'group BG with one child'); eq(g.children[0].name, 'BG wall', 'child name');
  eq(back.layers[1].name, 'PROP Desk @back', 'prop name'); eq(back.layers[1].blend, 'mul ', 'blend'); eq(back.layers[1].opacity, 200, 'opacity');
  eq(back.layers[1].left, 22, 'left offset'); eq(back.layers[1].top, 12, 'top offset'); eq(back.layers[1].image.width, 8, 'trimmed width');
  eq(back.layers[2].name, 'Wacker é☺', 'unicode name from luni'); eq(back.layers[2].visible, false, 'hidden stays hidden');
  eq(back.layers[3].name, 'sketch', 'sketch layer'); eq(back.layers[3].image.width, W, 'blank layer is canvas size');
  /* every pixel of every layer */
  function same(layer, src, ox, oy, name) {
    var bad = 0, x, y; for (y = 0; y < layer.image.height; y++) for (x = 0; x < layer.image.width; x++) {
      var a = (y * layer.image.width + x) * 4, b = ((y + oy - (layer.top - 0)) * 0 + 0);
      var sx = x + layer.left - ox, sy = y + layer.top - oy, sb = (sy * src.width + sx) * 4;
      for (var c = 0; c < 4; c++) if (layer.image.data[a + c] !== src.data[sb + c]) bad++;
    }
    eq(bad, 0, name + ': pixels identical');
  }
  same(g.children[0], wall, 0, 0, 'wall'); same(back.layers[1], prop, 20, 11, 'prop'); same(back.layers[2], puppet, 5, 6, 'puppet');
  /* the merged picture really is the drawn layers: the wall shows, the hidden puppet does not, the prop blends in */
  var comp = back.composite; ok(!!comp && comp.width === W, 'composite read');
  var px = function (x, y) { var i4 = (y * W + x) * 4; return [comp.data[i4], comp.data[i4 + 1], comp.data[i4 + 2], comp.data[i4 + 3]]; };
  assert.deepStrictEqual(px(0, 0), [200, 180, 90, 255]); pass++; console.log('  ok  composite pixel from the wall');
  assert.deepStrictEqual(px(6, 7), [200, 180 + (6 % 7), 90, 255]); pass++; console.log('  ok  hidden puppet is not in the composite');
  var mp = px(25, 14); ok(mp[0] < 200 && mp[3] === 255, 'multiply prop darkens the wall in the composite (' + mp.join(',') + ')');

  /* zip compressed layers (compression 2 and 3) built by hand */
  console.log('zip');
  function build(comp) {
    var w = 6, h = 4, raw = new Uint8Array(w * h), k; for (k = 0; k < raw.length; k++) raw[k] = (k * 37) & 255;
    function chan(plane) {
      var src = plane;
      if (comp === 3) { src = new Uint8Array(plane); for (var y = 0; y < h; y++) for (var x = w - 1; x > 0; x--) src[y * w + x] = (plane[y * w + x] - plane[y * w + x - 1]) & 255; }
      var z = zlib.deflateSync(Buffer.from(src)); var o = Buffer.alloc(2 + z.length); o.writeUInt16BE(comp, 0); z.copy(o, 2); return o;
    }
    var planes = [raw, raw.map(function (v) { return 255 - v; }), raw.map(function () { return 7; }), raw.map(function () { return 255; })];
    var chans = [chan(planes[3]), chan(planes[0]), chan(planes[1]), chan(planes[2])], ids = [-1, 0, 1, 2];
    var rec = []; function w32(v) { var b = Buffer.alloc(4); b.writeInt32BE(v); rec.push(b); } function w16(v) { var b = Buffer.alloc(2); b.writeUInt16BE(v & 0xffff); rec.push(b); }
    w32(2); w32(3); w32(2 + h); w32(3 + w); w16(4); chans.forEach(function (c, n) { w16(ids[n]); w32(c.length); });
    rec.push(Buffer.from('8BIMnorm')); rec.push(Buffer.from([255, 0, 8, 0]));
    var nm = Buffer.from([3, 122, 105, 112, 0, 0, 0, 0].slice(0, 4)); var extra = Buffer.concat([Buffer.alloc(8), nm]); w32(extra.length); rec.push(extra);
    var body = Buffer.concat([Buffer.alloc(2)].concat(rec).concat(chans)); body.writeInt16BE(1, 0);
    if (body.length % 2) body = Buffer.concat([body, Buffer.alloc(1)]);
    var sect = Buffer.alloc(4 + body.length + 4); sect.writeUInt32BE(body.length, 0); body.copy(sect, 4);
    var head = Buffer.alloc(26); head.write('8BPS', 0); head.writeUInt16BE(1, 4); head.writeUInt16BE(3, 12); head.writeUInt32BE(10, 14); head.writeUInt32BE(10, 18); head.writeUInt16BE(8, 22); head.writeUInt16BE(3, 24);
    var lenb = Buffer.alloc(4); lenb.writeUInt32BE(sect.length);
    var all = Buffer.concat([head, Buffer.alloc(8), lenb, sect, Buffer.alloc(2 + 300)]);
    return { buf: all, planes: planes };
  }
  return [2, 3].reduce(function (chain, comp) {
    return chain.then(function () {
      var b = build(comp);
      return P.read(b.buf.buffer.slice(b.buf.byteOffset, b.buf.byteOffset + b.buf.byteLength)).then(function (d) {
        eq(d.layers.length, 1, 'zip ' + comp + ': one layer'); var L = d.layers[0];
        eq(L.name, 'zip', 'zip ' + comp + ': name'); eq(L.left, 3, 'zip ' + comp + ': left'); eq(L.top, 2, 'zip ' + comp + ': top');
        var bad = 0, k; for (k = 0; k < 24; k++) { if (L.image.data[k * 4] !== b.planes[0][k] || L.image.data[k * 4 + 1] !== b.planes[1][k] || L.image.data[k * 4 + 2] !== 7 || L.image.data[k * 4 + 3] !== 255) bad++; }
        eq(bad, 0, 'zip ' + comp + ': pixels identical');
      });
    });
  }, Promise.resolve());
}).then(function () {
  console.log('classify');
  var C = P.classify;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(C('bg'))), { use: 'backdrop', name: 'wall', layer: 'middle' }); pass++;
  eq(C('BG wall').use, 'backdrop', 'BG wall'); eq(C('Floor').use, 'floor', 'Floor');
  var pr = C('PROP Hot dog stand @FRONT'); eq(pr.use + '|' + pr.name + '|' + pr.layer, 'prop|Hot dog stand|front', 'PROP @front');
  pr = C('prop lamp @back'); eq(pr.use + '|' + pr.name + '|' + pr.layer, 'prop|lamp|back', 'prop @back');
  pr = C('Prop tree'); eq(pr.layer, 'middle', 'prop default middle');
  eq(C('fx sparkle').use + C('FX sparkle').name, 'fxsparkle', 'FX'); eq(C('BOARD').use, 'board', 'BOARD');
  eq(C('Layer 4').use, null, 'unknown name gives null'); eq(C('background').use, null, '"background" is not BG'); eq(C('PROPELLER').use, null, 'PROPELLER is not a prop');
  /* garbage in */
  return P.read(new Uint8Array([1, 2, 3]).buffer).then(function () { assert.fail('should reject'); }, function (e) { ok(/not a PSD/.test(e.message), 'garbage is refused in plain words: ' + e.message); });
}).then(function () {
  /* a file cut short must settle (reject or give what it can) and never hang or throw outside the promise */
  var cut = bytes.slice(0, 1500);
  return P.read(cut.buffer).then(function (d) { ok(true, 'a truncated file settled with ' + d.layers.length + ' layers'); }, function (e) { ok(true, 'a truncated file is refused: ' + e.message); });
}).then(function () { console.log('\nPSD tests passed: ' + pass + ' checks'); }, function (e) { console.error('FAILED', e && e.stack || e); process.exit(1); });
