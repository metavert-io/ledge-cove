// The land, drawn from Daedala's height field, and the zones a cold rocky shore shows from the sea up: kelp-dark rock below low
// water; rockweed hanging in olive mats across the tide's middle; a white crust of barnacles above it; the black lichen line just
// above high water; then pink-grey granite with orange and grey lichens; moss and needles under the spruce. The cove's head is
// cobbles, with a wrack line of dried weed where the tides reach. Tide pools are lined pink with coralline crust and green
// with sea lettuce. Everything under the water's present level, or recently, or in the rain, is wet.
import * as THREE from 'three/webgpu';
import { Fn, attribute, positionWorld, normalWorld, texture, vec2, vec3, vec4, float, mix, abs, max, min, pow, smoothstep, step, select, sign, normalize, transformNormalToView, mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float, uniform, clamp, vertexIndex, varying, dot, length, cameraPosition } from 'three/tsl';
import { loadSet } from './textures.js';

// a texture set laid three ways (by the surface's facing), giving albedo, ORM and a world-space normal
function triplanar(set, scale, p, n) {
  const w = pow(abs(n), vec3(4)), ws = w.div(w.x.add(w.y).add(w.z));
  const uvx = p.zy.div(scale), uvy = p.xz.div(scale), uvz = p.xy.div(scale);
  const col = texture(set.color, uvx).mul(ws.x).add(texture(set.color, uvy).mul(ws.y)).add(texture(set.color, uvz).mul(ws.z));
  const orm = texture(set.orm, uvx).mul(ws.x).add(texture(set.orm, uvy).mul(ws.y)).add(texture(set.orm, uvz).mul(ws.z));
  const tn = uv => texture(set.normal, uv).xyz.mul(2).sub(1);
  const nx = tn(uvx), ny = tn(uvy), nz = tn(uvz);
  const wx = vec3(nx.z.mul(sign(n.x)), nx.y, nx.x), wy = vec3(ny.x, ny.z.mul(sign(n.y)), ny.y), wz = vec3(nz.x, nz.y, nz.z.mul(sign(n.z)));
  const nrm = normalize(wx.mul(ws.x).add(wy.mul(ws.y)).add(wz.mul(ws.z)).add(n.mul(0.6)));
  return { col: col.rgb, orm, nrm };
}

export async function buildLand(pack, bedPack, manifest, U, onTex) {
  const [granite, ledge, dark, speckle, cobbles, gravel, moss] = await Promise.all(['granite', 'ledge', 'dark', 'speckle', 'cobbles', 'gravel', 'moss'].map(n => loadSet(n, onTex)));
  // two meshes from the baked fields: the shallow water's patch at its own 0.25 m (so the ground drawn is exactly the ground
  // the water runs over, joints, pools and all), and the land round it at 0.5 m (its cells inside the patch left out, the ones
  // straddling its edge sunk 3 cm so the finer one wins where they overlap)
  const W = manifest.plan.WATER;
  const inPatch = (x, z) => x > W.x0 && x < W.x1 && z > W.z0 && z < W.z1;
  const gridGeo = (pk, [NX, NZ], dx, [ox, , oz], outer) => {
    const P = new Float32Array(NX * NZ * 3), idx = [];
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const c = k * NX + i, x = ox + (i + 0.5) * dx, z = oz + (k + 0.5) * dx; P[c * 3] = x; P[c * 3 + 1] = pk.height[c] - (outer && inPatch(x, z) ? 0.03 : 0); P[c * 3 + 2] = z; }
    for (let k = 0; k + 1 < NZ; k++) for (let i = 0; i + 1 < NX; i++) {
      const a = k * NX + i;
      if (outer && [a, a + 1, a + NX, a + NX + 1].every(c => inPatch(P[c * 3], P[c * 3 + 2]))) continue;
      idx.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
    for (const k of ['rock', 'beach', 'pool', 'crevice']) geo.setAttribute(k, new THREE.BufferAttribute(pk[k], 1));
    geo.computeVertexNormals();
    return geo;
  };
  const geo = gridGeo(pack, manifest.land.dims, manifest.land.dx, manifest.land.origin, true), geoIn = gridGeo(bedPack, manifest.bed.dims, manifest.bed.dx, manifest.bed.origin, false);
  const [NX, NZ] = manifest.land.dims, dx = manifest.land.dx, [ox, , oz] = manifest.land.origin;
  const [BX, BZ] = manifest.bed.dims, bdx = manifest.bed.dx, [bx0, , bz0] = manifest.bed.origin;
  const p = positionWorld, n = normalWorld, y = p.y, rock = attribute('rock', 'float'), beach = attribute('beach', 'float'), pool = attribute('pool', 'float');
  const lo = float(-U.halfRange), hi = float(U.halfRange);
  const g = triplanar(granite, 3.2, p, n), l = triplanar(ledge, 2.6, p, n), fine = triplanar(dark, 0.5, p, n);
  const mixRock = smoothstep(0.35, 0.65, mx_noise_float(p.mul(0.06)).mul(0.5).add(0.5));
  // granite: pink-grey, the speckle of its crystals, lichens above the tides
  let rockCol = mix(g.col, l.col, mixRock.mul(0.5)).mul(vec3(1.08, 0.98, 0.92)).mul(0.84);
  rockCol = mix(rockCol, rockCol.mul(texture(speckle.color, p.xz.mul(1.6)).rgb.mul(1.25)), 0.45);
  // (crusts a hand to a forearm across: orange Xanthoria in rosettes, pale grey-green crustose lichens in wider patches)
  const lichenO = smoothstep(0.66, 0.72, mx_noise_float(p.mul(5.5)).mul(0.5).add(0.5)).mul(smoothstep(0.45, 0.6, mx_noise_float(p.mul(0.7).add(4.2)).mul(0.5).add(0.5))).mul(smoothstep(hi.add(1.1), hi.add(2.0), y));
  const lichenG = smoothstep(0.6, 0.64, mx_noise_float(p.mul(4.8).add(9.1)).mul(0.5).add(0.5)).mul(smoothstep(0.4, 0.55, mx_noise_float(p.mul(0.5).add(1.7)).mul(0.5).add(0.5))).mul(smoothstep(hi.add(0.9), hi.add(1.6), y));
  rockCol = mix(mix(rockCol, rockCol.mul(vec3(1.9, 1.25, 0.55)), lichenO.mul(0.7)), rockCol.mul(vec3(1.3, 1.38, 1.22)), lichenG.mul(0.6));   // (tinting the rock: a crust, not paint)
  // the black zone just above high water (Verrucaria), its top ragged
  const ragged = mx_noise_float(p.mul(vec3(0.7, 3.0, 0.7))).mul(0.35);
  const black = smoothstep(hi.sub(0.2), hi.add(0.1), y).mul(float(1).sub(smoothstep(hi.add(0.7).add(ragged), hi.add(1.0).add(ragged), y)));
  rockCol = mix(rockCol, vec3(0.03, 0.03, 0.028), black.mul(0.88));
  // barnacles: a rough white crust, in the upper middle of the tides
  const barnBand = smoothstep(0.1, 0.5, y).mul(float(1).sub(smoothstep(hi.sub(0.3), hi.add(0.1), y)));
  const barn = smoothstep(0.08, 0.02, mx_worley_noise_float(p.mul(38.0))).mul(barnBand).mul(smoothstep(0.35, 0.6, mx_noise_float(p.mul(1.3).add(2.2)).mul(0.5).add(0.5)));
  // (a crust, mottled where the barnacles crowd and where they have been scraped off, dark in the gaps)
  const crust = mx_noise_float(p.mul(9.0)).mul(0.5).add(0.5).mul(0.6).add(mx_noise_float(p.mul(2.3).add(5.5)).mul(0.5).add(0.5).mul(0.4));
  rockCol = mix(rockCol, mix(vec3(0.2, 0.19, 0.17), vec3(0.55, 0.53, 0.49), smoothstep(0.3, 0.75, crust)), barnBand.mul(0.45)).add(vec3(0.16).mul(barn));
  // rockweed: olive-brown mats across the tide's middle and below, gaps where the rock shows
  const weedBand = smoothstep(lo.sub(1.2), lo.sub(0.3), y).mul(float(1).sub(smoothstep(0.2, 0.9, y)));
  const weedMask = smoothstep(0.42, 0.55, mx_fractal_noise_float(p.mul(vec3(0.55, 1.6, 0.55)), 3, 2.0, 0.5).mul(0.5).add(0.5)).mul(weedBand).mul(rock);
  const weedCol = mix(vec3(0.065, 0.055, 0.02), vec3(0.13, 0.105, 0.035), mx_noise_float(p.mul(6.0)).mul(0.5).add(0.5));
  rockCol = mix(rockCol, weedCol, weedMask);
  // blue mussel beds: blue-black patches through the low zone (and into the cracks), under and among the weed
  const musselBand = smoothstep(lo.sub(0.7), lo.sub(0.2), y).mul(float(1).sub(smoothstep(lo.add(0.5), lo.add(1.0), y)));
  const musselBed = smoothstep(0.5, 0.58, mx_noise_float(p.mul(vec3(0.9, 2.0, 0.9)).add(13.0)).mul(0.5).add(0.5)).mul(musselBand).mul(rock);
  rockCol = mix(rockCol, mix(vec3(0.025, 0.03, 0.045), vec3(0.07, 0.08, 0.1), mx_noise_float(p.mul(14.0)).mul(0.5).add(0.5)), musselBed.mul(0.9));
  // below low water: kelp-dark, silted
  rockCol = mix(rockCol, vec3(0.05, 0.07, 0.05), smoothstep(lo.sub(0.5), lo.sub(2.5), y).mul(0.75));
  // the cove's cobbles, with the wrack line where the high tides leave weed, sand-grey below the tide
  const cob = texture(cobbles.color, p.xz.div(1.8)).rgb.mul(vec3(1.0, 0.97, 0.94));
  const wrack = smoothstep(0.15, 0.0, abs(y.sub(hi.add(0.25)).add(mx_noise_float(p.mul(0.4)).mul(0.25)))).mul(smoothstep(0.4, 0.6, mx_noise_float(p.mul(2.2)).mul(0.5).add(0.5)));
  let beachCol = mix(cob, vec3(0.09, 0.07, 0.04), wrack.mul(0.9));
  beachCol = mix(beachCol, texture(gravel.color, p.xz.div(1.2)).rgb.mul(0.7), smoothstep(lo.add(0.5), lo.sub(0.8), y));
  // tide pools: pink coralline crust and green sea lettuce on their floors and walls
  // (encrusting: coralline crust in lilac-pink patches with crisp scalloped edges, matte; bright green sea lettuce in smaller
  // patches; bare granite between; all of it a crust on the rock, its texture showing through)
  const poolW = smoothstep(0.12, 0.35, pool);
  const [cA] = [mx_worley_noise_float(p.mul(3.2))], scal = mx_noise_float(p.mul(11.0)).mul(0.06);
  const coral = smoothstep(0.5, 0.53, mx_noise_float(p.mul(1.4).add(3.1)).mul(0.5).add(0.5).add(scal)).mul(smoothstep(0.15, 0.45, pool));
  const lettuce = smoothstep(0.6, 0.62, mx_noise_float(p.mul(2.6).add(7.7)).mul(0.5).add(0.5).add(scal)).mul(float(1).sub(coral));
  const crustTex = mix(float(0.82), float(1.08), smoothstep(0.1, 0.3, cA));
  const poolCol = mix(mix(rockCol.mul(0.8), vec3(0.5, 0.3, 0.36).mul(crustTex), coral.mul(0.9)), vec3(0.17, 0.33, 0.09).mul(crustTex), lettuce.mul(0.85));
  // the woods: moss and needles where the land rises above the shore
  const woods = smoothstep(3.6, 4.8, y).mul(float(1).sub(smoothstep(0.75, 0.5, n.y).mul(rock)));
  const mossCol = mix(texture(moss.color, p.xz.div(2.2)).rgb.mul(0.55), vec3(0.16, 0.1, 0.05), smoothstep(0.4, 0.7, mx_noise_float(p.mul(0.35)).mul(0.5).add(0.5)).mul(0.7));
  // cracks and joints: in shadow, damp, a little silt and weed in them
  const crev = smoothstep(0.15, 0.7, attribute('crevice', 'float'));
  rockCol = mix(rockCol, mix(rockCol.mul(0.3), vec3(0.05, 0.05, 0.03), 0.4), crev.mul(0.85));
  let col = mix(rockCol, beachCol, beach);
  col = mix(col, poolCol, poolW);
  col = mix(col, mossCol, woods);
  // wet: damp where the water has lately been (the tide has just left), in the rain, in a gale's spray: darker, satin, its
  // sheen broken by the crystals; glossy only where a film of water still lies on it (the live simulation's, on the shore it
  // runs over) or the rain is falling; barnacles, lichen and weed stay rough even wet
  const wetLine = U.wetLine.add(mx_noise_float(p.mul(0.9)).mul(0.25)), damp = max(max(smoothstep(wetLine.add(0.4), wetLine.sub(0.1), y), U.rain), smoothstep(hi.add(2.5), hi, y).mul(U.storm).mul(0.8));
  const grain = mx_noise_float(p.mul(23.0)).mul(0.5).add(0.5), patchy = smoothstep(0.3, 0.7, mx_noise_float(p.mul(1.7)).mul(0.5).add(0.5));
  const crusty = max(max(barnBand.mul(0.8), lichenG.add(lichenO).clamp(0, 1)), weedMask.mul(0.6));
  const porous = mix(float(0.62), float(0.45), beach);
  const baseRough = mix(g.orm.g, l.orm.g, mixRock.mul(0.5));
  const dry = clamp(baseRough.mul(1.05), 0.6, 1.0);
  const paint = (m, film) => {
    const glaze = film ? max(film, U.rain.mul(0.7)) : U.rain.mul(0.7);   // a water film on it
    const wetAmt = max(damp, glaze).mul(float(1).sub(woods));
    m.colorNode = col.mul(mix(float(1), porous, wetAmt)).mul(mix(float(1), float(0.85), glaze.mul(float(1).sub(crusty))));
    const satin = mix(float(0.5), float(0.75), patchy.mul(0.6).add(grain.mul(0.4)));
    const gloss = mix(float(0.09), float(0.32), grain.mul(0.7).add(patchy.mul(0.3)));
    m.roughnessNode = mix(mix(dry, satin, wetAmt), gloss, glaze.mul(float(1).sub(crusty)).mul(float(1).sub(woods))).max(crusty.mul(wetAmt).mul(0.55));
    // the crystals and pits: a fine bump on bare rock, so a highlight never runs as a smooth sheet
    const micro = vec3(mx_noise_float(p.mul(26.0)), 0, mx_noise_float(p.mul(26.0).add(4.0))).mul(0.32).add(vec3(mx_noise_float(p.mul(7.0).add(2.0)), 0, mx_noise_float(p.mul(7.0).add(6.0))).mul(0.18));
    // near the camera, a finer scan's relief over it (crystals, pits, small fractures), fading out by 14 m
    const near = smoothstep(14.0, 4.0, length(p.sub(cameraPosition))).mul(rock).mul(float(1).sub(beach));
    const nW = normalize(mix(mix(g.nrm, l.nrm, mixRock.mul(0.5)), fine.nrm, near.mul(0.55)).add(micro.mul(rock).mul(float(1).sub(beach))));
    m.normalNode = transformNormalToView(mix(nW, n, mix(beach.mul(0.6), float(0.3), woods)).normalize());
    m.aoNode = mix(g.orm.r, float(1), beach).mul(float(1).sub(crev.mul(0.6)));
    return m;
  };
  const m = paint(new THREE.MeshStandardNodeMaterial({ metalness: 0 }), null);
  const mesh = new THREE.Mesh(geo, m); mesh.name = 'land'; mesh.receiveShadow = true; mesh.castShadow = true;
  const inner = new THREE.Mesh(geoIn, m); inner.name = 'shore';
  // the shore the simulation runs over: one vertex per cell, so each knows the water standing on it
  const attachWater = sim => { const h = sim.watA.element(vertexIndex).x; inner.material = paint(new THREE.MeshStandardNodeMaterial({ metalness: 0 }), varying(smoothstep(0.0008, 0.006, h), 'vFilm')); }; inner.receiveShadow = true; inner.castShadow = true;
  // the ground's height for the CPU (bilinear between cell centres; the patch's own inside it)
  const bil = (h, NX, NZ, dx, ox, oz, x, z) => { const fx = (x - ox) / dx - 0.5, fz = (z - oz) / dx - 0.5, i = Math.max(0, Math.min(NX - 2, Math.floor(fx))), k = Math.max(0, Math.min(NZ - 2, Math.floor(fz))), tx = Math.min(1, Math.max(0, fx - i)), tz = Math.min(1, Math.max(0, fz - k)); return (h[k * NX + i] * (1 - tx) + h[k * NX + i + 1] * tx) * (1 - tz) + (h[(k + 1) * NX + i] * (1 - tx) + h[(k + 1) * NX + i + 1] * tx) * tz; };
  const heightAt = (x, z) => inPatch(x, z) ? bil(bedPack.height, BX, BZ, bdx, bx0, bz0, x, z) : bil(pack.height, NX, NZ, dx, ox, oz, x, z);
  // under the water the sun on the rock and the bottom comes down through the waves: dimmed with depth and broken into a
  // moving net (the underwater module's sunOn); added as the difference from the plain sunlight the scene already gives it
  const attachUnder = (under, sunDir, sunCol) => { for (const mat of [mesh.material, inner.material]) { mat.emissiveNode = mat.colorNode.mul(sunCol).mul(max(dot(normalWorld, sunDir), 0)).mul(under.sunOn(positionWorld).sub(smoothstep(0.05, -0.3, positionWorld.y.sub(under.medium.U.level)))); mat.needsUpdate = true; } };
  return { mesh, meshes: [mesh, inner], heightAt, attachWater, attachUnder };
}
