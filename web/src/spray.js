// Spray off the ledges: where the simulated sea runs into rock standing above it (Daedala's impact measure), white water is
// thrown up, harder the harder it hits and the higher the storm, and the wind carries it inland as it falls and thins into
// mist. Emitted on the GPU (Daedala's particle emitter) from the cells along the rock faces; drawn as soft sprites lit like the
// sky round them.
import * as THREE from 'three/webgpu';
import { createParticles } from 'daedala/solvers/particles';
import { pierZoneNode, deepNode } from './pierzone.js';
import { instancedArray, float, int, vec2, vec3, vec4, uniform, mix, smoothstep, clamp, uv, length, pow, max, mx_noise_float, mx_noise_vec3, hash, instanceIndex, cameraPosition, select, min, normalize, cross, dot, abs, positionLocal, Fn, If, step, floor } from 'three/tsl';

export function createSpray(renderer, manifest, bedPack, sea, { count = 56000, tries = 6000, pileTries = 5000 } = {}) {
  const [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, bed = bedPack.height;
  // the cells the sea can throw itself against: rock rising steeply within a cell or two, from below low water to a storm's reach
  const cand = [], tall = [];
  for (let k = 2; k < NZ - 2; k++) for (let i = 2; i < NX - 2; i++) {
    const c = k * NX + i, b = bed[c];
    if (b < -2.6 || b > 2.6 || bedPack.sea[c] > 0) continue;
    let rise = 0; for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) rise = Math.max(rise, bed[(k + d) * NX + i + a] - b);
    if (rise > 0.3) { cand.push(c); tall.push(Math.min(3, rise)); }
  }
  const cells = instancedArray(Int32Array.from(cand.length ? cand : [0]), 'int').toReadOnly(), nC = Math.max(1, cand.length);
  const walls = instancedArray(Float32Array.from(tall.length ? tall : [0]), 'float').toReadOnly();   // how tall the face is there
  const U = { strength: uniform(0), tint: uniform(new THREE.Color(0.8, 0.82, 0.85)), wind: uniform(new THREE.Vector3()), sunDir: sea.U.sunDir, sunCol: sea.U.sunCol };
  // (gusty and turbulent, each drop its own share of the wind, so blown spray spreads into mist instead of a line)
  // (the drops carry on through the wind on their own way, arcing up and falling back: the wind takes only part of their
  // motion; the fine mist, a fifth of them, goes with it. Drops end where they land, on the water or the rock)
  const mistOf = () => hash(float(instanceIndex).mul(0.37)).lessThan(0.2);
  const surfAt = p => { const c = clamp(int(p.z.sub(oz).div(dx)), 0, NZ - 1).mul(NX).add(clamp(int(p.x.sub(ox).div(dx)), 0, NX - 1)); return sea.sim.bed.element(c).add(sea.sim.watA.element(c).x); };
  const P = createParticles(renderer, { count, drag: 1.4, gravity: 9.81, groundNode: p => surfAt(p).sub(0.05),
    windNode: (p, t) => U.wind.mul(hash(instanceIndex.add(11)).mul(0.9).add(0.4)).add(mx_noise_vec3(p.mul(0.35).add(vec3(0, t.mul(0.7), 0))).sub(0.5).mul(length(U.wind).mul(0.9))).mul(select(mistOf(), float(1.1), float(0.4))) });
  const emit = P.emitter((k, rand) => {
    const pick = int(rand(2).mul(nC)).min(nC - 1), c = cells.element(pick), hit = sea.sim.impact(c), face = walls.element(pick);
    const x = float(c.mod(NX)).add(rand(3)).mul(dx).add(ox), z = float(c.div(NX)).add(rand(4)).mul(dx).add(oz);
    // water stopped by a face goes up it: the jet leaves at a few times the speed it hit with, most of it low, some high
    // (a taller face throws it higher: the water runs up it and leaves its top as a sheet)
    const s = hit.x, up = s.mul(3.0).add(1.0).add(face.mul(s).mul(0.9)).mul(mix(0.45, 1.8, pow(rand(5), 1.3))).mul(U.strength.mul(0.7).add(0.5));
    // (and never straight up: the sheet peels off the face back toward the sea and out to the sides, a fan; what clears the
    // top of a low face carries on over it)
    const d = vec2(hit.y, hit.z), perp = vec2(d.y.negate(), d.x);
    const horiz = d.negate().mul(up.mul(mix(0.2, 0.6, rand(6)))).add(perp.mul(up.mul(rand(7).sub(0.5).mul(1.1)))).add(d.mul(s.mul(0.3)));
    return { chance: smoothstep(0.6, 2.0, s).mul(U.strength), at: vec3(x, hit.w.add(0.05).add(rand(8).mul(min(face, 1.0)).mul(0.4)), z), velocity: vec3(horiz.x, up, horiz.y) };
  }, { tries, life: [0.8, 2.4] });
  // ---- off the pier's pilings and the float's guides: a wave running past a piling piles up on its face and is thrown up
  // it in a sheet, wrapped round the front of it, higher the faster the water and the higher the crest; the wind takes it.
  // The simulation's water runs through the pilings (they are thinner than its cells), so the hit is the water's velocity
  // into the piling's face where the try lands, and the crest's height over the tide
  const plan = manifest.plan, PR = plan.PIER, F = plan.FLOAT, piles = [];
  for (let z = PR.z0; z <= PR.z1 + 1e-6; z += PR.bent) for (const sx of [-1, 1]) piles.push(PR.x + sx * (PR.width / 2 + 0.12), z, 0.17);
  for (const [gx, gz] of F.guides) piles.push(gx, gz, 0.2);
  const nP = piles.length / 3, pileBuf = instancedArray(Float32Array.from(piles), 'float').toReadOnly();
  U.pileStrength = uniform(0); U.tide = uniform(0); U.dt = uniform(1 / 60); U.skip = uniform(new THREE.Vector3());   // (skip: a piling at x, y whose spray something else makes, while z is 1)
  // Each piling watches the water at its foot, the water drawn there (the cove's simulation: the open sea's model runs on
  // out past the patch and is not what is seen here): its level, how fast it is rising, its mean over the last several
  // seconds, and so how high the crest now passing stands over it. A burst is set off by a crest actually arriving there.
  const pst = instancedArray(nP, 'vec4');   // per piling: level, rise (m/s, smoothed), mean level, the open sea's share there
  const cellAtXZ = (x, z) => clamp(int(z.sub(oz).div(dx)), 0, NZ - 1).mul(NX).add(clamp(int(x.sub(ox).div(dx)), 0, NX - 1));
  const watch = Fn(() => {
    const j = int(instanceIndex);
    If(j.lessThan(nP), () => {
      const px = pileBuf.element(j.mul(3)), pz = pileBuf.element(j.mul(3).add(1)), S = pst.element(j);
      // (the level over the cells round the foot: the piling sits inside one)
      let e = float(0), sp = float(0);
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = cellAtXZ(px.add(a * dx), pz.add(b * dx)), w = sea.sim.watA.element(c);
        e = e.add(w.x.add(sea.sim.bed.element(c))); sp = sp.add(length(w.yz.div(max(w.x, 0.05))));
      }
      e = e.div(5); sp = sp.div(5);
      // (round the pier's end the water drawn is the open sea's: that is the level a crest is seen to arrive by there)
      const zw = pierZoneNode(px, pz).mul(deepNode(sea.sim.bed.element(cellAtXZ(px, pz))));
      e = mix(e, U.tide.add(sea.pierSea.tsl.height(vec2(px, pz), sea.ocean.tsl.uniforms.time)), zw);
      const fresh = S.z.lessThan(-50), prev = select(fresh, e, S.x), rise = e.sub(prev).div(max(U.dt, 1e-3));
      S.assign(vec4(e, mix(S.y, rise, clamp(U.dt.mul(12), 0, 1)), select(fresh, e, mix(S.z, e, clamp(U.dt.div(8), 0, 1))), zw));   // (w: how much of the open sea is drawn there)
    });
  });
  const watchPass = watch().compute(nP);
  { const init = new Float32Array(nP * 4); for (let i = 0; i < nP; i++) init[i * 4 + 2] = -99; pst.value.array.set(init); }
  // what a crest does when it reaches a piling: its water runs up the piling's face as a thin sheet and peels off it outward
  // and sideways, a fan open toward the coming water (not a column: up, out and round). How high: the crest's height over the
  // mean, made up for the chop and steepness the 25 cm simulation cannot hold (more the rougher the sea), and the water's
  // speed piling up against the face: knee to head height in a moderate sea, a few metres only for a gale's biggest. Each
  // burst its own size and direction (the crest's height there, a slow noise per piling); the rest wraps round its foot (below)
  const wd = vec2(sea.windDir[0], sea.windDir[1]);   // the way the waves travel
  U.chop = uniform(1);
  const emitPiles = P.emitter((k, rand) => {
    const j = int(rand(2).mul(nP)).min(nP - 1), px = pileBuf.element(j.mul(3)), pz = pileBuf.element(j.mul(3).add(1)), pr = pileBuf.element(j.mul(3).add(2)), S = pst.element(j);
    const c0 = cellAtXZ(px, pz), w0 = sea.sim.watA.element(c0), v0 = w0.yz.div(max(w0.x, 0.05)), sp0 = length(v0);
    // the face the water comes at: against the flow at the crest (the waves' way where it barely moves)
    const front = normalize(mix(wd, v0.div(max(sp0, 1e-3)), smoothstep(0.1, 0.4, sp0)).negate()), perp = vec2(front.y.negate(), front.x);
    const off = rand(3).sub(0.5).mul(2.6), n = normalize(front.mul(off.cos()).add(perp.mul(off.sin())));
    const x = px.add(n.x.mul(pr)), z = pz.add(n.y.mul(pr));
    const crest = max(S.x.sub(S.z), 0), rise = max(S.y, 0);
    const t0 = sea.sim.U.time, burst = mx_noise_float(vec3(px.mul(1.7), pz.mul(1.3), t0.mul(0.45))).mul(0.5).add(0.5).mul(1.1).add(0.35);
    const hit = smoothstep(0.03, 0.25, rise).mul(smoothstep(0.03, 0.18, crest)).mul(burst);
    const runup = clamp(crest.mul(mix(U.chop, float(0.9), S.w)).add(sp0.mul(sp0).div(9.81)).mul(burst), 0.2, 3.2);   // (where the open sea is drawn its crests are full size: no making up for chop)
    // (the sheet leaves the face up and out at 35 to 55 degrees, fanned to the sides; its drops at a spread of speeds)
    const vUp = runup.mul(2 * 9.81).sqrt().mul(1.25).mul(mix(0.5, 1.0, pow(rand(5), 0.6)));   // (x1.25: what the air's drag takes off the climb)
    const fanS = rand(6).sub(0.5).mul(2.0), outw = mix(0.7, 1.4, rand(8));
    const dirv = normalize(vec3(0, 1.0, 0).add(vec3(n.x, 0, n.y).mul(outw)).add(vec3(perp.x, 0, perp.y).mul(fanS)));
    const skipped = U.skip.z.greaterThan(0.5).and(length(vec2(px, pz).sub(U.skip.xy)).lessThan(0.1));
    // (where the open sea is drawn its crests come often and full: fewer bursts, each the crest's own)
    return { chance: select(skipped, float(0), hit.mul(U.pileStrength).mul(mix(float(1), float(0.3), S.w))), at: vec3(x, S.x.add(0.04).add(rand(7).mul(runup.mul(0.4))), z), velocity: dirv.mul(vUp).add(vec3(v0.x, 0, v0.y).mul(0.3)) };
  }, { tries: pileTries, life: [0.7, 2.2] });
  // the wrap: most of a crest's water goes round the piling, churning white at its foot; the foam it makes there is the
  // simulation's own, so the flow carries it off the lee side as a wake and it fades with the rest. A ring round the foot all
  // the time the water runs past (more the faster), a burst when a crest arrives, and a short start on the wake downstream.
  const RC = 10, SD = 2 * RC + 1;
  const foamPass = Fn(() => {
    const t = int(instanceIndex), j = t.div(SD * SD).min(nP - 1), q = t.mod(SD * SD), di = q.mod(SD).sub(RC), dk = q.div(SD).sub(RC);
    const px = pileBuf.element(j.mul(3)), pz = pileBuf.element(j.mul(3).add(1)), pr = pileBuf.element(j.mul(3).add(2)), S = pst.element(j);
    const i0 = clamp(int(px.sub(ox).div(dx)), 0, NX - 1), k0 = clamp(int(pz.sub(oz).div(dx)), 0, NZ - 1);
    const ci = clamp(i0.add(di), 0, NX - 1), ck = clamp(k0.add(dk), 0, NZ - 1), c = ck.mul(NX).add(ci);
    const d = vec2(float(ci).add(0.5).mul(dx).add(ox).sub(px), float(ck).add(0.5).mul(dx).add(oz).sub(pz)), r = length(d);
    const W0 = sea.sim.watA.element(k0.mul(NX).add(i0)), v0 = W0.yz.div(max(W0.x, 0.05)), sp = length(v0), vh = normalize(v0.add(wd.mul(0.35)));   // (downstream: the flow now, and the drift with the waves)
    const crestHit = smoothstep(0.03, 0.25, max(S.y, 0)).mul(smoothstep(0.03, 0.18, max(S.x.sub(S.z), 0)));
    const along = dot(d, vh), across = length(d.sub(vh.mul(along)));
    const ring = smoothstep(pr.add(0.8), pr.add(0.15), r), lee = smoothstep(0.1, 0.5, along).mul(smoothstep(2.6, 0.6, along)).mul(smoothstep(pr.add(0.3).add(along.mul(0.12)), pr.mul(0.5), across));
    const rate = max(ring, lee.mul(0.7)).mul(smoothstep(0.08, 0.7, sp).mul(2.0).add(crestHit.mul(4.0)).add(0.5)).mul(U.pileStrength);
    const W = sea.sim.watA.element(c), h = W.x;
    If(t.lessThan(nP * SD * SD).and(h.greaterThan(0.05)).and(rate.greaterThan(1e-3)), () => {
      const f = clamp(W.w.div(h), 0, 1);
      W.w.assign(clamp(f.add(clamp(rate.mul(U.dt), 0, 1).mul(float(1).sub(f))), 0, 1).mul(h));
    });
  })().compute(nP * SD * SD);
  // drawn as water: most of it droplets, each a streak along its flight (a 1/30 s exposure: longer the faster it goes), lit by
  // the sky and catching the sun, thrown up and falling back in an arc; a few, as they age, blown fine mist (only at the edges
  // and downwind, where the droplets have thinned and the wind has them)
  const pos = P.buffers.pos.toAttribute(), vel = P.buffers.vel.toAttribute(), age = clamp(pos.w.div(max(vel.w, 0.01)), 0, 1);
  const r = hash(float(instanceIndex).mul(0.37)), isMist = r.lessThan(0.2);
  const sp = length(vel.xyz), ax = vel.xyz.div(max(sp, 1e-3)), toCam = normalize(cameraPosition.sub(pos.xyz)), side = normalize(cross(ax, toCam).add(vec3(1e-4, 0, 0)));
  const L = positionLocal;   // a unit quad: x across, y along
  // (just thrown it is still a sheet: wide, faint, overlapping ribbons, translucent; it tears into drops as it climbs and falls)
  const sheet = smoothstep(0.35, 0.05, age), len = clamp(sp.mul(1 / 30), 0.05, 0.45).add(sheet.mul(0.12));
  const wid = mix(0.008, 0.024, pow(hash(float(instanceIndex).mul(1.37)), 1.5)).mul(sheet.mul(3.0).add(1)).mul(select(isMist, float(0), float(1)));
  const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  sm.positionNode = pos.xyz.add(ax.mul(L.y.mul(len))).add(side.mul(L.x.mul(wid)));
  // white water lit by the sky round it; with the sun behind it, it glows with the sun's colour (light scattered forward
  // through the drops); the odd drop glints
  const behind = pow(max(dot(toCam.negate(), U.sunDir), 0), 6.0), glint = step(0.985, hash(float(instanceIndex).mul(3.1).add(floor(pos.w.mul(20))))).mul(0.6);
  sm.colorNode = U.tint.mul(mix(1.15, 0.9, sheet)).add(U.sunCol.mul(behind.mul(1.5).add(glint)));
  // (a drop: dense down its middle, soft at its ends; the sheet thinner, so the light comes through)
  // (soft across, its head brightest and its tail thinning behind it)
  const across = pow(smoothstep(0.5, 0.0, abs(uv().x.sub(0.5))), 1.5), alongF = smoothstep(0.5, 0.3, abs(uv().y.sub(0.5))).mul(mix(0.3, 1.0, uv().y));
  sm.opacityNode = across.mul(alongF).mul(mix(0.7, 0.3, sheet)).mul(pow(float(1).sub(age), 0.9)).mul(smoothstep(0.8, 2.5, length(pos.xyz.sub(cameraPosition))));
  sm.fog = true;
  const streaks = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm); streaks.count = count; streaks.frustumCulled = false; streaks.name = 'spray'; streaks.renderOrder = 8;
  // the mist
  const mm = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  mm.positionNode = pos.xyz;
  mm.scaleNode = mix(0.25, 1.6, pow(age, 0.7)).mul(r.mul(2.0).add(0.6)).mul(select(isMist, float(1), float(0)));
  const d = length(uv().sub(0.5));
  mm.colorNode = U.tint.mul(1.05);
  mm.opacityNode = smoothstep(0.5, 0.1, d).mul(smoothstep(0.15, 0.45, age)).mul(pow(float(1).sub(age), 1.6)).mul(0.32).mul(smoothstep(1.5, 5.0, length(pos.xyz.sub(cameraPosition))));
  mm.fog = true;
  const mist = new THREE.Sprite(mm); mist.count = count; mist.frustumCulled = false; mist.name = 'spray_mist'; mist.renderOrder = 8;
  const mesh = new THREE.Group(); mesh.add(streaks, mist); mesh.name = 'spray';
  return {
    mesh, U, cells: cand.length,
    async alive() { const r = await P.readback(); let n = 0, top = -99; const where = {}; for (let i = 0; i < count; i++) if (r.vel[i * 4 + 3] > 0) { n++; top = Math.max(top, r.pos[i * 4 + 1]); const key = `${Math.round(r.pos[i * 4] / 10) * 10},${Math.round(r.pos[i * 4 + 2] / 10) * 10}`; where[key] = (where[key] ?? 0) + 1; } return { n, top, where }; },
    async sample(k = 2000) { const r = await P.readback(), out = []; for (let i = 0; i < count && out.length < k; i++) if (r.vel[i * 4 + 3] > 0) out.push([...r.pos.slice(i * 4, i * 4 + 4), ...r.vel.slice(i * 4, i * 4 + 4)].map(x => +x.toFixed(2))); return out; },   // (for probes)
    step(dt, storm, wind) {
      U.strength.value = smoothstep01((storm - 0.3) / 0.6);
      U.pileStrength.value = smoothstep01((storm - 0.15) / 0.5); U.tide.value = sea.U.tide.value;   // (off the pilings already in a moderate sea)
      U.wind.value.set(wind[0], 0, wind[1]);
      if (U.strength.value > 0.01) emit();
      U.dt.value = dt; U.chop.value = 4 + storm * 4; renderer.compute(watchPass);
      if (U.pileStrength.value > 0.01) { emitPiles(); renderer.compute(foamPass); }
      P.step(dt);
    },
  };
}
const smoothstep01 = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
