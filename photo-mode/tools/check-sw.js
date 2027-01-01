/* Checks that every file listed in sw.js FILES exists. Run: node photo-mode/tools/check-sw.js */
var fs = require('fs'), path = require('path');
var dir = path.join(__dirname, '..');
var src = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
var m = src.match(/var FILES = \[([\s\S]*?)\];/);
var files = m[1].split('\n').map(function (l) { var x = l.match(/'([^']+)'/); return x && x[1]; }).filter(Boolean);
var missing = files.filter(function (f) { return f !== './' && !fs.existsSync(path.join(dir, f)); });
// every page and script a page loads should be in the list too
var pages = ['index', 'puppet', 'episode', 'stickers', 'memes', 'dance', 'movie'], unlisted = [];
pages.forEach(function (p) {
  var h = fs.readFileSync(path.join(dir, p + '.html'), 'utf8'), re = /(?:src|href)="([^"#?]+\.(?:js|css))"/g, x;
  while ((x = re.exec(h))) if (files.indexOf(x[1]) < 0 && unlisted.indexOf(x[1]) < 0) unlisted.push(x[1]);
});
console.log(files.length + ' files listed. Missing: ' + (missing.join(', ') || 'none') + '. Used by a page but not listed: ' + (unlisted.join(', ') || 'none'));
process.exit(missing.length || unlisted.length ? 1 : 0);
