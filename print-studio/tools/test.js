// Checks the frame and tile shapes. Run: node tools/test.js
const G = require('../js/geom.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
// is a point inside a mesh made of closed shells? (ray parity along +z, per shell union)
function inside(mesh, p) {
  let n = 0;
  for (const t of mesh.t) {
    const [a, b, c] = t.map((i) => mesh.v[i]);
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / d;
    const v = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const z = u * a[2] + v * b[2] + (1 - u - v) * c[2];
    if (z > p[2]) n += (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? 1 : -1;
  }
  return n !== 0;
}
for (const W of [40, 45, 50, 60]) for (const c of [0.15, 0.25, 0.5]) {
  const lim = G.limits(W, c);
  const s = G.section({ cols: 2, rows: 2, tile: W, clear: c });
  ok(G.closed(G.tileBase(W)), 'tile closed');
  // points across the tile's side profile, placed in the second row, second column
  const x = G.F.stop + 0.3 + W * 1.5, cy = s.slots[1] + (W + 2 * c) / 2;
  const hit = (dy, dz) => {
    let h = 0;
    for (let z = 0.05; z < G.F.base; z += 0.1) {
      const half = z <= G.F.side ? W / 2 : W / 2 - (z - G.F.side);
      for (const e of [-1, 1]) if (inside(s.mesh, [x + 0.013, cy + e * (half - 0.02) + dy + 0.0017, G.F.floor + z + dz])) h++;
    }
    return h;
  };
  ok(hit(0, 0.02) === 0, `tile ${W}/${c} fits the slot`);
  ok(hit(0, 1.0) > 0, `tile ${W}/${c} is held down`);
  ok(hit(c + 0.3, 0.02) > 0, `tile ${W}/${c} is held sideways`);
  for (const [cols, rows] of [[1, 1], [6, 4], [9, 5], [12, 7]]) {
    const f = G.frame(cols, rows, W, c);
    ok(f.sections.every((q) => q.L <= 250 && q.H <= 250), `frame ${cols}x${rows} at ${W} fits the bed`);
    ok(f.sections.every((q) => q.cols <= lim.cols && q.rows <= lim.rows), 'section size');
  }
}
console.log(fails ? fails + ' failed' : 'frame and tile checks passed');
process.exit(fails ? 1 : 0);
