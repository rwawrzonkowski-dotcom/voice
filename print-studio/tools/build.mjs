// Builds dist/voice-print-studio.html, one file that runs with no internet.
// Usage: node tools/build.mjs <path to AAC-App>   (AAC-App is only read)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const app = path.resolve(process.argv[2] || path.join(here, '../../AAC-App'));
const read = (p) => fs.readFileSync(path.join(app, p), 'utf8');
const board = JSON.parse(read('data/core-board.json')), sources = JSON.parse(read('data/image-sources.json'));
const words = {}, svgs = {}, credits = {};
for (const [id, w] of Object.entries(board.words)) {
  let img = null;
  if (w.image && fs.existsSync(path.join(app, w.image))) {
    img = path.basename(w.image, '.svg');
    svgs[img] = read(w.image);
    const s = sources[img] || sources[id];
    credits[img] = s ? `${s.source}${s.originalName ? ' "' + s.originalName + '"' : ''}, ${s.license}` : 'see AAC-App CREDITS.md';
  }
  words[id] = { id, label: w.label, type: w.wordType, img };
}
const real = (ids) => [...new Set(ids)].filter((id) => words[id]);
const cats = Object.entries(board.pages).map(([id, p]) => ({ id, name: p.name, words: real((p.groups || []).flatMap((g) => [...(g.words || []), ...(g.adds || [])])) })).filter((c) => c.words.length);
const boards = {};
for (const [n, l] of Object.entries(board.layouts)) {
  const ids = l.main.flat().filter(Boolean);
  const missing = ids.filter((id) => !words[id]);
  if (missing.length) console.warn(n + ' board: not in the word list:', missing.join(', '));
  boards[n] = { cols: l.columns, rows: l.rows, words: real(ids) };
}
const data = zlib.gzipSync(JSON.stringify({ words, svgs, credits, cats, boards }), { level: 9 }).toString('base64');
const src = (p) => fs.readFileSync(path.join(here, p), 'utf8');
const font = fs.readFileSync(path.join(app, 'fonts/atkinson-hyperlegible-latin-700-normal.woff2')).toString('base64');
const js = [`window.VOICE_DATA="${data}";window.VOICE_FONT="${font}";`,
  '/* earcut, ISC license, (c) Mapbox */\nvar earcut=(function(){var module={exports:{}};' + src('vendor/earcut.js') + '\nreturn module.exports;})();window.earcut=earcut;',
  src('js/geom.js'), src('js/pack.js'), src('js/art.js'), src('js/make.js'), src('js/app.js')].join('\n;\n').replace(/<\/script/gi, '<\\/script');
const html = src('index.html').replace('/*CSS*/', () => src('style.css')).replace('/*JS*/', () => js);
fs.mkdirSync(path.join(here, 'dist'), { recursive: true });
fs.writeFileSync(path.join(here, 'dist/voice-print-studio.html'), html);
console.log(Object.keys(words).length + ' words, ' + Object.keys(svgs).length + ' pictures, ' + (html.length / 1e6).toFixed(1) + ' MB');
