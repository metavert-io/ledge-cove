// usage: node tools/relief.mjs <out.png>  — shaded relief of the water patch's bed (0.25 m), coloured by height relative to the tide; out: argv[2]
import { loadGraph, cook, closeGpu } from 'daedala';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
if (!process.argv[2]) { console.error('usage: node tools/relief.mjs <out.png>'); process.exit(1); }   // (no output path: it would write a file named 'undefined')
const root = new URL('../', import.meta.url).pathname;
const G = await loadGraph(root + 'scenes/shore.ts');
const { values } = await cook(G, { targets: ['water_sea'], cacheDir: root + '.daedala/cache/' });
const f = values.get('water_sea').fields.get('terrain'), [nx, nz] = f.dims, h = f.layer('height'), pool = f.layer('pool'), dx = f.dx;
const img = Buffer.alloc(nx * nz * 3);
for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
  const c = k * nx + i, y = h[c], hx = (h[k * nx + Math.min(nx - 1, i + 1)] - h[k * nx + Math.max(0, i - 1)]) / (2 * dx), hz = (h[Math.min(nz - 1, k + 1) * nx + i] - h[Math.max(0, k - 1) * nx + i]) / (2 * dx);
  const shade = Math.max(0.25, Math.min(1.2, 0.75 + (-hx * 0.5 - hz * 0.6) * 0.6));
  let col = y < -1.6 ? [40, 80, 150] : y < 1.6 ? [190, 170, 120] : [110, 150, 90];
  if (y < -1.6) col = col.map(v => v * Math.max(0.4, 1 + (y + 1.6) / 8));
  if (pool[c] > 0.1 && y > -1.6) col = [60, 140, 170];
  img.set(col.map(v => Math.round(Math.min(255, v * shade))), c * 3);
}
writeFileSync(process.argv[2] + '.rgb', img);
execFileSync('magick', ['-size', `${nx}x${nz}`, '-depth', '8', 'rgb:' + process.argv[2] + '.rgb', '-flip', '-scale', '300%', process.argv[2]]);
console.log('dims', nx, nz, 'origin', f.origin, 'min', Math.min(...h).toFixed(2), 'max', Math.max(...h).toFixed(2));
await closeGpu();
