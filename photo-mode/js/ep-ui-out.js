/* DIBS Episodes: the Export tab. One MP4 of the whole episode with progress, time left and Cancel; size, speed (Fast or Best); a zip of one MP4 per scene;
   the whole mix as a .wav. Plain ES5 in an IIFE. Nothing is fetched. */
(function () {
  'use strict';
  var EP = window.EP = window.EP || {}, UI = EP.ui, S = EP.S, esc = EP.esc;
  var cfg = { res: '720p', quality: 'fast', picker: true }, job = null, result = null, lastUrl = '';

  function fmtEta(sec) { sec = Math.max(0, Math.round(sec)); return sec >= 90 ? Math.round(sec / 60) + ' minutes' : sec + ' seconds'; }
  function setBar(p, text) { var b = UI.$('exBar'), t = UI.$('exText'); if (b) b.value = Math.round(p * 100); if (t) t.textContent = text; }
  function lock(on) {
    [UI.$('panelTabs'), document.querySelector('.tlwrap'), UI.$('bUndo').parentNode].forEach(function (e) { if (on) e.setAttribute('inert', ''); else e.removeAttribute('inert'); });
    var l = document.querySelector('.left'); if (on) l.setAttribute('inert', ''); else l.removeAttribute('inert');
    S.exporting = on;
  }
  function begin(kind) {
    UI.pause(); job = { cancelled: false, kind: kind, t0: Date.now() }; result = null; lock(true); UI.refreshPanel(true);
  }
  function end() { job = null; lock(false); UI.refreshPanel(true); }
  function fail(e) {
    var c = e && e.code, was = job; end();
    if (c === 'cancelled' || (was && was.cancelled)) return UI.say('Cancelled.');
    if (c === 'unsupported') return UI.say('This browser cannot make MP4 video here. Use Chrome or Edge on a computer. You can still save the sound as a .wav.', true);
    UI.say('Could not make it: ' + (e && e.message || e), true);
  }
  function done(blob, name, info) {
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(blob); result = { url: lastUrl, name: name, blob: blob, info: info }; end();
  }
  function startMp4() {
    var ep = S.ep, total = EP.layout().total;
    if (total <= 0) { UI.say('Add a shot first.', true); return; }
    var name = EP.slug(ep.name) + '-' + cfg.res + '.mp4', pick = cfg.picker && typeof window.showSaveFilePicker === 'function' ? window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }] }).then(function (h) { return h; }, function (e) { if (e && e.name === 'AbortError') throw Object.assign(new Error('cancelled'), { code: 'cancelled' }); return null; }) : Promise.resolve(null);
    pick.then(function (handle) {
      begin('mp4'); setBar(0, 'Getting ready...');
      return EP.out.mp4({ res: cfg.res, quality: cfg.quality, fileHandle: handle, isCancelled: function () { return !!(job && job.cancelled); },
        onProgress: function (p, eta) { setBar(p, Math.round(p * 100) + '%' + (eta > 1 ? ', about ' + fmtEta(eta) + ' left' : '')); } });
    }).then(function (r) {
      var sec = r.ms / 1000, ratio = sec / r.secs;
      done(r.blob, name, { text: r.w + ' by ' + r.h + ', ' + EP.fmt(r.secs) + ', ' + EP.bytesText(r.bytes || r.blob.size) + ', ' + (r.codec || 'H.264') + (r.audio ? ', with sound' : ', no sound track') + '. Took ' + fmtEta(sec) + ' (' + ratio.toFixed(1) + ' times the length of the video).' + (r.saved ? ' Saved to the file you picked.' : ''), notes: r.notes || [] });
    }, fail);
  }
  function startScenes() {
    if (EP.layout().total <= 0) { UI.say('Add a shot first.', true); return; }
    begin('scenes'); setBar(0, 'Getting ready...');
    EP.out.sceneZip({ res: cfg.res, quality: cfg.quality, isCancelled: function () { return !!(job && job.cancelled); }, onProgress: function (p, t) { setBar(p, (t || '') + ' ' + Math.round(p * 100) + '%'); } }).then(function (r) {
      done(r.blob, EP.slug(S.ep.name) + '-scenes.zip', { text: r.files.length + ' scene videos in a zip, ' + EP.bytesText(r.blob.size) + '.', notes: [] });
    }, fail);
  }
  function startWav() {
    if (EP.layout().total <= 0) { UI.say('Add a shot first.', true); return; }
    begin('wav'); setBar(0, 'Mixing the sound...');
    EP.out.wav({ isCancelled: function () { return !!(job && job.cancelled); }, onProgress: function (p) { setBar(p, 'Mixing ' + Math.round(p * 100) + '%'); } }).then(function (b) {
      done(b, EP.slug(S.ep.name) + '-mix.wav', { text: 'The whole sound mix, ' + EP.bytesText(b.size) + '.', notes: [] });
    }, fail);
  }
  UI.panels['export'] = {
    render: function () {
      var ep = S.ep, lay = EP.layout(), n = EP.lengthNote(lay.total), sz = EP.out.sizeOf(ep.aspect, cfg.res), h = '<h3>Make the video</h3>';
      h += '<p class="okline">' + EP.fmt(lay.total) + ' long, ' + EP.shotList(ep).length + ' shots.' + (n.text ? ' ' + esc(n.text) : '') + '</p>';
      if (!EP.exportMp4.supported()) h += '<p class="warns">This browser cannot make MP4 video. Use Chrome or Edge on a computer. The sound .wav and scene zip below still need it for video.</p>';
      h += '<div class="fgrid"><span>Shape</span><div class="chips" style="margin:0"><button type="button" class="chip" data-a="aspect" data-v="16:9" aria-pressed="' + (ep.aspect === '16:9') + '">Wide 16:9</button><button type="button" class="chip" data-a="aspect" data-v="9:16" aria-pressed="' + (ep.aspect === '9:16') + '">Tall 9:16</button></div>' +
        '<span>Size</span><div class="chips" style="margin:0"><button type="button" class="chip" data-a="res" data-v="720p" aria-pressed="' + (cfg.res === '720p') + '">720p (quicker)</button><button type="button" class="chip" data-a="res" data-v="1080p" aria-pressed="' + (cfg.res === '1080p') + '">1080p</button></div>' +
        '<span>Speed</span><div class="chips" style="margin:0"><button type="button" class="chip" data-a="quality" data-v="fast" aria-pressed="' + (cfg.quality === 'fast') + '">Fast</button><button type="button" class="chip" data-a="quality" data-v="best" aria-pressed="' + (cfg.quality === 'best') + '">Best looking</button></div></div>';
      h += '<p class="help">' + sz.w + ' by ' + sz.h + ', 30 frames a second. Fast uses a lighter paper cut-out edge and reuses puppets that are standing still. Best looks exactly like the Puppet Studio videos but takes about 2 to 3 times longer.</p>';
      if (typeof window.showSaveFilePicker === 'function') h += '<label class="lab"><input type="checkbox" data-f="picker" ' + (cfg.picker ? 'checked' : '') + '> Choose the file name and place first (best for long videos)</label>';
      if (job) {
        h += '<div class="bigprog"><progress id="exBar" max="100" value="0"></progress><p class="exstat" id="exText" aria-live="polite"></p><button type="button" class="btn" data-a="cancel">Cancel</button></div><p class="help">Keep this page open until it finishes.</p>';
      } else {
        h += '<div class="row"><button type="button" class="btn primary" data-a="mp4"' + (EP.exportMp4.supported() ? '' : ' disabled') + '>Make the MP4</button></div><h3>Other ways</h3><div class="row"><button type="button" class="btn" data-a="scenes"' + (EP.exportMp4.supported() ? '' : ' disabled') + '>One MP4 for each scene (zip)</button><button type="button" class="btn" data-a="wav">The sound only (.wav)</button></div>';
      }
      if (result) h += '<div class="note"><b>Done.</b> ' + esc(result.info.text) + (result.info.notes.length ? '<br>' + result.info.notes.map(esc).join('<br>') : '') + '</div><div class="row"><a class="btn primary" id="exSave" href="' + result.url + '" download="' + esc(result.name) + '">Save ' + esc(result.name) + '</a></div>';
      return h;
    },
    after: function () { if (job) { var bar = UI.$('exBar'); if (bar && job.last != null) setBar(job.last, job.lastText || ''); } },
    act: function (a, el) {
      var v = el.getAttribute('data-v');
      if (a === 'mp4') startMp4(); else if (a === 'scenes') startScenes(); else if (a === 'wav') startWav();
      else if (a === 'cancel') { if (job) { job.cancelled = true; UI.$('exText').textContent = 'Cancelling...'; } }
      else if (a === 'aspect') { if (v !== S.ep.aspect) EP.edit(function (ep) { ep.aspect = v; EP.run.invalidateAll(); }); }
      else if (a === 'res') { cfg.res = v; cfg.quality = v === '720p' ? 'fast' : 'best'; UI.refreshPanel(true); }
      else if (a === 'quality') { cfg.quality = v; UI.refreshPanel(true); }
    },
    field: function (f, el) { if (f === 'picker') cfg.picker = el.checked; }
  };
  EP.on(function (w) { if (w === 'open') result = null; });
  EP.exportCfg = cfg;
})();
