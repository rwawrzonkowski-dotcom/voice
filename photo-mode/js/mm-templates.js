/* DIBS Memes: the 26 meme templates as data, and the renderer that draws one.
   A template is { id, title, name (the meme it nods to), bg (page color or null), panels: [ panel ], blanks: [ [x, y, w, h] ] } on a 1080 x 1080 canvas.
   A panel is { r: [x, y, w, h], wall, floor, floorY, props: [ prop ], cast: [ puppet ], border: false for a picture that fills the canvas, band: [from, color] }.
   Nothing in a picture has words: the blanks are paper left empty for the caption.
   A puppet is { k: kind, c: color, x, z, face, head, look, px, py, lid, mouth, wa, wb, lean, bend, walk, ph, eyes: an eye preset, emote: an emote id, hat, neck, hold, aim }.
   Each panel is drawn by PP.drawFrame (the Puppet Studio renderer) into its own canvas and pasted with a thin ink border and a hard paper shadow.
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var SK = window.SK, DP = window.DP, PP = window.PP, MM = window.MM = window.MM || {};
  var INK = '#3d3a4f', PAPER = '#fffdf8', CREAM = '#fbf6ea', SHADOW = 'rgba(42,35,80,0.30)';

  /* ---------- shorthand for the data ---------- */
  function P(kind, x, y, s, layer, flip) { return { kind: kind, x: x, y: y, scale: s === undefined ? 1 : s, layer: layer || null, flip: !!flip }; }
  function D(o) { o.k = o.k || 'dibs'; return o; }
  var FULL = [0, 0, 1080, 1080];
  function one(o) { o.r = FULL; o.border = false; return o; }

  /* two columns of blanks and pictures in rows (Drake, Expanding Brain, Panik, Tuxedo): text on the left, picture on the right */
  function rows(n, textW, gap, margin, textRight) {
    var h = Math.floor((1080 - 2 * margin - (n - 1) * gap) / n), pw = 1080 - 2 * margin - gap - textW, out = { blanks: [], rects: [] }, i, y;
    for (i = 0; i < n; i++) {
      y = margin + i * (h + gap);
      if (textRight) { out.rects.push([margin, y, pw, h]); out.blanks.push([margin + pw + gap, y, textW, h]); }
      else { out.blanks.push([margin, y, textW, h]); out.rects.push([margin + textW + gap, y, pw, h]); }
    }
    return out;
  }

  var T = [];

  /* 1 Distracted Boyfriend */
  T.push({ id: 'distracted-boyfriend', title: 'Distracted by a hot dog', name: 'Distracted Boyfriend', bg: null, blanks: [], panels: [one({
    wall: 'chi-twoflat', floor: 'sidewalk', floorY: 0.8,
    props: [P('hotdog-blank', 0.88, 0.82, 0.56, 'middle', false)],
    cast: [
      { k: 'ivy', x: -0.92, z: 0.92, face: 1, eyes: 'squint', emote: 'steam', ems: 1.3, lean: 3 },
      { k: 'dibs', x: 0.08, z: 0.86, head: 16, look: 1, px: 0.95, py: 0.05, eyes: 'wide', lean: 3, wb: 10 }
    ] })] });

  /* 2 Drake yes and no */
  (function () {
    var L = rows(2, 508, 16, 24);
    T.push({ id: 'drake-no-yes', title: 'No to the crust, yes to the slice', name: 'Drake Hotline Bling', bg: CREAM, blanks: L.blanks, panels: [
      { r: L.rects[0], wall: 'paper-describing', floor: 'wood', floorY: 0.74, props: [P('pizzacrust', 0.78, 0.84, 1.3, 'middle', false)],
        cast: [{ k: 'dibs', x: -0.4, z: 1.2, head: -20, look: -1, px: -0.8, eyes: 'squint', wb: 125, lean: -3 }] },
      { r: L.rects[1], wall: 'paper-people', floor: 'wood', floorY: 0.74, props: [P('pizzaslice', 0.78, 0.84, 0.95, 'middle', false)],
        cast: [{ k: 'dibs', x: -0.4, z: 1.2, head: 8, look: 1, px: 0.5, eyes: 'happy', wb: 92, mouth: 0.35, lean: 3 }] }
    ] });
  })();

  /* 3 Two Buttons */
  T.push({ id: 'two-buttons', title: 'Two big tiles, one sweaty pigeon', name: 'Two Buttons', bg: null, blanks: [], panels: [one({
    wall: 'paper-question', floor: 'none',
    props: [P('tile-a', 0.27, 0.46, 0.5, 'middle', false), P('tile-c', 0.73, 0.46, 0.5, 'middle', false)],
    cast: [{ k: 'dibs', x: 0, z: 0.8, head: -6, px: 0, py: -0.6, eyes: 'wide', emote: 'sweat', wb: 150, lean: 2, mouth: 0.15 }] })] });

  /* 4 Woman Yelling at Cat */
  T.push({ id: 'yelling-at-cat', title: 'Yelling at the salad', name: 'Woman Yelling at a Cat', bg: CREAM,
    blanks: [[24, 24, 508, 130], [548, 24, 508, 130], [24, 886, 1032, 170]],
    panels: [
      { r: [24, 170, 508, 700], wall: 'chi-twoflat', floor: 'sidewalk', floorY: 0.78, props: [],
        cast: [{ k: 'wacker', x: 0.05, z: 1.15, face: 1, eyes: 'squint', mouth: 0.9, wa: 140, lean: 10, head: 6 }] },
      { r: [548, 170, 508, 700], wall: 'paper-people', floor: 'wood', floorY: 0.7, props: [P('cafetable', 0.5, 0.9, 0.8, 'middle', false)],
        cast: [{ k: 'dibs', x: 0, z: 1.05, eyes: 'open', emote: 'question', head: 8, lid: 0.15 }] }
    ] });

  /* 5 Is This a Pigeon */
  T.push({ id: 'is-this-a-pigeon', title: 'Is this a pigeon?', name: 'Is This a Pigeon?', bg: null, blanks: [], panels: [one({
    wall: 'chi-fountain', floor: 'grass', floorY: 0.78,
    props: [P('butterfly', 0.76, 0.6, 0.85, 'middle', false)],
    cast: [{ k: 'dibs', x: -0.3, z: 0.92, head: 10, look: 1, px: 0.6, py: -0.1, eyes: 'open', wb: 100, mouth: 0.25, lean: 3 }] })] });

  /* 6 Spider-Man pointing */
  T.push({ id: 'pointing-twins', title: 'Two pigeons pointing', name: 'Spider-Man Pointing at Spider-Man', bg: null, blanks: [], panels: [one({
    wall: 'lline', floor: 'sidewalk', floorY: 0.8, props: [],
    cast: [
      { k: 'dibs', x: -0.62, z: 0.82, head: 8, look: 1, px: 0.7, eyes: 'open', wb: 100, lean: 4 },
      { k: 'pigeon', x: 0.62, z: 0.82, head: -8, look: -1, px: -0.7, eyes: 'open', wa: 100, lean: -4 }
    ] })] });

  /* 7 Expanding Brain */
  (function () {
    var L = rows(4, 440, 16, 24), eyes = ['open', 'wide', 'hearts', 'spiral'], i, panels = [], walls = ['paper-people', 'paper-action', 'paper-describing', 'paper-question'];
    var bursts = [['burst1', 1.8], ['burst2', 1.7], ['burst3', 1.5], ['burst4', 1.4]];
    for (i = 0; i < 4; i++) panels.push({ r: L.rects[i], wall: walls[i], floor: 'none', props: [P(bursts[i][0], 0.5, 0.52, bursts[i][1], 'back', false)],
      cast: [{ k: 'dibs', x: 0, z: 2.35, eyes: eyes[i], mouth: i === 3 ? 0.7 : (i === 2 ? 0.2 : 0), head: i === 3 ? -4 : 0, wa: i * 15, wb: i * 15 }] });
    T.push({ id: 'expanding-brain', title: 'Four levels of big thoughts', name: 'Expanding Brain', bg: CREAM, blanks: L.blanks, panels: panels });
  })();

  /* 8 Change My Mind */
  T.push({ id: 'change-my-mind', title: 'Change my mind', name: 'Change My Mind', bg: null, blanks: [], panels: [one({
    wall: 'chi-twoflat', floor: 'sidewalk', floorY: 0.78,
    props: [P('signtable', 0.66, 0.86, 0.5, 'middle', false), P('mug', 0.8, 0.765, 0.28, 'front', false)],
    cast: [{ k: 'dibs', x: -0.42, z: 0.98, face: 1, eyes: 'happy', head: -6, look: 1, mouth: 0.15, wb: 40, lean: 2 }] })] });

  /* 9 Surprised face */
  T.push({ id: 'surprised-face', title: 'Surprised pigeon', name: 'Surprised Pikachu', bg: null, blanks: [], panels: [one({
    wall: 'paper-people', floor: 'none', band: [0.83, CREAM],
    props: [],
    cast: [{ k: 'dibs', x: 0, z: 1.35, eyes: 'wide', mouth: 1, emote: 'exclaim', ems: 0.7, wa: 24, wb: 24 }] })] });

  /* 10 Kombucha Girl */
  (function () {
    var L = rows(3, 496, 16, 24, true), panels = [], walls = ['paper-category', 'paper-question', 'paper-category'], i;
    var casts = [
      { k: 'dibs', x: 0, z: 1.85, eyes: 'open', hold: 'mug', wb: 70, head: 6, look: 1, px: 0.4, mouth: 0.1 },
      { k: 'dibs', x: 0, z: 1.85, eyes: 'squint', hold: 'mug', wb: 40, head: -12, lean: -6, mouth: 0.45 },
      { k: 'dibs', x: 0, z: 1.85, eyes: 'open', lid: 0.25, hold: 'mug', wb: 70, head: 12, look: 1, px: 0.6, mouth: 0.15, emote: 'question', ems: 0.7 }];
    for (i = 0; i < 3; i++) panels.push({ r: L.rects[i], wall: walls[i], floor: 'none', props: [], cast: [casts[i]] });
    T.push({ id: 'kombucha-sip', title: 'Sip, yuck, hmm', name: 'Kombucha Girl', bg: CREAM, blanks: L.blanks, panels: panels });
  })();

  /* 11 Panik Kalm Panik */
  (function () {
    var L = rows(3, 496, 16, 24, true), panels = [], walls = ['paper-social', 'paper-describing', 'paper-social'], i;
    var casts = [
      { k: 'dibs', x: 0, z: 1.85, eyes: 'wide', emote: 'sweat', wa: 70, wb: 70, mouth: 0.4 },
      { k: 'dibs', x: 0, z: 1.85, eyes: 'happy', wa: 0, wb: 0, head: -4 },
      { k: 'dibs', x: 0, z: 1.85, eyes: 'wide', emote: 'exclaim', wa: 120, wb: 120, mouth: 1, ems: 0.8 }];
    for (i = 0; i < 3; i++) panels.push({ r: L.rects[i], wall: walls[i], floor: 'none', props: [], cast: [casts[i]] });
    T.push({ id: 'panik-kalm-panik', title: 'Panic, calm, panic', name: 'Panik Kalm Panik', bg: CREAM, blanks: L.blanks, panels: panels });
  })();

  /* 12 Success Kid */
  T.push({ id: 'success-kid', title: 'Small win on the beach', name: 'Success Kid', bg: null, blanks: [], panels: [one({
    wall: 'chi-beach', floor: 'none', band: [0.84, CREAM], props: [],
    cast: [{ k: 'dibs', x: 0, z: 1.3, eyes: 'squint', mouth: 0, head: -4, wb: 150, wa: 0, lean: 2 }] })] });

  /* 13 Hide the Pain */
  T.push({ id: 'hide-the-pain', title: 'Fine, with coffee', name: 'Hide the Pain Harold', bg: null, blanks: [], panels: [one({
    wall: 'classroomwall', floor: 'tile', floorY: 0.74,
    props: [P('desk', 0.5, 0.92, 0.55, 'middle', false), P('mug', 0.735, 0.7, 0.4, 'front', false)],
    cast: [{ k: 'dibs', x: 0, z: 1.0, eyes: 'happy', emote: 'sweat', wb: 100, mouth: 0.1, head: 4 }] })] });

  /* 14 Roll Safe */
  T.push({ id: 'roll-safe', title: 'Big brain move', name: 'Roll Safe', bg: null, blanks: [], panels: [one({
    wall: 'paper-category', floor: 'none', band: [0.84, CREAM], props: [],
    cast: [{ k: 'dibs', x: 0, z: 1.3, eyes: 'open', lid: 0.42, mouth: 0.08, head: 12, wb: 150, lean: 3 }] })] });

  /* 15 Sleeping then wide awake */
  (function () {
    var L = rows(2, 508, 16, 24);
    T.push({ id: 'sleep-then-awake', title: 'Asleep, then wide awake', name: 'Sleeping Shaq', bg: CREAM, blanks: L.blanks, panels: [
      { r: L.rects[0], wall: 'paper-question', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'sleepy', lid: 0.95, emote: 'zzz', head: 16, bend: 6 }] },
      { r: L.rects[1], wall: 'paper-people', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'wide', emote: 'exclaim', ems: 0.7, mouth: 0.8, wa: 60, wb: 60 }] }
    ] });
  })();

  /* 16 Side-eye */
  T.push({ id: 'side-eye', title: 'The side-eye', name: 'Side-Eyeing Chloe', bg: null, blanks: [], panels: [one({
    wall: 'classroomwall', floor: 'none', band: [0.84, CREAM], props: [],
    cast: [{ k: 'dibs', x: 0, z: 1.3, eyes: 'right', px: 1, lid: 0.15, head: -10, look: -1, emote: 'sweat', ems: 0.6 }] })] });

  /* 17 Trade Offer */
  T.push({ id: 'trade-offer', title: 'Trade offer', name: 'Trade Offer', bg: null, blanks: [], panels: [one({
    wall: 'paper-describing', floor: 'none', band: [0.84, CREAM], props: [],
    cast: [{ k: 'dibs', x: 0, z: 1.2, eyes: 'happy', mouth: 0.35, wa: 55, wb: 55, head: 0 }] })] });

  /* 18 Tuxedo upgrade */
  (function () {
    var L = rows(2, 508, 16, 24);
    T.push({ id: 'tuxedo-upgrade', title: 'Plain versus fancy', name: 'Tuxedo Winnie the Pooh', bg: CREAM, blanks: L.blanks, panels: [
      { r: L.rects[0], wall: 'paper-people', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'open', mouth: 0.1 }] },
      { r: L.rects[1], wall: 'paper-social', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'happy', hat: 'tophat', neck: 'bowtie', head: -5, wb: 30, mouth: 0.1 }] }
    ] });
  })();

  /* 19 Two guys on a bus */
  T.push({ id: 'two-on-the-l', title: 'Two windows on the L', name: 'Two Guys on a Bus', bg: CREAM,
    blanks: [[24, 24, 1032, 130], [24, 906, 1032, 150]],
    panels: [
      { r: [24, 170, 508, 720], wall: 'brick', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'sad', emote: 'tears', ems: 0.6, head: -8, look: -1, px: -0.8, lean: -2 }] },
      { r: [548, 170, 508, 720], wall: 'chi-beach', floor: 'none', props: [], cast: [{ k: 'chance', x: 0, z: 1.55, face: 1, eyes: 'happy', mouth: 0.5, head: 6, wa: 30, wb: 30 }] }
    ] });

  /* 20 Squidward window */
  T.push({ id: 'window-watcher', title: 'Watching from the window', name: 'Squidward Looking Out the Window', bg: CREAM,
    blanks: [[24, 24, 1032, 130], [24, 906, 1032, 150]],
    panels: [
      { r: [24, 170, 400, 720], wall: 'brick', floor: 'none', props: [P('windowroom', 0.5, 0.93, 1.63, 'back', false), P('windowframe', 0.5, 0.93, 1.63, 'front', false)],
        cast: [{ k: 'dibs', x: 0, z: 1.37, eyes: 'sad', head: -6, look: 1, px: 0.8, lean: 2 }] },
      { r: [440, 170, 616, 720], wall: 'chi-fountain', floor: 'grass', floorY: 0.78, props: [],
        cast: [{ k: 'chance', x: -0.55, z: 0.95, face: 1, eyes: 'happy', mouth: 0.5, hop: true }, { k: 'monty', x: 0.05, z: 0.9, face: 1, eyes: 'happy', wb: 60 }, { k: 'hiram', x: 0.7, z: 0.95, face: -1, eyes: 'happy', mouth: 0.4 }] }
    ] });

  /* 21 Anakin and Padme */
  (function () {
    var cells = [[24, 24], [548, 24], [24, 548], [548, 548]], blanks = [], panels = [], i, c;
    var casts = [
      [{ k: 'dibs', x: 0, z: 1.8, eyes: 'happy', mouth: 0.6, head: 6, look: 1 }],
      [{ k: 'ivy', x: 0, z: 1.8, face: -1, eyes: 'happy', mouth: 0 }],
      [{ k: 'dibs', x: 0, z: 1.8, eyes: 'happy', mouth: 0.7, head: 6, look: 1 }],
      [{ k: 'ivy', x: 0, z: 1.8, face: -1, eyes: 'open', mouth: 0, px: 0, py: 0 }]];
    for (i = 0; i < 4; i++) {
      c = cells[i]; blanks.push([c[0], c[1], 508, 96]);
      panels.push({ r: [c[0], c[1] + 112, 508, 396], wall: 'chi-fountain', floor: 'grass', floorY: 0.78, props: [], cast: casts[i] });
    }
    T.push({ id: 'anakin-padme', title: 'Are you sure about that', name: 'Anakin and Padme', bg: CREAM, blanks: blanks, panels: panels });
  })();

  /* 22 Me and the boys */
  T.push({ id: 'me-and-the-boys', title: 'The crew on the walk', name: 'Me and the Boys', bg: null, blanks: [], panels: [one({
    wall: 'lline', floor: 'sidewalk', floorY: 0.76, props: [],
    cast: [
      { k: 'dibs', x: -0.85, z: 0.64, walk: 1, ph: 0.12, eyes: 'happy', mouth: 0.3, lean: 3 },
      { k: 'chance', x: -0.28, z: 0.62, face: 1, walk: 1, ph: 0.4, eyes: 'happy', mouth: 0.3 },
      { k: 'hiram', x: 0.28, z: 0.64, face: 1, walk: 1, ph: 0.7, eyes: 'happy', mouth: 0.3 },
      { k: 'monty', x: 0.85, z: 0.62, face: 1, walk: 1, ph: 0.95, eyes: 'happy', mouth: 0.3 }
    ] })] });

  /* 23 Blinking double take */
  T.push({ id: 'blink-double-take', title: 'The double take', name: 'Blinking White Guy', bg: CREAM,
    blanks: [[24, 24, 1032, 130], [24, 906, 1032, 150]],
    panels: [
      { r: [24, 170, 508, 720], wall: 'paper-people', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'open', head: 14, emote: 'question', ems: 0.6, lean: 3 }] },
      { r: [548, 170, 508, 720], wall: 'paper-people', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.55, eyes: 'open', lid: 0.6, head: -10, lean: -2 }] }
    ] });

  /* 24 Buff and tiny */
  T.push({ id: 'buff-and-tiny', title: 'Big strong Dibs, tiny Dibs', name: 'Buff Doge vs Cheems', bg: CREAM,
    blanks: [[24, 24, 1032, 130], [24, 906, 1032, 150]],
    panels: [
      { r: [24, 170, 508, 720], wall: 'paper-action', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 1.75, eyes: 'squint', mouth: 0.15, head: -6, wa: 150, wb: 150, lean: 0 }] },
      { r: [548, 170, 508, 720], wall: 'paper-social', floor: 'none', props: [], cast: [{ k: 'dibs', x: 0, z: 0.7, eyes: 'sad', emote: 'tears', ems: 0.8, head: 10, wa: -5, wb: -5 }] }
    ] });

  /* 25 Draw 25 */
  T.push({ id: 'draw-25', title: 'Pick one card or draw 25', name: 'Uno Draw 25', bg: null, blanks: [], panels: [one({
    wall: 'paper-question', floor: 'wood', floorY: 0.74,
    props: [P('cardstack', 0.76, 0.88, 0.75, 'middle', false)],
    cast: [{ k: 'dibs', x: -0.35, z: 0.88, eyes: 'wide', emote: 'sweat', hold: 'card', wb: 60, head: 8, look: 1, px: 0.6, mouth: 0.2 }] })] });

  /* 26 This Is Fine */
  T.push({ id: 'this-is-fine', title: 'This is fine', name: 'This Is Fine', bg: null, blanks: [], panels: [one({
    wall: 'classroomwall', floor: 'wood', floorY: 0.72,
    props: [P('smoke', 0.2, 0.36, 0.5, 'back', false), P('smoke', 0.8, 0.33, 0.62, 'back', false), P('flame', 0.1, 0.86, 0.55, 'middle', false), P('flame', 0.9, 0.86, 0.6, 'middle', true), P('flame', 0.27, 0.81, 0.6, 'back', false), P('flame', 0.74, 0.81, 0.65, 'back', true), P('flame', 0.02, 0.8, 0.4, 'back', false),
      P('cafetable', 0.5, 0.9, 0.55, 'middle', false), P('mug', 0.62, 0.7, 0.3, 'front', false)],
    cast: [{ k: 'dibs', x: 0, z: 0.8, eyes: 'happy', wb: 70, mouth: 0, head: 3 }] })] });

  MM.TEMPLATES = T;
  MM.EYES = ['open', 'happy', 'squint', 'wide', 'sad', 'sleepy', 'hearts', 'spiral', 'wink', 'up', 'left', 'right'];
  MM.EMOTE_IDS = ['', 'exclaim', 'question', 'sweat', 'heart', 'steam', 'laugh', 'tears', 'zzz', 'shiver', 'idea', 'note'];
  MM.CHARS = [['dibs', 'Dibs'], ['pigeon', 'Pigeon'], ['wacker', 'Wacker'], ['chance', 'Chance'], ['hiram', 'Hiram'], ['ivy', 'Ivy'], ['monty', 'Monty'], ['sue', 'Sue'], ['ellester', 'Ellester']];
  MM.WALL_IDS = ['classroomwall', 'classroom', 'skyline', 'lline', 'chi-beach', 'chi-pier', 'chi-river', 'chi-fountain', 'chi-twoflat', 'brick', 'sky', 'paper-people', 'paper-action', 'paper-describing', 'paper-question', 'paper-social', 'paper-category', 'paper-cream'];

  /* ---------- from data to a drawn picture ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lookKey(c) { return [c.hat || '', c.neck || '', c.hold || '', c.pointer || ''].join('|'); }
  function hasKit(c) { return !!(c.hat || c.neck || c.hold || c.pointer); }
  /* one cast member after the viewer's tweaks: o = { k, dx, ds, flip, eyes, emote } */
  function tweak(c, o) {
    var r = {}, k; for (k in c) r[k] = c[k];
    if (!o) return r;
    if (o.k) r.k = o.k;
    if (o.dx) r.x = clamp((r.x || 0) + o.dx, -1.2, 1.2);
    if (o.ds) r.z = clamp((r.z || 1) * (1 + o.ds), 0.4, 2.6);
    if (o.flip) { r.face = (r.face === 1 ? -1 : 1); r.head = -(r.head || 0); r.look = -(r.look || 0); r.px = -(r.px || 0); r.lean = -(r.lean || 0); var wa = r.wa; r.wa = r.wb; r.wb = wa; }
    if (o.eyes) { r.eyes = o.eyes; r.px = undefined; r.py = undefined; }
    if (o.emote) r.emote = o.emote === 'none' ? '' : o.emote;
    return r;
  }
  function slotOf(c, W, H) {
    var ps = PP.newState();
    ps.x = c.x || 0; ps.z = c.z || 1; ps.face = c.face || -1; ps.head = c.head || 0; ps.look = c.look || 0; ps.px = c.px || 0; ps.py = c.py || 0;
    ps.lid = c.lid || 0; ps.mouth = c.mouth || 0; ps.wa = c.wa || 0; ps.wb = c.wb || 0; ps.lean = c.lean || 0; ps.bend = c.bend || 0; ps.walk = c.walk || 0; ps.ph = c.ph || 0;
    if (c.hop) ps.hop = 0.5;
    var slot = { kind: c.k, color: c.c || 0, ps: ps };
    if (hasKit(c)) slot.lx = lookKey(c);
    slot.mod = function (sc, info) {
      if (c.eyes) {
        var pr = SK.eyePreset(c.eyes), e = sc.eyes, key;
        for (key in pr) { if (key === 'pupilDX' && c.px !== undefined) continue; if (key === 'pupilDY' && c.py !== undefined) continue; e[key] = pr[key]; }
        e.blink = false;
        if (c.lid) e.open = Math.min(e.open === undefined ? 1 : e.open, 1 - c.lid);
        if (c.px !== undefined && c.px !== null) e.pupilDX = c.px * info.mir;
        if (c.py !== undefined && c.py !== null) e.pupilDY = c.py;
      }
      if (c.emote) sc.emote = { id: c.emote, k: 1, s: c.ems || 1, y: 0, x: c.emx || 0 };
      if (c.aim) sc.aim = { x: c.aim.x * W - info.gx, y: c.aim.y * H - info.gy, k: c.aim.k === undefined ? 1 : c.aim.k, side: c.aim.side || 1 };
    };
    return slot;
  }
  function setOf(p, wall) {
    var s = PP.newSet(''); s.wall = wall || p.wall; s.floor = p.floor || 'none'; s.floorY = p.floorY || 0.74;
    s.props = (p.props || []).map(function (q) {
      var def = PP.propDef(q.kind, null);
      return { id: PP.uid(), kind: q.kind, x: q.x, y: q.y, scale: q.scale, flip: !!q.flip, layer: q.layer || (def && def.layer) || 'middle' };
    });
    return s;
  }
  /* what the viewer changed: { panels: [ { wall, cast: [ { k, dx, ds, flip, eyes, emote } ] } ] } */
  function ovOf(ov, i) { return (ov && ov.panels && ov.panels[i]) || {}; }
  function castOf(t, i, ov) { var o = ovOf(ov, i); return t.panels[i].cast.map(function (c, j) { return tweak(c, o.cast && o.cast[j]); }); }
  MM.castOf = castOf;

  function needs(t, ov) {
    var looks = [], seen = {}, sets = [];
    t.panels.forEach(function (p, i) {
      castOf(t, i, ov).forEach(function (c) {
        var key = PP.lookKey(c.k, c.c || 0, hasKit(c) ? lookKey(c) : ''), e;
        if (seen[key]) return; seen[key] = 1;
        e = { kind: c.k, color: c.c || 0 };
        if (hasKit(c)) { e.lx = lookKey(c); e.sel = { hat: c.hat, neck: c.neck, hold: c.hold ? { t: 'costume', id: c.hold } : undefined, pointer: c.pointer ? true : undefined }; }
        looks.push(e);
      });
      sets.push(setOf(p, ovOf(ov, i).wall));
    });
    return { looks: looks, sets: sets };
  }
  var emotesReady = null;
  MM.load = function (t, ov) {
    var n = needs(t, ov);
    if (!emotesReady) emotesReady = SK.preloadEmotes(DP.EMOTES.map(function (e) { return e.id; }));
    return Promise.all([PP.loadLooks(n.looks), emotesReady].concat(n.sets.map(function (s) { return PP.loadProps(s); }))).then(function () { return n; });
  };

  function drawPanel(t, i, ov, W, H) {
    var p = t.panels[i], cv = document.createElement('canvas'), c, set = setOf(p, ovOf(ov, i).wall), slots = castOf(t, i, ov).map(function (m) { return slotOf(m, W, H); });
    cv.width = W; cv.height = H; c = cv.getContext('2d');
    PP.drawFrame(c, W, H, { t: 0, slots: slots }, set.wall, { set: set });
    if (p.band) {
      var y0 = Math.round(p.band[0] * H), lw = Math.max(2, Math.round(H * 0.004));
      c.fillStyle = p.band[1]; c.fillRect(0, y0, W, H - y0);
      c.fillStyle = INK; c.fillRect(0, y0 - lw / 2, W, lw);
    }
    return cv;
  }
  /* draw the whole template at size x size. Returns a promise of the canvas. opt = { canvas, quality: true for the slow full die-cut }. */
  MM.render = function (t, ov, size, opt) {
    opt = opt || {};
    return MM.load(t, ov).then(function () {
      var S = size / 1080, cv = opt.canvas || document.createElement('canvas'), c, wasFast = PP.fast;
      cv.width = size; cv.height = size; c = cv.getContext('2d');
      PP.fast = !opt.quality;
      try {
        c.fillStyle = t.bg || CREAM; c.fillRect(0, 0, size, size);
        var sh = Math.max(2, Math.round(8 * S)), lw = Math.max(1.5, 3 * S);
        (t.blanks || []).forEach(function (b) {
          var x = Math.round(b[0] * S), y = Math.round(b[1] * S), w = Math.round(b[2] * S), h = Math.round(b[3] * S);
          c.fillStyle = SHADOW; c.fillRect(x + sh, y + sh, w, h); c.fillStyle = PAPER; c.fillRect(x, y, w, h);
          c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; c.strokeRect(x, y, w, h);
        });
        t.panels.forEach(function (p, i) {
          var x = Math.round(p.r[0] * S), y = Math.round(p.r[1] * S), w = Math.round(p.r[2] * S), h = Math.round(p.r[3] * S);
          if (p.border !== false) { c.fillStyle = SHADOW; c.fillRect(x + sh, y + sh, w, h); }
          c.drawImage(drawPanel(t, i, ov, w, h), x, y);
          if (p.border !== false) { c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; c.strokeRect(x, y, w, h); }
        });
      } finally { PP.fast = wasFast; }
      return cv;
    });
  };
  MM.byId = function (id) { for (var i = 0; i < T.length; i++) if (T[i].id === id) return T[i]; return null; };
})();
