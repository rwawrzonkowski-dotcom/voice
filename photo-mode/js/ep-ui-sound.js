/* DIBS Episodes: the Sound tab. Voice clips for the shot you are on (record with the microphone or bring in an audio file, and tie one to a script line so the mouth
   follows it), and music and sound effect clips for the whole episode (start time, volume, fade in and out). Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, UI = EP.ui, S = EP.S, esc = EP.esc;
  var rec = null, meterT = 0, recT0 = 0;

  function cur() { return EP.curShot(); }
  function opt(v, label, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  /* a sound file or a recording -> an asset of the episode (a checkpoint is made by the caller) */
  EP.addAudio = function (blob, name) {
    var id = EP.uid();
    return EP.audio.buffer(id, blob).then(function (b) {
      if (!b) { EP.audio.forget(id); throw new Error('This sound file could not be read here. Try a .wav or .mp3.'); }
      EP.putBlob(id, blob);
      S.ep.assets[id] = { id: id, kind: 'audio', name: String(name || 'Sound').replace(/\.[^.]*$/, '').slice(0, 40), mime: blob.type || 'audio/wav', w: 0, h: 0, frames: 1, cols: 1, fw: 0, fh: 0, durs: [], layer: 'middle', size: blob.size, dur: b.duration };
      return S.ep.assets[id];
    });
  };
  function sayLines(sh) {
    var rt = EP.run.peek(sh), out = [];
    if (rt && rt.parsed) rt.parsed.lines.forEach(function (l) { if (l.type === 'say') out.push({ n: l.n, text: l.raw }); });
    return out;
  }
  function addVoice(sh, blob, name, line) {
    return EP.addAudio(blob, name).then(function (a) {
      EP.checkpoint();
      var used = sh.voice.map(function (v) { return v.line; }), free = sayLines(sh).filter(function (l) { return used.indexOf(l.n) < 0; })[0];
      sh.voice.push({ id: EP.uid(), asset: a.id, name: a.name, line: line != null ? line : (sh.source === 'script' && free ? free.n : 0), offset: 0, dur: 0, vol: 1 });
      S.changed = true; EP.run.changed(); EP.emit('edit');
      UI.say('Voice added' + (sh.source === 'script' && free ? ' to line ' + free.n + '. The mouth follows it.' : '.'));
    }, function (e) { UI.say(e.message, true); });
  }
  function addClip(tk, blob, name) {
    return EP.addAudio(blob, name).then(function (a) {
      EP.checkpoint();
      var c = { id: EP.uid(), asset: a.id, name: a.name, start: Math.round(S.T * 10) / 10, vol: tk === 'music' ? 0.5 : 0.9, fadeIn: tk === 'music' ? 1 : 0, fadeOut: tk === 'music' ? 2 : 0, dur: 0 };
      S.ep.tracks[tk].push(c); S.clipSel = c.id; S.changed = true; EP.emit('edit'); UI.say((tk === 'music' ? 'Music' : 'Sound effect') + ' added at ' + EP.fmt(c.start) + '.');
    }, function (e) { UI.say(e.message, true); });
  }
  function stopMeter() { clearInterval(meterT); meterT = 0; }
  function startRecording(sh) {
    UI.pause();
    EP.audio.record().then(function (r) {
      if (!r) { UI.say('The microphone is blocked or missing. Allow it in the browser address bar, or bring in an audio file instead.', true); return; }
      rec = { r: r }; recT0 = Date.now();
      meterT = setInterval(function () { var m = document.getElementById('micMeter'), t = document.getElementById('micTime'); if (m) m.style.width = Math.min(100, EP.audio.micLevel() * 400) + '%'; if (t) t.textContent = EP.fmt((Date.now() - recT0) / 1000); }, 80);
      UI.refreshPanel(true);
    });
    void sh;
  }
  function stopRecording(sh) {
    if (!rec) return; var r = rec.r; rec = null; stopMeter();
    r.stop().then(function (blob) {
      UI.refreshPanel(true);
      if (!blob) { UI.say('Nothing was recorded.', true); return; }
      addVoice(sh, blob, 'Voice ' + (sh.voice.length + 1));
    });
  }
  function clipRow(c, tk) {
    var a = S.ep.assets[c.asset], sel = S.clipSel === c.id;
    return '<div class="mrow' + (sel ? ' sel' : '') + '" style="display:block"><div class="row" style="margin:0"><span class="nm">' + esc(c.name || (a && a.name) || 'Sound') + (a && a.dur ? ' (' + a.dur.toFixed(1) + ' s)' : '') + '</span><button type="button" class="btn small" data-a="clipnow" data-v="' + c.id + '" data-t="' + tk + '">Start at the playhead</button><button type="button" class="btn small" data-a="cliprm" data-v="' + c.id + '" data-t="' + tk + '">Remove</button></div>' +
      '<div class="fgrid"><span>Starts at (s)</span><input class="field sm" type="number" min="0" max="1200" step="0.1" value="' + c.start + '" data-f="cstart" data-v="' + c.id + '" data-t="' + tk + '" aria-label="Start second">' +
      '<span>Volume</span><input type="range" min="0" max="150" value="' + Math.round(c.vol * 100) + '" data-f="cvol" data-v="' + c.id + '" data-t="' + tk + '" aria-label="Volume">' +
      '<span>Fade in (s)</span><input class="field sm" type="number" min="0" max="60" step="0.5" value="' + c.fadeIn + '" data-f="cfi" data-v="' + c.id + '" data-t="' + tk + '" aria-label="Fade in seconds">' +
      '<span>Fade out (s)</span><input class="field sm" type="number" min="0" max="60" step="0.5" value="' + c.fadeOut + '" data-f="cfo" data-v="' + c.id + '" data-t="' + tk + '" aria-label="Fade out seconds">' +
      '<span>Play only (s)</span><input class="field sm" type="number" min="0" max="1200" step="0.5" value="' + c.dur + '" data-f="cdur" data-v="' + c.id + '" data-t="' + tk + '" aria-label="Length to play, 0 for all"></div></div>';
  }
  UI.panels.sound = {
    render: function () {
      var c = cur(), ep = S.ep, h = '';
      h += '<h3>Voice for this shot</h3>';
      if (!c) h += '<p class="help">Pick a shot first.</p>';
      else {
        var sh = c.shot, lines = sayLines(sh);
        h += '<p class="okline">Shot ' + (c.si + 1) + '.' + (c.hi + 1) + (sh.source === 'script' ? '. Tie a voice to a script line and the mouth follows it; the line lasts as long as the voice.' : '. The voice starts at the time you choose.') + '</p>';
        h += '<div class="row">' + (rec ? '<button type="button" class="btn primary" data-a="recstop">Stop recording</button><span class="tm" id="micTime">0:00</span>' : '<button type="button" class="btn primary" data-a="recstart">Record a voice</button>') + '<button type="button" class="btn" data-a="voicefile">Bring in an audio file</button></div>';
        if (rec) h += '<div class="meterline"><i id="micMeter"></i></div>';
        sh.voice.forEach(function (v) {
          var a = ep.assets[v.asset];
          h += '<div class="mrow" style="display:block"><div class="row" style="margin:0"><span class="nm">' + esc(v.name || (a && a.name) || 'Voice') + (a && a.dur ? ' (' + a.dur.toFixed(1) + ' s)' : '') + '</span><button type="button" class="btn small" data-a="voicerm" data-v="' + v.id + '">Remove</button></div>' +
            '<div class="fgrid">' + (sh.source === 'script' ? '<span>Script line</span><select class="field" data-f="vline" data-v="' + v.id + '" aria-label="Script line for this voice">' + opt(0, 'None: start at a time', !v.line) + lines.map(function (l) { return opt(l.n, 'Line ' + l.n + ': ' + l.text.slice(0, 40), v.line === l.n); }).join('') + '</select>' : '') +
            (!v.line ? '<span>Starts at (s)</span><input class="field sm" type="number" min="0" max="600" step="0.1" value="' + v.offset + '" data-f="voff" data-v="' + v.id + '" aria-label="Seconds after the shot starts">' : '') +
            '<span>Volume</span><input type="range" min="0" max="150" value="' + Math.round(v.vol * 100) + '" data-f="vvol" data-v="' + v.id + '" aria-label="Volume"></div></div>';
        });
        if (!sh.voice.length) h += '<p class="help">No voice on this shot yet.</p>';
      }
      h += '<h3>Music for the whole episode</h3><div class="row"><button type="button" class="btn" data-a="addmusic">Bring in music</button></div>';
      ep.tracks.music.forEach(function (cl) { h += clipRow(cl, 'music'); });
      if (!ep.tracks.music.length) h += '<p class="help">No music yet. It starts where the playhead is when you add it.</p>';
      h += '<h3>Sound effects</h3><div class="row"><button type="button" class="btn" data-a="addsfx">Bring in a sound effect</button></div>';
      ep.tracks.sfx.forEach(function (cl) { h += clipRow(cl, 'sfx'); });
      if (!ep.tracks.sfx.length) h += '<p class="help">No sound effects yet.</p>';
      h += '<p class="help">WAV, MP3, M4A and OGG files work. Everything is mixed together when you export.</p>';
      return h;
    },
    act: function (a, el) {
      var v = el.getAttribute('data-v'), t = el.getAttribute('data-t'), c = cur(), sh = c && c.shot;
      if (a === 'recstart' && sh) startRecording(sh);
      else if (a === 'recstop' && sh) stopRecording(sh);
      else if (a === 'voicefile' && sh) UI.pickFile('fAudio', function (fl) { addVoice(sh, fl[0], fl[0].name); });
      else if (a === 'voicerm' && sh) { EP.edit(function () { sh.voice = sh.voice.filter(function (x) { return x.id !== v; }); }); }
      else if (a === 'addmusic') UI.pickFile('fAudio', function (fl) { addClip('music', fl[0], fl[0].name); });
      else if (a === 'addsfx') UI.pickFile('fAudio', function (fl) { addClip('sfx', fl[0], fl[0].name); });
      else if (a === 'cliprm') EP.edit(function (ep) { ep.tracks[t] = ep.tracks[t].filter(function (x) { return x.id !== v; }); });
      else if (a === 'clipnow') EP.edit(function (ep) { ep.tracks[t].forEach(function (x) { if (x.id === v) x.start = Math.round(S.T * 10) / 10; }); });
    },
    field: function (f, el) {
      var v = el.getAttribute('data-v'), t = el.getAttribute('data-t'), val = el.value, c = cur(), sh = c && c.shot;
      function clip() { return S.ep.tracks[t].filter(function (x) { return x.id === v; })[0]; }
      function voice() { return sh && sh.voice.filter(function (x) { return x.id === v; })[0]; }
      if (f === 'vline') EP.edit(function () { var q = voice(); if (q) q.line = +val || 0; });
      else if (f === 'voff') EP.edit(function () { var q = voice(); if (q) q.offset = Math.max(0, +val || 0); });
      else if (f === 'vvol') EP.edit(function () { var q = voice(); if (q) q.vol = Math.max(0, Math.min(1.5, +val / 100)); }, 'quiet');
      else if (f === 'cstart') EP.edit(function () { clip().start = Math.max(0, Math.min(1200, +val || 0)); });
      else if (f === 'cvol') EP.edit(function () { clip().vol = Math.max(0, Math.min(1.5, +val / 100)); }, 'quiet');
      else if (f === 'cfi') EP.edit(function () { clip().fadeIn = Math.max(0, +val || 0); });
      else if (f === 'cfo') EP.edit(function () { clip().fadeOut = Math.max(0, +val || 0); });
      else if (f === 'cdur') EP.edit(function () { clip().dur = Math.max(0, +val || 0); });
    },
    after: function () {}
  };
  EP.on(function (w) { if (w === 'open' && rec) { try { rec.r.stop(); } catch (e) {} rec = null; stopMeter(); } });
})();
