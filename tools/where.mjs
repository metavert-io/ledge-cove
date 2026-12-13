// usage: node tools/where.mjs x,z [x,z ...]  — the land's height at points (to place cameras and things)
import { readFileSync } from 'node:fs';
const D = new URL('../web/public/data/', import.meta.url).pathname, m = JSON.parse(readFileSync(D + 'manifest.json')), f = m.files.land;
const buf = readFileSync(D + f.file), h = new Float32Array(buf.buffer, buf.byteOffset + f.arrays.height.offset, f.arrays.height.length);
const [nx, nz] = m.land.dims, dx = m.land.dx, [ox, , oz] = m.land.origin;
for (const a of process.argv.slice(2)) { const [x, z] = a.split(',').map(Number), i = Math.round((x - ox) / dx - 0.5), k = Math.round((z - oz) / dx - 0.5); console.log(a, h[k * nx + i]?.toFixed(2)); }
