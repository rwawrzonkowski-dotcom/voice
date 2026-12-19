/* DIBS Episodes: the Pocket tab. Bring pictures in from Procreate Pocket (PSD with layers, PNG, JPEG, GIF, numbered PNG frames), see what each layer will be used for
   and change it, keep them in the episode, and send frames, storyboards, set kits and pictures back to Pocket. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, UI = EP.ui, S = EP.S, PP = window.PP, esc = EP.esc;
  var pending = null, busy = false;

  function opt(v, label, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function thumbOf(cv, w) { var k = Math.min(1, w / Math.max(cv.width, cv.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(cv.width * k)); c.height = Math.max(1, Math.round(cv.height * k)); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); return c.toDataURL('image/png'); }
  function sizeOf() { return PP.sizeFor(S.ep.aspect); }
  function nowShot() {
    var lay = EP.layout(), i = EP.run.itemAt(lay, S.T); if (i < 0) return null;
    var it = lay.items[i]; return { shot: it.shot, t: Math.max(0, Math.min(it.dur - 1 / 30, S.T - it.start)), item: it };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function bringIn(files) {
    if (busy) return; busy = true; UI.say('Reading ' + files.length + ' file' + (files.length > 1 ? 's' : '') + '...');
    EP.assets.readFiles(files).then(function (r) {
      busy = false;
      r.items.forEach(function (it) { it.thumb = thumbOf(it.canvas, 160); });
      pending = r;
      UI.say(r.items.length ? 'Found ' + r.items.length + ' picture' + (r.items.length > 1 ? 's' : '') + '. Check what each one is for, then add them.' : 'No pictures were found in those files.', !r.items.length);
      if (S.tab !== 'pocket') UI.setTab('pocket'); else UI.refreshPanel(true);
    }, function (e) { busy = false; UI.say('Could not read that: ' + (e && e.message || e), true); });
  }
  UI.bringIn = bringIn;

  function sendPsd(blob, name) { EP.download(blob, name); UI.say('Made ' + name + ' (' + EP.bytesText(blob.size) + '). Send it to your iPad or iPhone with AirDrop, or put it in Files, then open it in Procreate Pocket.'); }
  function notesFor(e) { var sh = e.shot; return 'Shot ' + (e.si + 1) + '.' + (e.hi + 1) + (sh.name ? ': ' + sh.name : '') + '\n' + (sh.source === 'script' ? sh.script : '') + (sh.note ? '\n' + sh.note : '') + '\n' + sh.dur.toFixed(1) + ' seconds'; }
  function frameCanvas(shot, w, h, t) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    return EP.run.prepare(shot).then(function (rt) { var lc = PP.layerCache; PP.layerCache = null; try { EP.run.drawShot(cv.getContext('2d'), w, h, shot, rt, t == null ? Math.min(0.5, rt.dur / 2) : t); } finally { PP.layerCache = lc; } return cv; });
  }
  UI.panels.pocket = {
    render: function () {
      var ep = S.ep, h = '<h3>Bring pictures in from Pocket</h3>';
      h += '<div class="row"><button type="button" class="btn primary" data-a="bring">Bring in pictures</button></div><p class="help">PSD (with layers), PNG, JPEG or GIF. You can also drop files on this page. Several numbered PNGs (spark1.png, spark2.png ...) become one moving effect.</p>';
      if (pending) {
        h += '<div class="pkg">';
        pending.items.forEach(function (it, i) {
          h += '<div class="pk pend"><img alt="" src="' + it.thumb + '"><b title="' + esc(it.from || it.name) + '">' + esc(it.name) + '</b>' + (it.frames ? '<span class="help">' + it.frames.length + ' pictures, moving</span>' : '') +
            '<select class="field" data-f="use" data-v="' + i + '" aria-label="What is ' + esc(it.name) + ' for?">' + EP.assets.USES.map(function (u) { return opt(u[0], u[1], it.use === u[0]); }).join('') + '</select>' +
            (it.use === 'prop' ? '<select class="field" data-f="layer" data-v="' + i + '" aria-label="Where the prop goes">' + [['back', 'Behind the puppets'], ['middle', 'Beside the puppets'], ['front', 'In front']].map(function (u) { return opt(u[0], u[1], it.layer === u[0]); }).join('') + '</select>' : '') +
            (it.use === 'fx' ? '<select class="field" data-f="blend" data-v="' + i + '" aria-label="Blend">' + EP.BLENDS.map(function (b) { return opt(b, { normal: 'Normal', screen: 'Screen (glow)', multiply: 'Multiply (shade)', add: 'Add (bright)' }[b], it.blend === b); }).join('') + '</select>' : '') +
            (it.note ? '<p class="note">' + esc(it.note) + '</p>' : '') + '</div>';
        });
        h += '</div>';
        if (pending.notes.length) h += '<ul class="warns">' + pending.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
        var n = pending.items.filter(function (it) { return it.use !== 'skip'; }).length;
        h += '<div class="row" style="margin-top:8px"><button type="button" class="btn primary" data-a="keep"' + (n ? '' : ' disabled') + '>Add ' + n + ' to the episode</button><button type="button" class="btn" data-a="clear">Throw these away</button></div><p class="help">Backdrops, floors and props go into the shot you picked (' + (EP.curShot() ? 'shot ' + (EP.curShot().si + 1) + '.' + (EP.curShot().hi + 1) : 'none picked') + '). Effects go over it. Storyboard pictures become new shots.</p>';
      }
      var keys = Object.keys(ep.assets).filter(function (k) { return ep.assets[k].kind !== 'audio' && ep.assets[k].kind !== 'take'; });
      h += '<h3>Pictures in this episode</h3>';
      if (!keys.length) h += '<p class="help">None yet.</p>';
      else {
        h += '<div class="pkg">';
        keys.forEach(function (k) {
          var a = ep.assets[k], rec = EP.assets.get(k), th = rec ? thumbOf(EP.assets.firstFrame(k, 160), 160) : '';
          var kinds = { backdrop: 'Backdrop', floor: 'Floor', prop: 'Prop', fx: 'Effect', board: 'Storyboard', image: 'Picture' };
          h += '<div class="pk">' + (th ? '<img alt="" src="' + th + '">' : '<img alt="">') + '<b title="' + esc(a.name) + '">' + esc(a.name) + '</b><span class="help">' + kinds[a.kind] + (a.frames > 1 ? ', moving' : '') + '</span>' +
            '<button type="button" class="btn" data-a="asbg" data-v="' + k + '">Use as backdrop</button><button type="button" class="btn" data-a="asfloor" data-v="' + k + '">Use as floor</button><button type="button" class="btn" data-a="asprop" data-v="' + k + '">Add as prop</button><button type="button" class="btn" data-a="asfx" data-v="' + k + '">Add as effect</button><button type="button" class="btn" data-a="asboard" data-v="' + k + '">Make a storyboard shot</button><button type="button" class="btn" data-a="aspng" data-v="' + k + '">Send to Pocket (PNG)</button><button type="button" class="btn" data-a="asdel" data-v="' + k + '">Delete</button></div>';
        });
        h += '</div>';
      }
      h += '<h3>Send to Pocket</h3><div class="row"><button type="button" class="btn" data-a="sendframe">This frame as a layered PSD</button><button type="button" class="btn" data-a="sendboard">Storyboard PSD for this shot</button><button type="button" class="btn" data-a="sendboards">Storyboard PSDs for all shots (zip)</button><button type="button" class="btn" data-a="sendkit">Set kit PSD</button></div>';
      h += '<div class="howto"><h4>How to move things</h4><ul><li><b>Pocket to here:</b> in Procreate Pocket tap Share, choose PSD (that keeps the layers), then AirDrop it to this computer or save it in Files. Drop the file on this page or press Bring in pictures.</li><li><b>Here to Pocket:</b> press one of the Send buttons, then AirDrop the file to your iPhone or put it in iCloud Drive. Open it in Pocket from Files.</li></ul>' +
        '<h4>Name your layers in Pocket like this</h4><ul><li><code>BG</code> a backdrop (the wall)</li><li><code>FLOOR</code> a floor</li><li><code>PROP bench</code> a prop. Add <code>@back</code> to put it behind the puppets or <code>@front</code> in front. <code>PROP bench @front</code></li><li><code>FX sparkles</code> an effect over the picture</li><li><code>BOARD</code> a storyboard picture, which becomes a shot</li></ul><p class="help" style="margin:4px 0 0">Any other name: you are asked what it is for.</p></div>';
      return h;
    },
    after: function () {},
    act: function (a, el) {
      var v = el.getAttribute('data-v'), c = EP.curShot(), sh = c && c.shot, ep = S.ep;
      if (a === 'bring') UI.pickFile('fPocket', bringIn);
      else if (a === 'clear') { pending = null; UI.refreshPanel(true); }
      else if (a === 'keep') {
        var items = pending.items.filter(function (it) { return it.use !== 'skip'; });
        EP.assets.commit(items).then(function (done) { pending = null; UI.say('Added: ' + done.join(', ') + '.'); EP.emit('assets'); UI.redraw(); }, function (e) { UI.say('Could not add them: ' + (e && e.message || e), true); });
      }
      else if (a === 'asbg' && sh) { EP.checkpoint(); EP.assets.useBackdrop(sh, v).then(function () { S.changed = true; EP.run.changed(); EP.emit('edit'); UI.say('Backdrop set for this shot.'); }); }
      else if (a === 'asfloor' && sh) { EP.checkpoint(); EP.assets.useFloor(sh, v).then(function () { S.changed = true; EP.run.changed(); EP.emit('edit'); UI.say('Floor set for this shot.'); }); }
      else if (a === 'asprop' && sh) { EP.checkpoint(); EP.assets.addProp(sh, v).then(function () { S.changed = true; EP.run.changed(); EP.emit('edit'); UI.say('Prop added to this shot\'s set. Save the set in the Shot tab to use it in Puppet Studio too.'); }); }
      else if (a === 'asfx' && sh) EP.edit(function () { EP.assets.addOverlay(sh, v, { blend: ep.assets[v].name.toLowerCase().indexOf('glow') >= 0 ? 'screen' : 'normal' }); });
      else if (a === 'asboard') EP.edit(function (e2) { var s = EP.assets.newBoardShot(v, ep.assets[v].name), sc = c ? c.scene : e2.scenes[e2.scenes.length - 1], at = c ? sc.shots.indexOf(c.shot) + 1 : sc.shots.length; sc.shots.splice(at, 0, s); S.sel = s.id; });
      else if (a === 'aspng') { var b = S.blobs[v]; if (b) { EP.download(b, EP.slug(ep.assets[v].name) + '.png'); UI.say('Saved the picture' + (ep.assets[v].frames > 1 ? ' as a sheet of its pictures in a grid (Pocket takes PNG; the frames are side by side)' : '') + '.'); } }
      else if (a === 'asdel') UI.ask('Delete this picture?', 'Shots that use it will show nothing there.', 'Delete').then(function (ok) { if (ok) EP.edit(function (e2) { delete e2.assets[v]; EP.shotList(e2).forEach(function (e) { e.shot.overlays = e.shot.overlays.filter(function (o) { return o.asset !== v; }); if (e.shot.board === v) e.shot.board = ''; }); delete S.blobs[v]; }); });
      else if (a === 'sendframe') {
        var cur = nowShot(); if (!cur) return; var sz = sizeOf(), w = sz.w, hh = sz.h;
        if (cur.shot.source === 'board') { frameCanvas(cur.shot, w, hh, 0).then(function (cv) { return EP.psd.write(EP.psd.storyboardDoc(cv, notesFor(cur.item), w, hh)); }).then(function (b) { sendPsd(b, EP.slug(ep.name) + '-frame.psd'); }); return; }
        UI.say('Making the layered picture...');
        EP.run.prepare(cur.shot).then(function (rt) {
          var f = EP.run.frameState(cur.shot, rt, cur.t);
          return EP.psd.frameDoc({ set: cur.shot.set, frame: f, w: w, h: hh });
        }).then(function (doc) { sendPsd(EP.psd.write(doc), EP.slug(ep.name) + '-frame-' + EP.fmt(S.T).replace(':', 'm') + 's.psd'); }, function (e) { UI.say('Could not make the PSD: ' + (e && e.message || e), true); });
      }
      else if (a === 'sendboard') {
        var cu = nowShot(); if (!cu) return; var z2 = sizeOf();
        frameCanvas(cu.shot, z2.w, z2.h).then(function (cv) { var e = EP.findShot(cu.shot.id); return EP.psd.write(EP.psd.storyboardDoc(cv, notesFor(e), z2.w, z2.h)); }).then(function (b) { sendPsd(b, EP.slug(ep.name) + '-storyboard.psd'); }, function (e) { UI.say('Could not make the PSD: ' + (e && e.message || e), true); });
      }
      else if (a === 'sendboards') {
        var z3 = sizeOf(), zb = SK_zip(), list = EP.shotList(), i = 0;
        UI.say('Making ' + list.length + ' storyboard pictures...');
        (function next() {
          if (i >= list.length) return null;
          var e = list[i++];
          return frameCanvas(e.shot, z3.w, z3.h).then(function (cv) { return zb.add(pad(e.si + 1) + '-' + pad(e.hi + 1) + '-' + EP.slug(e.shot.name || 'shot') + '.psd', EP.psd.write(EP.psd.storyboardDoc(cv, notesFor(e), z3.w, z3.h))); }).then(function () { UI.say('Storyboard ' + i + ' of ' + list.length + '...'); return next(); });
        })().then(function () { var b = zb.finish(); EP.download(b, EP.slug(ep.name) + '-storyboards.zip'); UI.say('Made a zip of ' + list.length + ' storyboard PSDs (' + EP.bytesText(b.size) + ').'); }, function (e) { UI.say('Could not make them: ' + (e && e.message || e), true); });
      }
      else if (a === 'sendkit') { var z4 = sizeOf(); sendPsd(EP.psd.write(EP.psd.setKitDoc(z4.w, z4.h)), EP.slug(ep.name) + '-set-kit.psd'); }
    },
    field: function (f, el) {
      var i = +el.getAttribute('data-v'), it = pending && pending.items[i]; if (!it) return;
      if (f === 'use') it.use = el.value; else if (f === 'layer') it.layer = el.value; else if (f === 'blend') it.blend = el.value;
      UI.refreshPanel(true);
    }
  };
  function SK_zip() { return window.SK.zipBuilder(); }
  /* drop files anywhere on the page */
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault(); bringIn(e.dataTransfer.files);
  });
  EP.on(function (w) { if (w === 'open') pending = null; });
})();
