/* DIBS Puppet Studio: voice, take files and exports.
   A take = { fps: 30, n: frames, aspect, backdrop, slots: [{ kind, color, data: [[numbers per frame]...] }], voice: { blob, mime, ext, offsetMs } or null }.
   Every export draws the frames again from the numbers, one by one, so it does not depend on how fast the computer is. */
(function () {
  'use strict';
  var SK = window.SK, PP = window.PP;
  var ATS = 44100;

  /* ---------- the voice ---------- */
  PP.pickAudioMime = function () {
    var list = ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'], i;
    try { if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return ''; for (i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    return '';
  };
  PP.extOfMime = function (m) { return /mp4|aac/.test(m || '') ? 'm4a' : (/ogg/.test(m || '') ? 'ogg' : 'webm'); };

  function blobBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsArrayBuffer(blob); });
  }
  /* the recorded voice as a 44.1 kHz stereo AudioBuffer exactly n / 30 seconds long (shorter is padded with silence); resolves null when it cannot be decoded */
  PP.decodeVoice = function (voice, n) {
    if (!voice || !voice.blob) return Promise.resolve(null);
    var AC = window.AudioContext || window.webkitAudioContext, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AC || !OAC) return Promise.resolve(null);
    var secs = n / PP.FPS, len = Math.max(1, Math.round(secs * ATS));
    return blobBuffer(voice.blob).then(function (ab) {
      var ac = new AC();
      return new Promise(function (res, rej) { var p = ac.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }).then(function (buf) {
        try { ac.close(); } catch (e) {}
        return new Promise(function (resolve, reject) {
          var oc = new OAC(2, len, ATS), src = oc.createBufferSource(), off = (voice.offsetMs || 0) / 1000;
          src.buffer = buf; src.connect(oc.destination);
          if (off >= 0) src.start(off); else src.start(0, -off);
          var p2 = oc.startRendering(); oc.oncomplete = function (e) { resolve(e.renderedBuffer); };
          if (p2 && p2.then) p2.then(resolve, reject);
        });
      });
    }).then(function (b) { return b; }, function () { return null; });
  };
  /* 16 bit PCM wav of an AudioBuffer */
  PP.wavBlob = function (buf) {
    var ch = Math.min(2, buf.numberOfChannels), len = buf.length, rate = buf.sampleRate, bytes = len * ch * 2, ab = new ArrayBuffer(44 + bytes), dv = new DataView(ab), i, c, o = 44;
    function str(p, s) { for (var k = 0; k < s.length; k++) dv.setUint8(p + k, s.charCodeAt(k)); }
    str(0, 'RIFF'); dv.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, bytes, true);
    var d = []; for (c = 0; c < ch; c++) d.push(buf.getChannelData(c));
    for (i = 0; i < len; i++) for (c = 0; c < ch; c++) { var v = Math.max(-1, Math.min(1, d[c][i])); dv.setInt16(o, v < 0 ? v * 32768 : v * 32767, true); o += 2; }
    return new Blob([ab], { type: 'audio/wav' });
  };
  PP.hasSound = function (buf) {
    if (!buf) return false;
    var d = buf.getChannelData(0), i, m = 0;
    for (i = 0; i < d.length; i += 17) { var a = Math.abs(d[i]); if (a > m) m = a; }
    return m > 0.002;
  };
  PP.aacSupported = function () {
    try {
      if (typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') return Promise.resolve(false);
      return Promise.resolve(AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: ATS, numberOfChannels: 2, bitrate: 128000, aac: { format: 'aac' } })).then(function (r) { return !!(r && r.supported); }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  };

  /* ---------- a take as a frame source ---------- */
  PP.frameOf = function (take, i) {
    var slots = [], k, s;
    for (k = 0; k < take.slots.length; k++) { s = take.slots[k]; slots.push({ kind: s.kind, color: s.color, ps: PP.fromArray(s.data[Math.min(i, s.data.length - 1)]) }); }
    var dn = take.dance;
    if (dn && dn.bk && dn.bk.on) {      // the backup dancers are drawn from the saved beat and moves, so a re-render is exact
      var D = { bpm: dn.bpm, events: dn.events, echo: !!dn.bk.echo }, bp, j;
      for (j = 0; j < dn.bk.n; j++) { bp = PP.dance.BACKUP_POS[dn.bk.n === 1 ? 1 : j]; slots.push({ kind: dn.bk.kinds[j].kind, color: dn.bk.kinds[j].color, ps: PP.dance.backupState(i / PP.FPS, D, bp.x, bp.z, j) }); }
    }
    return { t: i / PP.FPS, slots: slots };
  };
  PP.takeKinds = function (take) {
    var l = take.slots.map(function (s) { return { kind: s.kind, color: s.color }; }), dn = take.dance;
    if (dn && dn.bk && dn.bk.on) for (var j = 0; j < dn.bk.n; j++) l.push({ kind: dn.bk.kinds[j].kind, color: dn.bk.kinds[j].color });
    return l;
  };
  PP.sizeFor = function (aspect) { return aspect === '16:9' ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 }; };

  /* ---------- the take file: a zip with take.json and the voice ---------- */
  function songExt(n) { var m = /\.([a-z0-9]{2,4})$/i.exec(n || ''); return m ? m[1].toLowerCase() : 'bin'; }
  PP.takeFile = function (take) {
    var z = SK.zipBuilder(), meta = {
      format: 'dibs-puppet-take', v: 1, fps: PP.FPS, n: take.n, aspect: take.aspect, backdrop: take.set ? take.set.wall : take.backdrop, fields: PP.FIELDS, emotes: PP.EMOTES,
      slots: take.slots.map(function (s) { return { kind: s.kind, color: s.color, data: s.data }; }),
      voice: take.voice && take.voice.blob ? { file: 'voice.' + take.voice.ext, mime: take.voice.mime, offsetMs: take.voice.offsetMs || 0 } : null, saved: new Date().toISOString()
    };
    var dn = take.dance, sg = dn && dn._song;
    if (dn) meta.dance = { bpm: dn.bpm, offset: dn.offset, events: dn.events, bk: dn.bk, song: dn.song ? { name: dn.song.name, size: dn.song.size, dur: dn.song.dur, offset: dn.song.offset, bpm: dn.song.bpm, file: sg && sg.file && sg.file.size <= 12e6 ? 'song.' + songExt(sg.name) : null } : null };
    return z.add('take.json', JSON.stringify(meta)).then(function () { return meta.dance && meta.dance.song && meta.dance.song.file ? z.add(meta.dance.song.file, sg.file) : null; }).then(function () { return take.voice && take.voice.blob ? z.add('voice.' + take.voice.ext, take.voice.blob) : null; }).then(function () { return take.set ? PP.packSet(z, take.set, 'set/') : null; }).then(function () { return z.finish(); });
  };
  PP.readTake = function (blob) {
    return SK.readZip(blob).then(function (files) {
      if (!files['take.json']) throw new Error('This is not a Puppet Studio take.');
      var meta;
      try { meta = JSON.parse(new TextDecoder().decode(files['take.json'])); } catch (e) { throw new Error('This take file is damaged.'); }
      if (meta.format !== 'dibs-puppet-take' || !meta.slots || !meta.slots.length) throw new Error('This is not a Puppet Studio take.');
      if (meta.fields && meta.fields.join() !== PP.FIELDS.join()) {
        // a take saved with another field order: put every number where it belongs
        var idx = PP.FIELDS.map(function (f) { return meta.fields.indexOf(f); });
        meta.slots.forEach(function (s) { s.data = s.data.map(function (row) { return idx.map(function (j) { return j < 0 ? 0 : row[j]; }); }); });
      }
      var take = { fps: PP.FPS, n: meta.n, aspect: meta.aspect === '16:9' ? '16:9' : '9:16', backdrop: meta.backdrop || 'classroom', slots: meta.slots.map(function (s) { return { kind: s.kind, color: s.color || 0, data: s.data }; }), voice: null };
      if (meta.voice && files[meta.voice.file]) take.voice = { blob: new Blob([files[meta.voice.file]], { type: meta.voice.mime || 'audio/webm' }), mime: meta.voice.mime || 'audio/webm', ext: PP.extOfMime(meta.voice.mime), offsetMs: meta.voice.offsetMs || 0 };
      if (meta.dance && meta.dance.bpm) {
        var md = meta.dance, bk = md.bk || {}, ok = function (k) { return window.DP && window.DP.PUPPETS[k]; };
        take.dance = { bpm: PP.dance.clampBpm(md.bpm), offset: +md.offset || 0, events: (md.events || []).filter(function (e) { return e && PP.dance.MOVES.some(function (m) { return m.id === e.m; }); }).map(function (e) { return { b: Math.round(+e.b) || 0, m: e.m, n: [1, 2, 4].indexOf(e.n) >= 0 ? e.n : 2, dir: e.dir === -1 ? -1 : 1 }; }),
          bk: { on: !!bk.on, n: bk.n === 1 ? 1 : 2, echo: !!bk.echo, kinds: [0, 1].map(function (i) { var k = bk.kinds && bk.kinds[i]; return k && ok(k.kind) ? { kind: k.kind, color: k.color || 0 } : { kind: i ? 'ivy' : 'chance', color: 0 }; }) },
          song: md.song ? { name: String(md.song.name || '').slice(0, 80), size: md.song.size, dur: md.song.dur, offset: md.song.offset, bpm: md.song.bpm } : null, _songBlob: null };
        if (md.song && md.song.file && files[md.song.file]) take.dance._songBlob = new Blob([files[md.song.file]]);
      }
      take.n = Math.min(take.n || 0, take.slots[0].data.length) || take.slots[0].data.length;
      // the set the take was made in; an older take has none, so its backdrop becomes a plain set
      take.set = PP.unpackSet(files, 'set/') || PP.cleanSet({ wall: take.backdrop, floor: 'none', props: [] });
      take.backdrop = take.set.wall;
      return take;
    });
  };

  /* ---------- video ---------- */
  function canvasBlob(cv) { return new Promise(function (res) { cv.toBlob(res, 'image/png'); }); }
  /* how a take's set is drawn in an export: o.bg 'green' or 'none' replaces the wall and floor, o.props false leaves the props out, o.solid turns a see-through wall into cream paper */
  function setOpts(take, o) { return { set: take.set, bg: o.bg, solid: !!o.solid, props: o.props !== false, framing: o.framing }; }
  /* MP4 from the take, frame by frame. o = { aspect, backdrop, audio (AudioBuffer or null), onProgress, isCancelled } -> { blob, audio, voice, w, h } */
  PP.exportMp4 = function (take, o) {
    var sz = PP.sizeFor(o.aspect);
    return Promise.all([PP.loadLooks(PP.takeKinds(take)), PP.ready(take.set)]).then(function () {
      return SK.mp4.encode({
        width: sz.w, height: sz.h, frames: take.n, audio: o.audio || null, onProgress: o.onProgress, isCancelled: o.isCancelled,
        draw: function (i, ctx) { PP.drawFrame(ctx, sz.w, sz.h, PP.frameOf(take, i), null, setOpts(take, o)); }
      });
    }).then(function (r) { r.w = sz.w; r.h = sz.h; return r; });
  };
  /* transparent PNG pictures in a zip, with the voice and a README */
  PP.exportPngZip = function (take, o) {
    var sz = PP.sizeFor(o.aspect), cv = document.createElement('canvas'), z = SK.zipBuilder(), i = 0;
    cv.width = sz.w; cv.height = sz.h;
    var ctx = cv.getContext('2d');
    function pad(n) { var s = String(n); while (s.length < 5) s = '0' + s; return s; }
    return Promise.all([PP.loadLooks(PP.takeKinds(take)), PP.ready(take.set)]).then(function () {
      return new Promise(function (resolve, reject) {
        (function step() {
          if (o.isCancelled && o.isCancelled()) { var e = new Error('cancelled'); e.code = 'cancelled'; return reject(e); }
          if (i >= take.n) return resolve();
          PP.drawFrame(ctx, sz.w, sz.h, PP.frameOf(take, i), null, { set: take.set, bg: 'none', props: o.props !== false });
          canvasBlob(cv).then(function (b) { return z.add('frames/' + pad(i + 1) + '.png', b); }).then(function () {
            i++; if (o.onProgress) o.onProgress(0.9 * i / take.n);
            if (i % 4 === 0) setTimeout(step, 0); else step();
          }, reject);
        })();
      });
    }).then(function () {
      var wavP = o.audio ? Promise.resolve(PP.wavBlob(o.audio)) : Promise.resolve(null);
      return wavP.then(function (wav) {
        return (wav ? z.add('voice.wav', wav) : Promise.resolve()).then(function () {
          return z.add('README.txt', readme(take, sz, !!wav));
        });
      });
    }).then(function () { if (o.onProgress) o.onProgress(1); return { blob: z.finish(), w: sz.w, h: sz.h, frames: take.n }; });
  };
  function readme(take, sz, hasWav) {
    return ['DIBS Puppet Studio: transparent pictures', '',
      'frames/00001.png and up: ' + take.n + ' pictures, ' + sz.w + ' by ' + sz.h + ', see-through background (PNG with alpha).',
      'Frame rate: 30 frames per second, no gaps, no dropped frames.', hasWav ? 'voice.wav: the voice, 44.1 kHz stereo, starts at the same moment as the first picture.' : 'There is no voice in this take.', '',
      'Final Cut Pro: File, Import, Media. Choose the frames folder, turn on Create Sequence (or Image Sequence), set the rate to 30 fps. Drop voice.wav under it.',
      'Premiere Pro: File, Import. Pick the first picture (00001.png) and turn on Image Sequence. Right click the clip, Modify, Interpret Footage, 30 fps.',
      'DaVinci Resolve: Media page, open the folder, the pictures show up as one clip. Set the clip frame rate to 30. Add voice.wav to the audio track.',
      'CapCut, iMovie and phone editors: make a video from the pictures first with a free tool, or use the MP4 and the green screen export instead.', ''].join('\n');
  }

  /* when the browser cannot put sound into an MP4 itself: play the take once and record the canvas and the voice together */
  PP.exportRealtime = function (take, o) {
    var sz = PP.sizeFor(o.aspect), cv = document.createElement('canvas'), ctx = cv.getContext('2d'), AC = window.AudioContext || window.webkitAudioContext;
    cv.width = sz.w; cv.height = sz.h;
    if (!cv.captureStream || !window.MediaRecorder) return Promise.reject(new Error('This browser cannot record video here.'));
    var mimes = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'], mime = '', i;
    for (i = 0; i < mimes.length; i++) if (MediaRecorder.isTypeSupported(mimes[i])) { mime = mimes[i]; break; }
    return Promise.all([PP.loadLooks(PP.takeKinds(take)), PP.ready(take.set)]).then(function () {
      var stream = cv.captureStream(30), ac = null, src = null;
      if (o.audio && AC) {
        ac = new AC(); var dest = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = o.audio; src.connect(dest);
        dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
      }
      var rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8000000 } : undefined), chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      return new Promise(function (resolve, reject) {
        var t0 = 0, dead = false;
        rec.onstop = function () { if (ac) { try { ac.close(); } catch (e) {} } if (dead) { var e = new Error('cancelled'); e.code = 'cancelled'; return reject(e); } resolve({ blob: new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' }), w: sz.w, h: sz.h, audio: !!o.audio, realtime: true }); };
        rec.start(250);
        if (src) { try { src.start(); } catch (e) {} }
        t0 = performance.now();
        (function tick() {
          var t = (performance.now() - t0) / 1000, f = Math.floor(t * PP.FPS);
          if ((o.isCancelled && o.isCancelled()) || f >= take.n) { dead = !!(o.isCancelled && o.isCancelled()); try { rec.stop(); } catch (e) {} return; }
          PP.drawFrame(ctx, sz.w, sz.h, PP.frameOf(take, f), null, setOpts(take, o));
          if (o.onProgress) o.onProgress(f / take.n);
          requestAnimationFrame(tick);
        })();
      });
    });
  };
})();
