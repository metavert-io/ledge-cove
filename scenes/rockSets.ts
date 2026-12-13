// The gale's biggest sets at the west headland, baked as streamed caches for the tour: the stack (web/public/cache/stack:
// green water climbing its sea face, breaking over its top and pouring off it) and the gully (web/public/cache/gully: a set
// running up the channel and draining back). Each box takes in the whole of what the water does there (no side cuts the
// stack's top), its sides and floor at sea where they meet the sea, fed from the open sea as the page draws it there (the
// page's ocean at a full gale brought to the depth there, sea.rockSea: the same source, anchor and level), the rock the
// bed's own height field (what the page draws there). Started at the highest-running stretch of the sea at the anchor in
// the first ten minutes, after a few seconds' spin-up; the cache's manifest carries the sea's clock at its first frame.
//   node bake-sets.mjs stack | gully
import { readFileSync } from 'node:fs';
import { graph } from 'daedala';
import { GALE_LEVEL, ROCK_ANCHOR, ROCK_DEPTH } from '../web/src/pierzone.js';
import { GALE_OCEAN } from './pierSets.ts';

const L = GALE_LEVEL;
export const ROCK_SETS = {
  stack: { min: [-17.6, L - 1.3, 30.4], max: [-7.2, L + 3.6, 42.0], dx: 0.11, particles: 1500000, above: 0.45, surface: 0.33, sides: ['x0', 'x1', 'z0', 'z1', 'y0'] },
  gully: { min: [-24.2, L - 2.4, 21.0], max: [-18.2, L + 2.4, 34.2], dx: 0.11, particles: 1500000, above: 0.2, sides: ['x0', 'x1', 'z0', 'z1', 'y0'] },
};
const which = process.env.SETS ?? 'stack', S = ROCK_SETS[which];
if (!S) throw new Error(`SETS: ${Object.keys(ROCK_SETS).join(' | ')}`);

// the bed under the box (and a metre round it), on its own 0.25 m cells, from the page's baked data
const D = new URL('../web/public/data/', import.meta.url).pathname, M = JSON.parse(readFileSync(D + 'manifest.json', 'utf8')), f = M.files.bed;
const buf = readFileSync(D + f.file), bed = new Float32Array(buf.buffer, buf.byteOffset + f.arrays.height.offset, f.arrays.height.length);
const [BX] = M.bed.dims, bdx = M.bed.dx, [box0, , boz0] = M.bed.origin;
const i0 = Math.floor((S.min[0] - 1 - box0) / bdx), k0 = Math.floor((S.min[2] - 1 - boz0) / bdx), i1 = Math.ceil((S.max[0] + 1 - box0) / bdx), k1 = Math.ceil((S.max[2] + 1 - boz0) / bdx);
const H = []; for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) H.push(+bed[k * BX + i].toFixed(3));
const size = [(i1 - i0) * bdx, (k1 - k0) * bdx], center = [box0 + (i0 + i1) / 2 * bdx, boz0 + (k0 + k1) / 2 * bdx];

export default graph(`${which}-sets`, g => {
  const flat = g.heightfield(`${which}_ground0`, { size, dx: bdx, center, layers: { height: '0' } });
  const ground = g.fieldwrangle(`${which}_ground`, [flat], { writes: ['height'], params: { H }, code: ({ n, height, params }) => { for (let i = 0; i < n; i++) height[i] = params.H[i]; } });
  const sets = g.liquid(`${which}_sets`, [g.points('nothing', { positions: [] }), ground], {
    min: S.min, max: S.max, dx: S.dx, particles: S.particles,   // (capacity: the op's guess at sea fills the box to three metres over the sea)
    seconds: 5.5, fps: 60, substeps: 1, maxSubsteps: 4, pressure: 'mgpcg',
    sea: { ocean: GALE_OCEAN, depth: ROCK_DEPTH, anchor: ROCK_ANCHOR, level: L, sides: S.sides, time: 'biggest', search: 600, spinup: 3 },
    whitewater: true, whitewaterOptions: { count: 90000, trappedAir: 7, crest: 11, speed: [1.4, 5] },
    cache: { dir: new URL(`../web/public/cache/${which}`, import.meta.url).pathname, fps: 15, whitewater: true, surface: S.surface ?? 0.4, above: S.above },   // (only what stands clear of the sea (the page draws it from half the margin it uses), its top 0.4 m)
  });
  g.output(sets);
});
