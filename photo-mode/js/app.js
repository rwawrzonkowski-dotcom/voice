/* DIBS Photo Mode: the app core. Scene, camera, lights, drawing, capture and saving.
   The tool panel lives in ui.js. Classic script, no modules, no network. */
(function () {
  'use strict';
  var THREE = window.THREEPKG.THREE;
  var DP = window.DP;
  var A = window.DIBS_ASSETS;
  var D2R = Math.PI / 180;
  var $ = function (id) { return document.getElementById(id); };
  var App = DP.app = { objs: {}, sel: null, ui: null };

  var COARSE = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  var UNIT_MM = 180;           // one world unit is 18 cm: a small diorama, so depth of field reads clearly
  App.UNIT_MM = UNIT_MM;

  /* ---------- tables ---------- */
  App.PLATFORMS = [
    { id: 'ig-post', group: 'Instagram', name: 'Post 4:5', w: 1080, h: 1350 },
    { id: 'ig-square', group: 'Instagram', name: 'Square', w: 1080, h: 1080 },
    { id: 'ig-story', group: 'Instagram', name: 'Story or Reel 9:16', w: 1080, h: 1920, safe: true },
    { id: 'threads', group: 'Threads', name: 'Post 4:5', w: 1080, h: 1350 },
    { id: 'tiktok', group: 'TikTok', name: 'Video 9:16', w: 1080, h: 1920, safe: true },
    { id: 'yt-thumb', group: 'YouTube', name: 'Thumbnail 16:9', w: 1280, h: 720 },
    { id: 'yt-shorts', group: 'YouTube', name: 'Shorts 9:16', w: 1080, h: 1920, safe: true },
    { id: 'yt-banner', group: 'YouTube', name: 'Channel banner', w: 2560, h: 1440, banner: { w: 1546, h: 423 } },
    { id: 'x-post', group: 'X', name: 'Post 16:9', w: 1600, h: 900 },
    { id: 'x-header', group: 'X', name: 'Header 3:1', w: 1500, h: 500 },
    { id: 'x-profile', group: 'X', name: 'Profile picture', w: 400, h: 400, circle: true },
    { id: 'pfp', group: 'All platforms', name: 'Profile picture 1:1', w: 1080, h: 1080, circle: true },
    { id: 'free', group: 'Free', name: 'Window', w: 0, h: 0 }
  ];
  App.platform = function (id) { return App.PLATFORMS.filter(function (p) { return p.id === id; })[0] || App.PLATFORMS[0]; };

  App.LIGHTS = [
    { id: 'morning', name: 'Morning', az: -65, el: 20, i: 1.15, k: 4200, fill: 0.55, sky: '#cfe0ff', gnd: '#f1dfc0', soft: 1 },
    { id: 'noon', name: 'Noon', az: 32, el: 55, i: 0.85, k: 6500, fill: 0.4, sky: '#e6f0ff', gnd: '#efe6d2', soft: 1 },
    { id: 'golden', name: 'Golden hour', az: -50, el: 14, i: 1.45, k: 3400, fill: 0.62, sky: '#ffd9a8', gnd: '#e9c9a0', soft: 1 },
    { id: 'blue', name: 'Blue hour', az: 25, el: 6, i: 0.35, k: 9000, fill: 0.75, sky: '#8ea4e8', gnd: '#5d6aa6', soft: 2 },
    { id: 'night', name: 'Lower Wacker night', az: -20, el: 38, i: 0.16, k: 2600, fill: 0.5, sky: '#9a8abc', gnd: '#4a3f5c', soft: 1, spot: { on: true, at: 'item', cone: 40, i: 1.7, color: '#ffb457' } },
    { id: 'studio', name: 'Studio', az: -38, el: 46, i: 1.0, k: 5600, fill: 0.85, sky: '#ffffff', gnd: '#f1e9d8', soft: 3 }
  ];
  App.FILTERS = [
    { id: 0, name: 'None', c: '#ffffff' }, { id: 1, name: 'Warm', c: '#ffd9a0' }, { id: 2, name: 'Cool', c: '#bcdcf7' },
    { id: 3, name: 'Newsprint', c: '#e8dec2' }, { id: 4, name: 'B&W', c: '#b4b4b4' }, { id: 5, name: 'Faded film', c: '#d9cfc0' },
    { id: 6, name: 'Chicago night', c: '#2f8a92' }, { id: 7, name: 'Pop', c: '#ff8fb1' }
  ];
  var SHADOW_SIZES = [2048, 1024, 512, 256];

  /* ---------- state ---------- */
  var uid = 1;
  function nid(p) { return p + (Date.now().toString(36)) + (uid++).toString(36); }
  App.nid = nid;

  function defaultPhoto() { return { data: '', name: '', size: 1, x: 0, y: 0, dist: 8, floor: 'paper', flat: false }; }
  App.defaultPhoto = defaultPhoto;
  function defaultLook() { return { filter: 0, strength: 1, brightness: 0, contrast: 1, saturation: 1, vignette: 0, vigStyle: 0, grain: 0.15, craft: true }; }
  function defaultMotion() { return { mode: 'off', speed: 0.5, dir: -1, playing: true, pos: 0 }; }
  App.defaultMotion = defaultMotion;
  function lightFrom(p) {
    var L = { preset: p.id, az: p.az, el: p.el, i: p.i, k: p.k, fill: p.fill, sky: p.sky, gnd: p.gnd, soft: p.soft, spot: { on: false, at: 'item', cone: 38, i: 1.4, color: '#ffffff' } };
    if (p.spot) L.spot = { on: p.spot.on, at: p.spot.at, cone: p.spot.cone, i: p.spot.i, color: p.spot.color };
    return L;
  }
  App.lightFrom = lightFrom;
  function newItem(kind, o) {
    var it = { id: nid('i'), kind: kind, x: 0, y: 0, z: 0, yaw: 0, tilt: 0, scale: 1, flip: false, mount: 'none', move: 'none', emote: null, attach: [] };
    if (DP.isPuppet(kind)) it.pose = DP.defaultPose();
    var kd = DP.kindDefaults(kind);
    for (var kk in kd) it[kk] = kd[kk];
    for (var k in o) it[k] = o[k];
    return it;
  }
  function starterScene() {
    var wave = DP.poseFromPreset('wave');
    return {
      v: 1, name: 'Starter scene',
      set: { id: 'hotdog', color: '#fbf6ea' },
      items: [
        { id: 'i-dibs', kind: 'dibs', x: -0.95, y: 0, z: 0.3, yaw: 10, tilt: 0, scale: 1, flip: false, pose: wave, mount: 'none', move: 'none', emote: null, attach: [] },
        { id: 'i-wacker', kind: 'wacker', x: 1.0, y: 0, z: -0.2, yaw: -8, tilt: 0, scale: 1.05, flip: false, pose: DP.defaultPose(), mount: 'none', move: 'none', emote: null, attach: [] }
      ],
      photo: defaultPhoto(),
      uploads: {},
      cam: { tx: 0.05, ty: 1.2, tz: 0, yaw: 0.04, pitch: 0.13, dist: 5.4, roll: 0, mode: 'orbit' },
      lens: { mm: 35, fnum: 2.8, focus: { mode: 'item', id: 'i-dibs', dist: 5.4, point: [0, 1, 0] }, exposure: 0, grid: false },
      light: lightFrom(App.LIGHTS[2]),
      look: defaultLook(),
      motion: defaultMotion(),
      stickers: [],
      frame: { platform: 'ig-post', style: 'none', text: '', scale: 1, safe: false }
    };
  }
  App.starterScene = starterScene;
  App.defaultLook = defaultLook;

  /* make any loaded scene safe: fill gaps, clamp numbers, drop unknown things */
  function num(v, d, lo, hi) { v = typeof v === 'number' && isFinite(v) ? v : d; return Math.max(lo, Math.min(hi, v)); }
  function str(v, d, n) { return typeof v === 'string' ? v.slice(0, n || 200) : d; }
  var SLOTS = ['handL', 'handR', 'head', 'neck', 'feet'];
  App.SLOTS = SLOTS;
  function okKind(k, ups) {
    if (DP.isPuppet(k) || k === 'dibsTrain' || k === 'wackerFly') return true;
    if (k.indexOf('symbol:') === 0) return !!A.symbols[k.slice(7)];
    if (k.indexOf('upload:') === 0) return !!ups[k.slice(7)];
    if (k.indexOf('the-l:') === 0) return !!A.theL[k.slice(6)];
    if (k.indexOf('costume:') === 0) return !!DP.costumeInfo(k.slice(8));
    if (k.indexOf('bubble:') === 0) return DP.BUBBLES.some(function (b) { return b.id === k.slice(7); });
    return false;
  }
  function moveOk(m) { return DP.MOVES.some(function (x) { return x.id === m; }) ? m : 'none'; }
  function bubbleFields(n, src, shape) {
    var d = DP.bubbleDefaults(shape);
    n.text = typeof src.text === 'string' ? src.text.slice(0, 160) : d.text;
    n.color = /^#[0-9a-f]{6}$/i.test(src.color) ? src.color : d.color;
    n.tail = ['left', 'right', 'down', 'none'].indexOf(src.tail) >= 0 ? src.tail : d.tail;
  }
  App.clean = function (s) {
    var d = starterScene(), o = {};
    if (!s || typeof s !== 'object') return d;
    o.v = 1; o.name = str(s.name, 'Scene', 60);
    o.photo = defaultPhoto();
    var ph = s.photo;
    if (ph && typeof ph === 'object') {
      o.photo = { data: (typeof ph.data === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(ph.data)) ? ph.data : '', name: str(ph.name, '', 60), size: num(ph.size, 1, 0.3, 3), x: num(ph.x, 0, -12, 12), y: num(ph.y, 0, -8, 12), dist: num(ph.dist, 8, 1, 30),
        floor: (ph.floor === 'shadow' || ph.floor === 'hidden') ? ph.floor : 'paper', flat: !!ph.flat };
    }
    o.set = { id: DP.SET_INFO[s.set && s.set.id] ? s.set.id : 'sweep', color: /^#[0-9a-f]{6}$/i.test(s.set && s.set.color) ? s.set.color : '#fbf6ea' };
    o.uploads = {};
    var ups = s.uploads || {};
    Object.keys(ups).slice(0, 40).forEach(function (k) {
      var u = ups[k];
      if (u && typeof u.data === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml|gif)[;,]/.test(u.data)) o.uploads[k.replace(/[^\w-]/g, '').slice(0, 40)] = { name: str(u.name, 'Picture', 60), data: u.data };
    });
    o.items = [];
    (Array.isArray(s.items) ? s.items : []).slice(0, 60).forEach(function (it) {
      if (!it || typeof it.kind !== 'string') return;
      var k = it.kind;
      if (!okKind(k, o.uploads)) return;
      var n = { id: str(it.id, nid('i'), 40).replace(/[^\w-]/g, ''), kind: k, x: num(it.x, 0, -40, 40), y: num(it.y, 0, 0, 8), z: num(it.z, 0, -40, 40), yaw: num(it.yaw, 0, -360, 360), tilt: num(it.tilt, 0, -60, 60), scale: num(it.scale, 1, 0.1, 6), flip: !!it.flip,
        mount: (it.mount === 'stick' || it.mount === 'string') ? it.mount : 'none', move: moveOk(it.move) };
      if (DP.isPuppet(k)) {
        var p = it.pose || {}, def = DP.PUPPETS[k], nc = def.colors ? def.colors.length : 1;
        n.pose = { preset: str(p.preset, 'stand', 20), head: num(p.head, 0, -60, 60), wingA: num(p.wingA, 0, 0, 170), wingB: num(p.wingB, 0, 0, 170), lean: num(p.lean, 0, -40, 40), bend: num(p.bend, 0, -40, 40), hop: num(p.hop, 0, 0, 1), look: num(p.look, 0, -1, 1) | 0, color: Math.max(0, Math.min(nc - 1, (p.color | 0))) };
        // old saves had a face (expr) field. The eyes are never redrawn now, so it is ignored.
      }
      if (k.indexOf('bubble:') === 0) bubbleFields(n, it, k.slice(7));
      var em = it.emote && DP.emoteInfo(it.emote.id);
      n.emote = em ? { id: em.id, x: num(it.emote.x, 0, -1.5, 1.5), s: num(it.emote.s, 1, 0.4, 2.5) } : null;
      n.attach = [];
      if (DP.isPuppet(k)) (Array.isArray(it.attach) ? it.attach : []).slice(0, 8).forEach(function (a) {
        if (!a || typeof a.kind !== 'string' || SLOTS.indexOf(a.slot) < 0) return;
        if (!okKind(a.kind, o.uploads) || a.kind.indexOf('the-l:') === 0 || DP.isPuppet(a.kind) || a.kind === 'dibsTrain' || a.kind === 'wackerFly') return;
        var na = { id: str(a.id, nid('a'), 40).replace(/[^\w-]/g, ''), kind: a.kind, slot: a.slot, s: num(a.s, 1, 0.2, 4), r: num(a.r, 0, -180, 180), ox: num(a.ox, 0, -60, 60), oy: num(a.oy, 0, -60, 60) };
        if (a.kind.indexOf('bubble:') === 0) bubbleFields(na, a, a.kind.slice(7));
        n.attach.push(na);
      });
      o.items.push(n);
    });
    var c = s.cam || {};
    o.cam = { tx: num(c.tx, d.cam.tx, -60, 60), ty: num(c.ty, d.cam.ty, -5, 60), tz: num(c.tz, d.cam.tz, -60, 60), yaw: num(c.yaw, d.cam.yaw, -20, 20), pitch: num(c.pitch, d.cam.pitch, -1.4, 1.5), dist: num(c.dist, d.cam.dist, 0.5, 60), roll: num(c.roll, 0, -30, 30), mode: c.mode === 'fly' ? 'fly' : 'orbit' };
    var l = s.lens || {}, f = l.focus || {};
    o.lens = { mm: num(l.mm, 35, 14, 200), fnum: num(l.fnum, 2.8, 1.4, 22.4), exposure: num(l.exposure, 0, -2, 2), grid: !!l.grid,
      focus: { mode: (f.mode === 'point' || f.mode === 'dist') ? f.mode : 'item', id: str(f.id, '', 40), dist: num(f.dist, 5, 0.5, 60), point: Array.isArray(f.point) && f.point.length === 3 ? f.point.map(function (v) { return num(v, 0, -80, 80); }) : [0, 1, 0] } };
    var g = s.light || {}, ld = d.light, sp = g.spot || {};
    o.light = { preset: str(g.preset, 'custom', 20), az: num(g.az, ld.az, -180, 180), el: num(g.el, ld.el, 1, 90), i: num(g.i, ld.i, 0, 4), k: num(g.k, ld.k, 1500, 12000), fill: num(g.fill, ld.fill, 0, 2),
      sky: /^#[0-9a-f]{6}$/i.test(g.sky) ? g.sky : '#e6f0ff', gnd: /^#[0-9a-f]{6}$/i.test(g.gnd) ? g.gnd : '#efe6d2', soft: Math.max(0, Math.min(3, num(g.soft, 1, 0, 3) | 0)),
      spot: { on: !!sp.on, at: sp.at === 'camera' ? 'camera' : 'item', cone: num(sp.cone, 38, 8, 80), i: num(sp.i, 1.4, 0, 6), color: /^#[0-9a-f]{6}$/i.test(sp.color) ? sp.color : '#ffffff' } };
    var k2 = s.look || {};
    o.look = { filter: Math.max(0, Math.min(7, num(k2.filter, 0, 0, 7) | 0)), strength: num(k2.strength, 1, 0, 1), brightness: num(k2.brightness, 0, -1, 1), contrast: num(k2.contrast, 1, 0.5, 1.5), saturation: num(k2.saturation, 1, 0, 2), vignette: num(k2.vignette, 0, 0, 1), vigStyle: k2.vigStyle ? 1 : 0, grain: num(k2.grain, 0.15, 0, 1), craft: k2.craft !== false };
    var mo = s.motion || {};
    o.motion = { mode: (mo.mode === 'pan' || mo.mode === 'loop') ? mo.mode : 'off', speed: num(mo.speed, 0.5, 0.05, 3), dir: mo.dir > 0 ? 1 : -1, playing: mo.playing !== false, pos: num(mo.pos, 0, -1000000, 1000000) };
    o.stickers = [];
    (Array.isArray(s.stickers) ? s.stickers : []).slice(0, 60).forEach(function (st) {
      if (!st || typeof st !== 'object') return;
      var t = st.type;
      if (t !== 'bubble' && t !== 'thought' && t !== 'label' && t !== 'img') return;
      var n = { id: str(st.id, nid('s'), 40).replace(/[^\w-]/g, ''), type: t, x: num(st.x, 0.5, -0.5, 1.5), y: num(st.y, 0.5, -0.5, 1.5), w: num(st.w, 0.3, 0.05, 1.6), r: num(st.r, 0, -12, 12) };
      if (t === 'img') { n.src = str(st.src, '', 80); if (!n.src) return; if (n.src.indexOf('upload:') === 0 && !o.uploads[n.src.slice(7)]) return; }
      else { n.text = str(st.text, '', 240); n.color = /^#[0-9a-f]{6}$/i.test(st.color) ? st.color : '#ffffff'; n.tail = ['bl', 'br', 'tl', 'tr', 'none'].indexOf(st.tail) >= 0 ? st.tail : 'bl'; n.bg = ['tape', 'pink', 'blue', 'yellow', 'none'].indexOf(st.bg) >= 0 ? st.bg : 'tape'; if (/^#[0-9a-f]{6}$/i.test(st.ink)) n.ink = st.ink; }
      o.stickers.push(n);
    });
    var fr = s.frame || {};
    o.frame = { platform: App.platform(fr.platform).id, style: DP.FRAMES.some(function (x) { return x.id === fr.style; }) ? fr.style : 'none', text: str(fr.text, '', 60), scale: fr.scale === 2 ? 2 : 1, safe: !!fr.safe };
    return o;
  };

  var state = App.state = null;

  /* ---------- three.js setup ---------- */
  var renderer, scene, camera, post, rig, sun, hemi, spot, ring, setObj = null, setId = null, overlay;
  var gl = $('gl'), ov = $('ov'), frameBox = $('frameBox'), stage = $('stage');
  var frame = { w: 100, h: 100, aspect: 1, pr: 1 };
  var dirty = true, interactive = false, interTimer = 0, saveTimer = 0, lastT = 0;
  var raycaster = new THREE.Raycaster();
  var tmpV = new THREE.Vector3();

  App.msg = function (t, ms) {
    var m = $('msg'); m.textContent = t; m.classList.add('on');
    clearTimeout(App._mt); App._mt = setTimeout(function () { m.classList.remove('on'); }, ms || 3200);
  };

  function initGL() {
    try {
      renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    } catch (e) { renderer = null; }
    if (!renderer || !renderer.capabilities.isWebGL2) {
      App.msg('This browser could not start 3D. Try a recent Chrome, Safari or Firefox.', 20000);
      return false;
    }
    DP.renderer = renderer;
    DP.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xfbf6ea, 1);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
    post = new DP.Post(renderer);
    rig = App.rig = new DP.Rig(camera);
    App.camera = camera; App.frame = frame; App.glEl = gl; App.raycaster = raycaster;

    sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    sun.shadow.camera.left = -18; sun.shadow.camera.right = 18; sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 150;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    sun.target.position.set(0, 0.5, -4);
    scene.add(sun, sun.target);
    hemi = new THREE.HemisphereLight(0xffffff, 0xd8c8a8, 1);
    scene.add(hemi);
    spot = new THREE.SpotLight(0xffffff, 0, 0, 0.6, 0.45, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0006; spot.shadow.normalBias = 0.02;
    spot.visible = false;
    scene.add(spot, spot.target);

    ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0x2a2350, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 5;
    scene.add(ring);
    App.ringMesh = ring;
    // editor only drawings (the movie maker's path ribbon). Hidden for every picture that is saved, exported or used as a thumbnail.
    App.editorLayer = new THREE.Group(); App.editorLayer.name = 'editorLayer';
    scene.add(App.editorLayer);

    gl.addEventListener('webglcontextlost', function (e) { e.preventDefault(); App.msg('The graphics were reset by your device. Drawing your scene again...', 30000); });
    gl.addEventListener('webglcontextrestored', function () { App.rebuild().then(function () { App.msg('Your scene is back.'); }); });
    return true;
  }

  /* ---------- layout ---------- */
  App.layout = function () {
    var r = stage.getBoundingClientRect(), W = r.width, H = r.height;
    var phone = window.matchMedia('(max-width:820px)').matches;
    var padT = phone ? 26 : 34, padB = phone ? 118 : 138, padS = phone ? 10 : 22;
    if (phone && typeof App.dock === 'number') padB = App.dock;   // photo mode: room for the shutter row, or for the sheet that is open
    if (App.pad) { padT = App.pad.t; padB = App.pad.b; padS = App.pad.s; }   // movie maker sets its own margins
    var aw = Math.max(60, W - padS * 2), ah = Math.max(60, H - padT - padB);
    var p = App.platform(state.frame.platform);
    var asp = p.w ? p.w / p.h : aw / ah;
    var w, h;
    if (aw / ah > asp) { h = ah; w = h * asp; } else { w = aw; h = w / asp; }
    w = Math.floor(w); h = Math.floor(h);
    frame.w = w; frame.h = h; frame.aspect = w / h;
    frame.x = Math.round((W - w) / 2); frame.y = Math.round(padT + (ah - h) / 2);
    frameBox.style.left = frame.x + 'px'; frameBox.style.top = frame.y + 'px';
    frameBox.style.width = w + 'px'; frameBox.style.height = h + 'px';
    frame.pr = Math.min(window.devicePixelRatio || 1, COARSE ? 1.5 : 2);
    if (renderer) renderer.setPixelRatio(frame.pr), renderer.setSize(w, h, false);
    var op = Math.min(window.devicePixelRatio || 1, 2);
    overlay.size(Math.round(w * op), Math.round(h * op));
    overlay.render();
    camera.aspect = frame.aspect;
    applyLens();
    App.updateGuides();
    $('frameInfo').textContent = p.group + ', ' + p.name + (p.w ? ' (' + p.w + ' x ' + p.h + ')' : '');
    App.invalidate();
  };

  App.updateGuides = function () {
    var p = App.platform(state.frame.platform);
    $('gridLines').classList.toggle('on', !!state.lens.grid);
    var sz = $('safeZones');
    sz.classList.toggle('on', !!(p.safe && state.frame.safe));
    if (p.safe && !sz.firstChild) {
      sz.innerHTML = '<i style="left:0;right:0;top:0;height:13%"></i><i style="left:0;right:0;bottom:0;height:20%"></i><i style="right:0;top:13%;bottom:20%;width:13%"></i>';
    }
    $('circleGuide').classList.toggle('on', !!p.circle);
    var bs = $('bannerSafe');
    if (p.banner && state.frame.safe) {
      var bw = p.banner.w / p.w, bh = p.banner.h / p.h;
      bs.style.cssText = 'inset:auto;left:' + ((1 - bw) / 2 * 100) + '%;top:' + ((1 - bh) / 2 * 100) + '%;width:' + bw * 100 + '%;height:' + bh * 100 + '%';
      bs.innerHTML = '<b>Safe area</b>'; bs.classList.add('on');
    } else bs.classList.remove('on');
  };

  /* ---------- lens ---------- */
  function applyLens() {
    camera.fov = DP.fovFor(state.lens.mm, frame.aspect);
    camera.aspect = frame.aspect;
    camera.updateProjectionMatrix();
  }
  App.applyLens = applyLens;

  function kelvin(k) {
    var t = k / 100, r, g, b;
    r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = t >= 66 ? 255 : (t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307);
    function c(v) { return Math.max(0, Math.min(255, v)) / 255; }
    return new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
  }
  App.kelvinCss = function (k) { var c = kelvin(k); return '#' + c.getHexString(THREE.SRGBColorSpace); };

  /* ---------- lights ---------- */
  App.applyLight = function () {
    var L = state.light;
    var az = L.az * D2R, el = L.el * D2R;
    var d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    sun.position.copy(sun.target.position).addScaledVector(d, 70);
    sun.color.copy(kelvin(L.k));
    sun.intensity = L.i * Math.PI;
    var ms = SHADOW_SIZES[Math.max(0, Math.min(3, L.soft | 0))];
    if (COARSE) ms = Math.min(ms, 1024);
    if (sun.shadow.mapSize.x !== ms) {
      sun.shadow.mapSize.set(ms, ms);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    hemi.color.set(L.sky); hemi.groundColor.set(L.gnd);
    hemi.intensity = L.fill * Math.PI;
    var sp = L.spot;
    if (spot.visible !== !!sp.on) { spot.visible = !!sp.on; }
    spot.color.set(sp.color);
    spot.intensity = sp.i * Math.PI;
    spot.angle = Math.max(0.1, sp.cone * D2R / 2);
    App.updateSpot();
    App.invalidate();
  };
  App.updateSpot = function () {
    if (!spot.visible) return;
    var sp = state.light.spot;
    var it = App.sel ? findItem(App.sel) : (state.items[0] || null);
    if (sp.at === 'camera') {
      spot.position.copy(camera.position); spot.target.position.set(rig.s.tx, rig.s.ty, rig.s.tz);
    } else if (it) {
      spot.position.set(it.x + 0.4, it.y + 5.2, it.z + 1.6); spot.target.position.set(it.x, it.y + 0.5, it.z);
    } else { spot.position.set(0, 6, 2); spot.target.position.set(0, 0, 0); }
    spot.target.updateMatrixWorld(); spot.updateMatrixWorld();
  };

  /* ---------- sets ---------- */
  var setSeq = 0;
  App.setBackdrop = function (id, color) {
    state.set.id = id; if (color) state.set.color = color;
    var seq = ++setSeq;
    return DP.buildSet(id, state.set.color).then(function (res) {
      if (seq !== setSeq) { res.dispose(); return; }
      if (setObj) { scene.remove(setObj.group); setObj.dispose(); }
      setObj = res; scene.add(res.group);
      if (res.floor) res.floorMat0 = res.floor.material;
      App.applyPhoto();
      App.applyMotion();
      App.invalidate();
    });
  };

  /* ---------- your photo as a backdrop ---------- */
  var photoObj = null, shadowMat = null, photoSeq = 0, photoOff = 0;
  function clearPhoto() {
    if (photoObj) { scene.remove(photoObj.mesh); photoObj.mesh.material.dispose(); photoObj.tex.dispose(); photoObj = null; }
  }
  App.photoAspect = function () { return photoObj ? photoObj.aspect : 1; };
  App.applyPhoto = function () {
    if (!state || !setObj) return Promise.resolve();
    var ph = state.photo, on = state.set.id === 'photo';
    // the floor: paper, an invisible shadow catcher, or gone
    if (setObj.floor) {
      var f = setObj.floor, mode = on ? ph.floor : 'paper';
      if (mode === 'shadow') {
        if (!shadowMat) shadowMat = new THREE.ShadowMaterial({ color: 0x2a2350, opacity: 0.5, depthWrite: false });
        f.material = shadowMat; f.visible = true;
      } else { f.material = setObj.floorMat0; f.visible = mode !== 'hidden'; }
    }
    if (!on || !ph.data) { clearPhoto(); App.invalidate(); return Promise.resolve(); }
    var seq = ++photoSeq;
    function place() {
      var m = photoObj.mesh, H = (ph.flat ? 18 : 12) * ph.size, W = H * photoObj.aspect;
      m.scale.set(W, H, 1);
      if (ph.flat) {
        m.rotation.set(-Math.PI / 2, 0, 0);
        m.position.set(ph.x + photoOff, ph.floor === 'paper' ? 0.006 : -0.012, -(ph.dist - 8) - ph.y);
      } else {
        m.rotation.set(0, 0, 0);
        m.position.set(ph.x + photoOff, 0.3 + ph.y, -ph.dist);
      }
      App.invalidate();
    }
    if (photoObj && photoObj.data === ph.data) { place(); return Promise.resolve(); }
    return DP.loadImage(ph.data).then(function (im) {
      if (seq !== photoSeq) return;
      clearPhoto();
      var t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = DP.maxAniso; t.needsUpdate = true;
      var mat = new THREE.MeshBasicMaterial({ map: t });
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.userData.photo = true;
      scene.add(mesh);
      photoObj = { mesh: mesh, tex: t, data: ph.data, aspect: (im.naturalWidth || 4) / (im.naturalHeight || 3) };
      place();
    }, function () { App.msg('That picture could not be loaded.'); });
  };
  /* a picture from the camera or the library, scaled down to 2048 px */
  App.setPhotoFile = function (file) {
    return new Promise(function (resolve) {
      if (!file || !/^image\//.test(file.type)) { App.msg('Pick a picture file.'); return resolve(false); }
      var fr = new FileReader();
      fr.onload = function () {
        DP.loadImage(fr.result).then(function (im) {
          var w = im.naturalWidth || 1024, h = im.naturalHeight || 768, k = Math.min(1, 2048 / Math.max(w, h));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          state.photo.data = c.toDataURL('image/jpeg', 0.9);
          // start big enough to fill the frame
          var D = rig.s.dist + state.photo.dist, visH = 2 * D * Math.tan(camera.fov * D2R / 2), visW = visH * camera.aspect, asp = w / h;
          state.photo.size = Math.max(0.3, Math.min(3, Math.ceil(Math.max(visH * 1.3, visW * 1.15 / asp) / 12 * 20) / 20));
          state.photo.x = 0; state.photo.y = 0;
          state.photo.name = (file.name || 'Photo').replace(/\.[^.]+$/, '').slice(0, 40) || 'Photo';
          if (state.photo.floor === 'paper') state.photo.floor = 'shadow';
          var go = state.set.id === 'photo' ? Promise.resolve() : App.setBackdrop('photo');
          go.then(function () { return App.applyPhoto(); }).then(function () { App.save(); App.commit(); resolve(true); if (App.ui) App.ui.photoChanged(); });
        }, function () { App.msg('That picture could not be read.'); resolve(false); });
      };
      fr.onerror = function () { App.msg('That picture could not be read.'); resolve(false); };
      fr.readAsDataURL(file);
    });
  };
  App.setBackdropColor = function (hex) {
    state.set.color = hex;
    if (setObj && setObj.setColor) setObj.setColor(hex);
    App.invalidate(); App.save();
  };

  /* ---------- moving backgrounds ---------- */
  var MOTION_V0 = 1.2;          // world units per second for the nearest layer at speed 1
  var motionT = 0, motionSaveT = 0, moving = false;
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  App.reducedMotion = function () { return !!(RM && RM.matches); };
  App.backdrop = function () { return setObj; };
  App.motionOn = function () { return !!(state && state.motion.mode !== 'off'); };
  App.applyMotion = function () {
    if (!state) return;
    var m = state.motion;
    moving = m.mode !== 'off' && m.playing;
    if (setObj && setObj.setMotion) setObj.setMotion(m.mode, m.pos, m.dir);
    // a photo backdrop only takes part in the matte pan
    var off = 0;
    if (state.set.id === 'photo' && m.mode === 'pan') off = m.dir * 3 * Math.sin(m.pos * 0.6 / 3);
    if (off !== photoOff) { photoOff = off; if (photoObj) { photoObj.mesh.position.x = state.photo.x + off; } }
    App.invalidate();
  };
  /* A fixed moment for skit rendering: the motion phase in seconds from the start, at the current speed. No clock involved. */
  App.setBackgroundTime = function (seconds) {
    if (!state) return 0;
    state.motion.pos = (+seconds || 0) * MOTION_V0 * state.motion.speed;
    App.applyMotion();
    return state.motion.pos;
  };
  App.getBackgroundTime = function () { return state ? state.motion.pos / (MOTION_V0 * state.motion.speed) : 0; };
  App.setMotion = function (o) {
    var m = state.motion;
    if (o.mode !== undefined) {
      var was = m.mode;
      m.mode = (o.mode === 'pan' || o.mode === 'loop') ? o.mode : 'off';
      if (m.mode !== 'off' && was === 'off') { m.playing = !App.reducedMotion(); m.pos = 0; }
      if (m.mode === 'off') m.pos = 0;
    }
    if (o.speed !== undefined) m.speed = num(o.speed, 0.5, 0.05, 3);
    if (o.dir !== undefined) m.dir = o.dir > 0 ? 1 : -1;
    if (o.playing !== undefined) m.playing = !!o.playing;
    moving = m.mode !== 'off' && m.playing;
    App.applyMotion(); App.save();
    if (App.ui && App.ui.motionChanged) App.ui.motionChanged();
  };

  /* ---------- items ---------- */
  function findItem(id) { for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i]; return null; }
  App.findItem = findItem;
  App.addItemObj = function (it) {
    return DP.buildItem(it, state.uploads).then(function (o) {
      if (!findItem(it.id)) { o.dispose(); return null; }
      if (App.objs[it.id]) { scene.remove(App.objs[it.id].root); App.objs[it.id].dispose(); }
      App.objs[it.id] = o; scene.add(o.root);
      App.updateRing(); App.invalidate();
      if (App.ui) App.ui.itemsChanged();
      return o;
    }, function () { App.msg('That picture could not be loaded.'); });
  };
  App.removeItem = function (id) {
    var i, o = App.objs[id];
    App.begin();
    for (i = 0; i < state.items.length; i++) if (state.items[i].id === id) { state.items.splice(i, 1); break; }
    if (o) { scene.remove(o.root); o.dispose(); delete App.objs[id]; }
    if (App.sel === id) App.sel = null;
    if (state.lens.focus.mode === 'item' && state.lens.focus.id === id) { state.lens.focus = { mode: 'dist', id: '', dist: App.focusDistance(), point: [0, 1, 0] }; }
    App.updateRing(); App.invalidate(); App.save(); App.commit();
    if (App.ui) App.ui.itemsChanged();
  };
  /* a spot on the floor in front of the middle of the view, a little toward the camera */
  App.floorSpot = function () {
    var q = rig.s, hx = Math.sin(q.yaw), hz = Math.cos(q.yaw);
    var k = rig.mode === 'fly' ? 0 : 1.1;
    var x = q.tx + hx * k, z = q.tz + hz * k;
    if (rig.mode === 'fly') { var d = Math.min(q.dist, 6); x = camera.position.x - hx * d; z = camera.position.z - hz * d; }
    return new THREE.Vector3(x, 0, z);
  };
  App.addItem = function (kind, extra) {
    App.begin();
    var p = App.floorSpot();
    var it = newItem(kind, { x: Math.round(p.x * 20) / 20, z: Math.round(p.z * 20) / 20 });
    // do not stack exactly on another item
    var tries = 0;
    if (kind.indexOf('the-l:') === 0) it.z -= 3;
    while (tries++ < 8 && state.items.some(function (o) { return Math.abs(o.x - it.x) < 0.25 && Math.abs(o.z - it.z) < 0.25; })) { it.x += 0.45; }
    if (extra) for (var k in extra) it[k] = extra[k];
    state.items.push(it);
    App.sel = it.id;
    return App.addItemObj(it).then(function () { App.save(); App.commit(); if (App.ui) { App.ui.itemsChanged(); App.ui.selectionChanged(); } return it; });
  };
  App.duplicateItem = function (id) {
    var src = findItem(id); if (!src) return;
    App.begin();
    var it = JSON.parse(JSON.stringify(src)); it.id = nid('i'); it.x += 0.5; it.z += 0.15;
    if (it.attach) it.attach = it.attach.filter(function (a) { return String(a.id).indexOf('mm-') !== 0; });   // the Movie Maker's own passing bubbles and costumes do not copy
    state.items.push(it); App.sel = it.id;
    return App.addItemObj(it).then(function () { App.save(); App.commit(); if (App.ui) { App.ui.itemsChanged(); App.ui.selectionChanged(); } return it; });
  };
  /* rebuild one item after its picture changed (speech bubble words, for example) */
  App.rebuildItem = function (id) { var it = findItem(id); if (it) return App.addItemObj(it); };

  /* ---- holding and wearing ---- */
  function slotOf(costume) { return costume.slot === 'hand' ? 'handR' : costume.slot; }
  App.attachTo = function (targetId, rec) {
    var t = findItem(targetId); if (!t || !DP.isPuppet(t.kind)) return null;
    t.attach = (t.attach || []).filter(function (a) { return a.slot !== rec.slot; });
    rec.id = rec.id || nid('a'); rec.s = rec.s || 1; rec.r = rec.r || 0; rec.ox = rec.ox || 0; rec.oy = rec.oy || 0;
    t.attach.push(rec);
    App.applyItem(t.id); App.save();
    return rec;
  };
  App.wear = function (targetId, costumeId) {
    var t = findItem(targetId), cs = DP.costumeInfo(costumeId); if (!t || !cs) return;
    var slot = slotOf(cs);
    if (cs.slot === 'hand') { var rOcc = (t.attach || []).filter(function (a) { return a.slot === 'handR'; })[0]; slot = rOcc && rOcc.kind !== 'costume:' + costumeId ? 'handL' : 'handR'; }
    var same = (t.attach || []).filter(function (a) { return a.kind === 'costume:' + costumeId; })[0];
    if (same) { App.detach(targetId, same.id); return; }
    App.attachTo(targetId, { kind: 'costume:' + costumeId, slot: slot });
  };
  App.detach = function (targetId, attId) {
    var t = findItem(targetId); if (!t) return;
    t.attach = (t.attach || []).filter(function (a) { return a.id !== attId; });
    App.applyItem(t.id); App.save();
  };
  /* Give a prop in the scene to a character: the prop becomes part of the character */
  App.giveItem = function (itemId, targetId, slot) {
    var src = findItem(itemId), t = findItem(targetId);
    if (!src || !t || !DP.isPuppet(t.kind) || src.id === t.id) return false;
    var k = src.kind;
    if (!(k.indexOf('symbol:') === 0 || k.indexOf('upload:') === 0 || k.indexOf('costume:') === 0 || k.indexOf('bubble:') === 0)) { App.msg('That can not be held.'); return false; }
    var rec = { kind: k, slot: slot };
    if (k.indexOf('bubble:') === 0) { rec.text = src.text; rec.color = src.color; rec.tail = src.tail; }
    App.attachTo(targetId, rec);
    App.removeItem(itemId); App.select(targetId);
    return true;
  };
  App.letGo = function (targetId, attId) {
    var t = findItem(targetId), o = App.objs[targetId]; if (!t || !o) return;
    var a = (t.attach || []).filter(function (x) { return x.id === attId; })[0]; if (!a) return;
    var w = o.attachWorld(attId), info = DP.kindInfo(a.kind);
    App.detach(targetId, attId);
    if (!info) return;
    var S = DP.PUPPETS[t.kind].size, cs = a.kind.indexOf('costume:') === 0 ? DP.costumeInfo(a.kind.slice(8)) : null;
    var worldH = cs ? S * (cs.hand || 0.6) : (a.kind.indexOf('bubble:') === 0 ? S * 0.6 : S * 0.5);
    var sc = Math.max(0.25, Math.min(3, worldH * (a.s || 1) * t.scale / info.h));
    var extra = { x: w ? w.x : t.x, z: w ? w.z : t.z, y: Math.max(0, (w ? w.y : 0) - info.h * sc * 0.5), scale: sc, yaw: t.yaw };
    if (a.kind.indexOf('bubble:') === 0) { extra.text = a.text; extra.color = a.color; extra.tail = a.tail; extra.y = Math.max(0.6, extra.y); }
    var it = newItem(a.kind, extra);
    state.items.push(it); App.sel = it.id;
    return App.addItemObj(it).then(function () { App.save(); App.commit(); if (App.ui) { App.ui.itemsChanged(); App.ui.selectionChanged(); } });
  };
  App.applyItem = function (id) {
    var it = findItem(id), o = App.objs[id];
    if (it && o) { o.apply(it); if (id === App.sel) App.updateRing(); }
    App.invalidate();
  };
  App.select = function (id) {
    App.sel = id; App.updateRing();
    if (App.ui) App.ui.selectionChanged();
    App.invalidate();
  };
  App.updateRing = function () {
    var it = App.sel && findItem(App.sel), o = it && App.objs[App.sel];
    if (!o || App.ringOff) { ring.visible = false; App.updateHandle(); return; }
    var r = Math.max(0.45, (o.w || 1) * 0.62) * it.scale;
    ring.scale.set(r, r, 1); ring.position.set(it.x, it.y + 0.03, it.z); ring.visible = true;
    ring.userData.r = r;
    App.updateHandle();
  };
  /* the height tab: a small paper tab on the selection ring. Drag it up or down to lift the item. */
  App.updateHandle = function () {
    var hg = $('hgt');
    var it = App.sel && findItem(App.sel);
    if (!hg || !it || !ring.visible || !camera) { if (hg) hg.hidden = true; if (App.onHandles) App.onHandles(null); return; }
    // the tab sits on the right of the ring as the camera sees it
    var cy = rig.s.yaw, rr = ring.userData.r;
    var v = new THREE.Vector3(it.x + Math.cos(cy) * rr, it.y + 0.03, it.z - Math.sin(cy) * rr);
    camera.updateMatrixWorld(true);
    v.project(camera);
    var x = (v.x + 1) / 2 * frame.w, y = (1 - v.y) / 2 * frame.h;
    if (v.z > 1 || x < 14 || y < 14 || x > frame.w - 14 || y > frame.h - 14) { x = Math.max(22, Math.min(frame.w - 22, x)); y = Math.max(22, Math.min(frame.h - 22, y)); }
    hg.hidden = false; hg.style.left = x + 'px'; hg.style.top = y + 'px';
    App.hgtPos = { x: x, y: y };
    updateGive(it);
    if (App.onHandles) App.onHandles(it);
  };
  /* a prop standing near a character gets a small "Give to" button on the picture */
  var giveTarget = null;
  function updateGive(it) {
    var gb = $('giveBtn');
    giveTarget = null;
    if (/^(symbol|upload|costume|bubble):/.test(it.kind)) {
      var best = null, bd = 2.2;
      state.items.forEach(function (o) {
        if (!DP.isPuppet(o.kind)) return;
        var d = Math.hypot(o.x - it.x, o.z - it.z); if (d < bd) { bd = d; best = o; }
      });
      giveTarget = best;
    }
    App.giveTarget = giveTarget;
    if (!gb) return;                     // the photo mode page shows Give in the contextual bar instead
    if (!giveTarget) { gb.hidden = true; return; }
    var o = App.objs[it.id], v = new THREE.Vector3(it.x, it.y + (o ? o.h * it.scale : 1) + 0.15, it.z).project(camera);
    var x = Math.max(60, Math.min(frame.w - 60, (v.x + 1) / 2 * frame.w)), y = Math.max(22, Math.min(frame.h - 22, (1 - v.y) / 2 * frame.h));
    gb.textContent = 'Give to ' + DP.kindInfo(giveTarget.kind).name;
    gb.hidden = false; gb.style.left = x + 'px'; gb.style.top = y + 'px';
  }
  App.giveHeld = function () {
    var it = App.sel && findItem(App.sel); if (!it || !giveTarget) return false;
    var occ = (giveTarget.attach || []).some(function (a) { return a.slot === 'handR'; });
    var name = DP.kindInfo(giveTarget.kind).name;
    if (App.giveItem(it.id, giveTarget.id, occ ? 'handL' : 'handR')) { App.msg('Given to ' + name + '. Find it under Hold.'); return true; }
    return false;
  };
  function wireGive() {
    var gb = $('giveBtn'); if (!gb) return;
    gb.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    gb.addEventListener('click', function (e) {
      e.stopPropagation();
      App.giveHeld();
    });
  }
  function wireHandle() {
    var hg = $('hgt'), st = null;
    hg.addEventListener('pointerdown', function (e) {
      var it = App.sel && findItem(App.sel); if (!it) return;
      e.preventDefault(); e.stopPropagation(); hg.setPointerCapture(e.pointerId);
      camera.updateMatrixWorld(true);
      var a = new THREE.Vector3(it.x, it.y, it.z).project(camera), b = new THREE.Vector3(it.x, it.y + 1, it.z).project(camera);
      var ppu = Math.max(8, Math.abs(b.y - a.y) / 2 * frame.h);
      st = { id: it.id, y: e.clientY, h: it.y, ppu: ppu, pid: e.pointerId };
      hg.classList.add('drag');
    });
    hg.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.pid) return;
      var it = findItem(st.id); if (!it) return;
      if (!st.began) { st.began = true; App.begin(); }
      it.y = Math.max(0, Math.min(8, Math.round((st.h + (st.y - e.clientY) / st.ppu) * 100) / 100));
      App.touch('height', it.id);
      App.applyItem(it.id); App.bump();
      if (App.ui) App.ui.itemMoved();
    });
    function end(e) { if (!st || e.pointerId !== st.pid) return; st = null; hg.classList.remove('drag'); App.save(); App.commit(); }
    hg.addEventListener('pointerup', end); hg.addEventListener('pointercancel', end);
    hg.addEventListener('keydown', function (e) {
      var it = App.sel && findItem(App.sel); if (!it) return;
      var d = e.key === 'ArrowUp' ? 0.1 : (e.key === 'ArrowDown' ? -0.1 : 0);
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      App.begin(); it.y = Math.max(0, Math.min(8, Math.round((it.y + d) * 100) / 100)); App.touch('height', it.id); App.applyItem(it.id); App.save(); App.commit(); if (App.ui) App.ui.itemMoved();
    });
  }
  /* where a screen point lands on the floor (the y = 0 plane), or null when it points above the horizon */
  App.floorPointAt = function (cx, cy) {
    var r = gl.getBoundingClientRect();
    var ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    var pt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt)) return null;
    if (pt.distanceTo(camera.position) > 80) return null;
    return { x: Math.max(-30, Math.min(30, pt.x)), z: Math.max(-30, Math.min(20, pt.z)) };
  };
  function pickAt(cx, cy) {
    var r = gl.getBoundingClientRect();
    var ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    var best = null, bd = Infinity;
    Object.keys(App.objs).forEach(function (id) {
      var o = App.objs[id]; o.root.updateMatrixWorld(true);
      var hits = raycaster.intersectObjects(o.hitMeshes(), false);
      for (var i = 0; i < hits.length; i++) {
        if (DP.maskHit(hits[i])) { if (hits[i].distance < bd) { bd = hits[i].distance; best = id; } break; }
      }
    });
    // photo mode: a near miss still counts (the cutout's box plus a little slop, and the ring of the picked item)
    if (!best && App.pickExtra) best = App.pickExtra(cx, cy);
    return best;
  }
  App.pickAt = pickAt;
  /* what is under the pointer, for tap to focus: a world point */
  function worldPointAt(cx, cy) {
    var r = gl.getBoundingClientRect();
    var ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    var best = null, bd = Infinity;
    var list = [];
    Object.keys(App.objs).forEach(function (id) { App.objs[id].root.updateMatrixWorld(true); list = list.concat(App.objs[id].hitMeshes()); });
    raycaster.intersectObjects(list, false).forEach(function (h) { if (h.distance < bd && DP.maskHit(h)) { bd = h.distance; best = h.point.clone(); } });
    if (photoObj) {
      photoObj.mesh.updateMatrixWorld(true);
      var ph = raycaster.intersectObject(photoObj.mesh, false)[0];
      if (ph && ph.distance < bd) { bd = ph.distance; best = ph.point.clone(); }
    }
    if (setObj) {
      setObj.group.updateMatrixWorld(true);
      var hits = raycaster.intersectObject(setObj.group, true);
      for (var i = 0; i < hits.length; i++) {
        var h = hits[i];
        if (h.distance >= bd) break;
        if (!DP.maskHit(h)) continue;
        bd = h.distance; best = h.point.clone(); break;
      }
    }
    return best;
  }

  /* ---------- focus ---------- */
  App.focusPoint = function () {
    var f = state.lens.focus;
    if (f.mode === 'item') {
      var it = findItem(f.id), o = it && App.objs[f.id];
      if (it && o) return new THREE.Vector3(it.x, it.y + o.h * it.scale * 0.62, it.z);
      return null;
    }
    if (f.mode === 'point') return new THREE.Vector3(f.point[0], f.point[1], f.point[2]);
    return null;
  };
  App.focusDistance = function () {
    var p = App.focusPoint();
    if (!p) return Math.max(0.5, state.lens.focus.dist);
    camera.updateMatrixWorld(true);
    var fw = tmpV.set(0, 0, -1).applyQuaternion(camera.quaternion);
    var d = p.clone().sub(camera.position).dot(fw);
    return Math.max(0.5, d);
  };
  App.setFocusPoint = function (p) {
    state.lens.focus = { mode: 'point', id: '', dist: 5, point: [p.x, p.y, p.z] };
    state.lens.focus.dist = App.focusDistance();
    App.showReticle(); App.invalidate(); App.save();
    if (App.ui) App.ui.cameraChanged();
  };
  App.setFocusDist = function (d) {
    state.lens.focus = { mode: 'dist', id: '', dist: d, point: [0, 1, 0] };
    App.showReticle(); App.invalidate(); App.save();
  };
  App.focusOnItem = function (id) {
    state.lens.focus = { mode: 'item', id: id, dist: 5, point: [0, 1, 0] };
    state.lens.focus.dist = App.focusDistance();
    App.showReticle(); App.invalidate(); App.save();
    if (App.ui) App.ui.cameraChanged();
  };
  var retTimer = 0;
  App.showReticle = function () {
    var el = $('reticle');
    el.classList.add('on'); App.positionReticle();
    clearTimeout(retTimer); retTimer = setTimeout(function () { el.classList.remove('on'); }, 2400);
  };
  App.positionReticle = function () {
    var el = $('reticle'); if (!el.classList.contains('on')) return;
    var p = App.focusPoint(), x = 0.5, y = 0.5;
    if (p) {
      camera.updateMatrixWorld(true);
      var v = p.clone().project(camera);
      x = (v.x + 1) / 2; y = (1 - v.y) / 2;
    }
    el.style.left = (x * frame.w) + 'px'; el.style.top = (y * frame.h) + 'px';
  };

  /* ---------- drawing ---------- */
  App.invalidate = function () { dirty = true; };
  /* An edit is: App.begin() before the first change, App.touch(what, id) for each thing that changed, App.commit() when it is done.
     Photo mode's edit.js turns commit into an undo step. The Movie Maker turns begin into its undo step and commit into keys at the playhead. */
  App.begin = function () {};
  App.touch = function (what, id) { var t = App.touched, k = id || App.sel; if (!k) return; (t[k] = t[k] || {})[what] = true; };
  App.touched = {};
  App.commit = function () {};          // edit.js replaces this with the undo history push
  App.commitSoon = function () { clearTimeout(App._ct); App._ct = setTimeout(function () { App.commit(); }, 500); };
  App.bump = function () {
    interactive = true; dirty = true;
    clearTimeout(interTimer);
    interTimer = setTimeout(function () { interactive = false; dirty = true; }, 220);
  };

  function lensParams(w, h, taps, samples) {
    var s = DP.sensorFor(w / h);
    return {
      width: w, height: h, samples: samples, taps: taps,
      focalMM: state.lens.mm, fnum: state.lens.fnum, sensorH: s.h, unitMM: UNIT_MM,
      focus: App.focusDistance(), exposure: state.lens.exposure, look: state.look,
      clear: setObj ? setObj.sky : 0xfbf6ea, maxBlur: 0.045
    };
  }

  function renderPreview() {
    if (!renderer || !setObj) return;
    applyLens();
    rig.apply();
    App.updateSpot();
    var w = renderer.domElement.width, h = renderer.domElement.height;
    var taps = (interactive || moving) ? (COARSE ? 14 : 22) : (COARSE ? 36 : 56);
    var p = lensParams(w, h, taps, 4);
    p.toScreen = true; p.seed = 0;
    post.render(scene, camera, p);
    App.positionReticle();
    App.updateHandle();
    if (App.ui && App.ui.afterRender) App.ui.afterRender();
  }

  function loop(t) {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    var dt = Math.min(0.1, (t - lastT) / 1000 || 0.016); lastT = t;
    if (rig && rig.mode === 'fly') {
      if (rig.update(dt)) { App.bump(); if (App.ui) App.ui.cameraMoved(); }
    }
    var mo = state && state.motion;
    if (mo && mo.mode !== 'off' && mo.playing && setObj && !document.hidden && !App._freeze) {
      var fstep = COARSE ? 33 : 16;
      if (!motionT) motionT = t;
      if (t - motionT >= fstep - 1) {
        var mdt = Math.min(0.1, (t - motionT) / 1000); motionT = t;
        mo.pos += mdt * MOTION_V0 * mo.speed;
        if (Math.abs(mo.pos) > 100000) mo.pos = 0;
        App.applyMotion();
        if (t - motionSaveT > 3000) { motionSaveT = t; App.save(); }
      }
    } else motionT = 0;
    if (dirty) { dirty = false; renderPreview(); }
  }

  /* render at any size into a canvas (capture, thumbnails). withOverlay draws stickers and frame on top. */
  App.renderToCanvas = function (w, h, opts) {
    opts = opts || {};
    var prevRing = ring.visible, prevAspect = camera.aspect, prevEd = App.editorLayer ? App.editorLayer.visible : false;
    ring.visible = false; if (App.editorLayer) App.editorLayer.visible = false;
    var samples = w * h > 2700000 ? 0 : 4;
    DP.setA2C(samples > 0);
    camera.aspect = w / h; camera.fov = DP.fovFor(state.lens.mm, w / h); camera.updateProjectionMatrix();
    rig.apply(); App.updateSpot();
    var p = lensParams(w, h, opts.taps || 80, samples);
    p.toScreen = false; p.seed = 3;
    var buf = post.render(scene, camera, p);
    ring.visible = prevRing; if (App.editorLayer) App.editorLayer.visible = prevEd; DP.setA2C(true);
    camera.aspect = prevAspect; applyLens();
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), row = w * 4, y;
    for (y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    ctx.putImageData(img, 0, 0);
    if (opts.overlay !== false) overlay.paint(ctx, w, h);
    post.free();
    dirty = true;
    return cv;
  };

  App.exportSize = function () {
    var p = App.platform(state.frame.platform), w, h;
    if (p.w) { w = p.w; h = p.h; }
    else { var long = 1600; if (frame.w >= frame.h) { w = long; h = Math.round(long * frame.h / frame.w); } else { h = long; w = Math.round(long * frame.w / frame.h); } }
    var sc = state.frame.scale || 1;
    w *= sc; h *= sc;
    var cap = 4096, m = Math.max(w, h);
    if (m > cap) { w = w * cap / m; h = h * cap / m; }
    return { w: Math.round(w), h: Math.round(h) };
  };

  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  App.takePhoto = function () {
    var btn = $('shutter'); btn.disabled = true;
    App._freeze = true; App.applyMotion();     // the photo is exactly the frame that is showing
    var fl = $('flash');
    if (!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches)) { fl.classList.add('go'); setTimeout(function () { fl.classList.remove('go'); }, 110); }
    App.msg('Taking photo...', 6000);
    setTimeout(function () {
      var sz = App.exportSize(), cv;
      try { cv = App.renderToCanvas(sz.w, sz.h, { taps: 88 }); }
      catch (e) { App._freeze = false; btn.disabled = false; App.msg('The photo could not be made at this size. Try the 1x size.', 6000); return; }
      cv.toBlob(function (blob) {
        App._freeze = false;
        btn.disabled = false;
        $('msg').classList.remove('on');
        if (!blob) { App.msg('The photo could not be saved.'); return; }
        var name = 'dibs-' + state.frame.platform + '-' + stamp() + '.png';
        var th = DP.thumb(cv, 220);
        var rec = { id: nid('p'), time: Date.now(), blob: blob, thumb: th, name: name, w: sz.w, h: sz.h };
        DP.Store.put('roll', rec).then(function () { return DP.Store.all('roll'); }).then(function (all) {
          all.sort(function (a, b) { return b.time - a.time; });
          all.slice(12).forEach(function (o) { DP.Store.del('roll', o.id); });
          if (App.ui) App.ui.rollChanged();
        });
        App.showResult(rec);
      }, 'image/png');
    }, 30);
  };

  /* ---------- scene save and load ---------- */
  App.serialize = function () {
    var s = JSON.parse(JSON.stringify({ v: 1, name: state.name, set: state.set, items: state.items, uploads: state.uploads, lens: state.lens, light: state.light, look: state.look, motion: state.motion, stickers: state.stickers, frame: state.frame, photo: state.photo }));
    s.cam = rig.get();
    return s;
  };
  App.save = function () {
    if (App.noAutosave) return;   // the movie maker keeps its own saves and must not touch the photo mode autosave
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var s = App.serialize();
      DP.Store.put('auto', { id: 'current', time: Date.now(), data: s });
    }, 700);
  };
  window.addEventListener('pagehide', function () { if (state && !App.noAutosave) DP.Store.put('auto', { id: 'current', time: Date.now(), data: App.serialize() }); });

  App.loadState = function (raw) {
    var s = App.clean(raw);
    DP.craft.on = s.look.craft !== false;
    if (App.reducedMotion()) s.motion.playing = false;   // people who ask for less motion start paused
    // clear
    Object.keys(App.objs).forEach(function (id) { scene.remove(App.objs[id].root); App.objs[id].dispose(); });
    App.objs = {}; App.sel = null;
    state = App.state = s;
    rig.set(s.cam);
    overlay.st = s; overlay.selected = null;
    applyLens();
    App.layout();
    App.applyLight();
    var jobs = [App.setBackdrop(s.set.id, s.set.color)];
    s.items.forEach(function (it) { jobs.push(App.addItemObj(it)); });
    if (App.ui) App.ui.stateLoaded();
    return Promise.all(jobs).then(function () { App.applyMotion(); App.updateRing(); App.invalidate(); if (App.ui) { App.ui.itemsChanged(); App.ui.stateLoaded(); } if (App.onLoaded) App.onLoaded(); });
  };

  /* draw every picture again from the scene, after the browser threw the graphics away */
  App.rebuild = function () {
    Object.keys(App.objs).forEach(function (id) { scene.remove(App.objs[id].root); App.objs[id].dispose(); });
    App.objs = {};
    var jobs = [App.setBackdrop(state.set.id)];
    state.items.forEach(function (it) { jobs.push(App.addItemObj(it)); });
    return Promise.all(jobs).then(function () { App.applyMotion(); App.updateRing(); App.invalidate(); });
  };

  /* Crafty or Clean: everything handmade (cardboard edges, rough cut edges, curl, brads, tape, glue tabs, torn tops) is built or left out */
  App.setCraft = function (on) {
    on = !!on;
    if (state.look.craft === on && DP.craft.on === on) return Promise.resolve();
    state.look.craft = on; DP.craft.on = on;
    var jobs = [App.setBackdrop(state.set.id)];
    state.items.forEach(function (it) { jobs.push(App.addItemObj(it)); });
    return Promise.all(jobs).then(function () { App.applyMotion(); App.updateRing(); App.invalidate(); App.save(); if (App.ui) App.ui.itemsChanged(); });
  };

  /* ---------- boot ---------- */
  function wirePointer() {
    var E = function () { return App.edit && App.edit.on ? App.edit : null; };
    var hooks = {
      pick: function (cx, cy) { var id = pickAt(cx, cy); if (id && App.edit) { App.wasQuiet = !!App.edit.quiet; App.edit.quiet = false; } return id; },
      drag: dragHandler,
      press: function (e) { var ed = E(); return ed ? ed.press(e) : null; },
      longpress: function (id) { var ed = E(); if (ed) ed.longPress(id); },
      gesture: function (phase, a, b) { var ed = E(); return ed ? ed.gesture(phase, a, b) : false; },
      altTurn: function (phase, dx) { var ed = E(); return ed ? ed.altTurn(phase, dx) : false; },
      wheelItem: function (e) { var ed = E(); return ed ? ed.wheelItem(e) : false; },
      tap: function (cx, cy, picked) {
        if (App.tapFocus) {
          var p = worldPointAt(cx, cy);
          if (p) { App.setFocusPoint(p); App.tapFocus = false; $('msg').classList.remove('on'); if (App.ui) App.ui.tapFocusChanged(); }
          else App.msg('Tap on the scene to pick what is sharp.');
          return;
        }
        if (overlay.selected) overlay.select(null);
        var was = App.wasSelected; App.wasSelected = false;
        if (!picked) App.select(null);
        if (App.ui && App.ui.pictureTapped) App.ui.pictureTapped(picked, was);
      },
      changed: function (moving) { if (moving) { App.bump(); App.save(); if (App.ui) App.ui.cameraMoved(); } else { App.invalidate(); App.save(); } },
      height: function () { return frame.h; }
    };
    // Draw path (movie maker): while App.drawHook is set, one finger or the mouse traces the floor and the camera stays still.
    // These listeners come first, so nothing else sees the pointer.
    var drawPtr = null;
    ov.addEventListener('pointerdown', function (e) {
      if (!App.drawHook) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (drawPtr !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drawPtr = e.pointerId;
      try { ov.setPointerCapture(e.pointerId); } catch (x) {}
      App.drawHook.start(App.floorPointAt(e.clientX, e.clientY));
    });
    ov.addEventListener('pointermove', function (e) {
      if (!App.drawHook) return;
      e.stopImmediatePropagation();
      if (e.pointerId === drawPtr) App.drawHook.move(App.floorPointAt(e.clientX, e.clientY));
    });
    function drawUp(e) {
      if (!App.drawHook) { drawPtr = null; return; }
      e.stopImmediatePropagation();
      if (e.pointerId === drawPtr) { drawPtr = null; App.drawHook.end(e.type === 'pointercancel'); }
    }
    ov.addEventListener('pointerup', drawUp); ov.addEventListener('pointercancel', drawUp);
    ov.addEventListener('wheel', function (e) { if (App.drawHook) { e.stopImmediatePropagation(); e.preventDefault(); } }, { passive: false });
    // stickers get the pointer first
    var stickerPtrs = {};
    ov.addEventListener('pointerdown', function (e) {
      if (overlay.pointerDown(e, ov.getBoundingClientRect())) {
        stickerPtrs[e.pointerId] = 1; ov.setPointerCapture(e.pointerId); e.stopImmediatePropagation(); e.preventDefault();
      }
    });
    ov.addEventListener('pointermove', function (e) { if (stickerPtrs[e.pointerId]) { overlay.pointerMove(e, ov.getBoundingClientRect()); e.stopImmediatePropagation(); } });
    function up(e) { if (stickerPtrs[e.pointerId]) { delete stickerPtrs[e.pointerId]; overlay.pointerUp(e); e.stopImmediatePropagation(); } }
    ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
    new DP.Gestures(ov, rig, hooks);
  }

  var dragState = null;
  function dragHandler(phase, id, cx, cy) {
    var it = findItem(id); if (!it && phase !== 'end') return;
    function planePoint() {
      var r = gl.getBoundingClientRect();
      var ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      camera.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      var pt = new THREE.Vector3();
      return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -it.y), pt) ? pt : null;
    }
    if (phase === 'start') {
      App.wasSelected = App.sel === id;
      if (App.sel !== id) App.select(id);
      var p = planePoint();
      dragState = p ? { ox: it.x - p.x, oz: it.z - p.z, x0: it.x, z0: it.z, moved: false } : null;
      if (App.edit && App.snap) App.edit.grid(it);
    } else if (phase === 'move' && dragState) {
      var q = planePoint(); if (!q) return;
      var nx = Math.max(-30, Math.min(30, q.x + dragState.ox)), nz = Math.max(-30, Math.min(20, q.z + dragState.oz));
      if (App.snap) { nx = Math.round(nx * 4) / 4; nz = Math.round(nz * 4) / 4; }   // snapping to a 0.25 grid
      if (!dragState.moved) App.begin();
      App.touch('pos', id);
      it.x = nx; it.z = nz;
      dragState.moved = true;
      App.applyItem(id); App.bump();
      if (App.edit && App.snap) App.edit.grid(it);
      if (App.ui) App.ui.itemMoved();
    } else if (phase === 'end') {
      var mv = dragState && dragState.moved;
      dragState = null; App.save();
      if (App.edit) App.edit.grid(null);
      if (mv) App.commit();
    }
  }

  /* ---------- after a crash ----------
     Safari closes a page that uses too much memory without telling it, and the autosave would open the same scene again and crash again.
     So the page leaves a mark while it is open and clears it when it is closed or put away. A mark that is still there means a crash:
     the first time everything is drawn with smaller pictures (for a week), the next time in a row the scene is put in the saved scenes and a
     small scene opens instead. */
  var OPEN_KEY = 'dibs-photo-open', WEEK = 7 * 864e5;
  function crashCheck() {
    var m = {}, n = 0;
    try { m = JSON.parse(localStorage.getItem(OPEN_KEY)) || {}; } catch (e) {}
    if (m.open) { n = (m.crashes | 0) + 1; m.small = Date.now(); }
    m.crashes = n;
    function mark(open) { m.open = open; try { localStorage.setItem(OPEN_KEY, JSON.stringify(m)); } catch (e) {} }
    mark(!document.hidden);
    document.addEventListener('visibilitychange', function () { mark(!document.hidden); });
    window.addEventListener('pagehide', function () { mark(false); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) mark(true); });
    if (m.small && Date.now() - m.small < WEEK) DP.useSmallPictures();
    App.settled = function () { setTimeout(function () { m.crashes = 0; mark(!document.hidden); }, 20000); };
    return n;
  }
  /* keep the scene that crashed under a name, then open the small one. If it cannot be kept, the autosave is left alone. */
  function rescue(rec) {
    if (!rec || !rec.data) return Promise.resolve(starterScene());
    var d = new Date(rec.time || Date.now()), name = 'Rescued scene, ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    var id = 'rescued-' + (rec.time || 0);
    return DP.Store.put('scenes', { id: id, name: name, updated: Date.now(), thumb: '', data: rec.data }).then(function () { return DP.Store.get('scenes', id); }).then(function (ok) {
      if (!ok) App.noAutosave = true;
      App.rescued = ok ? name : '';
      return starterScene();
    });
  }

  /* opts (all optional, used by the movie maker): noAutosave, initial = a function that returns a scene or a promise of one */
  App.boot = function (opts) {
    opts = opts || {};
    if (opts.noAutosave) App.noAutosave = true;
    var crashes = opts.noAutosave ? 0 : crashCheck();
    if (!initGL()) { return; }
    overlay = App.overlay = new DP.Overlay(ov, { stickers: [], frame: {}, uploads: {} }, {
      changed: function () { App.save(); },
      committed: function () { App.save(); App.commit(); if (App.ui) App.ui.stickersChanged(); },
      selected: function (id) { if (App.ui) App.ui.stickerSelected(id); }
    });
    DP.onOverlayAssets = function () { overlay.render(); };
    DP.onChange = function () { App.invalidate(); };
    wirePointer(); wireHandle(); wireGive();
    state = App.state = starterScene();
    overlay.st = state;
    var ro = window.ResizeObserver ? new ResizeObserver(function () { App.layout(); }) : null;
    if (ro) ro.observe(stage); else window.addEventListener('resize', App.layout);
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp);
    requestAnimationFrame(loop);

    var fontsP = (document.fonts && document.fonts.load) ? Promise.all([document.fonts.load('700 20px Lexend'), document.fonts.load('400 16px Lexend')]).catch(function () {}) : Promise.resolve();
    fontsP.then(function () { return opts.initial ? opts.initial() : DP.Store.get('auto', 'current'); }).then(function (rec) {
      if (opts.initial) return rec || starterScene();
      if (crashes > 1) return rescue(rec);
      return rec && rec.data ? rec.data : starterScene();
    }).then(function (raw) {
      return App.loadState(raw);
    }).then(function () {
      if (App.ui) App.ui.ready();
      document.body.setAttribute('data-ready', '1');
      overlay.render();
      if (App.settled) App.settled();
      if (crashes > 1) App.msg(App.noAutosave ? 'Photo mode kept crashing on your last scene, so this is a small one. Your scene is untouched. Changes here are not saved.' : (App.rescued ? 'Photo mode kept crashing on your last scene. It is safe under Save as "' + App.rescued + '".' : 'Photo mode kept crashing, so this is a small scene.'), 15000);
      else if (crashes) App.msg('Photo mode crashed last time, so pictures are a little softer for now. Your scene is safe.', 9000);
    }).catch(function (e) {
      console.warn('boot', e);
      return App.loadState(starterScene()).then(function () { document.body.setAttribute('data-ready', '1'); });
    });
  };

  /* ---------- keyboard ---------- */
  function typing(e) { var t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) && t.type !== 'range'; }
  function onKey(e) {
    if (typing(e)) return;
    if (App.keysOff) return;    // the movie maker has its own keys
    if ((e.ctrlKey || e.metaKey) && !e.altKey && App.edit && App.edit.on && !document.querySelector('.modal:not([hidden])')) {
      var ck = e.key.toLowerCase();
      if (ck === 'z') { if (e.shiftKey) App.edit.redo(); else App.edit.undo(); e.preventDefault(); return; }
      if (ck === 'y') { App.edit.redo(); e.preventDefault(); return; }
      if (ck === 'd') { if (App.sel) App.duplicateItem(App.sel); e.preventDefault(); return; }
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === 'escape') { if (App.ui) App.ui.closeModals(); return; }
    if (document.querySelector('.modal:not([hidden])')) return;
    if (rig.mode === 'fly' && 'wasdqe'.indexOf(k) >= 0 && k.length === 1) { rig.keys[k] = true; rig.keys.shift = e.shiftKey; e.preventDefault(); return; }
    if (k === 'delete' || k === 'backspace') {
      if (overlay.selected) { overlay.remove(overlay.selected); e.preventDefault(); return; }
      if (e.target && e.target.type === 'range') return;
      if (App.sel) { App.removeItem(App.sel); e.preventDefault(); }
      return;
    }
    if (k.indexOf('arrow') === 0) {
      var step = e.shiftKey ? 0.5 : 0.1;
      if (e.target && e.target.type === 'range') return;
      var it = App.sel && findItem(App.sel);
      if (it) {
        var yaw = rig.s.yaw, fwd = [-Math.sin(yaw), -Math.cos(yaw)], right = [Math.cos(yaw), -Math.sin(yaw)];
        var dx = 0, dz = 0;
        if (k === 'arrowleft') { dx -= right[0]; dz -= right[1]; } if (k === 'arrowright') { dx += right[0]; dz += right[1]; }
        if (k === 'arrowup') { dx += fwd[0]; dz += fwd[1]; } if (k === 'arrowdown') { dx -= fwd[0]; dz -= fwd[1]; }
        it.x = Math.round((it.x + dx * step) * 100) / 100; it.z = Math.round((it.z + dz * step) * 100) / 100;
        App.begin(); App.touch('pos', it.id); App.applyItem(it.id); App.save(); App.commitSoon(); if (App.ui) App.ui.itemMoved();
      } else {
        if (k === 'arrowleft') rig.rotate(-14, 0); if (k === 'arrowright') rig.rotate(14, 0);
        if (k === 'arrowup') rig.rotate(0, -14); if (k === 'arrowdown') rig.rotate(0, 14);
        App.bump(); App.save();
      }
      e.preventDefault();
    } else if (k === '+' || k === '=') { rig.dolly(0.1); App.bump(); }
    else if (k === '-') { rig.dolly(-0.1); App.bump(); }
  }
  function onKeyUp(e) {
    var k = e.key.toLowerCase();
    if (rig && rig.keys[k]) rig.keys[k] = false;
    if (k === 'shift') rig.keys.shift = false;
  }

  window.addEventListener('DOMContentLoaded', function () { /* ui.js starts boot */ });
})();
