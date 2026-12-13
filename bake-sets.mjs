// Bake the gale's biggest sets for the tour into web/public/cache/<name>: node bake-sets.mjs [pier | stack | gully] [--force]
// (pier: scenes/pierSets.ts; stack and gully: scenes/rockSets.ts)
import { cook, closeGpu } from 'daedala';
const name = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'pier';
if (name !== 'pier') process.env.SETS = name;
const scene = (await import(name === 'pier' ? './scenes/pierSets.ts' : './scenes/rockSets.ts')).default;
const t0 = Date.now();
const { values, report } = await cook(scene, { cacheDir: new URL('./.daedala/cache/', import.meta.url).pathname, force: process.argv.includes('--force') });
const r = values?.get?.(`${name}_sets`)?.detail ?? report?.nodes?.[`${name}_sets`]?.detail;
console.log(JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), cache: r?.liquid?.cache ?? r?.cache, particles: r?.liquid?.particles, sea: r?.liquid?.sea && { Hs: r.liquid.sea.Hs, time0: r.liquid.sea.time0, start: r.liquid.sea.start, mean: r.liquid.sea.mean } }, null, 1));
await closeGpu?.();
