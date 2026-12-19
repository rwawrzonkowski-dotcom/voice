/* DIBS Episode Engine: the long export. One MP4 of up to 20 minutes (1080p, 30 fps, H.264 plus AAC) and a .wav of the whole mix.
   It is built on sk-mp4.js (its box and track builders, SK.mp4._internals, and the same BT.709 limited range I420 frames), but streaming, so a long
   episode does not sit in memory: every encoded picture and every audio packet is kept as bytes only until about 2 seconds have gathered, then handed to
   a Blob part (the browser may keep Blob parts on disk) and only the size, length and key flag of each sample is remembered. The moov box is built at the end
   (with co64 offsets if the file passes 4 GB) and the file is put together as [ftyp, moov, mdat header, ...parts] (faststart, like sk-mp4's files).
   The sound is asked for window by window (about 20 s each, in order) with audioWindow and fed to AudioEncoder (AAC-LC, 44.1 kHz, stereo, 128 kbps).
   Plain ES5 in an IIFE. Nothing is fetched. Needs SK.mp4 (sk-mp4.js).
   API:
     EP.exportMp4.supported() -> boolean (VideoEncoder and VideoFrame exist)
     EP.exportMp4({ width, height, frames, draw(i, ctx, canvas), audioWindow(startSec, secs) -> Promise<AudioBuffer 44.1 kHz | null>,
                    onProgress(p 0..1, etaSec), isCancelled(), fileHandle }) -> Promise<{ blob, codec, audio, voice, bytes, frames, notes: [text], saved }>
        draw paints frame i (at i / 30 s) on ctx; the canvas is white before every call. audioWindow may be left out (a silent track is written) and may resolve null
        for a quiet window. audio: a sound track was written. voice: at least one window had sound. When AAC cannot be encoded here the file is video only,
        audio is false and notes says so. fileHandle: a FileSystemFileHandle from showSaveFilePicker; the same bytes are written to it (saved: true).
        Rejects with err.code 'unsupported' (no H.264 encoder here), 'cancelled' or 'failed'.
     EP.exportWav({ secs, audioWindow, onProgress(p), isCancelled() }) -> Promise<Blob> 16 bit stereo 44.1 kHz wav, built from windows of 20 s; null windows are silence
     EP.exportMp4.WINDOW_SECS: the audio window length asked for (a whole number of AAC frames, a little under 20 s) */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {};
  var SK = window.SK;
  var I = SK && SK.mp4 && SK.mp4._internals;
  var FPS = 30, ATS = 44100, AAC_FRAME = 1024, GROUP = 60;              // a group is 60 pictures: 2 seconds
  var WIN_FRAMES = 861, WIN_SAMPLES = WIN_FRAMES * AAC_FRAME;           // about 19.99 s, a whole number of AAC frames so windows join with no gap
  var AAC_CFG = { codec: 'mp4a.40.2', sampleRate: ATS, numberOfChannels: 2, bitrate: 128000, aac: { format: 'aac' } };

  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function supported() { return !!I && typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function'; }

  /* the chunk table, moov and file around the samples. v: video record, a: audio record or null.
     record = { samples: [{ size, dur, key, cts }], description, chunks: [counts], rel: [byte offset of each chunk inside the mdat], width, height } */
  function buildFile(v, a, payload) {
    var now = I.mp4Now(), ftyp = I.box('ftyp', [I.fcc('isom'), I.be32(512), I.fcc('isom'), I.fcc('iso2'), I.fcc('avc1'), I.fcc('mp41')]), i;
    var shift = 0;
    for (i = 0; i < v.samples.length; i++) { var o = v.samples[i].cts; if (o < 0 && -o > shift) shift = -o; }
    var vs = new Array(v.samples.length);
    for (i = 0; i < vs.length; i++) vs[i] = { size: v.samples[i].size, dur: v.samples[i].dur, key: v.samples[i].key, cts: v.samples[i].cts + shift };
    var as = null;
    if (a) { as = new Array(a.samples.length); for (i = 0; i < as.length; i++) as[i] = { size: a.samples[i].size, dur: I.AAC_FRAME, key: true, cts: 0 }; }
    function moov(co64, base) {
      var vt = { id: 1, kind: 'vide', ts: I.VTS, samples: vs, description: v.description, width: v.width, height: v.height, chunks: v.chunks, offsets: v.rel.map(function (r) { return r + base; }), shift: shift, co64: co64 };
      var at = a ? { id: 2, kind: 'soun', ts: I.ATS, samples: as, description: a.description, chunks: a.chunks, offsets: a.rel.map(function (r) { return r + base; }), co64: co64 } : null;
      var vk = I.buildTrack(vt, now, 0), ak = at ? I.buildTrack(at, now, 0) : null, ms = Math.max(vk.ms, ak ? ak.ms : 0);
      return I.box('moov', [I.full('mvhd', 0, 0, [I.be32(now), I.be32(now), I.be32(1000), I.be32(ms), I.be32(0x00010000), I.be16(0x0100), I.be16(0), I.zeros(8), I.MATRIX, I.zeros(24), I.be32(at ? 3 : 2)]), vk.trak].concat(ak ? [ak.trak] : []));
    }
    var co64 = false, m = moov(false, 0), big = payload + 8 > 0xffffffff;
    if (big || ftyp.length + m.length + 8 + payload > 0xffffffff) { co64 = true; m = moov(true, 0); }
    var hdr = big ? I.join([I.be32(1), I.fcc('mdat'), I.be32(Math.floor((payload + 16) / 4294967296)), I.be32((payload + 16) >>> 0)]) : I.join([I.be32(payload + 8), I.fcc('mdat')]);
    var base = ftyp.length + m.length + hdr.length, m2 = moov(co64, base);
    if (m2.length !== m.length) throw new Error('mp4 layout changed');
    return { ftyp: ftyp, moov: m2, hdr: hdr, co64: co64, durationMs: 0 };
  }

  /* the sound of one window as two Float32Arrays of exactly `count` samples (silence where the buffer is short or missing) */
  function windowPcm(buf, count) {
    var l = new Float32Array(count), r = new Float32Array(count), voice = false;
    try {
      if (buf && buf.getChannelData && buf.sampleRate === ATS) {
        var c0 = buf.getChannelData(0), c1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : c0, k = Math.min(count, c0.length);
        l.set(c0.subarray(0, k)); r.set(c1.subarray(0, k));
        var step = 31, i;
        for (i = 0; i < k; i += step) if (Math.abs(c0[i]) > 0.001 || Math.abs(c1[i]) > 0.001) { voice = true; break; }
      }
    } catch (e) {}
    return { l: l, r: r, voice: voice, wrongRate: !!(buf && buf.sampleRate && buf.sampleRate !== ATS) };
  }

  function exportMp4(o) {
    var W = o.width, H = o.height, n = o.frames;
    if (!supported()) return Promise.reject(fail('unsupported', 'no VideoEncoder'));
    if (!(n > 0)) return Promise.reject(fail('failed', 'nothing to export'));
    var totalSec = n / FPS, aacFrames = Math.ceil(totalSec * ATS / AAC_FRAME), aacSamples = aacFrames * AAC_FRAME;
    return Promise.all([
      I.pickVideoConfig(W, H),
      (typeof window.AudioEncoder === 'function' && typeof window.AudioData === 'function')
        ? Promise.resolve().then(function () { return AudioEncoder.isConfigSupported(AAC_CFG); }).then(function (r) { return !!(r && r.supported); }, function () { return false; })
        : Promise.resolve(false)
    ]).then(function (res) {
      var cfg = res[0], haveAac = res[1];
      return new Promise(function (resolve, reject) {
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true });
        var yuv = new Uint8Array(W * H * 3 / 2), useI420 = true;
        var vq = [], vSamples = [], vChunks = [], vRel = [], vDescr = null, vOut = 0;       // encoded pictures waiting for their group, what is kept per sample, chunk tables
        var aq = [], aSamples = [], aChunks = [], aRel = [], aDescr = null, aOut = 0;
        var parts = [], pos = 0, err = null, venc, aenc = null, i = 0, closed = false, notes = [], voice = false, audioFed = 0, t0 = Date.now(), lastTick = 0;
        function bail(e) { if (closed) return; closed = true; try { venc.close(); } catch (x) {} try { if (aenc) aenc.close(); } catch (x) {} reject(e); }
        function tick(p, force) {
          var now = Date.now();
          if (!force && now - lastTick < 250) return;
          lastTick = now;
          var eta = p > 0.02 ? (now - t0) / 1000 * (1 - p) / p : null;
          if (o.onProgress) o.onProgress(Math.min(1, p), eta);
        }
        /* hand a group of pictures and the sound that has come out so far to a Blob part */
        function drain(force) {
          while (vq.length >= GROUP || (force && (vq.length || aq.length))) {
            var take = vq.splice(0, GROUP), blobs = [], bytes = 0, k;
            if (take.length) {
              vChunks.push(take.length); vRel.push(pos);
              for (k = 0; k < take.length; k++) { blobs.push(take[k]); bytes += take[k].length; }
              pos += bytes;
            }
            if (aq.length) {
              var ab = 0; aChunks.push(aq.length); aRel.push(pos);
              for (k = 0; k < aq.length; k++) { blobs.push(aq[k]); ab += aq[k].length; }
              aq = []; pos += ab; bytes += ab;
            }
            if (blobs.length) parts.push(new Blob(blobs));
            if (!force && vq.length < GROUP) break;
          }
        }
        try {
          venc = new VideoEncoder({
            output: function (chunk, meta) {
              if (meta && meta.decoderConfig && meta.decoderConfig.description && !vDescr) vDescr = I.toBytes(meta.decoderConfig.description);
              var data = I.copyOut(chunk), pts = Math.round(chunk.timestamp * I.VTS / 1e6);
              vSamples.push({ size: data.length, dur: I.VDELTA, key: chunk.type === 'key', cts: pts - vOut * I.VDELTA }); vOut++;
              vq.push(data);
            },
            error: function (e) { err = e; }
          });
          venc.configure(cfg);
        } catch (e) { return reject(fail('unsupported', String(e && e.message || e))); }
        if (haveAac) {
          try {
            aenc = new AudioEncoder({
              output: function (chunk, meta) {
                if (meta && meta.decoderConfig && meta.decoderConfig.description && !aDescr) aDescr = I.toBytes(meta.decoderConfig.description);
                if (aOut >= aacFrames) return;                                          // a spare packet past the end of the video
                var data = I.copyOut(chunk); aSamples.push({ size: data.length }); aOut++; aq.push(data);
              },
              error: function (e) { err = e; }
            });
            aenc.configure(AAC_CFG);
          } catch (e) { aenc = null; notes.push('AAC sound could not start, so the video has no sound track.'); }
        } else notes.push('This browser cannot encode AAC sound, so the video has no sound track.');

        /* sound is asked for one window ahead of the pictures, in order */
        function feedAudio() {
          var count = Math.min(WIN_SAMPLES, aacSamples - audioFed), start = audioFed / ATS, secs = count / ATS;
          return Promise.resolve().then(function () { return o.audioWindow ? o.audioWindow(start, secs) : null; }).then(null, function () { notes.push('One stretch of sound could not be made and is silent.'); return null; }).then(function (buf) {
            var pcm = windowPcm(buf, count), pos2 = 0, BLOCK = 4096;
            if (pcm.voice) voice = true;
            if (pcm.wrongRate && notes.indexOf('A sound window was not 44.1 kHz and was left silent.') < 0) notes.push('A sound window was not 44.1 kHz and was left silent.');
            return (function pump() {
              if (closed || err) return Promise.resolve();
              if (pos2 >= count) return Promise.resolve();
              if (aenc.encodeQueueSize > 8) return pause(3).then(pump);
              var nf = Math.min(BLOCK, count - pos2), block = new Float32Array(nf * 2);
              block.set(pcm.l.subarray(pos2, pos2 + nf), 0); block.set(pcm.r.subarray(pos2, pos2 + nf), nf);
              var ad = new AudioData({ format: 'f32-planar', sampleRate: ATS, numberOfFrames: nf, numberOfChannels: 2, timestamp: Math.round((audioFed + pos2) * 1e6 / ATS), data: block });
              aenc.encode(ad); ad.close(); pos2 += nf;
              if (pos2 % (BLOCK * 8) === 0) return pause(0).then(pump);
              return pump();
            })().then(function () { audioFed += count; });
          });
        }

        function step() {
          if (closed) return;
          if (err) return bail(fail('failed', String(err && err.message || err)));
          if (o.isCancelled && o.isCancelled()) return bail(fail('cancelled', 'cancelled'));
          var s0 = Date.now();
          while (i < n) {
            if (venc.encodeQueueSize > 4) return pause(3).then(step);          /* back-pressure: wait while the encoder is behind */
            if (aenc && audioFed < aacSamples && audioFed < (i / FPS + 1) * ATS) return feedAudio().then(step, function (e) { bail(fail('failed', String(e && e.message || e))); });
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            try { o.draw(i, ctx, cv); } catch (e) { return bail(fail('failed', 'drawing failed: ' + (e && e.message || e))); }
            var fr, ts = Math.round(i * 1e6 / FPS);
            try {
              if (useI420) {
                try {
                  I.toI420(ctx.getImageData(0, 0, W, H).data, W, H, yuv);
                  fr = new VideoFrame(yuv, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: ts, duration: I.FRAME_US, colorSpace: I.I420_COLOR });
                } catch (e3) { useI420 = false; fr = null; }
              }
              if (!fr) fr = new VideoFrame(cv, { timestamp: ts, duration: I.FRAME_US });
              venc.encode(fr, { keyFrame: i % I.KEY_EVERY === 0 });
            } catch (e2) { try { if (fr) fr.close(); } catch (x) {} return bail(fail('failed', String(e2 && e2.message || e2))); }
            fr.close(); i++;
            drain(false);
            tick(0.95 * i / n, false);
            if (Date.now() - s0 > 40) return pause(0).then(step);              /* let the page breathe: the progress bar paints, Cancel can be pressed */
          }
          tick(0.95, true);
          finish();
        }

        function finish() {
          venc.flush().then(function () {
            if (err) throw err;
            if (!vDescr || vSamples.length !== n) throw new Error('the encoder gave ' + vSamples.length + ' of ' + n + ' frames');
            try { venc.close(); } catch (x) {}
            if (!aenc) return null;
            return (function more() { return audioFed < aacSamples ? feedAudio().then(more) : Promise.resolve(); })().then(function () { return aenc.flush(); }).then(function () { try { aenc.close(); } catch (x) {} });
          }).then(function () {
            if (closed) return;
            if (err) throw err;
            tick(0.98, true);
            drain(true);
            var haveAudio = !!(aenc && aDescr && aSamples.length > 0);
            if (aenc && !haveAudio) notes.push('The sound encoder gave nothing, so the video has no sound track.');
            var vrec = { samples: vSamples, description: vDescr, chunks: vChunks, rel: vRel, width: W, height: H };
            var arec = haveAudio ? { samples: aSamples, description: aDescr, chunks: aChunks, rel: aRel } : null;
            var f = buildFile(vrec, arec, pos);
            var blob = new Blob([f.ftyp, f.moov, f.hdr].concat(parts), { type: 'video/mp4' });
            parts = null;
            var result = { blob: blob, codec: cfg.codec, audio: haveAudio, voice: haveAudio && voice, bytes: blob.size, frames: n, notes: notes, saved: false, co64: f.co64 };
            if (o.fileHandle && o.fileHandle.createWritable) {
              return o.fileHandle.createWritable().then(function (w) { return w.write(blob).then(function () { return w.close(); }); }).then(function () { result.saved = true; return result; }, function (e) { notes.push('Saving straight to the chosen file did not work (' + (e && e.message || 'error') + '); the video is kept in memory instead.'); return result; });
            }
            return result;
          }).then(function (result) {
            if (closed || !result) return;
            closed = true; tick(1, true); resolve(result);
          }).then(null, function (e) { bail(e && e.code ? e : fail('failed', String(e && e.message || e))); });
        }
        step();
      });
    });
  }
  exportMp4.supported = supported;
  exportMp4.WINDOW_SECS = WIN_SAMPLES / ATS;
  EP.exportMp4 = exportMp4;

  /* ---------- the sound alone: a 16 bit stereo wav, built window by window ---------- */
  EP.exportWav = function (o) {
    var total = Math.max(1, Math.round(o.secs * ATS)), WIN = 20 * ATS, parts = [], done = 0;
    var hd = new ArrayBuffer(44), dv = new DataView(hd), bytes = total * 4;
    function str(p, s) { for (var k = 0; k < s.length; k++) dv.setUint8(p + k, s.charCodeAt(k)); }
    str(0, 'RIFF'); dv.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
    dv.setUint32(24, ATS, true); dv.setUint32(28, ATS * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, bytes, true);
    parts.push(hd);
    return (function next() {
      if (done >= total) return Promise.resolve(new Blob(parts, { type: 'audio/wav' }));
      if (o.isCancelled && o.isCancelled()) return Promise.reject(fail('cancelled', 'cancelled'));
      var count = Math.min(WIN, total - done), start = done / ATS;
      return Promise.resolve().then(function () { return o.audioWindow ? o.audioWindow(start, count / ATS) : null; }).then(null, function () { return null; }).then(function (buf) {
        var pcm = windowPcm(buf, count), out = new Int16Array(count * 2), i, v;
        for (i = 0; i < count; i++) {
          v = pcm.l[i]; v = v > 1 ? 1 : (v < -1 ? -1 : v); out[i * 2] = v < 0 ? v * 32768 : v * 32767;
          v = pcm.r[i]; v = v > 1 ? 1 : (v < -1 ? -1 : v); out[i * 2 + 1] = v < 0 ? v * 32768 : v * 32767;
        }
        parts.push(new Blob([out.buffer]));
        done += count;
        if (o.onProgress) o.onProgress(done / total);
        return pause(0).then(next);
      });
    })();
  };
})();
