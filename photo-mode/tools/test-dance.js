/* Tests for js/dd-build.js and the word moves in js/pp-dance.js. Run: node photo-mode/tools/test-dance.js */
var path = require('path'), assert = require('assert');
global.window = {};
require(path.join(__dirname, '..', '..', 'js', 'board-data.js'));
require(path.join(__dirname, '..', 'js', 'pp-dance.js'));
require(path.join(__dirname, '..', 'js', 'dd-build.js'));
var DD = window.DD, DN = window.PP.dance, n = 0;
function test(name, fn) { fn(); n++; console.log('ok  ' + name); }
var board = window.VOICE_BOARD.filter(function (r) { return r[2] !== 'category'; }).map(function (r) { return r[0]; });
var ALL = DN.MOVES.concat(DN.WORD_MOVES).map(function (m) { return m.id; });

test('the word list is the board words that are not categories', function () {
  DD.WORDS.forEach(function (w) { assert(board.indexOf(w) >= 0, w + ' is not on the board'); });
  board.forEach(function (w) { assert(DD.WORDS.indexOf(w) >= 0, w + ' is missing'); });
  assert.strictEqual(new Set(DD.WORDS).size, DD.WORDS.length);
});
test('the controller moves are unchanged and the word moves are separate', function () {
  assert.deepStrictEqual(DN.MOVES.map(function (m) { return m.id; }), ['step', 'spin', 'arms', 'hop', 'wiggle', 'point', 'clap', 'slide']);
  assert.strictEqual(new Set(ALL).size, ALL.length);
  assert.strictEqual(DN.moveName('lookmove'), 'Look');
  assert.strictEqual(DN.moveName('clap'), 'Clap');
});
test('every word has a move and every move has an instruction', function () {
  DD.WORDS.forEach(function (w) { assert(DD.SIG[w], w); assert(ALL.indexOf(DD.sigFor(w)) >= 0, w); });
  ALL.forEach(function (id) { assert(DD.HOW[id], id); });
  assert.strictEqual(DD.sigFor('STOP'), 'freeze');
  assert.strictEqual(DD.sigFor('i'), 'nod');
  assert.strictEqual(DD.sigFor('Juice'), DD.sigFor('juice'));
  assert(ALL.indexOf(DD.sigFor('constructor')) >= 0);
});
test('compose: deterministic, the word move on steps 4 and 8, and the rules for the others', function () {
  DD.WORDS.concat(['juice', 'a much longer typed word']).forEach(function (w) {
    ALL.forEach(function (sig) {
      for (var seed = 0; seed < 12; seed++) {
        var s = DD.compose(w, seed, sig);
        assert.deepStrictEqual(s, DD.compose(w, seed, sig));
        assert.strictEqual(s.length, 8);
        assert.strictEqual(s[3], sig); assert.strictEqual(s[7], sig);
        var count = {};
        s.forEach(function (m, i) {
          if (i) assert.notStrictEqual(m, s[i - 1], s.join());
          if (i !== 3 && i !== 7) { assert.notStrictEqual(m, sig); assert(DN.MOVES.some(function (x) { return x.id === m; })); count[m] = (count[m] || 0) + 1; }
        });
        Object.keys(count).forEach(function (m) { assert(count[m] <= (m === 'spin' ? 1 : 2), s.join()); });
      }
    });
  });
  assert.notDeepStrictEqual(DD.compose('go', 1), DD.compose('go', 2));
});
test('events cover the timeline without overlap and alternate direction', function () {
  ALL.forEach(function (sig) {
    var ev = DD.events(DD.compose('go', 3, sig), sig), end = 0;
    ev.forEach(function (e, i) { assert.strictEqual(e.b, end, sig); end = e.b + e.n; assert.strictEqual(e.dir, i % 2 ? -1 : 1); });
    assert.strictEqual(end, DD.BEATS);
    assert(ev[ev.length - 1].hold);
    var tail = ev.filter(function (e) { return e.b >= 24; }).map(function (e) { return e.m + e.n; });
    assert.deepStrictEqual(tail, sig === 'freeze' ? ['clap2', 'clap2', 'freeze4'] : [sig + '4', sig + '2', 'arms2']);
  });
});
test('frames', function () { assert.strictEqual(DD.frames(120), 480); assert.strictEqual(DD.frames(96), 600); assert.strictEqual(DD.frames(100), 576); });
test('next word', function () {
  assert.strictEqual(DD.next([]), 'stop');
  assert.strictEqual(DD.next([{ w: 'stop', d: '2027-01-01' }, { w: 'Go', d: '2027-01-02' }]), 'more');
  var used = DD.WORDS.map(function (w, i) { return { w: w, d: new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10) }; });
  assert.strictEqual(DD.next(used), 'stop');
  used[0] = { w: 'stop', d: '2027-09-09' };
  assert.strictEqual(DD.next(used), 'go');
});
test('caption', function () {
  assert.strictEqual(DD.caption('stop', 'freeze'), 'Word of the day: STOP\nDibs\u2019s move: Freeze and hold still. Try it with us.\n\n#wordoftheday #AAC #speechtherapy #dibs');
});

function state() { return { x: 0, z: 0.92, face: -1, head: 0, look: 0, px: 0, py: 0, lid: 0, mouth: 0, wa: 0, wb: 0, hop: -1, ph: 0, walk: 0, lean: 0, bend: 0, em: 0, emt: 0, lift: 0, spin: 0 }; }
function near(a, b, msg) { ['x', 'head', 'look', 'px', 'py', 'lid', 'mouth', 'wa', 'wb', 'lean', 'bend', 'lift'].forEach(function (k) { assert(Math.abs(a[k] - b[k]) < 1.5, msg + ' ' + k + ' ' + a[k] + ' ' + b[k]); }); }
test('word moves: pure, back to the base pose at both ends, something on every beat', function () {
  DN.WORD_MOVES.forEach(function (m) {
    [1, 2, 4].forEach(function (len) {
      [1, -1].forEach(function (dir) {
        var D = { bpm: 60, events: [{ b: 2, m: m.id, n: len, dir: dir }] }, base = { bpm: 60, events: [] }, ps = state(), before = JSON.stringify(ps), b, k;
        near(DN.overlay(ps, 2.0001, D), DN.overlay(ps, 2.0001, base), m.id + ' start');
        near(DN.overlay(ps, 2 + len - 0.0001, D), DN.overlay(ps, 2 + len - 0.0001, base), m.id + ' end');
        for (b = 0; b < len; b++) {
          var most = 0;
          for (k = 1; k < 20; k++) {
            var t = 2 + b + k / 20, a = DN.overlay(ps, t, D), c = DN.overlay(ps, t, base);
            assert.deepStrictEqual(a, DN.overlay(ps, t, D));
            ['head', 'wa', 'wb', 'lean', 'bend'].forEach(function (f) { most = Math.max(most, Math.abs(a[f] - c[f])); assert(isFinite(a[f])); });
          }
          assert(most > 8, m.id + ' shows nothing on beat ' + b + ' of ' + len);
        }
        assert.strictEqual(JSON.stringify(ps), before);
      });
    });
  });
});
test('freeze is dead still, and a held ending does not move', function () {
  var D = { bpm: 120, events: [{ b: 4, m: 'freeze', n: 4, dir: 1 }] };
  assert.deepStrictEqual(DN.overlay(state(), 2.3, D), DN.overlay(state(), 3.7, D));
  var H = { bpm: 120, events: [{ b: 30, m: 'arms', n: 2, dir: 1, hold: true }] };
  near(DN.overlay(state(), 15.9, H), DN.overlay(state(), 15.999, H), 'held arms');
  assert(DN.overlay(state(), 15.999, H).wa > 100);
});
console.log(n + ' tests passed.');
