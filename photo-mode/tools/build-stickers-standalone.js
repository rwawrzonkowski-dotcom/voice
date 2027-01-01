#!/usr/bin/env node
/* Builds one single HTML file of DIBS Stickers that works with no other files and no network:
   the page, the styles (fonts inside as data), and every script inlined. Handy as a backup on a computer.
   Usage: node photo-mode/tools/build-stickers-standalone.js [output.html]
   Default output: photo-mode/dibs-stickers-standalone.html (not committed). */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var out = process.argv[2] || path.join(root, 'dibs-stickers-standalone.html');
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function b64(rel) { return fs.readFileSync(path.join(root, rel)).toString('base64'); }

var html = read('stickers.html');

// styles, with the fonts embedded
var css = read('css/stickers.css').replace(/url\("\.\.\/\.\.\/fonts\/([^"]+)"\)/g, function (m, f) {
  return 'url("data:font/woff2;base64,' + b64('../fonts/' + f) + '")';
});
html = html.replace(/<link rel="stylesheet" href="css\/stickers\.css">/, function () { return '<style>\n' + css + '\n</style>'; });

html = html.replace(/<link rel="stylesheet" href="css\/shell\.css">/, function () { return '<style>\n' + read('css/shell.css') + '\n</style>'; });

// the manifest needs a web address, the icon becomes data
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '');
html = html.replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '');
html = html.replace(/<link rel="icon" href="[^"]*">/, '<link rel="icon" href="data:image/png;base64,' + b64('../img/icons/icon-192.png') + '">');

// links to the other pages do not exist in a single file
html = html.replace(/\s*<a class="btn" href="(index|movie|puppet|episode|memes)\.html">[^<]*<\/a>/g, '');

html = html.replace(/\s*<div data-tools><\/div>/, '');

// scripts, inline
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (m, src) {
  var code = fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return '<script>\n' + code + '\n</script>';
});

// inline scripts need a looser policy; everything else stays shut
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; media-src blob:; object-src \'none\'; base-uri \'none\'; form-action \'none\'">');

fs.writeFileSync(out, html);
console.log('wrote ' + out + ' (' + Math.round(html.length / 1024) + ' KB)');
