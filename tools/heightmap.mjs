// usage: node tools/heightmap.mjs <out.png>  — the shore's height field as a map: sea (blue by depth), the tide's band (tan;
// pools darker), land (green by height), rock outlined; the pier and float marked
import { loadGraph, cook } from 'daedala';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as P from '../scenes/plan.ts';
if (!process.argv[2]) { console.error('usage: node tools/heightmap.mjs <out.png>'); process.exit(1); }   // (no output path: it would write a file named 'undefined')
const G = await loadGraph(new URL('../scenes/shore.ts', import.meta.url).pathname);
const { values } = await cook(G, { targets: ['land'], cacheDir: new URL('../.daedala/cache/', import.meta.url).pathname });
const f = values.get('land').fields.get('terrain'), [nx, nz] = f.dims, h = f.layer('height'), rock = f.layer('rock'), pool = f.layer('pool'), beach = f.layer('beach');
const img = Buffer.alloc(nx * nz * 3), half = P.TIDE.range / 2;
for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
  const c = k * nx + i, y = h[c]; let col;
  if (y < -half) { const d = Math.min(1, (-half - y) / 8); col = [20 + 40 * (1 - d), 60 + 80 * (1 - d), 120 + 80 * (1 - d)]; }
  else if (y < half) { const t = (y + half) / (2 * half); col = [150 + 60 * t, 130 + 50 * t, 90 + 40 * t]; if (pool[c] > 0.05) col = [70, 110, 140]; }
  else { const t = Math.min(1, (y - half) / 7); col = [60 + 60 * t, 100 + 50 * t, 50 + 30 * t]; }
  if (rock[c] > 0.5 && y >= -half) col = col.map(v => v * 0.85);
  if (beach[c] > 0.5 && y >= -half && y < half + 1) col = [200, 185, 150];
  img.set(col.map(Math.round), c * 3);
}
const mark = (x, z, rgb, r = 2) => { const i0 = Math.round((x - f.origin[0]) / f.dx), k0 = Math.round((z - f.origin[2]) / f.dx); for (let k = k0 - r; k <= k0 + r; k++) for (let i = i0 - r; i <= i0 + r; i++) if (i >= 0 && k >= 0 && i < nx && k < nz) img.set(rgb, (k * nx + i) * 3); };
for (let z = P.PIER.z0; z <= P.PIER.z1; z += 0.5) mark(P.PIER.x, z, [240, 40, 40], 1);
for (let z = P.FLOAT.z - P.FLOAT.l / 2; z <= P.FLOAT.z + P.FLOAT.l / 2; z += 0.5) mark(P.FLOAT.x, z, [255, 255, 0], 2);
const W = P.WATER; for (let x = W.x0; x <= W.x1; x += 0.5) { mark(x, W.z0, [255, 255, 255], 0); mark(x, W.z1, [255, 255, 255], 0); } for (let z = W.z0; z <= W.z1; z += 0.5) { mark(W.x0, z, [255, 255, 255], 0); mark(W.x1, z, [255, 255, 255], 0); }
writeFileSync('/tmp/hm.rgb', img);
execFileSync('magick', ['-size', `${nx}x${nz}`, '-depth', '8', 'rgb:/tmp/hm.rgb', '-scale', '200%', process.argv[2]]);
