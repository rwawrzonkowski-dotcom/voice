/* Node test for js/ep-script.js: parses a script that uses every kind of line, checks the plain-word warnings and the frame counts, bakes it and checks
   the numbers (mouth moves while speaking, blinks happen, enter and exit leave the stage, camera and captions). Run: node photo-mode/tools/test-script.js */
'use strict';
var fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
var FIELDS = ['x', 'z', 'face', 'head', 'look', 'px', 'py', 'lid', 'mouth', 'wa', 'wb', 'hop', 'ph', 'walk', 'lean', 'bend', 'em', 'emt', 'lift', 'spin'];
var win = { DP: { PUPPETS: { dibs: { name: 'Dibs', side: false, wings: 2 }, pigeon: { name: 'Pigeon', side: false, wings: 2 }, wacker: { name: 'Wacker', side: true, wings: 1 } } },
  PP: { FIELDS: FIELDS, EMOTES: ['heart', 'steam', 'laugh', 'question', 'tears'], FPS: 30, sizeFor: function (a) { return a === '16:9' ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 }; },
    unitFor: function (W, H) { return Math.min(W * 0.62, H * 0.5) / 100; },
    fromArray: function (a) { var o = {}; FIELDS.forEach(function (f, i) { o[f] = a[i] || 0; }); return o; } } };
var ctx = vm.createContext({ window: win, Float32Array: Float32Array, Math: Math, Object: Object, console: console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/ep-script.js'), 'utf8'), ctx, { filename: 'ep-script.js' });
var S = win.EP.script, pass = 0;
function ok(c, m) { assert.ok(c, m); pass++; console.log('  ok  ' + m); }
function eq(a, b, m) { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); pass++; console.log('  ok  ' + m); }
var F = {}; FIELDS.forEach(function (f, i) { F[f] = i; });

var SCRIPT = [
  '# a scene with every kind of line',
  'Camera: wide',
  'Dibs enters from left',
  'wacker enters from right',
  '',
  'Dibs: Hello everybody, welcome to the show!',
  'Wacker: Thanks for having me.',
  'Dibs walks to Wacker',
  'Dibs & Wacker: We love Chicago!',
  'Wacker walks to left',
  'Dibs looks at Wacker',
  'Dibs hops',
  'Wacker waves',
  'Dibs turns around',
  'Dibs feels love',
  'Wacker feels mad',
  'Wacker feels laugh',
  'Wacker feels confused',
  'Wacker feels sad',
  'Caption: A good day',
  'Camera: close on Dibs',
  'Hold 2',
  'Caption: off',
  'Wacker walks to center',
  'Dibs exits right',
  'Bob: who am I?',
  'Dibs dances wildly',
  'Hold soon',
  'Dibs feels sleepy',
  'Camera: tiny'
].join('\n');
console.log('parse');
var p = S.parse(SCRIPT);
var types = p.lines.map(function (l) { return l.type; }).join(',');
eq(types, 'camera,enter,enter,say,say,walk,say,walk,look,hop,wave,turn,emote,emote,emote,emote,emote,caption,camera,hold,caption,walk,exit', 'every kind of line is understood, in order');
eq(p.warnings.length, 5, 'five bad lines give warnings');
eq(p.warnings.map(function (w) { return w.line; }).join(','), '26,27,28,29,30', 'warnings carry the right line numbers');
ok(/^Line 26: I do not know "Bob"/.test(p.warnings[0].msg) && /Dibs/.test(p.warnings[0].msg), 'unknown name: "' + p.warnings[0].msg + '"');
ok(/^Line 27: I did not understand/.test(p.warnings[1].msg), 'unknown line: "' + p.warnings[1].msg + '"');
ok(/Hold/.test(p.warnings[2].msg), 'bad hold: "' + p.warnings[2].msg + '"');
ok(/love, mad, laugh, confused, sad/.test(p.warnings[3].msg), 'bad feeling: "' + p.warnings[3].msg + '"');
ok(/wide, medium or close/.test(p.warnings[4].msg), 'bad camera: "' + p.warnings[4].msg + '"');
eq(p.cast.map(function (c) { return c.kind; }).join(','), 'dibs,wacker', 'the cast is whoever the script names');
eq(S.parse('Dibs: hi', ['wacker']).warnings.length, 1, 'a name outside the cast is refused when a cast is given');
eq(S.parse('Pigeon & Dibs hop').lines[0].who.join(), 'pigeon,dibs', '"A & B verb" gives both');

console.log('timing');
function frames(txt, o) { var q = S.parse(txt); return S.bake(q, o).n; }
eq(frames('Hold 2'), Math.ceil(2.6 * 30), 'Hold 2 is 2 s plus the 0.6 s tail (78 frames)');
eq(frames('Dibs: Hi'), Math.ceil((0.8 + 0.2 + 0.6) * 30), 'a one word line lasts the 0.8 s minimum');
var ten = 'one two three four five six seven eight nine ten'.split(' ').join(' ');
eq(frames('Dibs: ' + ten), Math.ceil((10 / 2.6 + 0.2 + 0.6) * 30), 'ten words last 10 / 2.6 s');
eq(frames('Dibs & Wacker: ' + ten), frames('Dibs: ' + ten), '"A & B" speak at the same time');
eq(frames('Dibs: ' + ten, { tail: 0 }) > 0, true, 'tail can be 0');
var v = S.bake(S.parse('Dibs: ' + ten), { voices: { 1: { dur: 5, mouth: new Float32Array(200).fill(0.7) } } });
eq(v.n, Math.ceil((5 + 0.2 + 0.6) * 30), 'a voice clip decides how long the line lasts');
ok(v.slots[0].data[30][F.mouth] > 0.69 && v.slots[0].data[30][F.mouth] < 0.71, 'and the mouth follows the voice values');

console.log('bake');
var b = S.bake(p, { aspect: '9:16' });
ok(b.n > 300 && b.fps === 30, 'bake gives ' + b.n + ' frames (' + b.duration.toFixed(1) + ' s) at 30 fps');
eq(b.slots.length, 2, 'two slots'); eq(b.slots[0].kind, 'dibs', 'first slot is dibs');
var bad = 0; b.slots.forEach(function (s) { eq(s.data.length, b.n, s.kind + ' has a row for every frame'); s.data.forEach(function (r) { if (r.length !== 20 || r.some(function (x) { return !isFinite(x); })) bad++; }); });
eq(bad, 0, 'every row has 20 finite numbers (PP.FIELDS)');
var D = b.slots[0], Wk = b.slots[1];
ok(D.vis[0] === 0 && Math.abs(D.data[0][F.x]) > 2, 'Dibs starts off stage (x = ' + D.data[0][F.x] + ', not visible)');
ok(Wk.vis[0] === 0 && Wk.data[0][F.x] > 2, 'Wacker starts off stage on the right');
ok(D.vis[b.n - 1] === 0 && D.data[b.n - 1][F.x] > 2, 'Dibs has left the stage at the end');
/* find the first speech line and look at the mouth */
var sp = b.speech[0]; eq(sp.kind, 'dibs', 'first spoken line is Dibs'); eq(sp.line, 6, 'speech knows its line number');
var a0 = Math.round(sp.start * 30), a1 = Math.round(sp.end * 30), mx = 0, nz = 0, f;
for (f = a0; f < a1; f++) { mx = Math.max(mx, D.data[f][F.mouth]); if (D.data[f][F.mouth] > 0.2) nz++; }
ok(mx > 0.5 && nz > (a1 - a0) * 0.3, 'the mouth opens while Dibs speaks (max ' + mx.toFixed(2) + ', open in ' + nz + ' of ' + (a1 - a0) + ' frames)');
var closedAfter = 0; for (f = a1 + 1; f < a1 + 5; f++) closedAfter += D.data[f][F.mouth]; eq(closedAfter, 0, 'and closes after the line');
var walking = 0, maxX = -9, minX = 9; D.data.forEach(function (r, i) { if (D.vis[i]) { if (r[F.walk] > 0.5) walking++; } });
ok(walking > 30, 'there are walking frames (' + walking + ')');
var lids = 0; D.data.forEach(function (r) { if (r[F.lid] > 0.5) lids++; });
ok(lids > 3, 'Dibs blinks by itself (' + lids + ' frames with the eyes mostly shut)');
var emotes = {}; Wk.data.forEach(function (r) { if (r[F.em]) emotes[r[F.em]] = 1; });
eq(Object.keys(emotes).sort().join(), '2,3,4,5', 'Wacker shows mad, laugh, confused and sad');
var hop = 0; D.data.forEach(function (r) { if (r[F.hop] >= 0) hop++; }); ok(hop >= 20 && hop <= 25, 'a hop lasts 0.75 s (' + hop + ' frames)');
var wave = 0; Wk.data.forEach(function (r) { if (r[F.wa] > 60) wave++; }); ok(wave > 20, 'Wacker (one wing) waves with wa (' + wave + ' frames)');
var spin = 0; D.data.forEach(function (r) { if (r[F.spin] > 0) spin++; }); ok(spin > 10, 'Dibs turns around (spin on ' + spin + ' frames)');
/* idle: nobody is frozen */
var heads = {}; D.data.slice(100, 160).forEach(function (r) { heads[r[F.head]] = 1; }); ok(Object.keys(heads).length > 5, 'a standing puppet still sways a little');
/* camera and captions */
ok(b.camera[0].framing === 'wide' && b.camera[b.n - 1].framing === 'close' && b.camera[b.n - 1].target === 'dibs', 'camera goes from wide to close on dibs');
eq(b.captions.length, 1, 'one caption'); eq(b.captions[0].text, 'A good day', 'caption text'); ok(b.captions[0].end - b.captions[0].start >= 1.99, 'caption lasts through the hold');
/* frameOf and takeOf */
var fo = S.frameOf(b, 0); eq(fo.slots.length, 0, 'frameOf leaves out puppets that are off stage');
var mid = S.frameOf(b, Math.round(sp.start * 30)); eq(mid.slots.length, 2, 'both on stage while Dibs speaks'); ok(typeof mid.slots[0].ps.x === 'number', 'ps is a PP state object');
var late = S.frameOf(b, b.n - 1); eq(late.slots[0].kind, 'wacker', 'the camera target is first (here only Wacker is left)');
var take = S.takeOf(b, { set: 'x' }); ok(take.n === b.n && take.slots[0].data.length === b.n && take.set === 'x' && take.voice === null, 'takeOf gives a PP take shape');
/* 16:9 puts the off stage spot nearer */
var b2 = S.bake(S.parse('Dibs enters from left\nHold 1'), { aspect: '16:9' }), b3 = S.bake(S.parse('Dibs enters from left\nHold 1'), { aspect: '9:16' });
ok(Math.abs(b2.slots[0].data[0][F.x]) < Math.abs(b3.slots[0].data[0][F.x]), 'off stage depends on the shape of the video (' + b2.slots[0].data[0][F.x] + ' vs ' + b3.slots[0].data[0][F.x] + ')');
/* long script */
var long = []; for (var i = 0; i < 300; i++) long.push('Dibs: This is sentence number ' + i + ' in a long episode of talking.'); 
var bl = S.bake(S.parse(long.join('\n')), {}); ok(bl.duration > 600, 'a 300 line script bakes to ' + (bl.duration / 60).toFixed(1) + ' minutes');

console.log('mouthFromVoice');
var sr = 44100, data = new Float32Array(sr * 2), k; for (k = sr * 0.5; k < sr * 1.0; k++) data[k] = 0.4 * Math.sin(k * 0.05) * (1 + Math.sin(k * 0.0008));
for (k = 0; k < data.length; k++) data[k] += (Math.random() - 0.5) * 0.002;
var mv = S.mouthFromVoice({ sampleRate: sr, data: data }, 60);
eq(mv.length, 60, 'one value per frame'); ok(mv[22] > 0.5, 'loud part opens the mouth (' + mv[22].toFixed(2) + ')'); ok(mv[5] < 0.05 && mv[50] < 0.05, 'quiet parts stay closed');
ok(S.mouthFromVoice({ sampleRate: sr, data: new Float32Array(sr) }, 10).every(function (x) { return x === 0; }), 'silence stays closed');
console.log('\nScript tests passed: ' + pass + ' checks');
