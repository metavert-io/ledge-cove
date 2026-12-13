// Life: what lives in the tide pools (anemones, sea stars, a green crab scuttling now and then) and the herring gulls
// wheeling over the cove (fewer in a gale, none in the worst of it). The pool creatures sit on the pools' floors, found from
// the baked bed's pool layer; the gulls are a Daedala boids flock (and a few perched birds the camera puts up).
import * as THREE from 'three/webgpu';
import { attribute, positionLocal, vec3, float, mix, sin, cos, time, smoothstep, abs, instanceIndex, hash, uniform, length, normalize, cross, max, clamp, transformNormalToView, mx_noise_float } from 'three/tsl';
import { createBoids } from 'daedala/solvers/boids';
import { createSdf } from 'daedala/solvers/sdf';

export function createLife(renderer, manifest, bedPack, sdfPack, U) {
  const [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, hi = manifest.plan.TIDE.range / 2;
  const group = new THREE.Group();
  // the pools' floors: cells with a pool hollow, under water at low tide but within reach of the light
  const floors = [];
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const c = k * NX + i; if (bedPack.pool[c] > 0.45 && bedPack.height[c] > -1.4 && bedPack.height[c] < hi) floors.push([ox + (i + 0.5) * dx, bedPack.height[c], oz + (k + 0.5) * dx, bedPack.pool[c]]); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = n => Array.from({ length: Math.min(n, floors.length) }, () => floors[Math.floor(rnd() * floors.length)]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const place = (mesh, spots, size, tilt = 0.2) => { spots.forEach(([x, y, z], k) => { const s = size * (0.7 + rnd() * 0.6); q.setFromEuler(e.set((rnd() - 0.5) * tilt, rnd() * 6.28, (rnd() - 0.5) * tilt)); m4.compose(at.set(x + (rnd() - 0.5) * 0.2, y + 0.01, z + (rnd() - 0.5) * 0.2), q, sc.set(s, s, s)); mesh.setMatrixAt(k, m4); }); mesh.count = spots.length; group.add(mesh); };

  // anemones: a short column and a crown of tentacles waving; pink-red, olive-green, cream
  const ag = new THREE.CylinderGeometry(0.035, 0.045, 0.05, 10, 1).translate(0, 0.025, 0);
  const tentacles = new THREE.ConeGeometry(0.006, 0.05, 4).translate(0, 0.025, 0);
  const crown = []; for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2, r = 0.022 + (k % 2) * 0.01, t = tentacles.clone(); t.rotateZ(0.5 + (k % 2) * 0.3); t.rotateY(-a); t.translate(Math.cos(a) * r, 0.05, Math.sin(a) * r); crown.push(t); }
  const anemoneGeo = mergeAll([ag, ...crown]);
  const am = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 });
  const hue = hash(instanceIndex.add(5));
  am.colorNode = mix(mix(vec3(0.55, 0.08, 0.1), vec3(0.25, 0.35, 0.12), smoothstep(0.45, 0.55, hue)), vec3(0.75, 0.62, 0.45), smoothstep(0.85, 0.9, hue));
  am.positionNode = positionLocal.add(vec3(sin(time.mul(1.3).add(hash(instanceIndex).mul(6.0))).mul(0.006), 0, 0).mul(smoothstep(0.04, 0.08, positionLocal.y)));
  place(new THREE.InstancedMesh(anemoneGeo, am, 120), pick(120), 1.2, 0.3);

  // sea stars: five arms, flat, orange and purple, stuck to the floor and walls
  const star = new THREE.Shape(); for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.025 : 0.08; star[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  const sm = new THREE.MeshStandardNodeMaterial({ roughness: 0.7 });
  sm.colorNode = mix(vec3(0.7, 0.25, 0.05), vec3(0.35, 0.08, 0.3), smoothstep(0.4, 0.6, hash(instanceIndex.add(9))));
  place(new THREE.InstancedMesh(starGeo, sm, 40), pick(40), 1.0, 0.4);

  // green crabs: a carapace and legs, side-stepping across a pool floor and stopping
  const crabGeo = mergeAll([new THREE.SphereGeometry(0.035, 10, 6).scale(1.3, 0.45, 1), ...[-1, 1].flatMap(s => [0, 1, 2, 3].map(l => new THREE.CylinderGeometry(0.004, 0.003, 0.06, 4).rotateZ(s * 1.1).translate(s * 0.05, -0.005, (l - 1.5) * 0.018))), ...[-1, 1].map(s => new THREE.SphereGeometry(0.014, 6, 4).scale(1.2, 0.6, 0.8).translate(s * 0.03, 0, 0.045))]);
  const cm = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, color: 0x3d4a1c });
  const crabs = new THREE.InstancedMesh(crabGeo, cm, 6), crabState = pick(6).map(([x, y, z]) => ({ x, y, z, x0: x, z0: z, a: rnd() * 6.28, t: rnd() * 5 }));
  crabs.count = crabState.length; group.add(crabs);

  // gulls: white body, grey back and wings with black tips, a yellow bill; wings beat from the shoulder
  const gullGeo = (() => {
    const body = new THREE.SphereGeometry(0.1, 10, 6).scale(0.75, 0.75, 2.4), head = new THREE.SphereGeometry(0.075, 8, 6).translate(0, 0.05, 0.3), bill = new THREE.ConeGeometry(0.018, 0.08, 5).rotateX(Math.PI / 2).translate(0, 0.04, 0.4);
    const tail = new THREE.ConeGeometry(0.06, 0.18, 4).rotateX(-Math.PI / 2).scale(1.5, 0.3, 1).translate(0, 0, -0.33);
    const wing = s => { const g = new THREE.BufferGeometry(), P = [0, 0, 0.08, s * 0.35, 0.0, 0.1, s * 0.72, -0.02, -0.02, s * 0.72, -0.02, -0.08, s * 0.35, 0, -0.1, 0, 0, -0.1]; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(s > 0 ? [0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4] : [0, 4, 1, 0, 5, 4, 1, 3, 2, 1, 4, 3]); g.computeVertexNormals(); const w = new Float32Array(6).fill(1); g.setAttribute('wing', new THREE.BufferAttribute(w, 1)); return g; };
    const parts = [body, head, bill, tail].map(g => { g = g.toNonIndexed(); g.setAttribute('wing', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; });
    return mergeAll([...parts, wing(1).toNonIndexed(), wing(-1).toNonIndexed()], ['wing']);
  })();
  // the gulls are Daedala's boids: a flock wheeling over the cove and the surf (apart, in line, together; a mill round a point
  // over the water; kept off the shore by its signed-distance volume; the wind carrying them a little), and a few perched on
  // pilings and the stack, each its own species held to its perch, that take off when the camera comes near (the camera is a
  // predator to them) and come back to it after
  // (perches: the tops of two pier pilings and a float guide, and three spots on the stack, standing on the rock there)
  const rockAt = (x, z) => { const i = Math.round((x - ox) / dx - 0.5), k = Math.round((z - oz) / dx - 0.5); let m = -99; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.max(m, bedPack.height[(k + b) * NX + i + a]); return m; };
  const PERCH = [[21.32, 5.4 + 0.06, 4.0], [18.68, 5.4 + 0.06, 13.0], [21.9, 4.7 + 0.06, 30.6], ...[[-13.4, 34.3], [-12.6, 33.6], [-10.7, 35.6]].map(([x, z]) => [x, rockAt(x, z), z])];
  const FLOCK = 30, NP = PERCH.length, N = NP + FLOCK;
  const sdfM = manifest.gullsdf, air = createSdf({ data: sdfPack.sdf, dims: sdfM.dims, origin: sdfM.origin, dx: sdfM.dx });
  const W = { wind: uniform(new THREE.Vector3()) };
  // (a perch on the rock stands where the coarse volume says it is clear of the rock, or the solver would keep pushing it out)
  for (const pc of PERCH) { let guard = 0; while (air.distanceAt(pc[0], pc[1] + 0.16, pc[2]) < 0.12 && guard++ < 40) pc[1] += 0.05; }
  const perchSpecies = PERCH.map(([x, y, z]) => ({ count: 1, cruise: 0, minSpeed: 0, maxSpeed: 12, maxForce: 9, speedRate: 2.5, radius: 1, separation: 0.4, align: 0, cohere: 0, wander: 0,
    goal: [x, y + 0.16, z], goalWeight: 8, goalRadius: 0, avoid: 0.08, avoidWeight: 1, lookahead: 0.3, fleeRadius: 9, flee: 9, beat: 0.4, idleBeat: 0, drift: 0 }));
  const flockSpecies = { count: FLOCK, cruise: 9, minSpeed: 6, maxSpeed: 14, maxForce: 6, speedRate: 0.6, radius: 10, separation: 2.5, separate: 1.5, cohere: 0.2, align: 0.6,
    goal: [6, 18, 26], goalWeight: 1, goalRadius: 35, vortex: [8, 16, 24], vortexRadius: 22, vortexSpeed: 7, vortexHeight: 12, vortexWeight: 0.6,
    floor: 7, ceiling: 40, avoid: 4, avoidWeight: 4, lookahead: 1.2, wander: 1, fleeRadius: 10, flee: 4, beat: 0.35, idleBeat: 2.5, drift: 0.3 };
  const start = new Float32Array(N * 3);
  PERCH.forEach(([x, y, z], k) => start.set([x, y + 0.16, z], k * 3));
  for (let k = NP; k < N; k++) start.set([-10 + rnd() * 36, 10 + rnd() * 16, 8 + rnd() * 34], k * 3);
  const boids = createBoids(renderer, { species: [...perchSpecies, flockSpecies], positions: start, sdf: air.tsl, flow: () => W.wind, seed: 11 });
  // a flushed bird flies: it circles over its perch with the flock's ways until the camera has been gone a while, then comes
  // back and lands (its species switched between the two, live)
  const aloft = PERCH.map(([x, y, z]) => ({ cruise: 8, minSpeed: 5, maxSpeed: 13, maxForce: 6, speedRate: 0.8, goal: [x, y + 10, z], goalWeight: 1, goalRadius: 14,
    vortex: [x, y + 9, z], vortexRadius: 11, vortexSpeed: 7, vortexHeight: 5, vortexWeight: 0.8, floor: y + 4, ceiling: 40, avoid: 3, avoidWeight: 4, lookahead: 1, wander: 0.8, idleBeat: 2.5 }));
  const perchState = PERCH.map(() => ({ up: false, quiet: 0 }));
  // drawn straight from the solver's buffers: headed along its velocity, banked by its turn rate, wings beating with its phase
  // (and now and then held out in a glide); perched (slow), wings folded and facing its own way
  const bp = boids.buffers.pos.element(instanceIndex), bv = boids.buffers.vel.element(instanceIndex), ba = boids.buffers.aux.element(instanceIndex);
  const speed = length(bv.xyz), flying = smoothstep(0.4, 1.5, speed), h0 = hash(instanceIndex.add(21)).mul(6.283);
  const still = vec3(sin(h0), 0, cos(h0)), fwd = normalize(mix(still, bv.xyz.div(max(speed, 1e-3)), flying).add(vec3(0, 1e-4, 0)));
  const right0 = normalize(cross(fwd, vec3(0, 1, 0))), up0 = cross(right0, fwd);
  const bank = clamp(ba.x.mul(-0.4), -0.8, 0.8).mul(flying), cb = cos(bank), sb = sin(bank);
  const right = right0.mul(cb).add(up0.mul(sb)), up = up0.mul(cb).sub(right0.mul(sb));
  const L = attribute('position', 'vec3'), wingA = attribute('wing', 'float'), span = abs(L.x);
  const glide = smoothstep(0.35, 0.6, mx_noise_float(vec3(time.mul(0.25), hash(instanceIndex).mul(40.0), 0)).mul(0.5).add(0.5));
  const flap = sin(bv.w).mul(mix(float(0.55), float(0.06), glide)).mul(flying);
  const lx = L.x.mul(mix(float(1), float(0.32), wingA.mul(float(1).sub(flying)))), ly = L.y.add(span.mul(flap).mul(wingA)).add(span.mul(0.12).mul(wingA).mul(glide).mul(flying));   // (a glide holds the wings in a shallow V)
  const gm = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, side: THREE.DoubleSide });
  gm.positionNode = bp.xyz.add(right.mul(lx)).add(up.mul(ly)).add(fwd.mul(L.z));
  const Ln = attribute('normal', 'vec3');
  gm.normalNode = transformNormalToView(normalize(right.mul(Ln.x).add(up.mul(Ln.y)).add(fwd.mul(Ln.z))));
  gm.colorNode = mix(mix(vec3(0.92, 0.92, 0.9), vec3(0.58, 0.6, 0.63), wingA.mul(smoothstep(0.02, 0.1, L.y.add(0.03)).max(wingA))), vec3(0.05), wingA.mul(smoothstep(0.55, 0.65, span)));
  const gulls = new THREE.Mesh(gullGeo, gm); gulls.count = N; gulls.frustumCulled = false; gulls.name = 'gulls'; group.add(gulls);
  const camAt = new THREE.Vector3();

  return {
    group, boids, PERCH, perchState, sdf: air,
    step(t, storm, dt = 1 / 60, camera = null, wind = [0, 0]) {
      // crabs: a dash sideways, a pause
      crabState.forEach((c, k) => { const cyc = (t + c.t) % 5, moving = cyc < 1.2; if (moving) { c.x += Math.cos(c.a) * 0.004; c.z += Math.sin(c.a) * 0.004; if (Math.hypot(c.x - c.x0, c.z - c.z0) > 0.35) c.a += Math.PI; } else if (cyc > 4.9) c.a += (rnd() - 0.5) * 1.5;
        q.setFromEuler(e.set(0, -c.a + Math.PI / 2, 0)); m4.compose(at.set(c.x, c.y + 0.02, c.z), q, sc.set(1, 1, 1)); crabs.setMatrixAt(k, m4); });
      crabs.instanceMatrix.needsUpdate = true;
      // gulls: fewer in the air as the wind rises, none in the worst of a gale; the perched ones sit it out; the camera, close,
      // puts them up
      gulls.count = NP + Math.round(FLOCK * Math.max(0, Math.min(1, (0.85 - storm) / 0.5)));
      // (the threat is put a few metres under the camera, so a flushed bird goes up and away, not down into the rock)
      if (camera) {
        camera.getWorldPosition(camAt); boids.setPredator(0, [camAt.x, camAt.y - 5, camAt.z], 10, [0, 0, 0]);
        PERCH.forEach(([x, y, z], k) => {
          const st = perchState[k]; st.d = Math.hypot(camAt.x - x, camAt.y - y, camAt.z - z); const near = st.d < 10;
          if (near && !st.up) { st.up = true; boids.setSpecies(k, aloft[k]); }
          st.quiet = near ? 0 : st.quiet + dt;
          if (st.up && st.quiet > 8) { st.up = false; boids.setSpecies(k, { ...perchSpecies[k], floor: -1e6, ceiling: 1e6, vortexWeight: 0 }); }
        });
      }
      W.wind.value.set(wind[0], 0, wind[1]);
      boids.step(dt);
    },
  };
}

// merge plain geometries (positions and normals, plus any named float attributes) into one
function mergeAll(geos, extra = []) {
  const parts = geos.map(g => g.index ? g.toNonIndexed() : g);
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0), P = new Float32Array(total * 3), Nn = new Float32Array(total * 3), X = extra.map(() => new Float32Array(total));
  let o = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3);
    extra.forEach((name, j) => { if (g.attributes[name]) X[j].set(g.attributes[name].array, o); });
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  extra.forEach((name, j) => out.setAttribute(name, new THREE.BufferAttribute(X[j], 1)));
  return out;
}
