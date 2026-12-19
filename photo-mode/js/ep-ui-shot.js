/* DIBS Episodes: the Shot tab. The set and the cast, where the animation comes from (script, live or a storyboard picture), the script with its warnings,
   live takes and overdubs, the takes list, the way into the next shot, and the effects over the picture. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, UI = EP.ui, S = EP.S, PP = window.PP, DP = window.DP, esc = EP.esc;
  var savedSets = null, scriptCP = false, scriptTimer = 0, liveOpts = { mic: true, who: [0], over: false };
  function cur() { return EP.curShot(); }
  function edit(fn, what) { var c = cur(); if (!c) return; EP.edit(function () { fn(c.shot); }, what); }
  function opt(v, label, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function numField(f, v, min, max, step, label) { return '<input class="field sm" type="number" data-f="' + f + '" value="' + (Math.round(v * 100) / 100) + '" min="' + min + '" max="' + max + '" step="' + step + '" aria-label="' + esc(label) + '">'; }
  function refreshSets() { PP.sets.list().then(function (l) { savedSets = l; if (S.tab === 'shot') UI.refreshPanel(); }, function () { savedSets = []; }); }

  /* ---------- live ---------- */
  function startLive(over) {
    var c = cur(); if (!c) return; UI.pause();
    var sh = c.shot;
    if (over) { liveOpts.who = [Math.min(liveOpts.over1 || 0, sh.cast.length - 1)]; }
    else { liveOpts.who = [0]; if (sh.cast.length > 1) liveOpts.who = [0, 1]; }
    liveOpts.over = !!over;
    if (!over && sh.source === 'script' && sh.script.trim()) { UI.say('Switch this shot to Live first, or use Overdub to add your performance over the script.', true); return; }
    var cvx = UI.$('pv').getContext('2d'), sz = UI.size();
    EP.live.start(sh, {
      who: liveOpts.who, overdub: !!over, mic: liveOpts.mic,
      onChange: function () { var i = EP.live.info(); UI.$('count').hidden = !(i && i.mode === 'count'); if (i && i.mode === 'count') UI.$('count').textContent = String(i.count); UI.$('recbar').hidden = !(i && i.mode === 'rec'); UI.refreshPanel(true); },
      onTime: function (t) { UI.$('recTime').textContent = EP.fmt(t); },
      onStop: function (msg) { UI.$('count').hidden = true; UI.$('recbar').hidden = true; if (msg) UI.say(msg); UI.refreshPanel(true); UI.redraw(); EP.timeline.render(); },
      draw: function (f, shot) {
        PP.drawFrame(cvx, sz.w, sz.h, f, null, { set: shot.set, framing: shot.framing, solid: true });
        EP.run.drawOverlays(cvx, sz.w, sz.h, shot, f.t);
      }
    }).then(function () { UI.say(over ? 'Overdub ready. Play the puppet, press Record when you are ready.' : 'Live mode. Play the puppets, press Record when you are ready.'); UI.refreshPanel(true); });
  }

  function takeLabel(sh, t, i) {
    var who = t.who < 0 ? 'whole cast' : (sh.cast[t.who] ? UI.kindName(sh.cast[t.who].kind) + ' only' : 'one puppet');
    return 'Take ' + (i + 1) + ': ' + EP.fmt(t.n / 30) + ' (' + (t.n / 30).toFixed(1) + ' s), ' + who + (t.voice ? ', with voice' : '');
  }

  function liveBlock(sh) {
    var i = EP.live.info();
    var h = '<h3>Live</h3><div class="note">' + (i.mode === 'rec' ? 'Recording... press Stop when you are done.' : i.mode === 'count' ? 'Get ready...' : i.mode === 'saving' ? 'Saving...' : 'You are playing ' + i.who.map(function (n) { return esc(UI.kindName(sh.cast[n].kind)); }).join(' and ') + '. ' + (i.padCount ? i.padCount + ' controller' + (i.padCount > 1 ? 's' : '') + ' found.' : 'No controller found, so the keyboard plays the puppet (W A S D, arrows, Space for the mouth, H hops, E emotes).')) + '</div>';
    h += '<div class="row"><button type="button" class="btn primary" data-a="rec">' + (i.mode === 'rec' ? 'Stop and keep' : i.mode === 'count' ? 'Cancel' : 'Record') + '</button><button type="button" class="btn" data-a="leavelive">Leave live mode</button></div>';
    return h;
  }

  /* ---------- the tab ---------- */
  UI.panels.shot = {
    render: function () {
      var c = cur(), ep = S.ep;
      if (!c) return '<h3>Shot</h3><p class="help">Pick a shot in the Episode tab, or add one.</p><div class="row"><button type="button" class="btn" data-a="addfirst">Add a script shot</button></div>';
      var sh = c.shot, rt = EP.run.peek(sh), h = '';
      if (!savedSets) refreshSets();
      if (EP.live.active()) return '<h3>Shot ' + (c.si + 1) + '.' + (c.hi + 1) + '</h3>' + liveBlock(sh);
      h += '<h3>Shot ' + (c.si + 1) + '.' + (c.hi + 1) + ' of scene "' + esc(c.scene.name || c.si + 1) + '"</h3>';
      h += '<div class="fgrid"><span>Name</span><input class="field sm" data-f="name" value="' + esc(sh.name) + '" maxlength="40" aria-label="Shot name" placeholder="Optional">' +
        '<span>Where the action comes from</span><div class="chips" style="margin:0">' + [['script', 'Script'], ['live', 'Live'], ['board', 'Storyboard']].map(function (s) { return '<button type="button" class="chip" data-a="source" data-v="' + s[0] + '" aria-pressed="' + (sh.source === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div></div>';
      h += '<div class="row"><button type="button" class="btn small" data-a="playshot">Play this shot</button><span class="okline">' + sh.dur.toFixed(1) + ' seconds long</span></div>';

      // the set and the cast
      if (sh.source !== 'board') {
        h += '<h3>Set</h3><div class="fgrid"><span>Pick a set</span><select class="field" data-f="setpick" aria-label="Pick a set">' + opt('cur', sh.setName ? sh.setName + ' (this shot)' : 'This shot\'s own set', true) +
          PP.STARTERS.map(function (s, i) { return opt('s:' + i, 'Starter: ' + s.name, false); }).join('') + (savedSets || []).map(function (s) { return opt('n:' + s.name, 'Saved: ' + s.name, false); }).join('') + '</select>' +
          '<span>Backdrop</span><select class="field" data-f="wall" aria-label="Backdrop">' + PP.WALLS.filter(function (w) { return !w.hide && (w.id !== 'pic' || sh.set.wallPic); }).map(function (w) { return opt(w.id, w.name + (w.g ? ' (' + w.g + ')' : ''), sh.set.wall === w.id); }).join('') + '</select>' +
          '<span>Floor</span><select class="field" data-f="floor" aria-label="Floor">' + PP.FLOORS.map(function (f) { return opt(f.id, f.name, sh.set.floor === f.id); }).join('') + (sh.set.floorPic ? opt('pic', 'My picture', sh.set.floor === 'pic') : '') + '</select>' +
          '<span>Framing</span><div class="chips" style="margin:0">' + ['wide', 'medium', 'close'].map(function (f) { return '<button type="button" class="chip" data-a="framing" data-v="' + f + '" aria-pressed="' + (sh.framing === f) + '">' + f.charAt(0).toUpperCase() + f.slice(1) + '</button>'; }).join('') + '</div></div>';
        var pics = (sh.set.props || []).map(function (p, i) { var d = PP.propDef(p.kind, sh.set); return d ? '<span class="wchip">' + esc(d.name) + ' <button type="button" class="x" data-a="rmprop" data-v="' + i + '" aria-label="Remove ' + esc(d.name) + '">Remove</button></span>' : ''; }).join('');
        h += '<div class="wchips">' + (pics || '<span class="help">No props in this set.</span>') + '</div>' +
          '<div class="row"><input class="field sm" style="max-width:200px" id="setSaveName" placeholder="Name to save this set" value="' + esc(sh.setName) + '" aria-label="Name to save this set"><button type="button" class="btn small" data-a="saveset">Save this set</button><button type="button" class="btn small" data-a="setall">Use this set for every shot</button></div>';
        h += '<h3>Cast</h3><div class="wchips">';
        sh.cast.forEach(function (cc, i) {
          var d = DP.PUPPETS[cc.kind], cols = d && d.colors;
          h += '<div class="mrow" style="width:100%"><select class="field" data-f="castkind" data-v="' + i + '" aria-label="Puppet ' + (i + 1) + '">' + DP.PUPPET_LIST.map(function (k) { return opt(k, DP.PUPPETS[k].name, k === cc.kind); }).join('') + '</select>' +
            (cols ? '<select class="field" data-f="castcolor" data-v="' + i + '" aria-label="Colour of puppet ' + (i + 1) + '">' + cols.map(function (q, qi) { return opt(qi, q.name || ('Colour ' + (qi + 1)), (cc.color || 0) === qi); }).join('') + '</select>' : '') +
            (sh.cast.length > 1 ? '<button type="button" class="btn small" data-a="castrm" data-v="' + i + '" aria-label="Remove puppet ' + (i + 1) + '">Remove</button>' : '') + '</div>';
        });
        h += '</div>' + (sh.cast.length < 4 ? '<div class="row"><button type="button" class="btn small" data-a="castadd">Add a puppet (up to 4)</button></div>' : '');
      }

      // the action
      if (sh.source === 'script') {
        h += '<h3>Script</h3><textarea class="field" id="scriptBox" data-i="script" spellcheck="false" aria-label="Script" placeholder="Dibs: Hello!&#10;Dibs walks to center">' + esc(sh.script) + '</textarea>' +
          '<div class="row"><button type="button" class="btn small" data-a="example">Example</button><span class="okline" id="scDur"></span></div><ul class="warns" id="scWarn" aria-live="polite"></ul>' +
          '<p class="help">One line each. Names: ' + esc(EP.script.names(sh.cast).join(', ')) + '. Lines: <b>Dibs: Hello!</b>, <b>Dibs &amp; Wacker: Hi!</b>, <b>Dibs walks to left</b>, <b>enters from left</b>, <b>exits right</b>, <b>hops</b>, <b>waves</b>, <b>looks at Wacker</b>, <b>turns around</b>, <b>feels love</b> (mad, laugh, confused, sad), <b>Hold 2</b>, <b>Camera: close on Dibs</b>, <b>Caption: words</b>.</p>' +
          '<div class="fgrid"><span>Hold at the end</span><div class="two">' + numField('tail', sh.tail, 0, 30, 0.1, 'Seconds to hold after the last line') + '<span>seconds</span></div></div>';
      } else if (sh.source === 'board') {
        var boards = Object.keys(ep.assets).map(function (k) { return ep.assets[k]; }).filter(function (a) { return a.kind === 'board' || a.kind === 'backdrop' || a.kind === 'image'; });
        h += '<h3>Storyboard picture</h3><div class="fgrid"><span>Picture</span><select class="field" data-f="boardpick" aria-label="Storyboard picture">' + opt('', boards.length ? 'Choose a picture' : 'None yet', !sh.board) + boards.map(function (a) { return opt(a.id, a.name, sh.board === a.id); }).join('') + '</select>' +
          '<span>Length</span><div class="two">' + numField('dur', sh.dur, 0.5, 600, 0.5, 'Seconds the picture stays') + '<span>seconds</span></div></div>' +
          '<div class="row"><button type="button" class="btn small" data-a="gopocket">Bring a picture in from Pocket</button><button type="button" class="btn small" data-a="boardfromshot">Make a picture from the shot before</button></div><p class="help">It stays on screen with a slow gentle push in, so a storyboard works as an animatic.</p>';
      } else {
        h += '<h3>Live shot</h3>' + (rt && rt.take ? '<p class="okline">Playing the starred take, ' + (rt.take.n / 30).toFixed(1) + ' seconds. Cut it by dragging its edges on the timeline, or here:</p><div class="fgrid"><span>Cut the start</span><div class="two">' + numField('trimIn', sh.trimIn, 0, 600, 0.1, 'Seconds cut from the start') + '<span>seconds</span></div><span>Cut the end</span><div class="two">' + numField('trimOut', sh.trimOut, 0, 600, 0.1, 'Seconds cut from the end') + '<span>seconds</span></div></div>' : '<p class="help">No take yet. Record one below. Until then the puppets just stand there for a few seconds.</p>' + '<div class="fgrid"><span>Length</span><div class="two">' + numField('dur', sh.dur, 0.5, 600, 0.5, 'Seconds') + '<span>seconds</span></div></div>');
      }

      // recording
      if (sh.source !== 'board') {
        h += '<h3>Record</h3><div class="row">' + (sh.source === 'live' ? '<button type="button" class="btn primary" data-a="reclive">Record live take</button>' : '') +
          '<span class="grp"><select class="field" data-f="overwho" style="max-width:170px" aria-label="Puppet to overdub">' + sh.cast.map(function (q, i) { return opt(i, UI.kindName(q.kind), (liveOpts.over1 || 0) === i); }).join('') + '</select><button type="button" class="btn" data-a="recover">Overdub this puppet</button></span></div>' +
          '<label class="lab"><input type="checkbox" data-f="mic" ' + (liveOpts.mic ? 'checked' : '') + '> Record my voice from the microphone (the mouth follows it)</label>' +
          '<p class="help">Overdub: one puppet is played live while the others play from the ' + (sh.source === 'script' ? 'script' : 'starred take') + '.</p>';
        if (sh.takes.length) {
          h += '<h3>Takes</h3><div class="takes">';
          sh.takes.forEach(function (t, i) {
            var starred = t.who < 0 ? sh.star === t.id : sh.over[t.who] === t.id;
            h += '<div class="tk' + (starred ? ' star' : '') + '"><span>' + (starred ? '&#9733; ' : '') + esc(takeLabel(sh, t, i)) + '</span><button type="button" class="btn small" data-a="star" data-v="' + t.id + '">' + (starred ? (t.who < 0 ? 'Starred' : 'Take it out') : 'Star it') + '</button><button type="button" class="btn small" data-a="deltake" data-v="' + t.id + '">Delete</button></div>';
          });
          h += '</div>';
        }
      }

      // the way into the next shot, and the effects
      h += '<h3>Into the next shot</h3><div class="chips">' + EP.TRANS.map(function (t) { return '<button type="button" class="chip" data-a="trans" data-v="' + t + '" aria-pressed="' + (sh.transition === t) + '">' + { cut: 'Cut', fade: 'Fade', 'paper wipe': 'Paper wipe' }[t] + '</button>'; }).join('') + '</div>';
      h += '<h3>Effects on this shot</h3>';
      if (!sh.overlays.length) h += '<p class="help">None. Bring effects in from the Pocket tab. Pick one here, then drag it on the stage.</p>';
      sh.overlays.forEach(function (o) {
        var a = ep.assets[o.asset], on = UI.fxSel && UI.fxSel.ov === o.id;
        h += '<div class="mrow' + (on ? ' sel' : '') + '" style="display:block"><div class="row" style="margin:0"><span class="nm">' + esc(a ? a.name : 'Missing picture') + (a && a.frames > 1 ? ' (moving)' : '') + '</span><button type="button" class="btn small" data-a="fxsel" data-v="' + o.id + '" aria-pressed="' + !!on + '">' + (on ? 'Done moving' : 'Move on stage') + '</button><button type="button" class="btn small" data-a="fxrm" data-v="' + o.id + '">Remove</button></div>' +
          '<div class="fgrid"><span>Blend</span><select class="field" data-f="fxblend" data-v="' + o.id + '" aria-label="Blend">' + EP.BLENDS.map(function (b) { return opt(b, { normal: 'Normal', screen: 'Screen (glow)', multiply: 'Multiply (shade)', add: 'Add (bright)' }[b], o.blend === b); }).join('') + '</select>' +
          '<span>See-through</span><input type="range" min="0" max="100" value="' + Math.round(o.opacity * 100) + '" data-f="fxopacity" data-v="' + o.id + '" aria-label="Opacity">' +
          '<span>Starts at</span><div class="two"><input class="field sm" type="number" min="0" max="600" step="0.1" value="' + o.start + '" data-f="fxstart" data-v="' + o.id + '" aria-label="Start second"><span>s</span></div>' +
          '<span>Ends at</span><div class="two"><input class="field sm" type="number" min="0" max="600" step="0.1" value="' + o.end + '" data-f="fxend" data-v="' + o.id + '" aria-label="End second (0 is the end of the shot)"><span>s (0 = end)</span></div>' +
          (a && a.frames > 1 ? '<span>Loop</span><label class="lab" style="margin:0"><input type="checkbox" data-f="fxloop" data-v="' + o.id + '" ' + (o.loop ? 'checked' : '') + '> Keep repeating</label>' : '') + '</div></div>';
      });
      h += '<h3>Note</h3><input class="field sm" data-f="note" value="' + esc(sh.note) + '" maxlength="300" aria-label="Note for this shot" placeholder="For yourself">';
      return h;
    },
    after: function () {
      var c = cur(); if (!c) return;
      var rt = EP.run.peek(c.shot), w = UI.$('scWarn'), d = UI.$('scDur');
      if (w) w.innerHTML = rt && rt.warnings ? rt.warnings.map(function (x) { return '<li>' + esc(x.msg) + '</li>'; }).join('') : '';
      if (d && rt) d.textContent = rt.warnings && rt.warnings.length ? rt.warnings.length + ' line' + (rt.warnings.length > 1 ? 's' : '') + ' need a look' : 'Every line understood. ' + rt.dur.toFixed(1) + ' seconds.';
      var box = UI.$('scriptBox'); if (box && !box._b) { box._b = true; box.addEventListener('focus', function () { scriptCP = false; }); }
    },
    input: function (f, el) {
      if (f !== 'script') return;
      var c = cur(); if (!c) return;
      if (!scriptCP) { EP.checkpoint(); scriptCP = true; }
      c.shot.script = el.value; S.changed = true;
      clearTimeout(scriptTimer); scriptTimer = setTimeout(function () { EP.run.changed(); }, 350);
    },
    act: function (a, el) {
      var v = el.getAttribute('data-v'), c = cur(), sh = c && c.shot;
      if (a === 'addfirst') { EP.edit(function (ep) { var n = EP.newShot({ script: EP.script.EXAMPLE }); ep.scenes[0].shots.push(n); S.sel = n.id; }); return; }
      if (!sh) return;
      if (a === 'source') { if (sh.source !== v) edit(function (s) { s.source = v; if (v === 'board' && s.dur < 1) s.dur = 4; }); }
      else if (a === 'framing') edit(function (s) { s.framing = v; });
      else if (a === 'trans') edit(function (s) { s.transition = v; });
      else if (a === 'example') edit(function (s) { s.script = EP.script.EXAMPLE; });
      else if (a === 'playshot') { var it = EP.layout().items.filter(function (x) { return x.shot.id === sh.id; })[0]; if (it) UI.playRange(it.start, it.start + it.dur); }
      else if (a === 'castadd') edit(function (s) { var used = s.cast.map(function (q) { return q.kind; }), k = DP.PUPPET_LIST.filter(function (x) { return used.indexOf(x) < 0; })[0] || 'dibs'; s.cast.push({ kind: k, color: 0 }); });
      else if (a === 'castrm') edit(function (s) { s.cast.splice(+v, 1); s.over = {}; });
      else if (a === 'rmprop') edit(function (s) { s.set.props.splice(+v, 1); });
      else if (a === 'saveset') {
        var name = (UI.$('setSaveName').value || '').trim().slice(0, 40); if (!name) { UI.say('Type a name for the set first.', true); return; }
        var cl = PP.cloneSet(sh.set); cl.name = name;
        PP.sets.put(cl, name).then(function () { sh.setName = name; sh.set.name = name; S.changed = true; savedSets = null; UI.say('Saved the set "' + name + '". Puppet Studio\'s Set maker can open it too.'); UI.refreshPanel(true); }, function (e) { UI.say(e.message, true); });
      }
      else if (a === 'setall') UI.ask('Use this set everywhere?', 'Every shot in the episode gets a copy of this set. Cast and script stay as they are.', 'Use it').then(function (ok) { if (ok) EP.edit(function (ep) { EP.shotList(ep).forEach(function (e) { if (e.shot.id !== sh.id && e.shot.source !== 'board') { e.shot.set = PP.cloneSet(sh.set); e.shot.setName = sh.setName; } }); }); });
      else if (a === 'reclive') startLive(false);
      else if (a === 'recover') startLive(true);
      else if (a === 'rec') EP.live.record();
      else if (a === 'leavelive') { EP.live.stop(); UI.$('count').hidden = true; UI.$('recbar').hidden = true; UI.say(''); UI.refreshPanel(true); UI.redraw(); }
      else if (a === 'star') {
        edit(function (s) { var t = s.takes.filter(function (q) { return q.id === v; })[0]; if (!t) return; if (t.who < 0) { s.star = v; s.source = 'live'; s.trimIn = 0; s.trimOut = 0; } else if (s.over[t.who] === v) delete s.over[t.who]; else s.over[t.who] = v; });
      }
      else if (a === 'deltake') edit(function (s) { s.takes = s.takes.filter(function (t) { return t.id !== v; }); if (s.star === v) s.star = ''; Object.keys(s.over).forEach(function (k) { if (s.over[k] === v) delete s.over[k]; }); });
      else if (a === 'fxsel') { UI.fxSel = UI.fxSel && UI.fxSel.ov === v ? null : { shot: sh.id, ov: v }; UI.refreshPanel(true); UI.placeFx(); }
      else if (a === 'fxrm') { edit(function (s) { s.overlays = s.overlays.filter(function (o) { return o.id !== v; }); }); UI.fxSel = null; UI.placeFx(); }
      else if (a === 'gopocket') UI.setTab('pocket');
      else if (a === 'boardfromshot') {
        var l = EP.shotList(), at = -1; l.forEach(function (e, i) { if (e.shot.id === sh.id) at = i; });
        var src = l[at - 1]; if (!src) { UI.say('There is no shot before this one.', true); return; }
        UI.makeBoardFrom(src.shot).then(function (id) { edit(function (s) { s.board = id; }); });
      }
    },
    field: function (f, el) {
      var v = el.value, c = cur(), sh = c && c.shot, id = el.getAttribute('data-v'); if (!sh) return;
      function ov() { return sh.overlays.filter(function (o) { return o.id === id; })[0]; }
      if (f === 'name') edit(function (s) { s.name = v.slice(0, 40); }, 'quiet');
      else if (f === 'note') edit(function (s) { s.note = v.slice(0, 300); }, 'quiet');
      else if (f === 'setpick') {
        if (v === 'cur') return;
        var p = v.indexOf('s:') === 0 ? Promise.resolve(PP.STARTERS[+v.slice(2)].build()) : PP.sets.get(v.slice(2));
        p.then(function (set) { EP.edit(function () { sh.set = PP.cloneSet(set); sh.setName = set.name || ''; }); return PP.ready(sh.set); }).then(function () { UI.redraw(); }, function (e) { UI.say(e.message, true); });
      }
      else if (f === 'wall') edit(function (s) { s.set.wall = v; });
      else if (f === 'floor') edit(function (s) { s.set.floor = v; });
      else if (f === 'castkind') edit(function (s) { s.cast[+id].kind = v; s.cast[+id].color = 0; s.over = {}; });
      else if (f === 'castcolor') edit(function (s) { s.cast[+id].color = +v; });
      else if (f === 'tail') edit(function (s) { s.tail = Math.max(0, Math.min(30, +v || 0)); });
      else if (f === 'dur') edit(function (s) { s.dur = Math.max(0.5, Math.min(600, +v || 3)); });
      else if (f === 'trimIn' || f === 'trimOut') edit(function (s) { var rt = EP.run.peek(s), full = rt && rt.take ? rt.take.n / 30 : 0; s[f] = Math.max(0, Math.min(Math.max(0, full - 0.3 - (f === 'trimIn' ? s.trimOut : s.trimIn)), +v || 0)); });
      else if (f === 'boardpick') edit(function (s) { s.board = v; });
      else if (f === 'mic') liveOpts.mic = el.checked;
      else if (f === 'overwho') liveOpts.over1 = +v;
      else if (f === 'fxblend') edit(function () { ov().blend = v; });
      else if (f === 'fxopacity') edit(function () { ov().opacity = Math.max(0, Math.min(1, +v / 100)); });
      else if (f === 'fxstart') edit(function () { ov().start = Math.max(0, +v || 0); });
      else if (f === 'fxend') edit(function () { ov().end = Math.max(0, +v || 0); });
      else if (f === 'fxloop') edit(function () { ov().loop = el.checked; });
    }
  };
  /* a storyboard picture made from the first frame of a shot, kept as an asset */
  UI.makeBoardFrom = function (shot) {
    var sz = S.ep.aspect === '16:9' ? { w: 1280, h: 720 } : { w: 720, h: 1280 }, cv = document.createElement('canvas'); cv.width = sz.w; cv.height = sz.h;
    return EP.run.prepare(shot).then(function (rt) {
      var lc = PP.layerCache; PP.layerCache = null; try { EP.run.drawShot(cv.getContext('2d'), sz.w, sz.h, shot, rt, Math.min(0.5, rt.dur / 2)); } finally { PP.layerCache = lc; }
      EP.checkpoint();
      return EP.assets.keep({ name: 'Frame of ' + (shot.name || 'shot'), use: 'board', canvas: cv, frames: null, layer: 'middle' }, 'board');
    }).then(function (a) { return a.id; });
  };
  EP.on(function (w) { if (w === 'open') { savedSets = null; UI.fxSel = null; } });
})();
