// The gale's biggest sets at the pier's outer piling, baked as a streamed cache for the tour (web/public/cache/pier): the
// same box as the page's live region round the piling (web/src/pierliquid.js), fed from the same open sea (the page's ocean
// at a full gale, brought to the pier end's depth, in phase at the piling), started at the highest-running stretch of the
// sea there in the first ten minutes. The cache's manifest carries the sea's clock at its start; the tour runs its drawn sea
// from that clock while it plays, so the two are in step.
import { graph } from 'daedala';
import { PIER_PILE, PIER_DEPTH, GALE_LEVEL, GALE_STORM } from '../web/src/pierzone.js';

const [px, pz, pr] = PIER_PILE, half = 1.2, below = 1.3, above = 1.8;
// (the page's ocean, as setStorm puts it at the gale: wind 5 + 21 s, swell 0.2 + 1.45 s)
export const GALE_OCEAN = { wind: 5 + 21 * GALE_STORM, heading: -1.25, fetch: 15000, swell: { height: 0.2 + 1.45 * GALE_STORM, period: 11, heading: -1.45 }, choppiness: 0.7, components: 40, swellComponents: 6, tile: 256, seed: 3 };

export default graph('pier-sets', g => {
  // the piling: a column in a height field (solid below its height), the rest of the box's ground far below
  const pile = g.heightfield('pile', { size: [2 * half + 0.4, 2 * half + 0.4], dx: 0.02, center: [px, pz], layers: { height: `-30 + 40 * ((x - ${px}) * (x - ${px}) + (z - ${pz}) * (z - ${pz}) < ${pr * pr})` } });
  const sets = g.liquid('pier_sets', [g.points('nothing', { positions: [] }), pile], {
    min: [px - half, GALE_LEVEL - below, pz - half], max: [px + half, GALE_LEVEL + above, pz + half], dx: 0.08, seconds: 5.5, fps: 60, substeps: 1, maxSubsteps: 4, pressure: 'mgpcg',
    sea: { ocean: GALE_OCEAN, depth: PIER_DEPTH, anchor: [px, pz], level: GALE_LEVEL, sides: ['x0', 'x1', 'z0', 'z1', 'y0'], time: 'biggest', search: 600, spinup: 3 },
    whitewater: true, whitewaterOptions: { count: 60000, trappedAir: 6, crest: 10, speed: [1.6, 5] },
    cache: { dir: new URL('../web/public/cache/pier', import.meta.url).pathname, fps: 15, whitewater: true, surface: 0.4 },   // (15 a second, moved on by velocity between; only the water's top 0.4 m)
  });
  g.output(sets);
});
