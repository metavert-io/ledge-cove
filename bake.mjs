// Bake Ledge Cove for the page: cook the scenes with Daedala and write web/public/data/*.bin and manifest.json.
//   node bake.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { graph, cook, triangulate, closeGpu, recordOutput } from 'daedala';
import * as P from './scenes/plan.ts';
import { buildShore } from './scenes/shore.ts';
import { buildProps } from './scenes/props.ts';

const OUT = new URL('./web/public/data/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const t0 = performance.now();
// (and the shore as a signed-distance volume over the cove: what the gulls steer round)
const G = graph('cove-bake', g => { const s = buildShore(g); const p = buildProps(g); const air = g.sdf('gull_sdf', [s.land], { dx: 1.5, box: [[-70, -9, -30], [70, 45, 110]] }); g.output(s.land, s.bed, air, p.trees, p.treeSpots, p.boulders, p.pier, p.gangway, p.float, p.dinghy, p.boat, p.buoys, ...Object.values(p.conifers).flatMap(c => [c.wood, c.cards])); });
const { values } = await cook(G, { cacheDir: new URL('./.daedala/cache/', import.meta.url).pathname });
const files = {};
// from: the graph nodes a pack is made from (default: the node of the same name), for output provenance (`daedala outputs`)
const write = (name, arrays, from = values.has(name) ? [name] : []) => {
  let off = 0; const parts = [], index = {};
  for (const [k, a] of Object.entries(arrays)) { const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength); index[k] = { offset: off, length: a.length, type: a.constructor.name }; parts.push(buf); off += buf.byteLength; }
  writeFileSync(OUT + name + '.bin', Buffer.concat(parts)); files[name] = { file: name + '.bin', bytes: off, arrays: index }; recordOutput(OUT + name + '.bin', { graph: G, nodes: from });
};
// a mesh as shared points (smooth normals where the op made them) with chosen point attributes, triangulated
function mesh(geo, attrs = []) {
  const { tri } = triangulate(geo), idx = Uint32Array.from(tri, v => geo.vertPoint[v]), out = { position: Float32Array.from(geo.P), index: idx };
  if (geo.points.has('N')) out.normal = Float32Array.from(geo.points.data('N'));
  for (const a of attrs) out[a] = Float32Array.from(geo.points.data(a));
  return out;
}
// the land (drawn) and the water's patch (simulated): their fields' layers
const land = values.get('land').fields.get('terrain'), bed = values.get('water_sea').fields.get('terrain');
write('land', { height: land.layer('height'), rock: land.layer('rock'), beach: land.layer('beach'), pool: land.layer('pool'), crevice: land.layer('crevice') }, ['land']);
write('bed', { height: bed.layer('height'), sea: bed.layer('sea'), water: bed.layer('water'), rock: bed.layer('rock'), beach: bed.layer('beach'), pool: bed.layer('pool'), crevice: bed.layer('crevice') }, ['water_sea']);
const air = values.get('gull_sdf').fields.get('sdf');
write('gullsdf', { sdf: air.layer('sdf') }, ['gull_sdf']);
// the near trees' spots, and the conifers grown for them: bark meshes and needle cards (points: axis, N, size, h)
{ const t = values.get('tree_spots'); write('tree_spots', { P: Float32Array.from(t.P), H: Float32Array.from(t.points.data('H')), fir: Float32Array.from(t.points.data('fir')), yaw: Float32Array.from(t.points.data('yaw')) }); }
for (const name of ['fir_a', 'fir_b', 'spruce_a', 'spruce_b']) {
  write(name + '_wood', mesh(values.get(name + '_wood')));
  const c = values.get(name + '_cards'); write(name + '_cards', { P: Float32Array.from(c.P), axis: Float32Array.from(c.points.data('axis')), N: Float32Array.from(c.points.data('N')), size: Float32Array.from(c.points.data('size')), h: Float32Array.from(c.points.data('h')) });
}
const props = buildPropsNames();
for (const [name, attrs] of props) if (values.has(name)) write(name, mesh(values.get(name), attrs));
function buildPropsNames() { return [['trees', ['kind']], ['boulders', ['seed']], ['pier', ['kind', 'seed']], ['gangway', ['kind', 'seed']], ['float', ['kind', 'seed']], ['dinghy', ['kind']], ['boat', ['kind']], ['buoys', ['kind']]]; }

const manifest = {
  baked: new Date().toISOString(), files,
  land: { dims: land.dims, dx: land.dx, origin: land.origin },
  bed: { dims: bed.dims, dx: bed.dx, origin: bed.origin },
  gullsdf: { dims: air.dims, dx: air.dx, origin: air.origin },
  plan: { LAND: P.LAND, WATER: P.WATER, TIDE: P.TIDE, PIER: P.PIER, FLOAT: P.FLOAT, GANGWAY: P.GANGWAY, DINGHY: P.DINGHY, CLEATS: P.CLEATS, LOBSTER_BOAT: P.LOBSTER_BOAT, BELL: P.BELL, POT_BUOYS: P.POT_BUOYS, LIGHTHOUSE: P.LIGHTHOUSE },
};
writeFileSync(OUT + 'manifest.json', JSON.stringify(manifest, null, 1));
recordOutput(OUT + 'manifest.json', G);
console.log(`baked in ${((performance.now() - t0) / 1000).toFixed(1)} s:`, Object.entries(files).map(([k, f]) => `${k} ${(f.bytes / 1e6).toFixed(2)} MB`).join(', '));
await closeGpu();
