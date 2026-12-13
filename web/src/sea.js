// The sea, live. Offshore, Daedala's ocean: wind waves (JONSWAP for the wind and the fetch) and a long swell, baked into
// textures over a repeating tile every frame and drawn on a ring of water round the camera out to the horizon. Inshore, over
// the cove, Daedala's shallow-water solver: its open band is pulled toward the tide's level plus those same waves, so the
// waves run in over the ledges, steepen, break and run up; the tide floods and drains the shore; the pools fill when it
// overtops them and keep their water when it falls. One water look for both: the rock and cobbles seen through it, fading to
// green-black with depth; the sky, the dock and the land reflected; foam where it breaks and runs.
import * as THREE from 'three/webgpu';
import { pierZoneNode, deepNode, pierZone, PIER_PILE, PIER_DEPTH, GALE_LEVEL, rockZoneNode, rockZone, ROCK_ANCHOR, ROCK_DEPTH } from './pierzone.js';
import { openSea as shoaledSea } from 'daedala/solvers/liquid-ocean';
import { createOcean } from 'daedala/solvers/ocean';
import { createSWE } from 'daedala/solvers/swe';
import { Fn, attribute, vertexIndex, positionLocal, positionWorld, positionView, cameraPosition, normalWorld, screenUV, viewportSharedTexture, viewportDepthTexture, perspectiveDepthToViewZ, cameraNear, cameraFar,
  texture, varying, vec2, vec3, vec4, float, int, floor, select, mix, max, min, clamp, abs, exp, sqrt, pow, smoothstep, normalize, length, dot, uniform, time, hash, fract, mx_noise_float, mx_worley_noise_float, mx_fractal_noise_float, transformNormalToView, frontFacing, Discard, If, sin } from 'three/tsl';

const G = 9.81;

export function createSea(renderer, manifest, bedPack, { landHeightAt, hide = null }) {
  const plan = manifest.plan, W = plan.WATER, [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, N = NX * NZ;
  // the waves come in from the south-west; the swell from further south
  const heading = -1.25, swellHeading = -1.45;
  const ocean = createOcean({ wind: 6, heading, fetch: 15000, swell: { height: 0.5, period: 11, heading: swellHeading }, choppiness: 0.7, components: 40, swellComponents: 6, tile: 256, seed: 3 });
  const baked = ocean.bake(renderer, 512);
  // the open sea as it reaches the pier's end: each wave shoaled to the depth there, in phase with the open sea at the outer
  // piling, no higher than the depth lets it be (Hs 0.6 of it, kept to the tide's depth each frame); drawn round the pier's
  // end (pierzone.js) and fed to the 3D water there
  const pierSea = shoaledSea(ocean, { depth: PIER_DEPTH, anchor: [PIER_PILE[0], PIER_PILE[1]] });
  const rockSea = shoaledSea(ocean, { depth: ROCK_DEPTH, anchor: ROCK_ANCHOR });   // (and at the stack and the gully's mouth)
  const pierCap = () => { const sc = pierSea.tsl.uniforms.scale, hs0 = pierSea.Hs / Math.max(sc.value, 1e-6), d = Math.max(0.3, U.tide.value + PIER_DEPTH - GALE_LEVEL); sc.value = Math.min(1, 0.6 * d / Math.max(hs0, 1e-6)); };
  const U = { tide: uniform(0), storm: uniform(0), rain: uniform(0), clock: uniform(0), hideBox: uniform(new THREE.Vector4(1, 1, 0, 0)), sunDir: uniform(new THREE.Vector3(0, 1, 0)), sunCol: uniform(new THREE.Color(1, 1, 1)) };
  const dir = [Math.cos(heading), Math.sin(heading)];

  // ---- inshore: the shallow water over the cove, its sea band fed by the tide and the ocean's waves
  const bed = Float32Array.from(bedPack.height);
  // it starts at high water, the pools brim-full; settle() lets the tide down to where the page starts
  const water0 = new Float32Array(N); for (let i = 0; i < N; i++) water0[i] = Math.max(0, plan.TIDE.range / 2 - bed[i]);
  const sim = createSWE(renderer, { nx: NX, nz: NZ, dx, bed, water: water0, manning: 0.028, order: 2, dry: 1e-3, origin: [ox, oz], foam: { make: 0.7, life: 5, froude: [0.8, 1.6], slope: [0.25, 0.6] },
    sea: { weight: bedPack.sea, mean: 0, rate: 2.2, level: (xz, t) => ocean.tsl.height(xz, t),
      velocity: (xz, t, hT) => { const e = ocean.tsl.height(xz, t), u = e.mul(sqrt(max(hT, 0.05).reciprocal().mul(G))); return vec2(u.mul(dir[0]), u.mul(dir[1])); } } });

  // the surface: a vertex per cell at bed + depth (dry cells tucked just under the ground, so the shoreline is where the water
  // meets it), its normal from the neighbouring cells' levels
  const P = new Float32Array(N * 3), idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  for (let i = 0; i < N; i++) { P[i * 3] = ox + ((i % NX) + 0.5) * dx; P[i * 3 + 2] = oz + (Math.floor(i / NX) + 0.5) * dx; }
  let q = 0; for (let k = 0; k + 1 < NZ; k++) for (let i = 0; i + 1 < NX; i++) { const a = k * NX + i; idx.set([a, a + NX, a + 1, a + 1, a + NX, a + NX + 1], q); q += 6; }
  const geo = new THREE.BufferGeometry();
  // where a cell is dry its vertex hides under whichever ground is lower there: the simulation's (0.25 m) or the drawn land's
  // (0.5 m), so no sliver of the surface pokes out of the rock
  const tuck = new Float32Array(N); for (let i = 0; i < N; i++) tuck[i] = Math.min(bed[i], landHeightAt(P[i * 3], P[i * 3 + 2])) - 0.12;
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('bed', new THREE.BufferAttribute(bed, 1)); geo.setAttribute('tuck', new THREE.BufferAttribute(tuck, 1)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((W.x0 + W.x1) / 2, 0, (W.z0 + W.z1) / 2), 80);
  const cellAt = (ii, kk) => int(kk).clamp(0, NZ - 1).mul(NX).add(int(ii).clamp(0, NX - 1));
  const etaAt = c => { const w = sim.watA.element(c), b = sim.bed.element(c); return select(w.x.greaterThan(0.002), b.add(w.x), float(-99)); };
  const vi = int(vertexIndex), ci = vi.mod(NX), ck = vi.div(NX), here = sim.watA.element(vi), h = here.x, b0 = attribute('bed', 'float');
  const wet = h.greaterThan(0.002);
  // (a dry cell's vertex goes level with the water beside it, just under, so the water's edge meets a wall or a slope at the
  // water's own level, inside the rock, and never stands up the face as a sheet; with no water beside it, under the ground)
  // (all eight neighbours: the mesh's triangles also join diagonal ones)
  const nb8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => etaAt(cellAt(ci.add(a), ck.add(b))));
  const wetNb = nb8.reduce((m, e) => max(m, e));
  const tuckY = attribute('tuck', 'float');
  // (drawn, the water's level is smoothed over the cell and its eight neighbours, the wet ones: the simulation keeps a bore's
  // front one cell sharp, which a 25 cm grid would draw as a vertical wall; a breaking front is a rounded, tumbling slope)
  let sumE = float(0), sumW = float(0);
  for (const [a, b, w] of [[0, 0, 4], [1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]) {
    const e = etaAt(cellAt(ci.add(a), ck.add(b))), on = select(e.greaterThan(-50), float(w), float(0));
    sumE = sumE.add(e.mul(on)); sumW = sumW.add(on);
  }
  const etaS = sumE.div(max(sumW, 1e-3));
  const yS = select(wet, max(etaS, b0.add(h.mul(0.5))), select(wetNb.greaterThan(-50), min(tuckY, wetNb.sub(0.03)), tuckY));
  // neighbours' levels (a dry neighbour counts as level with here, so the shoreline does not tilt the surface)
  const lev = c => { const e = etaAt(c); return select(e.greaterThan(-50), e, yS); };
  const gx = lev(cellAt(ci.add(2), ck)).sub(lev(cellAt(ci.sub(2), ck))).div(4 * dx), gz = lev(cellAt(ci, ck.add(2))).sub(lev(cellAt(ci, ck.sub(2)))).div(4 * dx);
  const vFoam = varying(select(wet, clamp(here.w.div(max(h, 1e-4)), 0, 1), float(0)), 'vFoam');
  const vDepth = varying(h, 'vDepth'), vVel = varying(select(wet, here.yz.div(max(h, 0.01)), vec2(0)), 'vVel'), vGrad = varying(vec2(gx, gz), 'vGrad');
  // toward the patch's edge its surface becomes the open sea's (the same waves, the tide), so the two meet without a seam
  const edgeD = min(min(positionLocal.x.sub(W.x0), float(W.x1).sub(positionLocal.x)), min(positionLocal.z.sub(W.z0), float(W.z1).sub(positionLocal.z)));
  // (only where it is deep, as the simulation's own sea band: over a ledge at the edge the water stays the simulation's)
  // (and right at the edge, over a shallow ledge or not, exactly the open sea's: its height there is what the open sea beside it has)
  // (and round the pier's outer end, the open sea's too: see pierzone.js)
  const fade = max(float(1).sub(smoothstep(0.5, W.band - 0.5, edgeD)).mul(max(smoothstep(-0.4, -1.8, b0), smoothstep(1.6, 0.4, edgeD))), max(pierZoneNode(positionLocal.x, positionLocal.z), rockZoneNode(positionLocal.x, positionLocal.z)).mul(deepNode(b0))), openSea = texture(baked.displacement, positionLocal.xz.div(256), 0);
  const vFade = varying(fade, 'vFade');
  // (while a baked run of 3D water plays over rock, its box: the patch's own water over rock that stands near or above the sea
  // is left to it there. Washing over a stack the patch draws its sheet in 25 cm steps, as steep shards down the faces, and
  // it would cover the 3D water)
  const overRock = (xz, bed) => { const hb = U.hideBox; return xz.x.greaterThan(hb.x).and(xz.x.lessThan(hb.z)).and(xz.y.greaterThan(hb.y)).and(xz.y.lessThan(hb.w)).and(bed.greaterThan(U.tide.sub(0.4))); };
  // the wind's short waves, which the simulation's cells are too coarse for, ride on its long ones wherever it is deep enough
  const chop = () => texture(baked.normal, positionWorld.xz.div(256)).xyz.sub(vec3(0, 1, 0)).mul(smoothstep(0.05, 1.2, vDepth));
  const near = waterMaterial({ normalW: () => normalize(mix(vec3(vGrad.x.negate(), 1, vGrad.y.negate()).add(chop()), texture(baked.normal, positionWorld.xz.div(256)).xyz, vFade)), depth: () => vDepth, vel: () => vVel.mul(vFade.oneMinus()), U, baked, ocean, dir, nearShore: true, simFoam: () => vFoam, fade: () => vFade, crest: () => varying(openSea.y, 'vCrest'), discardWhere: () => { const c = overRock(positionWorld.xz, varying(b0, 'vBedH')); return hide ? c.or(hide(positionWorld)) : c; } });
  // (hide: where something else draws the water for now, such as a 3D liquid region round a piling)
  // (at the edge it is the open sea's surface point for point: moved sideways by its waves too, so the two shapes match)
  // (a mat of foam has body: the surface stands up where it lies, in lumps, a few centimetres to a hand's breadth)
  const foamHere = select(wet, clamp(here.w.div(max(h, 1e-4)), 0, 1), float(0)), lumps = mx_noise_float(vec3(positionLocal.x.mul(2.3), time.mul(0.35), positionLocal.z.mul(2.3))).mul(0.5).add(0.5);
  const foamLift = smoothstep(0.15, 0.7, foamHere).mul(lumps.mul(0.07).add(0.025)).mul(float(1).sub(fade));
  const pzW = pierZoneNode(positionLocal.x, positionLocal.z).mul(deepNode(b0)), rzW = rockZoneNode(positionLocal.x, positionLocal.z).mul(deepNode(b0)), zoneW = max(pzW, rzW), sideW = fade.mul(float(1).sub(zoneW));
  const openY = mix(mix(openSea.y, pierSea.tsl.height(positionLocal.xz, ocean.tsl.uniforms.time), pzW), rockSea.tsl.height(positionLocal.xz, ocean.tsl.uniforms.time), rzW);   // (round the pier's end: the open sea brought to its depth)
  near.positionNode = vec3(positionLocal.x.add(openSea.x.mul(sideW)), mix(yS, U.tide.add(openY), fade).add(foamLift), positionLocal.z.add(openSea.z.mul(sideW)));
  // the water's height as this patch draws it at a world point (xz: TSL vec2), for a 3D region drawn over it (its host: the
  // region shows only where its water stands clear of this, so the two must agree): the nearest cell's level, smoothed as
  // drawn, blended into the open sea's by the same weights; where no water is drawn (dry ground, a film too thin to see) well
  // under the tide and the ground, so a region's water there shows whole (water pouring down a rock face included: a host a
  // metre under the rock's top cut the sheet off where it ran lower than that)
  const hostAt = Fn(([xz]) => {
    const ii = int(floor(xz.x.sub(ox).div(dx))), kk = int(floor(xz.y.sub(oz).div(dx))), c = cellAt(ii, kk), hC = sim.watA.element(c).x, bC = sim.bed.element(c);
    let sE = float(0), sW = float(0);
    for (const [a, b, w] of [[0, 0, 4], [1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]) {
      const e = etaAt(cellAt(ii.add(a), kk.add(b))), on = select(e.greaterThan(-50), float(w), float(0));
      sE = sE.add(e.mul(on)); sW = sW.add(on);
    }
    const eD = min(min(xz.x.sub(W.x0), float(W.x1).sub(xz.x)), min(xz.y.sub(W.z0), float(W.z1).sub(xz.y)));
    const pz = pierZoneNode(xz.x, xz.y).mul(deepNode(bC)), rz = rockZoneNode(xz.x, xz.y).mul(deepNode(bC));
    const fd = max(float(1).sub(smoothstep(0.5, W.band - 0.5, eD)).mul(max(smoothstep(-0.4, -1.8, bC), smoothstep(1.6, 0.4, eD))), max(pz, rz));
    const oY = mix(mix(texture(baked.displacement, xz.div(256), 0).y, pierSea.tsl.height(xz, ocean.tsl.uniforms.time), pz), rockSea.tsl.height(xz, ocean.tsl.uniforms.time), rz);
    const own = select(hC.greaterThan(0.002), max(sE.div(max(sW, 1e-3)), bC.add(hC.mul(0.5))), bC.sub(0.12));
    return select(max(smoothstep(0.012, 0.06, hC), fd).greaterThan(0.5).and(overRock(xz, bC).not()), mix(own, U.tide.add(oY), fd), min(bC.sub(1), U.tide.sub(3)));
  });
  const nearMesh = new THREE.Mesh(geo, near); nearMesh.name = 'cove_water'; nearMesh.renderOrder = 5; nearMesh.frustumCulled = false;

  // ---- offshore: rings of water round the camera, fine near it and coarse far off, outside the cove's patch
  const rings = 150, seg = 256, FP = [], FI = [];
  for (let r = 0; r <= rings; r++) { const rad = r === 0 ? 0 : 0.6 * (Math.pow(1.047, r) - 1) * 4; for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; FP.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); } }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg; FI.push(a, b, a + seg, b, b + seg, a + seg); }   // wound to face up
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.Float32BufferAttribute(FP, 3)); fgeo.setIndex(FI);
  const camXZ = uniform(new THREE.Vector2());
  // the cove's patch belongs to the shallow water: no open sea drawn over it
  // (cut where the patch's own surface begins, in the points' places before the waves move them (as the patch's border is
  // placed), less 12 cm: the two are the same surface there, and an overlap shows nothing where a gap would show a line)
  const e = W.dx / 2 + 0.12, rest = varying(attribute('position', 'vec3').xz.add(camXZ), 'vRest'), inPatch = () => rest.x.greaterThan(W.x0 + e).and(rest.x.lessThan(W.x1 - e)).and(rest.y.greaterThan(W.z0 + e)).and(rest.y.lessThan(W.z1 - e));
  const wxz = positionLocal.xz.add(camXZ), d = texture(baked.displacement, wxz.div(256), 0);
  const far = waterMaterial({ normalW: () => texture(baked.normal, positionWorld.xz.div(256)).xyz.normalize(), depth: () => float(20), vel: () => vec2(0), U, baked, ocean, dir, nearShore: false, discardWhere: inPatch, crest: () => varying(d.y, 'vCrestFar') });
  far.positionNode = vec3(wxz.x.add(d.x), U.tide.add(d.y), wxz.y.add(d.z));
  const farMesh = new THREE.Mesh(fgeo, far); farMesh.name = 'open_sea'; farMesh.renderOrder = 4; farMesh.frustumCulled = false;

  // ---- the CPU's view of the water, for the floating things: the shallow water read back a few times a second inside the
  // patch, the tide plus the ocean outside it
  let snap = null, reading = false, frame = 0;
  const inside = (x, z) => x > W.x0 + 1 && x < W.x1 - 1 && z > W.z0 + 1 && z < W.z1 - 1;
  const cell = (x, z) => { const fx = (x - ox) / dx - 0.5, fz = (z - oz) / dx - 0.5; return [Math.max(0, Math.min(NX - 2, Math.floor(fx))), Math.max(0, Math.min(NZ - 2, Math.floor(fz))), fx, fz]; };
  const bil = (arr, x, z, f) => { const [i, k, fx, fz] = cell(x, z), tx = Math.min(1, Math.max(0, fx - i)), tz = Math.min(1, Math.max(0, fz - k)); const v = (c) => f(arr, c); return (v(k * NX + i) * (1 - tx) + v(k * NX + i + 1) * tx) * (1 - tz) + (v((k + 1) * NX + i) * (1 - tx) + v((k + 1) * NX + i + 1) * tx) * tz; };
  let t = 0;
  return {
    sim, ocean, baked, U, meshes: [farMesh, nearMesh], nearMesh, farMesh, windDir: dir, pierSea, rockSea, hostAt,
    // (a box [x0, z0, x1, z1] where 3D water stands in for the patch's over rock, or null)
    leaveRock(box) { if (box) U.hideBox.value.set(...box); else U.hideBox.value.set(1, 1, 0, 0); },
    get time() { return t; },
    // the water's level at a point (the tide, the waves, the run-up)
    levelAt(x, z) {
      // (round the pier's end the open sea's, as drawn there)
      const zw = Math.max(pierZone(x, z), rockZone(x, z));
      if (zw > 0 && snap && inside(x, z)) { const [i, k] = cell(x, z), b = bed[k * NX + i], d = Math.min(1, Math.max(0, (-0.3 - b) / 2.0)), w = zw * d * d * (3 - 2 * d); if (w > 0) { const cove = this.coveLevelAt(x, z); return cove + (U.tide.value + ocean.heightAt(x, z, t) - cove) * w; } }
      return this.coveLevelAt(x, z);
    },
    coveLevelAt(x, z) {
      if (snap && inside(x, z)) { const lv = bil(null, x, z, (_, c) => snap.h[c] > 0.002 ? bed[c] + snap.h[c] : NaN); if (Number.isFinite(lv)) return lv; return Math.max(bil(null, x, z, (_, c) => bed[c] + snap.h[c]), landHeightAt(x, z) - 0.5); }
      return U.tide.value + ocean.heightAt(x, z, t);
    },
    flowAt(x, y, z) {
      if (snap && inside(x, z)) { const [i, k] = cell(x, z), c = k * NX + i, hh = Math.max(snap.h[c], 0.02); return [snap.hu[c] / hh, 0, snap.hv[c] / hh]; }
      const v = ocean.velocityAt(x, y - U.tide.value, z, t); return v;
    },
    // the tide let down from high water to `to` over `seconds` of simulated time (the ledges drain, the pools keep theirs), then
    // a few seconds at that level; run before the first frame, reporting how far it has got
    async settle(to, seconds, onProgress) {
      const hi = plan.TIDE.range / 2, steps = Math.round(seconds * 60);
      for (let k = 0; k < steps; k++) {
        const f = Math.min(1, k / (steps * 0.7)), lv = hi + (to - hi) * f * f * (3 - 2 * f);
        U.tide.value = lv; sim.U.seaLevel.value = lv; sim.step(1 / 60, 5);
        if (k % 90 === 89) { snap = await sim.readback(); onProgress?.(k / steps); }
      }
      snap = await sim.readback(); t = sim.U.time.value;
    },
    attachUnder(under) { near.userData.under(under.fromBelow); far.userData.under(under.fromBelow); },
    setStorm(s) { U.storm.value = s; ocean.setWind(5 + s * 21); ocean.setSwell(0.2 + s * 1.45); pierSea.refresh(); rockSea.refresh(); pierCap(); },
    step(dt, tide, camera) {
      U.tide.value = tide; sim.U.seaLevel.value = tide; pierCap();
      sim.step(dt, 5);
      t = sim.U.time.value; ocean.tsl.uniforms.time.value = t; U.clock.value = t; baked.step(t);
      camXZ.value.set(Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
      if (++frame % 3 === 0 && !reading) { reading = true; sim.readback().then(s => { snap = s; reading = false; }); }
    },
  };
}

// the water's look: what is under it seen through it (refracted, absorbed with the thickness of water the light crosses:
// reds go first, so it greens and darkens), the light the water itself scatters back, foam; the reflections come from the
// material (sky, sun, and the screen-space reflections of the land and the dock)
function waterMaterial({ normalW, depth, vel, U, baked, ocean, nearShore, dir, simFoam = null, fade = null, crest = null, discardWhere = null }) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, transparent: true, depthWrite: true, side: THREE.FrontSide });
  const p = positionWorld, n0 = normalW(), dep = depth(), v = vel(), sp = length(v);
  // small waves the grids are too coarse for: the wind's ripples, stronger in a gale and in the rain
  // (crests run across the wind: the ripples' slopes lie mostly along it)
  const wd = vec2(dir[0], dir[1]), wp = vec2(-dir[1], dir[0]), along = dot(p.xz, wd), across = dot(p.xz, wp);
  const r1 = mx_noise_float(vec3(along.mul(2.6), time.mul(1.2), across.mul(0.9))), r2 = mx_noise_float(vec3(across.mul(1.1).add(7.0), time.mul(1.4), along.mul(2.2)));
  const rip = wd.mul(r1).add(wp.mul(r2.mul(0.45))).mul(mix(float(0.045), float(0.26), U.storm));
  const fine = vec2(mx_noise_float(vec3(p.x.mul(7.0), time.mul(2.6), p.z.mul(7.0))), mx_noise_float(vec3(p.z.mul(7.0), time.mul(2.9), p.x.mul(7.0)))).mul(mix(float(0.025), float(0.16), max(U.storm, U.rain)));
  // rain on the water: each drop a ring spreading from where it hit (two staggered layers of drop sites, each ringing on its
  // own clock), the rings' slopes tipping the surface
  const rings = (sc, sh) => {
    const q = p.xz.div(sc).add(sh), cell = q.floor(), h1 = hash(cell.x.mul(17.3).add(cell.y.mul(31.7))), h2 = hash(cell.x.mul(7.1).add(cell.y.mul(13.9)).add(5.0));
    const lc = q.sub(cell).sub(vec2(h1.mul(0.6).add(0.2), h2.mul(0.6).add(0.2))).mul(sc), d = length(lc), ph = fract(time.mul(1.7).add(h1.mul(7.0)));
    const rr = ph.mul(sc * 0.45), w = sin(d.sub(rr).mul(110.0)).mul(smoothstep(0.025, 0.0, abs(d.sub(rr)))).mul(float(1).sub(ph));
    return lc.div(max(d, 1e-3)).mul(w);
  };
  const drops = rings(0.32, 0.0).add(rings(0.27, 0.5)).mul(U.rain.mul(0.35));
  const nW = normalize(n0.add(vec3(rip.x.add(fine.x).add(drops.x), 0, rip.y.add(fine.y).add(drops.y))));
  // (and is lumpy and bubbled where it lies: its own fine bumps in the normal, the lumps catching the light)
  const foamN = nearShore ? smoothstep(0.1, 0.6, simFoam()) : float(0);
  const fb = vec3(mx_noise_float(vec3(p.x.mul(14.0), p.y.mul(14.0).add(time.mul(0.6)), p.z.mul(14.0))), 0, mx_noise_float(vec3(p.z.mul(14.0), p.y.mul(14.0).sub(time.mul(0.6)), p.x.mul(14.0)).add(3.0))).mul(0.55).add(vec3(mx_noise_float(vec3(p.x.mul(2.3), time.mul(0.35), p.z.mul(2.3)).add(7.0)), 0, mx_noise_float(vec3(p.z.mul(2.3), time.mul(0.35), p.x.mul(2.3)).add(11.0))).mul(0.4));
  const nWf = normalize(nW.add(fb.mul(foamN)));
  m.normalNode = transformNormalToView(nWf);
  // the thickness of water between the surface and what is behind it, along the view
  const sceneZ = perspectiveDepthToViewZ(viewportDepthTexture(screenUV).x, cameraNear, cameraFar), thick0 = clamp(positionView.z.sub(sceneZ), 0, 60);
  const thick = thick0;
  const offs = nW.xz.mul(0.035).mul(smoothstep(0.0, 1.5, thick));
  const behind = viewportSharedTexture(screenUV.add(offs)).rgb;
  const turbid = mix(float(1), float(2.2), U.storm), sigma = vec3(0.5, 0.17, 0.24).mul(turbid);   // cold coastal water: green (plankton), you see 3 to 6 m
  const T = exp(sigma.mul(thick).negate());
  const body = mix(vec3(0.012, 0.03, 0.03), vec3(0.03, 0.04, 0.04), U.storm);
  const through = behind.mul(T).add(body.mul(vec3(1).sub(T)));
  // foam. Out on open water: whitecaps where the wind's crests fold (more as it blows harder), and from a near gale on, foam
  // blown into long streaks along the wind. In the cove: the simulation's own foam (made where the water breaks and runs fast
  // and shallow, carried with the flow so it gathers in lines and fades), plus the whitecaps where it is deep; toward the
  // cove's edge, the open water's. A film of water a few millimetres thick on the rock makes none: it is just wet rock.
  const J = texture(baked.normal, p.xz.div(256)).w;
  const caps = smoothstep(0.62, 0.12, J).mul(U.storm.mul(0.9).add(0.12));
  // (streaks: thin and broken, here and there, wandering a little; drawn solid, not as lace)
  const wander = mx_noise_float(vec3(along.mul(0.01), 3.0, across.mul(0.02))).mul(6.0);
  const streaks = smoothstep(0.66, 0.8, mx_noise_float(vec3(along.mul(0.02), across.add(wander).mul(1.4), time.mul(0.02))).mul(0.5).add(0.5))
    .mul(smoothstep(0.5, 0.7, mx_noise_float(vec3(along.mul(0.25), across.mul(0.08), 7.0)).mul(0.5).add(0.5))).mul(smoothstep(0.6, 1.0, U.storm)).mul(0.32);   // (dashed: broken along their length)
  const openFoam = caps;
  let foamAmt = openFoam;
  if (nearShore) {
    const real = smoothstep(0.03, 0.12, dep);
    // (the face of a breaking bore is all white water)
    const face = smoothstep(0.45, 1.1, length(n0.xz)).mul(real).mul(smoothstep(2.5, 0.3, dep));
    foamAmt = mix(max(max(simFoam().mul(real), face), openFoam.mul(smoothstep(0.6, 2.5, dep))), openFoam, fade());
  }
  // its look: dense where fresh, breaking up into lace and lines as it thins: irregular holes (a fractal pattern drifting
  // slowly) with fine bubbles at their edges
  const lace = mx_fractal_noise_float(vec3(p.x.mul(1.3), p.y.mul(1.3).add(time.mul(0.15)), p.z.mul(1.3)), 4, 2.2, 0.55).mul(0.5).add(0.5);   // (in 3D: no streaks down a steep face)
  const bubbles = mx_worley_noise_float(vec3(p.x.mul(9.0), p.z.mul(9.0), p.y.mul(9.0).add(time.mul(0.5))));
  const blot = mx_noise_float(vec3(p.x.mul(0.9), time.mul(0.12), p.z.mul(0.9))).mul(0.5).add(0.5);
  const pattern = lace.mul(0.75).add(bubbles.mul(0.25));
  const cov = foamAmt.mul(0.92);
  const foam = max(smoothstep(float(1).sub(cov), float(1.18).sub(cov), pattern).mul(clamp(foamAmt.mul(2.0), 0, 1)).mul(blot.mul(0.35).add(0.65)), streaks.mul(bubbles.mul(0.5).add(0.5)).mul(nearShore ? fade().mul(0.7).add(0.3) : float(1)));
  m.roughnessNode = mix(float(0.035).add(U.storm.mul(0.05)), float(0.7), foam);
  // the sun through the crests: a wave's thin top, with the sun behind it, glows green (light scattered back out of the water)
  const V = normalize(cameraPosition.sub(p)), backlit = pow(max(dot(V.negate(), U.sunDir), 0), 3.0).mul(smoothstep(-0.05, 0.25, U.sunDir.y).oneMinus().mul(0.6).add(0.4));
  const height = crest ? smoothstep(0.0, mix(float(0.5), float(1.6), U.storm), crest()) : float(0);
  const sss = vec3(0.04, 0.24, 0.17).mul(U.sunCol).mul(backlit.mul(1.6).add(0.12)).mul(height).mul(float(1).sub(foam)).mul(smoothstep(1.2, 3.5, dep));   // (waves on deep water, not sheets on the ledges)
  // aerated water under breaking crests and fresh foam: milky white seen down through the surface
  const aerated = vec3(0.55, 0.62, 0.6).mul(U.sunCol.mul(0.25).add(0.35)).mul(smoothstep(0.2, 0.9, foamAmt)).mul(0.35).mul(float(1).sub(foam));
  m.emissiveNode = through.mul(float(1).sub(foam.mul(0.85))).add(sss).add(aerated);
  const col = vec3(0.85, 0.88, 0.9).mul(foam);
  m.colorNode = discardWhere ? Fn(() => { If(discardWhere(), () => { Discard(); }); return col; })() : col;
  // a film of a few centimetres left on the rock is not a body of water: it fades out (the rock shows wet), up to about 6 cm
  if (nearShore) m.opacityNode = smoothstep(0.012, 0.06, dep).max(fade());
  // seen from below (the camera under the water): Snell's window and the mirror round it, from the underwater module, given
  // later (attachUnder), on the faces turned away from the sky
  m.userData.under = fromBelow => {
    m.side = THREE.DoubleSide;
    const top = m.emissiveNode, topCol = col, topOp = m.opacityNode ?? float(1);
    m.emissiveNode = select(frontFacing, top, fromBelow(nW));
    m.colorNode = Fn(() => { if (discardWhere) If(discardWhere(), () => { Discard(); }); return select(frontFacing, topCol, vec3(0)); })();
    m.opacityNode = select(frontFacing, topOp, float(1));
    m.roughnessNode = select(frontFacing, m.roughnessNode, float(1));
    m.needsUpdate = true;
  };
  return m;
}
