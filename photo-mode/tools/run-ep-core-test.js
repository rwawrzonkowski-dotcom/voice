/* Runs tools/ep-core-test.html in Chromium (Playwright): serves the repo on localhost, bakes a ~20 s script with Dibs and Wacker, exports it with EP.exportMp4
   (1080x1920 by default, a tone as the sound), writes a layered PSD of one frame and reads it back. Saves ep-test.mp4, ep-frame.psd, ep-storyboard.psd and
   ep-setkit.psd to /tmp/ep-core/ (or the folder in argv[2]) and checks the MP4 boxes (ftyp, moov, mdat in order) and the duration. Uses ffprobe when it exists.
   Run: node photo-mode/tools/run-ep-core-test.js [outDir] [--small | --tiny] [--fake-aac] (--fake-aac swaps in a fake AudioEncoder to test the sound code path where AAC is missing)   (needs playwright; Chromium is pre-installed on the dev box) */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), assert = require('assert');
var root = path.resolve(__dirname, '../..'), args = process.argv.slice(2), small = args.indexOf('--small') >= 0, tiny = args.indexOf('--tiny') >= 0;
var fake = args.indexOf('--fake-aac') >= 0, name = fake ? 'ep-test-fakeaac.mp4' : 'ep-test.mp4';
var out = args.filter(function (a) { return a.indexOf('--') !== 0; })[0] || '/tmp/ep-core';
fs.mkdirSync(out, { recursive: true });
var types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
var server = http.createServer(function (req, res) {
  var u = decodeURIComponent(req.url.split('?')[0]);
  if (req.method === 'POST' && u.indexOf('/__save/') === 0) {
    var chunks = []; req.on('data', function (c) { chunks.push(c); }); req.on('end', function () { fs.writeFileSync(path.join(out, path.basename(u)), Buffer.concat(chunks)); res.end('saved'); }); return;
  }
  var f = path.join(root, u); if (f.indexOf(root) !== 0) { res.statusCode = 403; return res.end(); }
  fs.readFile(f, function (e, d) { if (e) { res.statusCode = 404; return res.end('no'); } res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); res.end(d); });
});
function top(buf) { var p = 0, o = []; while (p + 8 <= buf.length) { var size = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8); if (size === 1) size = Number(buf.readBigUInt64BE(p + 8)); o.push({ type: type, size: size, at: p }); p += size; } return o; }
server.listen(0, function () {
  var port = server.address().port, chromium = require('playwright').chromium;
  (async function () {
    var browser = await chromium.launch(), page = await browser.newPage();
    var errors = []; page.on('pageerror', function (e) { errors.push(String(e)); }); page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('http://localhost:' + port + '/photo-mode/tools/ep-core-test.html');
    await page.waitForFunction('window.epReady === true', null, { timeout: 30000 });
    var t0 = Date.now();
    var r = await page.evaluate(function (o) { return window.epTest.run(o); }, Object.assign(tiny ? { width: 270, height: 480 } : small ? { width: 540, height: 960 } : {}, { name: name, fakeAac: fake }));
    console.log('browser run took ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    console.log(JSON.stringify(r, null, 1));
    if (errors.length) console.log('page errors:', errors);
    await browser.close(); server.close();
    var mp4 = fs.readFileSync(path.join(out, name)), bx = top(mp4);
    console.log('top level boxes:', bx.map(function (b) { return b.type + ':' + b.size; }).join(' '));
    assert.deepStrictEqual(bx.map(function (b) { return b.type; }), ['ftyp', 'moov', 'mdat'], 'boxes are ftyp, moov, mdat (faststart)');
    assert.strictEqual(bx[2].at + bx[2].size, mp4.length, 'mdat runs to the end of the file');
    var moov = mp4.subarray(bx[1].at, bx[1].at + bx[1].size), mv = moov.indexOf('mvhd') + 4, ts = moov.readUInt32BE(mv + 12), dur = moov.readUInt32BE(mv + 16) / ts;
    console.log('mvhd duration: ' + dur.toFixed(3) + ' s, expected ' + r.seconds.toFixed(3) + ' s');
    assert.ok(Math.abs(dur - r.frames / 30) < 0.1, 'duration matches the frame count');
    try { console.log(cp.execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,codec_type,width,height,nb_frames,r_frame_rate,pix_fmt,sample_rate,channels', '-of', 'default=nw=1', path.join(out, name)]).toString()); } catch (e) { console.log('ffprobe: ' + (e.code === 'ENOENT' ? 'not installed' : e.message)); }
    try { console.log(cp.execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(out, name), '-map', '0:v', '-f', 'null', '-']).toString() || 'ffmpeg decoded the whole video stream with no errors'); } catch (e) { console.log('ffmpeg decode: ' + (e.code === 'ENOENT' ? 'not installed' : e.stderr && e.stderr.toString() || e.message)); }
    console.log('files in ' + out + ': ' + fs.readdirSync(out).join(', '));
  })().then(function () { process.exit(0); }, function (e) { console.error('FAILED', e); process.exit(1); });
});
