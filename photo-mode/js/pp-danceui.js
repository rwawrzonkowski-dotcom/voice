/* DIBS Puppet Studio: the Dance tab and the dance clock. pp-ui.js calls PP.danceui.init with a few hooks and then asks it for the clock, the moves
   that were pressed, the puppets to draw (leader and backups) and the audio (click and song). The dance itself (moves, bob, backups, tempo finding) is in pp-dance.js.
   Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var PP = window.PP, DN = PP.dance, U = PP.danceui = {};
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var H = null, D = null, t = 0, events = [], dirs = {}, tapper = DN.tapper(), song = null, busy = '', last = '', ac = null, anchor = 0, sched = -99, srcs = [], prev = null;
  var DEFAULT = { on: false, bpm: 120, len: 2, click: false, bk: { on: false, n: 2, kinds: [{ kind: 'chance', color: 0 }, { kind: 'ivy', color: 0 }], echo: false } };
  U.DEFAULT = DEFAULT;

  U.init = function (host) {
    H = host; D = H.S.dance;
    var o = D || {};
    D = H.S.dance = JSON.parse(JSON.stringify(DEFAULT));
    D.on = false;   // dance mode always starts off
    D.bpm = DN.clampBpm(o.bpm || 120); D.len = DN.LENGTHS.indexOf(o.len) >= 0 ? o.len : 2; D.click = !!o.click;
    if (o.bk) { D.bk.on = !!o.bk.on; D.bk.n = o.bk.n === 1 ? 1 : 2; D.bk.echo = !!o.bk.echo; (o.bk.kinds || []).slice(0, 2).forEach(function (k, i) { if (k && PP.kindOk(k.kind)) D.bk.kinds[i] = { kind: k.kind, color: k.color || 0 }; }); }
    $('panel').addEventListener('click', onClick);
    $('panel').addEventListener('change', onChange);
    $('songFile').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) loadSong(f); });
  };
  PP.kindOk = function (k) { return !!(window.DP && window.DP.PUPPETS[k]); };
  U.on = function () { return !!D.on; };
  U.settings = function () { return D; };
  U.song = function () { return song; };
  U.clock = function () { return t; };
  U.bpm = function () { return D.bpm; };
  function inReview() { return H.mode() === 'review' && H.take() && H.take().dance; }
  /* the backup settings in force: the take's own while reviewing a dance take, otherwise the working ones */
  U.bk = function () { return inReview() ? H.take().dance.bk : D.bk; };
  U.dd = function () { return { bpm: D.bpm, events: events, echo: false }; };
  U.setBackups = function (on) { D.bk.on = on; };

  /* ---------- the clock and the moves ---------- */
  U.reset = function (t0) { t = t0 || 0; events = []; dirs = {}; };
  U.setClock = function (x) { t = x; };
  U.step = function (dt) {
    if (prev) { var p = prev.ac.currentTime - prev.t0; t = p - (song ? song.offset : 0); }
    else t += dt;
    if (H.mode() === 'live') { var tb = t / (60 / D.bpm); events = events.filter(function (e) { return e.b + e.n > tb - 8; }); }
  };
  function schedule(move) {
    var b = DN.nextBeat(t, D.bpm), i;
    dirs[move] = -(dirs[move] || -1);
    for (i = events.length - 1; i >= 0; i--) if (events[i].b >= b) events.splice(i, 1);
    events.push({ b: b, m: move, n: D.len, dir: dirs[move] });
  }
  /* pressed: the buttons that went down this frame ({ id: true }). Used in dance mode only. */
  U.press = function (pr) {
    DN.MOVES.forEach(function (mv) { if (pr[mv.act]) schedule(mv.id); });
    if (pr.dtap) U.tap();
    if (pr.dlen) { D.len = DN.LENGTHS[(DN.LENGTHS.indexOf(D.len) + 1) % 3]; H.persist(); H.toast('Each move lasts ' + D.len + (D.len === 1 ? ' beat' : ' beats')); H.renderPanel(); }
  };
  U.tap = function (nowMs) {
    var b = tapper.tap(nowMs || performance.now());
    if (b) { D.bpm = b; H.persist(); }
    H.toast(b ? 'Tempo ' + b + ' BPM' : 'Keep tapping on the beat');
    if (H.panel() === 'dance') H.renderPanel();
  };
  U.events = function () { return events; };
  U.pendingText = function () {
    var tb = t / (60 / D.bpm), i, n = '';
    for (i = 0; i < events.length; i++) if (events[i].b > tb) n = DN.MOVES.filter(function (m) { return m.id === events[i].m; })[0].name;
    return n;
  };
  /* the puppets to draw: each live puppet with the beat and the move on it, then the backups. tt is the time of the frame. */
  U.drawSlots = function (slots, tt, dd, bk) {
    var out = [], i, bp;
    slots.forEach(function (s) { if (s) out.push({ kind: s.kind, color: s.color, ps: DN.overlay(s.ps, tt, dd) }); });
    if (bk && bk.on) for (i = 0; i < bk.n; i++) { bp = DN.BACKUP_POS[bk.n === 1 ? 1 : i]; out.push({ kind: bk.kinds[i].kind, color: bk.kinds[i].color, ps: DN.backupState(tt, dd, bp.x, bp.z, i) }); }
    return out;
  };
  U.out = function (ps, tt) { return DN.overlay(ps, tt, U.dd()); };
  /* what a take keeps */
  U.snapshot = function () {
    var bk = JSON.parse(JSON.stringify(D.bk));
    return { bpm: D.bpm, offset: song ? song.offset : 0, events: JSON.parse(JSON.stringify(events)), bk: bk, song: song ? { name: song.name, size: song.size, dur: song.buf.duration, offset: song.offset, bpm: song.det ? song.det.bpm : null } : null, _song: song };
  };

  /* ---------- audio: the click and the song during a recording ---------- */
  function getAc() {
    if (!ac) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { ac = new AC(); } catch (e) { return null; } }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  U.audioNow = function () { return getAc(); };
  /* called when the countdown starts: t is -lead seconds now. Starts the song so that its first beat lands on take time 0. */
  U.startAudio = function (lead) {
    U.stopAudio();
    var a = getAc(); if (!a) return;
    anchor = a.currentTime + 0.06; sched = -Math.round(lead / (60 / D.bpm)) - 1;
    if (song) {
      var s = a.createBufferSource(), off = song.offset - lead, when = anchor;
      s.buffer = song.buf; s.connect(a.destination);
      if (off >= 0) s.start(when, off); else s.start(when - off, 0);
      srcs.push(s);
    }
  };
  /* once a frame while counting or recording: put the clicks for the next beats on the audio clock */
  U.pump = function () {
    if (!ac || !D.click) return;
    var P = 60 / D.bpm, now = ac.currentTime, lead = 3 * P;
    while (anchor + sched * P + lead < now + 0.3) {
      sched++;
      var when = anchor + sched * P + lead;
      if (when >= now - 0.01) DN.click(ac, Math.max(when, now), sched % 4 === 0);
    }
  };
  U.stopAudio = function () { srcs.forEach(function (s) { try { s.stop(); } catch (e) {} }); srcs = []; sched = -99; };
  /* playing a kept take with its song */
  U.playReview = function (pos) {
    U.stopReview();
    var tk = H.take(), sg = tk && tk.dance && tk.dance._song, a = getAc(); if (!sg || !a) return;
    var s = a.createBufferSource(), off = (tk.dance.offset || 0) + pos;
    s.buffer = sg.buf; s.connect(a.destination); try { s.start(0, Math.max(0, off)); } catch (e) { return; }
    srcs.push(s);
  };
  U.stopReview = function () { U.stopAudio(); };

  /* ---------- the song ---------- */
  function loadSong(file) {
    busy = 'Reading the song'; H.renderPanel();
    DN.decodeSong(file).then(function (buf) {
      busy = 'Listening for the beat';
      H.renderPanel();
      setTimeout(function () {
        var det = null; try { det = DN.detect(buf); } catch (e) { det = null; }
        busy = '';
        U.stopPreview();
        song = { name: String(file.name || 'song').slice(0, 80), size: file.size || 0, file: file, buf: buf, det: det, offset: det ? det.offset : 0 };
        if (det) { D.bpm = DN.clampBpm(det.bpm); H.persist(); H.say('Found ' + det.bpm + ' BPM. Press Half or Double if it is the wrong speed.'); }
        else H.say('No clear beat was found in that song. Type the tempo or tap it.', true);
        H.renderPanel();
      }, 30);
    }, function (e) { busy = ''; H.say(e && e.message || 'Could not read that song.', true); H.renderPanel(); });
  }
  U.loadSongFile = loadSong;
  U.setSong = function (s) { song = s; };
  /* play the song to check the tempo: the beat light follows the song */
  U.startPreview = function () {
    var a = getAc(); if (!song || !a) return;
    U.stopPreview();
    var s = a.createBufferSource(); s.buffer = song.buf; s.connect(a.destination); s.start(0, 0);
    prev = { ac: a, src: s, t0: a.currentTime }; s.onended = function () { if (prev && prev.src === s) { prev = null; if (H.panel() === 'dance') H.renderPanel(); } };
    if (H.panel() === 'dance') H.renderPanel();
  };
  U.stopPreview = function () { if (prev) { try { prev.src.stop(); } catch (e) {} prev = null; t = 0; } };
  U.previewing = function () { return !!prev; };

  /* ---------- the tab ---------- */
  function chip(a, label, on, extra) { return '<button type="button" class="chip" data-d="' + a + '"' + (on !== undefined ? ' aria-pressed="' + (!!on) + '"' : '') + (extra || '') + '>' + label + '</button>'; }
  function kindSelect(i, cur, dis) {
    return '<select class="field" data-bk="' + i + '" aria-label="Backup dancer ' + (i + 1) + '"' + (dis ? ' disabled' : '') + '>' + window.DP.PUPPET_LIST.map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(window.DP.PUPPETS[k].name) + '</option>'; }).join('') + '</select>';
  }
  U.panelHtml = function () {
    var h = '', rec = H.mode() === 'rec' || H.mode() === 'count', rv = inReview(), bk = U.bk(), tk = H.take();
    if (H.mode() === 'review' && !rv) return '<p class="help">This take was not made in dance mode. Press Retake, turn on Dance mode here and record again.</p>';
    if (!rv) h += '<div class="sw">' + chip('on', 'Dance mode', D.on) + '<span class="help">Face buttons and the D-pad play dance moves on the beat. The sticks and triggers still move the head, eyes and mouth.</span></div>';
    else h += '<p class="help">This take was made at ' + tk.dance.bpm + ' BPM. The beat and the moves are saved in it. You can change the backup dancers below and save again.</p>';
    if (!rv) {
      h += '<div class="exgrp"><h3>Beat</h3><div class="sw"><label class="lab" for="dBpm" style="margin:0">BPM</label><input type="number" id="dBpm" min="40" max="240" step="0.1" value="' + D.bpm + '" style="width:92px;min-height:44px;font:700 15px Lexend,system-ui,sans-serif;border:2px solid var(--ink);border-radius:10px;padding:0 8px"' + (rec ? ' disabled' : '') + '>' + chip('tap', 'Tap tempo') + '</div>';
      h += '<div class="sw">' + chip('half', 'Half', undefined, rec ? ' disabled' : '') + chip('double', 'Double', undefined, rec ? ' disabled' : '') + '<span class="help">Tap four or more times on the beat. On the controller press R3 (the right stick), or T on the keyboard.</span></div>';
      h += '<div class="sw">' + chip('click', 'Click in my headphones', D.click) + '<span class="help">Ticks during the countdown and the recording. It is never in the video. Use headphones so the microphone does not hear it.</span></div></div>';
      h += '<div class="exgrp"><h3>Song</h3>';
      if (busy) h += '<p class="help" role="status">' + esc(busy) + '.</p>';
      else if (!song) h += '<div class="sw"><button type="button" class="btn small" data-d="song">Load a song</button><span class="help">A WAV, MP3 or M4A file. The beat is found in this page, nothing is sent anywhere.</span></div>';
      else {
        h += '<p style="margin:0 0 6px"><b>' + esc(song.name) + '</b>, ' + Math.floor(song.buf.duration / 60) + ':' + ('0' + Math.floor(song.buf.duration % 60)).slice(-2) + '</p>';
        h += '<p class="help" id="dFound">' + (song.det ? 'Found ' + song.det.bpm + ' BPM, first beat at ' + song.det.offset.toFixed(2) + ' seconds.' : 'No clear beat found. Type the tempo or tap it.') + '</p>';
        h += '<div class="sw">' + chip('preview', prev ? 'Stop the song' : 'Play the song') + '<button type="button" class="btn small" data-d="song">Another song</button><button type="button" class="btn small" data-d="nosong">Remove the song</button></div>';
        h += '<p style="margin:8px 0 4px" class="lab">First beat at ' + Math.round(song.offset * 1000) + ' ms</p><div class="grp" role="group" aria-label="Nudge the beat" style="justify-content:flex-start">' + chip('off-50', '-50 ms') + chip('off-10', '-10 ms') + chip('off+10', '+10 ms') + chip('off+50', '+50 ms') + '</div>';
        h += '<p class="help">Play the song and watch the beat light on the stage. If the light is late or early, nudge it.</p>';
      }
      h += '</div>';
      h += '<div class="exgrp"><h3>Moves</h3><div class="grp" role="group" aria-label="Move length" style="justify-content:flex-start">' + DN.LENGTHS.map(function (n) { return chip('len' + n, n + (n === 1 ? ' beat' : ' beats'), D.len === n); }).join('') + '</div>';
      h += '<p class="help">A move starts on the next beat and lasts this long. On the controller press L3 (the left stick) to change it.</p>';
      h += U.mapHtml() + '</div>';
    }
    h += '<div class="exgrp"><h3>Backup dancers</h3><div class="sw">' + chip('bk', 'Backup dancers that imitate', bk.on) + '</div>';
    if (bk.on) {
      h += '<div class="grp" role="group" aria-label="How many" style="justify-content:flex-start;margin-bottom:8px">' + chip('bn1', 'One', bk.n === 1) + chip('bn2', 'Two', bk.n === 2) + '</div>';
      h += '<div class="sw">' + (bk.n === 2 ? kindSelect(0, bk.kinds[0].kind) + kindSelect(1, bk.kinds[1].kind) : kindSelect(1, bk.kinds[1].kind)) + '</div>';
      h += '<div class="grp" role="group" aria-label="Timing" style="justify-content:flex-start">' + chip('sync', 'In sync', !bk.echo) + chip('echo', 'One beat later', bk.echo) + '</div>';
      h += '<p class="help">They copy the leader\'s moves and bob on every beat. They show in the preview and in every video.</p>';
    } else h += '<p class="help">Up to two characters stand left and right of you and copy your moves.</p>';
    h += '</div>';
    return h;
  };
  U.mapHtml = function () {
    var rows = DN.MOVES.map(function (mv) {
      var a = PP.ACTIONS.filter(function (x) { return x.id === mv.act; })[0];
      return '<tr><th>' + PP.BUTTON_NAMES[PP.map[mv.act]] + '</th><td>' + mv.name + '</td></tr>';
    }).join('');
    return '<table class="keys" aria-label="Dance buttons"><tbody>' + rows + '<tr><th>' + PP.BUTTON_NAMES[PP.map.dtap] + '</th><td>Tap tempo</td></tr><tr><th>' + PP.BUTTON_NAMES[PP.map.dlen] + '</th><td>Move length (1, 2 or 4 beats)</td></tr></tbody></table>';
  };
  /* the short reminder on the stage while dance mode is on */
  U.hintHtml = function () {
    if (!D.on || H.mode() === 'review') return '';
    var map = DN.MOVES.map(function (mv) { return '<span><b>' + PP.BUTTON_NAMES[PP.map[mv.act]].replace('D-pad ', '') + '</b> ' + mv.name + '</span>'; }).join('');
    var nx = U.pendingText();
    return '<div class="dmap">' + map + '</div><div class="dnext">' + (nx ? 'Next on the beat: ' + esc(nx) : 'Each move lasts ' + D.len + (D.len === 1 ? ' beat' : ' beats') + '.') + '</div>';
  };
  U.updateHint = function () {
    var el = $('dhint'); if (!el) return;
    var s = U.hintHtml(); if (s !== last) { last = s; el.innerHTML = s; el.hidden = !s; }
  };
  /* the beat light on the stage: tt is the time, bpm the tempo */
  U.light = function (tt, bpm, show) {
    var el = $('beat'); if (!el) return;
    el.hidden = !show; if (!show) return;
    var tb = tt / (60 / bpm), f = tb - Math.floor(tb), k = ((Math.floor(tb) % 4) + 4) % 4;
    var on = tt >= 0 && f < 0.3;
    if (tt < 0) on = f < 0.3;
    el.className = 'beat' + (on ? ' on' : '') + (k === 0 ? ' one' : '');
    el.textContent = String(k + 1);
  };

  function onChange(e) {
    if (H.panel() !== 'dance') return;
    var el = e.target;
    if (el.id === 'dBpm') { D.bpm = DN.clampBpm(el.value); H.persist(); H.renderPanel(); }
    if (el.getAttribute && el.getAttribute('data-bk') !== null) {
      var i = parseInt(el.getAttribute('data-bk'), 10), bk = U.bk(); bk.kinds[i] = { kind: el.value, color: 0 };
      H.persist(); H.backupsChanged(); H.renderPanel();
    }
  }
  function onClick(e) {
    var b = e.target.closest('button[data-d]'); if (!b || b.disabled || H.panel() !== 'dance') return;
    var a = b.getAttribute('data-d'), bk = U.bk();
    if (a === 'on') { D.on = !D.on; U.stopPreview(); H.danceToggled(); }
    else if (a === 'tap') return U.tap();
    else if (a === 'half') { D.bpm = DN.clampBpm(D.bpm / 2); }
    else if (a === 'double') { D.bpm = DN.clampBpm(D.bpm * 2); }
    else if (a === 'click') D.click = !D.click;
    else if (a === 'song') return $('songFile').click();
    else if (a === 'nosong') { U.stopPreview(); song = null; }
    else if (a === 'preview') { if (prev) U.stopPreview(); else U.startPreview(); }
    else if (a.indexOf('off') === 0 && song) song.offset = Math.round((song.offset + parseInt(a.slice(3), 10) / 1000) * 1000) / 1000;
    else if (a.indexOf('len') === 0) D.len = parseInt(a.slice(3), 10);
    else if (a === 'bk') { bk.on = !bk.on; H.backupsChanged(); }
    else if (a === 'bn1' || a === 'bn2') { bk.n = a === 'bn1' ? 1 : 2; H.backupsChanged(); }
    else if (a === 'sync' || a === 'echo') { bk.echo = a === 'echo'; H.backupsChanged(); }
    H.persist(); H.renderPanel();
  }
})();
