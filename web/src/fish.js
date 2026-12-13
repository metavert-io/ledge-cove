// Fish of a cold-water cove, on Daedala's boids: a school of juvenile pollock in the open water of the cove, cunner round the pier's
// pilings and round the stack, sculpin on the bottom, two striped bass cruising. The water's own motion (the shallow-water
// simulation's velocity, which carries the surge of every wave) moves them; each holds its station against it, so it faces
// into the current, is pushed back in a surge and swims back up; in a strong sea the cunner tuck in on the lee of the pilings
// and the rock and the school goes deeper; the camera scatters them.
// The bodies are drawn here (a lofted fish, its fins, countershading, scales and sheen, the body wave that drives it), from
// per-species shape numbers, so they can move to Daedala's creature op and swim deformer when it lands.
import * as THREE from 'three/webgpu';
import { createBoids } from 'daedala/solvers/boids';
import { attribute, vec2, vec3, float, int, uniform, sin, cos, mix, max, min, clamp, smoothstep, normalize, cross, length, instanceIndex, hash, select, transformNormalToView, mx_noise_float, abs, positionLocal, fract, sign, pow, dot, cameraPosition } from 'three/tsl';

// shape and colour per species: length (m), depth and width as shares of it, back, side and belly colours, bars, wave
const KINDS = [
  { name: 'pollock', len: 0.33, depth: 0.2, width: 0.12, back: [0.08, 0.11, 0.07], side: [0.46, 0.5, 0.45], belly: [0.86, 0.87, 0.85], bars: 0, sheen: 0.9, amp: 0.09, line: 1, backTo: -0.25 },
  { name: 'cunner', len: 0.25, depth: 0.3, width: 0.13, back: [0.2, 0.11, 0.06], side: [0.6, 0.36, 0.2], belly: [0.78, 0.62, 0.45], bars: 0.55, sheen: 0.3, amp: 0.07 },
  { name: 'sculpin', len: 0.24, depth: 0.2, width: 0.2, back: [0.18, 0.14, 0.09], side: [0.3, 0.24, 0.15], belly: [0.62, 0.58, 0.45], bars: 0.6, sheen: 0.05, amp: 0.05 },
  { name: 'striped bass', len: 0.8, depth: 0.24, width: 0.12, back: [0.18, 0.22, 0.24], side: [0.7, 0.72, 0.72], belly: [0.9, 0.9, 0.88], bars: 0, stripes: 1, sheen: 0.6, amp: 0.08 },
];

export function createFish(renderer, manifest, sea, sdf, bedPack, { level = 0 } = {}) {
  const plan = manifest.plan, F = plan.FLOAT, PR = plan.PIER;
  // the bottom's height under a point (to keep a goal in the water column)
  const [BX, BZ] = manifest.bed.dims, bdx = manifest.bed.dx, [box, , boz] = manifest.bed.origin;
  const bedAt = (x, z) => bedPack ? bedPack.height[Math.min(BZ - 1, Math.max(0, Math.floor((z - boz) / bdx))) * BX + Math.min(BX - 1, Math.max(0, Math.floor((x - box) / bdx)))] : -6;
  // the school's round: by the pier's end and round the float, where people stand and look down and where the camera goes
  // under; a waypoint every twelve seconds or so, never far from the last
  const ROUND = [[16.2, 19.5], [16.8, 25.5], [19.5, 32.5], [24.5, 29], [24.2, 21.5], [20, 18.2]];
  // who and where: species in order (cunner at the pier and at the stack are two species of the solver, same body)
  // (the cunner: round the outer pilings and under the float's edge by its guide piles, close in, near the surface)
  const groups = [
    { kind: 0, count: 56, at: [ROUND[0][0], -0.8, ROUND[0][1]], spread: 2.5 },
    { kind: 1, count: 10, at: [PR.x + 1.3, -0.9, 13], spread: 1.2 },
    { kind: 1, count: 8, at: [F.guides[0][0], -0.7, F.guides[0][1]], spread: 1.2 },
    { kind: 2, count: 3, at: [17.5, -2.4, 17], spread: 2 },
    { kind: 3, count: 2, at: [12, -2.6, 30], spread: 3 },
  ];
  const base = { maxForce: 3, speedRate: 1.2, fov: 300, wander: 0.15, avoid: 0.6, avoidWeight: 5, lookahead: 0.6, drift: 1, floor: -12 };
  const species = [
    // pollock: a school, tight, turning as one; cruising slowly round the cove's middle, holding against the current
    { ...base, count: 56, maxSpeed: 1.6, minSpeed: 0.15, cruise: 0.45, radius: 1.6, separation: 0.36, separate: 2, align: 1.4, cohere: 0.9, goal: groups[0].at, goalWeight: 1.4, goalRadius: 2.5, fleeRadius: 1.8, flee: 6, beat: 3, idleBeat: 1.6, ceiling: -0.4 },
    // cunner: loners and pairs hanging by the pilings
    { ...base, count: 10, maxSpeed: 0.9, minSpeed: 0, cruise: 0.12, radius: 0.8, separation: 0.3, align: 0.1, cohere: 0.1, goal: groups[1].at, goalWeight: 2, goalRadius: 1.2, fleeRadius: 0.8, flee: 5, beat: 3, idleBeat: 1.2, ceiling: -0.3, wander: 0.35 },
    { ...base, count: 8, maxSpeed: 0.9, minSpeed: 0, cruise: 0.12, radius: 0.8, separation: 0.3, align: 0.1, cohere: 0.1, goal: groups[2].at, goalWeight: 2, goalRadius: 1.2, fleeRadius: 0.8, flee: 5, beat: 3, idleBeat: 1.2, ceiling: -0.3, wander: 0.35 },
    // sculpin: on the bottom, still, darting a metre when disturbed
    { ...base, count: 3, maxSpeed: 1.2, minSpeed: 0, cruise: 0, speedRate: 3, radius: 0.5, separation: 0.4, align: 0, cohere: 0, goal: groups[3].at, goalWeight: 0.6, goalRadius: 2, fleeRadius: 1.2, flee: 8, beat: 3, idleBeat: 0.4, drift: 0.2, avoid: 0.12, wander: 0.05 },
    // striped bass: two, cruising the edge of the cove
    { ...base, count: 2, maxSpeed: 2.2, minSpeed: 0.5, cruise: 0.9, radius: 4, separation: 1.2, align: 0.5, cohere: 0.3, goal: groups[4].at, goalWeight: 0.8, goalRadius: 7, vortex: [14, -2.6, 27], vortexRadius: 7, vortexSpeed: 0.8, vortexHeight: 2, vortexWeight: 0.5, fleeRadius: 3, flee: 3, beat: 1.6, idleBeat: 0.8, ceiling: -0.6 },
  ];
  const N = groups.reduce((t, g) => t + g.count, 0), kindOf = new Float32Array(N), pos0 = new Float32Array(N * 3);
  let i = 0;
    // (they start at their stations for the tide the page opens at: the school and the cunner a metre or less under the surface)
  const startY = (g, x, z) => g.kind === 0 || g.kind === 1 ? Math.max(bedAt(x, z) + 0.4, level - 0.35 - (g.kind === 0 ? 0.9 : 0.6)) : g.at[1];
  for (const g of groups) for (let c = 0; c < g.count; c++, i++) {
    kindOf[i] = g.kind; const x = g.at[0] + (Math.random() - 0.5) * 2 * g.spread, z = g.at[2] + (Math.random() - 0.5) * 2 * g.spread;
    pos0.set([x, startY(g, x, z) + (Math.random() - 0.5) * 0.5, z], i * 3);
  }
  // the water's motion where each fish is: the shallow water's velocity in the cove, the open sea's outside it
  const W = plan.WATER, [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, sim = sea.sim;
  const surge = uniform(1);
  const flow = p => {
    const c = clamp(int(p.z.sub(oz).div(dx)), 0, NZ - 1).mul(NX).add(clamp(int(p.x.sub(ox).div(dx)), 0, NX - 1)), w = sim.watA.element(c), h = max(w.x, 0.05);
    return vec3(w.y.div(h), 0, w.z.div(h)).mul(smoothstep(0.1, 0.4, w.x)).clamp(vec3(-2.5), vec3(2.5)).mul(surge);
  };
  const boids = createBoids(renderer, { species, positions: pos0, sdf: sdf.tsl, flow: (p) => flow(p), seed: 23 });

  // ---- the body: a lofted spindle along +z (head forward), its fins (dorsal, anal, pectorals, a forked tail)
  const geo = fishGeometry();
  const P = boids.buffers.pos.element(instanceIndex), V = boids.buffers.vel.element(instanceIndex), A = boids.buffers.aux.element(instanceIndex);
  const kk = int(P.w);
  // (solver species -> body: 0 pollock, 1 and 2 cunner, 3 sculpin, 4 bass)
  const bodyOf = f => select(kk.equal(0), f(KINDS[0]), select(kk.lessThan(3), f(KINDS[1]), select(kk.equal(3), f(KINDS[2]), f(KINDS[3]))));
  const len = bodyOf(k => float(k.len)), dep = bodyOf(k => float(k.depth)), wid = bodyOf(k => float(k.width)), amp = bodyOf(k => float(k.amp));
  // heading: where it swims through the water (its velocity less the current's share carrying it): into the current when
  // holding station; turned on the spot when slow
  const vRel = V.xyz.sub(flow(P.xyz)), sp = length(vRel), h0 = hash(instanceIndex.add(5)).mul(6.283);
  // (a fish keeps nearly level: climbing or diving it pitches a little, never stands on its head or tail)
  const spH = length(vRel.xz), dirH = normalize(mix(vec3(sin(h0), 0, cos(h0)), vec3(vRel.x, 0, vRel.z).div(max(spH, 1e-3)), smoothstep(0.02, 0.15, spH)));
  const fwd = normalize(dirH.add(vec3(0, clamp(vRel.y.div(max(spH, 0.05)), -0.35, 0.35).mul(smoothstep(0.02, 0.15, sp)), 0)));
  const right = normalize(cross(vec3(0, 1, 0), fwd)), up = cross(fwd, right);
  const L = attribute('position', 'vec3'), along = attribute('along', 'float'), finA = attribute('fin', 'float');
  // the body wave: from a stiff head to a sweeping tail, travelling back along it at the beat's phase; a turn bends it
  const wave = sin(V.w.sub(along.mul(5.5))).mul(amp).mul(along.mul(along).mul(0.85).add(0.15)).add(A.x.mul(-0.05).mul(along));
  const lx = L.x.mul(wid).add(wave), ly = L.y.mul(dep), lz = L.z;
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  m.positionNode = P.xyz.add(right.mul(lx.mul(len))).add(up.mul(ly.mul(len))).add(fwd.mul(lz.mul(len)));
  const Nl = attribute('normal', 'vec3');
  m.normalNode = transformNormalToView(normalize(right.mul(Nl.x.div(max(wid, 0.05))).add(up.mul(Nl.y.div(max(dep, 0.05)))).add(fwd.mul(Nl.z))));
  // countershading: dark back, silver or pale belly; a species' bars or stripes; scales (a fine net) catching the light
  const back = bodyOf(k => vec3(...k.back)), side = bodyOf(k => vec3(...k.side)), belly = bodyOf(k => vec3(...k.belly)), bars = bodyOf(k => float(k.bars)), stripes = bodyOf(k => float(k.stripes ?? 0));
  const yN = L.y;   // -1 belly .. 1 back
  const backTo = bodyOf(k => float(k.backTo ?? 0.05));   // (how far down the flank the dark back reaches)
  let col = mix(mix(belly, side, smoothstep(-0.7, -0.1, yN)), back, smoothstep(backTo, backTo.add(0.55), yN));
  col = mix(col, col.mul(0.45), smoothstep(0.55, 0.75, mx_noise_float(vec3(along.mul(9.0), yN.mul(4.0), hash(instanceIndex).mul(20.0))).mul(0.5).add(0.5)).mul(bars));
  col = mix(col, col.mul(0.35), smoothstep(0.82, 0.92, abs(sin(yN.mul(9.5)))).mul(smoothstep(-0.4, 0.0, yN)).mul(stripes));
  col = mix(col, back.mul(0.8), finA.mul(0.6));
  const scales = smoothstep(0.35, 0.5, abs(fract(along.mul(42.0).add(yN.mul(6.0))).sub(0.5)).add(abs(fract(along.mul(42.0).sub(yN.mul(6.0))).sub(0.5))));
  const sheen = bodyOf(k => float(k.sheen)), line = bodyOf(k => float(k.line ?? 0));
  // a pale lateral line; and the flash of a silver flank turned to the light (how a school shows itself as it wheels): the
  // flank's facing (its sideways normal) against the half-way between the sun and the eye
  col = mix(col, side.mul(1.2), smoothstep(0.07, 0.0, abs(yN.sub(0.15))).mul(line).mul(float(1).sub(finA)));
  m.colorNode = col.mul(scales.mul(0.12).add(0.9)).mul(hash(instanceIndex.add(9)).mul(0.2).add(0.9));
  const flankN = normalize(right.mul(sign(L.x).add(1e-4))), toEye = normalize(cameraPosition.sub(P.xyz)), half = normalize(toEye.add(sea.U.sunDir));
  const flash = pow(max(dot(flankN, half), 0), 16.0).mul(sheen).mul(smoothstep(0.4, -0.5, yN)).mul(float(1).sub(finA));
  m.emissiveNode = sea.U.sunCol.mul(flash).mul(1.1).add(vec3(0.5, 0.55, 0.55).mul(flash).mul(0.25));
  m.metalnessNode = sheen.mul(smoothstep(0.5, -0.4, yN)).mul(float(1).sub(finA)).mul(0.8);
  m.roughnessNode = mix(float(0.32), float(0.7), finA).add(scales.mul(0.08));
  const mesh = new THREE.Mesh(geo, m); mesh.count = N; mesh.frustumCulled = false; mesh.name = 'fish';
  const camAt = new THREE.Vector3(), camPrev = new THREE.Vector3();
  let lastCeiling = 99, clock = 0, wp = 0, wpNext = 12;
  // a goal in the water column: so far under the surface (the clearer, brighter water), and clear of the bottom
  const inWater = (x, z, ceil, under, keep = 0.5) => { const b = bedAt(x, z); return Math.max(Math.min(ceil - under, ceil - 0.3), Math.min(b + keep, ceil - 0.3)); };
  return {
    mesh, boids,
    step(dt, camera, tide, storm) {
      clock += dt;
      // the surface's level limits them (they keep under it), and their stations follow the tide; a strong sea puts the
      // cunner in the lee and the school deeper
      const ceil = tide - 0.35;
      if (clock > wpNext) { wp = (wp + 1) % ROUND.length; wpNext = clock + 10 + Math.random() * 6; this._storm = -1; }
      if (Math.abs(ceil - lastCeiling) > 0.05 || storm !== this._storm) {
        lastCeiling = ceil; this._storm = storm;
        const lee = storm * 1.2, deep = storm * 1.5;
        const [sx, sz] = ROUND[wp];
        boids.setSpecies(0, { ceiling: ceil, goal: [sx, inWater(sx, sz, ceil, 0.7 + deep, 0.8), sz], cohere: 0.9 + storm });
        const c1 = [PR.x + 1.3 - lee * 0.3, 13 - lee], c2 = [F.guides[0][0] - 0.8 - lee * 0.3, F.guides[0][1] - lee];
        boids.setSpecies(1, { ceiling: ceil, goal: [c1[0], inWater(c1[0], c1[1], ceil, 0.45 + deep * 0.5, 0.35), c1[1]], goalRadius: 1.2 - storm * 0.7, goalWeight: 2 + storm * 3 });
        boids.setSpecies(2, { ceiling: ceil, goal: [c2[0], inWater(c2[0], c2[1], ceil, 0.45 + deep * 0.5, 0.35), c2[1]], goalRadius: 1.2 - storm * 0.7, goalWeight: 2 + storm * 3 });
        boids.setSpecies(3, { goal: [17.5, bedAt(17.5, 17) + 0.1, 17] });
        boids.setSpecies(4, { ceiling: ceil, goal: [12, inWater(12, 30, ceil, 1.6, 1.0), 30] });
      }
      // the camera scares them only close to (each species' own distance), and they slip aside from its path
      if (camera) {
        camera.getWorldPosition(camAt); const v = camAt.clone().sub(camPrev).divideScalar(Math.max(dt, 1e-3)); camPrev.copy(camAt);
        boids.setPredator(0, [camAt.x, camAt.y, camAt.z], 0, v.length() < 20 ? [v.x, v.y, v.z] : [0, 0, 0]);
      }
      boids.step(dt);
    },
  };
}

// a fish of unit length along +z (head at +0.5), unit depth and width scales applied later: x across (-1..1 times half
// width), y up (-1 belly .. 1 back); attribute along (0 head .. 1 tail), fin (1 on fins)
function fishGeometry() {
  const P = [], N = [], AL = [], FN = [], IDX = [];
  const RINGS = 18, SIDES = 12;
  // the profile: depth and width along the body (a spindle, fullest a third back, a narrow tail stalk)
  const prof = s => { const t = s; const h = Math.sin(Math.PI * Math.pow(Math.min(t / 0.82, 1), 0.75)) * (1 - 0.65 * Math.max(0, (t - 0.68) / 0.32)); return Math.max(h, 0.04); };
  for (let r = 0; r <= RINGS; r++) {
    const s = r / RINGS, z = 0.5 - s * 0.82, h = prof(s);
    for (let q = 0; q <= SIDES; q++) {
      const a = q / SIDES * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a);
      P.push(cx * 0.5 * h, cy * 0.5 * h, z); N.push(cx, cy, 0.15); AL.push(s); FN.push(0);
    }
  }
  for (let r = 0; r < RINGS; r++) for (let q = 0; q < SIDES; q++) { const a = r * (SIDES + 1) + q, b = a + SIDES + 1; IDX.push(a, b, a + 1, a + 1, b, b + 1); }
  const fin = (pts, al) => { const b = P.length / 3; for (const [x, y, z] of pts) { P.push(x, y, z); N.push(0, 0.2, 1); AL.push(al(z)); FN.push(1); } for (let k = 1; k + 1 < pts.length; k++) IDX.push(b, b + k, b + k + 1); };
  const al = z => Math.min(1, Math.max(0, (0.5 - z) / 0.82));
  fin([[0, 0.48, 0.12], [0, 0.72, -0.02], [0, 0.6, -0.16], [0, 0.4, -0.18]], al);   // dorsal
  fin([[0, 0.24, -0.2], [0, 0.42, -0.26], [0, 0.18, -0.3]], al);                   // second dorsal
  fin([[0, -0.38, -0.08], [0, -0.58, -0.2], [0, -0.28, -0.24]], al);                // anal
  fin([[0, 0.02, -0.3], [0, 0.42, -0.5], [0, 0.0, -0.4], [0, -0.42, -0.5]], al);  // the forked tail
  for (const s of [-1, 1]) fin([[s * 0.3, -0.1, 0.18], [s * 0.85, -0.3, 0.05], [s * 0.5, -0.2, 0.0]], al);   // pectorals
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(AL, 1)); g.setAttribute('fin', new THREE.Float32BufferAttribute(FN, 1)); g.setIndex(IDX);
  return g;
}
