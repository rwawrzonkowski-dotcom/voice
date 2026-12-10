#!/usr/bin/env node
/* Render every Memes template to a 1080 x 1080 PNG, plus a contact sheet.
   Usage: node photo-mode/tools/render-memes.js <output folder> [only: a template number or an id]
   Serves the repo from a small local http server (no network), opens photo-mode/memes.html in Chromium with Playwright and asks the page
   (window.MM) to draw each template. Files are named NN-id.png (01-distracted-boyfriend.png) and contact-sheet.png has numbers only. */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), pw = require('playwright');
var out = process.argv[2], only = process.argv[3];
if (!out) { console.error('Usage: node render-memes.js <output folder> [number or id]'); process.exit(2); }
var root = path.resolve(__dirname, '..', '..');
var TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
var server = http.createServer(function (req, res) {
  var p = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '');
  var f = path.join(root, p);
  if (f.indexOf(root) !== 0) { res.writeHead(403); return res.end(); }
  fs.readFile(f, function (e, b) { if (e) { res.writeHead(404); return res.end('not found'); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
});
function pad(n) { return (n < 10 ? '0' : '') + n; }
(async function () {
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var url = 'http://127.0.0.1:' + server.address().port + '/photo-mode/memes.html';
  fs.mkdirSync(out, { recursive: true });
  var browser = await pw.chromium.launch(), page = await browser.newPage({ viewport: { width: 1200, height: 900 } }), errs = [];
  page.on('console', function (m) { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', function (e) { errs.push(String(e)); });
  await page.goto(url);
  await page.waitForFunction('window.MMready === true', null, { timeout: 30000 });
  var list = await page.evaluate('MM.TEMPLATES.map(function (t) { return t.id; })'), done = [], i;
  for (i = 0; i < list.length; i++) {
    if (only && String(only) !== String(i + 1) && only !== list[i]) continue;
    var data = await page.evaluate('MM.renderIndex(' + i + ', 1080)');
    var name = pad(i + 1) + '-' + list[i] + '.png';
    fs.writeFileSync(path.join(out, name), Buffer.from(data.split(',')[1], 'base64'));
    done.push(name); console.log('wrote', name);
  }
  if (!only) {
    var sheet = await page.evaluate('MM.contactSheet(5, 320)');
    fs.writeFileSync(path.join(out, 'contact-sheet.png'), Buffer.from(sheet.split(',')[1], 'base64'));
    console.log('wrote contact-sheet.png');
  }
  await browser.close(); server.close();
  if (errs.length) { console.error('Console errors:\n' + errs.join('\n')); process.exit(1); }
  console.log('Done: ' + done.length + ' pictures in ' + out);
})().catch(function (e) { console.error(e); process.exit(1); });
