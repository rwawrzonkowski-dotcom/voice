/* DIBS Stickers: a deterministic, offline MP4 exporter.
   Every frame is drawn by the page at exactly 30 frames a second (frame i is at i/30 s, 33333 microseconds long) and encoded with
   WebCodecs VideoEncoder (H.264 Main@4.0, falling back to Baseline or High), as fast as the device can: nothing is recorded in real time.
   Our own muxer writes a standard, non-fragmented MP4 with the moov box BEFORE the mdat box (faststart), BT.709 limited range colour tags,
   a constant 1/30 s frame spacing and, where AudioEncoder can do AAC-LC, a stereo 44.1 kHz audio track: silent, or the given audio (o.audio).
   No libraries, nothing is fetched.
   API: SK.mp4.supported() -> boolean (sync check for VideoEncoder and VideoFrame)
        SK.mp4.encode({ width, height, frames, draw(i, ctx, canvas), onProgress(0..1), isCancelled(), audio })
          -> Promise<{ blob, codec, audio, voice }> (audio: a track was written, voice: it holds the given audio). Rejects with err.code 'unsupported' (no usable H.264 encoder), 'cancelled' or 'failed'.
        SK.mp4.mux(video, audio) -> Blob (exposed for tests).
        SK.mp4._internals: the box and track builders and the I420 conversion, for the long streaming export in ep-export.js. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  var FPS = 30, FRAME_US = 33333, VTS = 30000, VDELTA = 1000, KEY_EVERY = 30, ATS = 44100, AAC_FRAME = 1024;
  var VIDEO_CODECS = ['avc1.4d0028', 'avc1.42e028', 'avc1.640028'];

  /* ---------- bytes ---------- */
  function be32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function be16(n) { return [(n >> 8) & 255, n & 255]; }
  function fcc(s) { return [s.charCodeAt(0), s.charCodeAt(1), s.charCodeAt(2), s.charCodeAt(3)]; }
  function join(parts) {
    var n = 0, i, o, k = 0;
    for (i = 0; i < parts.length; i++) n += parts[i].length;
    o = new Uint8Array(n);
    for (i = 0; i < parts.length; i++) { o.set(parts[i], k); k += parts[i].length; }
    return o;
  }
  function box(type, parts) { var body = join(parts); return join([be32(body.length + 8), fcc(type), body]); }
  function full(type, ver, flags, parts) { return box(type, [[ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]].concat(parts)); }
  function u32list(list) {
    var o = new Uint8Array(list.length * 4), dv = new DataView(o.buffer);
    for (var i = 0; i < list.length; i++) dv.setUint32(i * 4, list[i] >>> 0);
    return o;
  }
  function zeros(n) { return new Uint8Array(n); }
  var MATRIX = [].concat(be32(0x00010000), be32(0), be32(0), be32(0), be32(0x00010000), be32(0), be32(0), be32(0), be32(0x40000000));
  /* MP4 time is seconds since 1904 */
  function mp4Now() { return Math.floor(Date.now() / 1000) + 2082844800; }
  /* MPEG-4 descriptor with a one byte length (all ours are under 128 bytes) */
  function desc(tag, parts) { var b = join(parts); return join([[tag, b.length], b]); }

  /* ---------- one track ----------
     t: { id, kind 'vide'|'soun', ts (timescale), samples [{ data | size, dur, key, cts }], description (Uint8Array), width, height,
          chunks [sample counts per chunk], offsets [file offset per chunk], shift (edit list media time, ts units), co64 (true: 64 bit offsets) }
     A sample gives its bytes in data or just their count in size (the streaming exporter keeps no bytes here). */
  function buildTrack(t, now, movieDurMs) {
    var n = t.samples.length, i, sizes = [], dur = 0, keys = [], needCtts = false, entry, minf, stbl;
    for (i = 0; i < n; i++) { sizes.push(t.samples[i].size != null ? t.samples[i].size : t.samples[i].data.length); dur += t.samples[i].dur; if (t.samples[i].key) keys.push(i + 1); if (t.samples[i].cts) needCtts = true; }
    var isV = t.kind === 'vide';
    if (isV) {
      entry = box('avc1', [zeros(6), be16(1), zeros(16), be16(t.width), be16(t.height), be32(0x00480000), be32(0x00480000), zeros(4), be16(1), zeros(32), be16(0x18), be16(0xffff),
        box('avcC', [t.description]),
        box('pasp', [be32(1), be32(1)]),
        box('colr', [fcc('nclx'), be16(1), be16(1), be16(1), [0]])     /* BT.709 primaries, transfer, matrix; full_range_flag = 0 (limited, "tv") */
      ]);
    } else {
      entry = box('mp4a', [zeros(6), be16(1), zeros(8), be16(2), be16(16), be16(0), be16(0), be32(ATS * 65536),
        full('esds', 0, 0, [desc(3, [be16(0), [0],
          desc(4, [[0x40, 0x15], [0, 0, 0], be32(128000), be32(128000), desc(5, [t.description])]),
          desc(6, [[2]])])])
      ]);
    }
    /* sample to chunk: runs of equal chunk sizes */
    var stsc = [], c;
    for (c = 0; c < t.chunks.length; c++) if (!c || t.chunks[c] !== t.chunks[c - 1]) stsc.push(c + 1, t.chunks[c], 1);
    var stblParts = [
      full('stsd', 0, 0, [be32(1), entry]),
      full('stts', 0, 0, [be32(1), be32(n), be32(t.samples[0].dur)])
    ];
    if (isV && keys.length) stblParts.push(full('stss', 0, 0, [be32(keys.length), u32list(keys)]));
    if (needCtts) {
      var runs = [], r;
      for (i = 0; i < n; i++) { r = t.samples[i].cts || 0; if (runs.length && runs[runs.length - 2] === r) runs[runs.length - 1]++; else runs.push(1, r); }
      var cl = []; for (i = 0; i < runs.length; i += 2) cl.push(runs[i], runs[i + 1]);
      stblParts.push(full('ctts', 0, 0, [be32(cl.length / 2), u32list(cl)]));
    }
    stblParts.push(full('stsc', 0, 0, [be32(stsc.length / 3), u32list(stsc)]));
    stblParts.push(full('stsz', 0, 0, [be32(0), be32(n), u32list(sizes)]));
    if (t.co64) {          /* 64 bit chunk offsets, for files past 4 GB (only the streaming exporter, EP.exportMp4, asks for this) */
      var o64 = new Uint8Array(t.offsets.length * 8), dv64 = new DataView(o64.buffer);
      for (i = 0; i < t.offsets.length; i++) { dv64.setUint32(i * 8, Math.floor(t.offsets[i] / 4294967296)); dv64.setUint32(i * 8 + 4, t.offsets[i] >>> 0); }
      stblParts.push(full('co64', 0, 0, [be32(t.offsets.length), o64]));
    } else stblParts.push(full('stco', 0, 0, [be32(t.offsets.length), u32list(t.offsets)]));
    stbl = box('stbl', stblParts);
    minf = box('minf', [
      isV ? full('vmhd', 0, 1, [be16(0), zeros(6)]) : full('smhd', 0, 0, [be16(0), be16(0)]),
      box('dinf', [full('dref', 0, 0, [be32(1), full('url ', 0, 1, [])])]),
      stbl
    ]);
    var name = isV ? 'VideoHandler' : 'SoundHandler', nm = [], k;
    for (k = 0; k < name.length; k++) nm.push(name.charCodeAt(k)); nm.push(0);
    var mdia = box('mdia', [
      full('mdhd', 0, 0, [be32(now), be32(now), be32(t.ts), be32(dur), be16(0x55c4), be16(0)]),
      full('hdlr', 0, 0, [be32(0), fcc(t.kind), zeros(12), nm]),
      minf
    ]);
    var tkParts = [full('tkhd', 0, 3, [be32(now), be32(now), be32(t.id), be32(0), be32(Math.round(dur * 1000 / t.ts)), zeros(8), be16(0), be16(0), be16(isV ? 0 : 0x0100), be16(0), MATRIX,
      be32(isV ? t.width * 65536 : 0), be32(isV ? t.height * 65536 : 0)])];
    if (t.shift) {
      var segMs = Math.round((dur - t.shift) * 1000 / t.ts);
      tkParts.push(box('edts', [full('elst', 0, 0, [be32(1), be32(segMs), be32(t.shift), be16(1), be16(0)])]));
    }
    tkParts.push(mdia);
    return { trak: box('trak', tkParts), ms: Math.round((dur - (t.shift || 0)) * 1000 / t.ts) };
  }

  /* video: { width, height, description, samples: [{ data, dur, key, cts }] }  audio: null or { description, samples: [{ data, dur }] } */
  function mux(video, audio) {
    var now = mp4Now(), nv = video.samples.length, CH = KEY_EVERY, nchunks = Math.ceil(nv / CH), c, i;
    var vchunks = [], achunks = [], na = audio ? audio.samples.length : 0, ai = 0;
    for (c = 0; c < nchunks; c++) vchunks.push(Math.min(CH, nv - c * CH));
    if (audio) {
      for (c = 0; c < nchunks; c++) {
        var upto = c === nchunks - 1 ? na : Math.min(na, Math.ceil((c + 1) * CH * VDELTA / VTS * ATS / AAC_FRAME));
        achunks.push(Math.max(0, upto - ai)); ai = Math.max(ai, upto);
      }
    }
    var shift = 0;
    for (i = 0; i < nv; i++) { var o = video.samples[i].cts; if (o < 0 && -o > shift) shift = -o; }
    var vs = [];
    for (i = 0; i < nv; i++) vs.push({ data: video.samples[i].data, dur: video.samples[i].dur, key: video.samples[i].key, cts: video.samples[i].cts + shift });
    var vt = { id: 1, kind: 'vide', ts: VTS, samples: vs, description: video.description, width: video.width, height: video.height, chunks: vchunks, offsets: zeros0(nchunks), shift: shift };
    var at = audio ? { id: 2, kind: 'soun', ts: ATS, samples: audio.samples.map(function (s) { return { data: s.data, dur: AAC_FRAME, key: true, cts: 0 }; }), description: audio.description, chunks: achunks, offsets: zeros0(nchunks) } : null;
    var ftyp = box('ftyp', [fcc('isom'), be32(512), fcc('isom'), fcc('iso2'), fcc('avc1'), fcc('mp41')]);

    function moov() {
      var v = buildTrack(vt, now, 0), a = at ? buildTrack(at, now, 0) : null, ms = Math.max(v.ms, a ? a.ms : 0);
      return box('moov', [full('mvhd', 0, 0, [be32(now), be32(now), be32(1000), be32(ms), be32(0x00010000), be16(0x0100), be16(0), zeros(8), MATRIX, zeros(24), be32(at ? 3 : 2)]), v.trak].concat(a ? [a.trak] : []));
    }
    var m1 = moov(), base = ftyp.length + m1.length + 8, pos = base, order = [], vi = 0, k2 = 0, j;
    ai = 0;
    for (c = 0; c < nchunks; c++) {
      vt.offsets[c] = pos;
      for (j = 0; j < vchunks[c]; j++) { var d = video.samples[vi++].data; order.push(d); pos += d.length; }
      if (at) {
        at.offsets[c] = pos;
        for (j = 0; j < achunks[c]; j++) { var d2 = audio.samples[ai++].data; order.push(d2); pos += d2.length; }
      }
    }
    var m2 = moov();
    if (m2.length !== m1.length) throw new Error('mp4 layout changed');
    var payload = pos - base;
    if (payload + 8 > 0xffffffff || pos > 0xffffffff) throw new Error('video too large for this writer');
    var parts = [ftyp, m2, join([be32(payload + 8), fcc('mdat')])].concat(order);
    return new Blob(parts, { type: 'video/mp4' });
  }
  function zeros0(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }

  /* ---------- encoding ---------- */
  function supported() { return typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function'; }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function copyOut(chunk) { var d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; }
  function toBytes(d) { if (!d) return null; return d instanceof ArrayBuffer ? new Uint8Array(d.slice(0)) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)); }

  function pickVideoConfig(w, h) {
    var i = 0;
    function next() {
      if (i >= VIDEO_CODECS.length) return Promise.reject(fail('unsupported', 'no H.264 encoder'));
      var cfg = { codec: VIDEO_CODECS[i++], width: w, height: h, bitrate: 8000000, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } };
      return Promise.resolve().then(function () { return VideoEncoder.isConfigSupported(cfg); }).then(function (r) { return r && r.supported ? cfg : next(); }, next);
    }
    return next();
  }

  /* AAC-LC stereo 44.1 kHz for the given seconds; resolves to { description, samples } or null (never rejects).
     pcm = null for silence, or { l, r } Float32Arrays at 44.1 kHz (shorter is padded with silence, longer is cut). */
  function silentAudio(seconds, pcm) {
    var cfg = { codec: 'mp4a.40.2', sampleRate: ATS, numberOfChannels: 2, bitrate: 128000, aac: { format: 'aac' } };
    if (typeof window.AudioEncoder !== 'function' || typeof window.AudioData !== 'function') return Promise.resolve(null);
    var want = Math.floor(seconds * ATS / AAC_FRAME);
    if (want < 1) return Promise.resolve(null);
    return Promise.resolve().then(function () { return AudioEncoder.isConfigSupported(cfg); }).then(function (r) {
      if (!r || !r.supported) return null;
      return new Promise(function (resolve) {
        var samples = [], asc = null, enc, dead = false, timer;
        function finish(v) { if (dead) return; dead = true; clearTimeout(timer); try { enc.close(); } catch (e) {} resolve(v); }
        try {
          enc = new AudioEncoder({
            output: function (chunk, meta) {
              if (meta && meta.decoderConfig && meta.decoderConfig.description && !asc) asc = toBytes(meta.decoderConfig.description);
              samples.push({ data: copyOut(chunk) });
            },
            error: function () { finish(null); }
          });
          enc.configure(cfg);
          timer = setTimeout(function () { finish(null); }, 180000);
          var total = want * AAC_FRAME, pos = 0, BLOCK = 4096;
          while (pos < total) {
            var nf = Math.min(BLOCK, total - pos);
            var block = new Float32Array(nf * 2);
            if (pcm && pos < pcm.l.length) { var take = Math.min(nf, pcm.l.length - pos); block.set(pcm.l.subarray(pos, pos + take), 0); block.set((pcm.r || pcm.l).subarray(pos, pos + take), nf); }
            var ad = new AudioData({ format: 'f32-planar', sampleRate: ATS, numberOfFrames: nf, numberOfChannels: 2, timestamp: Math.round(pos * 1e6 / ATS), data: block });
            enc.encode(ad); ad.close(); pos += nf;
          }
          enc.flush().then(function () {
            if (samples.length < want) return finish(null);
            samples.length = want;
            finish({ description: asc || new Uint8Array([0x12, 0x10]), samples: samples });   /* AAC-LC, 44.1 kHz, stereo */
          }, function () { finish(null); });
        } catch (e) { finish(null); }
      });
    }, function () { return null; });
  }

  /* RGBA canvas pixels -> planar I420, BT.709 matrix, limited ("tv") range, chroma averaged over each 2 by 2 block.
     Done here so the encoder is told exactly what the bytes are, instead of guessing (Chrome tags canvas frames as full range sRGB). */
  var YR = Math.round(0.2126 * 219 / 255 * 65536), YG = Math.round(0.7152 * 219 / 255 * 65536), YB = Math.round(0.0722 * 219 / 255 * 65536);
  var UR = Math.round(-0.2126 / (2 * (1 - 0.0722)) * 224 / 255 * 65536), UG = Math.round(-0.7152 / (2 * (1 - 0.0722)) * 224 / 255 * 65536), UB = Math.round(0.5 * 224 / 255 * 65536);
  var VR = Math.round(0.5 * 224 / 255 * 65536), VG = Math.round(-0.7152 / (2 * (1 - 0.2126)) * 224 / 255 * 65536), VB = Math.round(-0.0722 / (2 * (1 - 0.2126)) * 224 / 255 * 65536);
  function toI420(rgba, W, H, out) {
    var ySize = W * H, cw = W >> 1, uOff = ySize, vOff = ySize + cw * (H >> 1), x, y, i, j, r, g, b, r4, g4, b4, k;
    var R1 = (16 << 16) + 32768, C1 = (128 << 16) + 32768;
    for (y = 0; y < H; y += 2) {
      for (x = 0; x < W; x += 2) {
        i = (y * W + x) * 4; j = y * W + x;
        r4 = g4 = b4 = 0;
        for (k = 0; k < 4; k++) {
          var ii = i + (k & 1) * 4 + (k >> 1) * W * 4;
          r = rgba[ii]; g = rgba[ii + 1]; b = rgba[ii + 2];
          out[j + (k & 1) + (k >> 1) * W] = (R1 + YR * r + YG * g + YB * b) >> 16;
          r4 += r; g4 += g; b4 += b;
        }
        r4 /= 4; g4 /= 4; b4 /= 4;
        var c = (y >> 1) * cw + (x >> 1);
        out[uOff + c] = (C1 + UR * r4 + UG * g4 + UB * b4) >> 16;
        out[vOff + c] = (C1 + VR * r4 + VG * g4 + VB * b4) >> 16;
      }
    }
  }
  var I420_COLOR = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false };

  /* o.audio: an AudioBuffer at 44.1 kHz (any channel count) or { l, r } Float32Arrays; anything else means a silent track */
  function pcmOf(a) {
    try {
      if (!a) return null;
      if (a.getChannelData) { if (a.sampleRate !== ATS) return null; return { l: a.getChannelData(0), r: a.numberOfChannels > 1 ? a.getChannelData(1) : a.getChannelData(0) }; }
      if (a.l && a.l.length) return { l: a.l, r: a.r || a.l };
    } catch (e) {}
    return null;
  }
  function encode(o) {
    var W = o.width, H = o.height, n = o.frames, pcm = pcmOf(o.audio);
    if (!supported()) return Promise.reject(fail('unsupported', 'no VideoEncoder'));
    return pickVideoConfig(W, H).then(function (cfg) {
      return new Promise(function (resolve, reject) {
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true });          /* opaque: no alpha reaches the encoder */
        var samples = [], descr = null, err = null, enc, i = 0, closed = false, useI420 = true, yuv = new Uint8Array(W * H * 3 / 2);
        function bail(e) { if (closed) return; closed = true; try { enc.close(); } catch (x) {} reject(e); }
        try {
          enc = new VideoEncoder({
            output: function (chunk, meta) {
              if (meta && meta.decoderConfig && meta.decoderConfig.description && !descr) descr = toBytes(meta.decoderConfig.description);
              samples.push({ data: copyOut(chunk), key: chunk.type === 'key', ts: chunk.timestamp });
            },
            error: function (e) { err = e; }
          });
          enc.configure(cfg);
        } catch (e) { return reject(fail('unsupported', String(e && e.message || e))); }
        function tick(p) { if (o.onProgress) o.onProgress(p); }
        function step() {
          if (closed) return;
          if (err) return bail(fail('failed', String(err && err.message || err)));
          if (o.isCancelled && o.isCancelled()) return bail(fail('cancelled', 'cancelled'));
          var t0 = Date.now();
          while (i < n) {
            if (enc.encodeQueueSize > 4) return pause(3).then(step);          /* backpressure */
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            try { o.draw(i, ctx, cv); } catch (e) { return bail(fail('failed', 'drawing failed: ' + (e && e.message || e))); }
            var fr, ts = Math.round(i * 1e6 / FPS);
            try {
              if (useI420) {
                try {
                  toI420(ctx.getImageData(0, 0, W, H).data, W, H, yuv);
                  fr = new VideoFrame(yuv, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: ts, duration: FRAME_US, colorSpace: I420_COLOR });
                } catch (e3) { useI420 = false; fr = null; }
              }
              if (!fr) fr = new VideoFrame(cv, { timestamp: ts, duration: FRAME_US });
              enc.encode(fr, { keyFrame: i % KEY_EVERY === 0 }); } catch (e2) { try { if (fr) fr.close(); } catch (x) {} return bail(fail('failed', String(e2 && e2.message || e2))); }
            fr.close(); i++;
            if (Date.now() - t0 > 40) { tick(0.92 * i / n); return pause(0).then(step); }   /* let the progress bar paint */
          }
          tick(0.92);
          enc.flush().then(function () {
            if (err) throw err;
            if (!descr || samples.length !== n) throw new Error('the encoder gave ' + samples.length + ' of ' + n + ' frames');
            try { enc.close(); } catch (x) {}
            return silentAudio(n / FPS, pcm);
          }).then(function (audio) {
            if (closed) return;
            tick(0.98);
            var vs = [], k;
            for (k = 0; k < samples.length; k++) {
              var pts = Math.round(samples[k].ts * VTS / 1e6);                       /* output is in decode order; ts is the display time */
              vs.push({ data: samples[k].data, dur: VDELTA, key: samples[k].key, cts: pts - k * VDELTA });
            }
            var blob = mux({ width: W, height: H, description: descr, samples: vs }, audio);
            closed = true; tick(1);
            resolve({ blob: blob, codec: cfg.codec, audio: !!audio, voice: !!(audio && pcm) });
          }).then(null, function (e) { bail(e && e.code ? e : fail('failed', String(e && e.message || e))); });
        }
        step();
      });
    });
  }

  /* the pieces the streaming exporter (ep-export.js) builds its file from; not for other uses */
  var internals = { be32: be32, be16: be16, fcc: fcc, join: join, box: box, full: full, u32list: u32list, zeros: zeros, MATRIX: MATRIX, mp4Now: mp4Now, buildTrack: buildTrack,
    pickVideoConfig: pickVideoConfig, toI420: toI420, I420_COLOR: I420_COLOR, copyOut: copyOut, toBytes: toBytes, fail: fail, pause: pause,
    FPS: FPS, FRAME_US: FRAME_US, VTS: VTS, VDELTA: VDELTA, KEY_EVERY: KEY_EVERY, ATS: ATS, AAC_FRAME: AAC_FRAME };
  SK.mp4 = { supported: supported, encode: encode, mux: mux, FPS: FPS, _internals: internals };
})();
