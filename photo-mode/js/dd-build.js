/* DIBS Daily Dance: the words, the choreography and the timeline. Pure functions: nothing is drawn, stored or fetched here.
   The dance is 32 beats: 0 to 8 the intro (steps, then the word's move at beat 4), 8 to 24 eight steps of 2 beats, 24 to 32 the finale.
   DD.compose(word, seed, sig) picks the eight steps and DD.events(slots, sig) turns them into move events for PP.dance.
   Needs pp-dance.js (DN.MOVES). Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var DD = window.DD = {}, DN = window.PP.dance;
  DD.BEATS = 32;
  DD.STEPS = 8;
  DD.SIG_SLOTS = [3, 7];       // steps 4 and 8 are the word's move
  DD.MAX_WORD = 24;

  /* the board words, clear action words first */
  DD.WORDS = ['stop', 'go', 'more', 'eat', 'up', 'want', 'open', 'drink', 'help', 'look', 'yes', 'no', 'turn', 'like', 'finished', 'in', 'on', 'get', 'put', 'make', 'good', 'same', 'different', 'all', 'some', 'not',
    'you', 'I', 'what', 'where', 'who', 'when', 'why', 'that', 'it', 'do', 'can', 'bathroom'];

  /* the move that goes with each word */
  DD.SIG = {
    stop: 'freeze', go: 'slide', more: 'clap', eat: 'munch', up: 'arms', want: 'reach', open: 'open', drink: 'sip', help: 'wave', look: 'lookmove', yes: 'nod', no: 'shake', turn: 'spin', like: 'wiggle', finished: 'freeze',
    'in': 'crouch', on: 'crouch', get: 'reach', put: 'crouch', make: 'clap', good: 'arms', same: 'together', different: 'spin', all: 'open', some: 'wiggle', not: 'shake',
    you: 'point', I: 'nod', what: 'shrug', where: 'shrug', who: 'shrug', when: 'shrug', why: 'shrug', that: 'point', it: 'point', 'do': 'step', can: 'hop', bathroom: 'wiggle'
  };
  var LIVELY = ['step', 'spin', 'arms', 'hop', 'wiggle', 'point', 'clap', 'slide', 'wave', 'together', 'open'];

  /* the short instruction under the caption */
  DD.HOW = {
    step: 'Step side to side', spin: 'Turn all the way around', arms: 'Reach your arms up high', hop: 'Hop on the beat', wiggle: 'Wiggle your whole body', point: 'Point to one side, then the other', clap: 'Clap on the beat', slide: 'Slide to the side',
    freeze: 'Freeze and hold still', nod: 'Nod your head yes', shake: 'Shake your head no', lookmove: 'Look one way, then the other', wave: 'Wave your hand up high', shrug: 'Shrug your shoulders', reach: 'Reach out, then pull it in',
    munch: 'Take big pretend bites', sip: 'Take a pretend sip, then say ahh', crouch: 'Crouch down low, then pop up', open: 'Open your arms wide', together: 'Lean side to side together'
  };

  function hash(s) {
    var h = 2166136261, i;
    s = String(s);
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  DD.hash = hash;
  function random(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  DD.key = function (word) { return String(word == null ? '' : word).trim().toLowerCase(); };
  /* the board spelling of a typed word, or the word as typed */
  DD.spelling = function (word) {
    var k = DD.key(word), i;
    for (i = 0; i < DD.WORDS.length; i++) if (DD.WORDS[i].toLowerCase() === k) return DD.WORDS[i];
    return String(word == null ? '' : word).trim().slice(0, DD.MAX_WORD);
  };
  DD.sigFor = function (word) {
    var w = DD.spelling(word);
    return Object.prototype.hasOwnProperty.call(DD.SIG, w) ? DD.SIG[w] : LIVELY[hash(DD.key(word)) % LIVELY.length];
  };
  DD.isMove = function (id) { return DN.MOVES.concat(DN.WORD_MOVES).some(function (m) { return m.id === id; }); };

  /* eight move ids. Steps 4 and 8 are the word's move; the other six are a seeded pick over DN.MOVES. */
  DD.compose = function (word, seed, sig) {
    sig = sig || DD.sigFor(word);
    var rnd = random(hash(DD.key(word) + '|' + (seed || 0))), ids = DN.MOVES.map(function (m) { return m.id; }), out = [], count = {}, i, pool, pick;
    function allowed(id) {
      return id !== sig && id !== out[i - 1] && (count[id] || 0) < (id === 'spin' ? 1 : 2);
    }
    for (i = 0; i < DD.STEPS; i++) {
      if (DD.SIG_SLOTS.indexOf(i) >= 0) { out.push(sig); continue; }
      pool = ids.filter(allowed);
      pick = pool[Math.floor(rnd() * pool.length)];
      count[pick] = (count[pick] || 0) + 1;
      out.push(pick);
    }
    return out;
  };

  /* the move events of the whole 32 beats: { b: beat, m: move, n: beats, dir }. The last one holds its pose. */
  DD.events = function (slots, sig) {
    var ev = [], dir = 1, i;
    function add(b, m, n, hold) { var e = { b: b, m: m, n: n, dir: dir }; if (hold) e.hold = true; ev.push(e); dir = -dir; }
    add(0, sig === 'step' ? 'wiggle' : 'step', 4);      // moving from the first frame
    add(4, sig, 4);
    for (i = 0; i < DD.STEPS; i++) add(8 + i * 2, slots[i], 2);
    if (sig === 'freeze') { add(24, 'clap', 2); add(26, 'clap', 2); add(28, 'freeze', 4, true); }
    else { add(24, sig, 4); add(28, sig, 2); add(30, 'arms', 2, true); }
    return ev;
  };
  DD.frames = function (bpm) { return Math.round(DD.BEATS * 60 / bpm * 30); };

  /* used = [{ w, d: 'yyyy-mm-dd' }], oldest first. The first word not used yet; when all are used, the one used longest ago. */
  DD.next = function (used) {
    var last = {}, i, u, best = null, bestAt = '', bestI = 0, k, v;
    used = used || [];
    for (i = 0; i < used.length; i++) { u = used[i]; if (u && u.w) last[DD.key(u.w)] = { d: String(u.d || ''), i: i }; }
    for (i = 0; i < DD.WORDS.length; i++) if (!last[DD.key(DD.WORDS[i])]) return DD.WORDS[i];
    for (i = 0; i < DD.WORDS.length; i++) {
      k = DD.WORDS[i]; v = last[DD.key(k)];
      if (best === null || v.d < bestAt || (v.d === bestAt && v.i < bestI)) { best = k; bestAt = v.d; bestI = v.i; }
    }
    return best;
  };

  DD.caption = function (word, sig, who) {
    return 'Word of the day: ' + String(word).toUpperCase() + '\n' + (who || 'Dibs') + '\u2019s move: ' + (DD.HOW[sig] || DD.HOW.step) + '. Try it with us.\n\n#wordoftheday #AAC #speechtherapy #dibs';
  };
})();
