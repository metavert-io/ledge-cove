// Rockweed (bladderwrack and knotted wrack): fronds rooted on the ledges across the tide's middle, run live by Daedala's strand
// solver against the live shallow water: when the tide covers them their air bladders lift them and they stream and sway with
// the surge; when it leaves them they fall limp and lie in heaps on the rock, wet and glistening. Drawn as two crossed ribbons
// each, olive-brown darkening to the holdfast, golden at the tips.
import * as THREE from 'three/webgpu';
import { createStrands } from 'daedala/solvers/strands';
import { attribute, instanceIndex, int, float, vec2, vec3, select, normalize, cross, abs, mix, smoothstep, sin, hash, transformNormalToView, positionWorld, clamp, varying, cameraPosition, dot, max } from 'three/tsl';

export function createWeed(renderer, manifest, bedPack, sea, U, { count = 11000, nodes = 6 } = {}) {
  const [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, lo = -manifest.plan.TIDE.range / 2;
  // roots: rock between a metre under low water and a little over mid-tide, in clumps
  const roots = [], dirs = [], lengths = [];
  const noise = (x, z) => { const s = Math.sin(x * 0.71 + Math.sin(z * 0.53) * 2.1) * Math.cos(z * 0.67 - Math.sin(x * 0.41) * 1.7); return s * 0.5 + 0.5; };
  let tries = 0;
  while (roots.length / 3 < count && tries++ < count * 60) {
    const i = Math.floor(Math.random() * NX), k = Math.floor(Math.random() * NZ), c = k * NX + i, y = bedPack.height[c];
    if (bedPack.rock[c] < 0.6 || y < lo - 1.1 || y > 0.7) continue;
    const x = ox + (i + Math.random()) * dx, z = oz + (k + Math.random()) * dx;
    if (noise(x, z) < 0.38) continue;
    // (a holdfast puts up several fronds, so they lie in overlapping mats)
    for (let f = 0; f < 3; f++) { roots.push(x + (Math.random() - 0.5) * 0.06, y + 0.02, z + (Math.random() - 0.5) * 0.06); dirs.push((Math.random() - 0.5) * 0.8, 1, (Math.random() - 0.5) * 0.8); lengths.push(0.35 + Math.random() * 0.5); }
  }
  const S = roots.length / 3;
  // the water, from the live simulation: its level (or far under, where the cell is dry), its flow, the ground under it
  const cellOf = xz => clamp(int(xz.y.sub(oz).div(dx)), 0, NZ - 1).mul(NX).add(clamp(int(xz.x.sub(ox).div(dx)), 0, NX - 1));
  const sim = sea.sim;
  // (all smooth: the surface as bed + depth, which is just the bed where a cell is dry, interpolated between cells, as is the
  // ground; the flow faded out in films thinner than a few centimetres, where the simulation's velocities mean little)
  const bil = (xz, f) => { const qx = xz.x.sub(ox).div(dx).sub(0.5), qz = xz.y.sub(oz).div(dx).sub(0.5), fx = qx.floor(), fz = qz.floor(), tx = qx.sub(fx), tz = qz.sub(fz);
    const at = (a, b) => f(clamp(int(fz).add(b), 0, NZ - 1).mul(NX).add(clamp(int(fx).add(a), 0, NX - 1)));
    return mix(mix(at(0, 0), at(1, 0), tx), mix(at(0, 1), at(1, 1), tx), tz); };
  const strands = createStrands(renderer, { roots: Float32Array.from(roots), dirs: Float32Array.from(dirs), lengths: Float32Array.from(lengths), nodes, buoyancy: 1.15, drag: 3.2, airDrag: 1.0, stiffness: 0.12, friction: 0.45, radius: 0.012, wetBand: 0.06, surfaceDamping: 8,
    level: xz => bil(xz, c => sim.bed.element(c).add(sim.watA.element(c).x)),
    flow: p => { const w = sim.watA.element(cellOf(p.xz)), h = w.x.max(0.03); return vec3(w.y.div(h), 0, w.z.div(h)).mul(smoothstep(0.01, 0.05, w.x)).clamp(vec3(-2.5), vec3(2.5)); },
    ground: xz => bil(xz, c => sim.bed.element(c)) });
  // each frond a rounded strap, a smooth curve through its nodes (Catmull-Rom), its cross-section an ellipse flatter than it
  // is wide (so lying on the rock it lies on its flat side), swelling into air bladders, and branching: side fronds fork off
  // it in pairs (knotted wrack and bladderwrack are bushes, not stalks), riding its curve; a template placed on the GPU
  const RINGS = 10, SIDES = 4, BR = 4, BRINGS = 3, BSIDES = 3, P = [], ringA = [], angA = [], brA = [], bpA = [], idx = [];
  const strap = (rings, sides, br, ringOf) => {
    const b0 = P.length / 3;
    for (let r = 0; r < rings; r++) for (let q = 0; q < sides; q++) { P.push(0, 0, 0); ringA.push(ringOf(r)); angA.push(q / sides * Math.PI * 2); brA.push(br); bpA.push(r / (rings - 1)); }
    for (let r = 0; r + 1 < rings; r++) for (let q = 0; q < sides; q++) { const a = b0 + r * sides + q, c = b0 + r * sides + (q + 1) % sides; idx.push(a, a + sides, c, c, a + sides, c + sides); }
  };
  strap(RINGS, SIDES, 0, r => r);
  // the side fronds: at two places up it, a pair each, one to either side (their attach ring 3.5 and 6.5 of 9)
  for (let k = 0; k < BR; k++) strap(BRINGS, BSIDES, (k % 2 ? -1 : 1) * (1 + Math.floor(k / 2)), () => 3.5 + Math.floor(k / 2) * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('ring', new THREE.Float32BufferAttribute(ringA, 1)); geo.setAttribute('ang', new THREE.Float32BufferAttribute(angA, 1));
  geo.setAttribute('br', new THREE.Float32BufferAttribute(brA, 1)); geo.setAttribute('bp', new THREE.Float32BufferAttribute(bpA, 1)); geo.setIndex(idx);
  const pos = strands.buffers.pos, ring = attribute('ring', 'float'), ang = attribute('ang', 'float'), br = attribute('br', 'float'), bp = attribute('bp', 'float');
  const base = int(instanceIndex).mul(nodes), at = j => pos.element(base.add(j.clamp(0, nodes - 1))).xyz;
  const u = ring.div(RINGS - 1).mul(nodes - 1), kk = int(u.floor()).min(nodes - 2), tt = u.sub(float(kk));
  const P0 = at(kk.sub(1)), P1 = at(kk), P2 = at(kk.add(1)), P3 = at(kk.add(2));
  const t2 = tt.mul(tt), t3 = t2.mul(tt);
  const pc = P1.mul(2).add(P2.sub(P0).mul(tt)).add(P0.mul(2).sub(P1.mul(5)).add(P2.mul(4)).sub(P3).mul(t2)).add(P1.mul(3).sub(P0).sub(P2.mul(3)).add(P3).mul(t3)).mul(0.5);
  const dp = P2.sub(P0).add(P0.mul(2).sub(P1.mul(5)).add(P2.mul(4)).sub(P3).mul(tt.mul(2))).add(P1.mul(3).sub(P0).sub(P2.mul(3)).add(P3).mul(t2.mul(3))).mul(0.5);
  const t0 = normalize(dp.add(vec3(0, 1e-5, 0))), up = select(abs(t0.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0));
  const s10 = normalize(cross(t0, up)), s20 = normalize(cross(s10, t0));   // s1 across the frond (flat side), s2 its thickness
  const hs = hash(instanceIndex), isBranch = abs(br).greaterThan(0.5), side = select(br.greaterThan(0), float(1), float(-1));
  // a side frond leaves at 40 degrees, forward and out, a third to a half of the frond's length, curling a little
  const flen = pos.element(base).w.mul(nodes - 1), blen = flen.mul(hash(instanceIndex.add(abs(br).mul(7.0))).mul(0.15).add(0.3));
  const bdir = normalize(t0.mul(0.75).add(s10.mul(side.mul(0.62))).add(s20.mul(bp.mul(0.25))));
  const p = select(isBranch, pc.add(bdir.mul(blen.mul(bp))), pc);
  const t = select(isBranch, bdir, t0), s1 = select(isBranch, normalize(cross(bdir, s20)), s10), s2 = s20;
  const along = select(isBranch, float(0.5).add(bp.mul(0.5)), ring.div(RINGS - 1));
  // bladders: paired swellings along it, egg-shaped; the strap thins toward the tip
  const nb = hs.mul(2.0).add(3.0), b = along.mul(nb).add(hs.mul(0.7)).fract(), bladder = smoothstep(0.32, 0.0, abs(b.sub(0.5))).mul(smoothstep(0.08, 0.2, along));
  const wide = float(0.017).mul(float(1).sub(along.mul(0.4))).mul(bladder.mul(0.7).add(1)).mul(select(isBranch, float(0.75), float(1))), thick = float(0.006).add(bladder.mul(0.009));
  const cs = vec2(ang.cos(), ang.sin());
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  m.positionNode = p.add(s1.mul(cs.x.mul(wide))).add(s2.mul(cs.y.mul(thick)));
  m.normalNode = transformNormalToView(normalize(s1.mul(cs.x.div(wide)).add(s2.mul(cs.y.div(thick)))));
  // olive-gold, darker at the holdfast, the bladders lighter and yellower, the fruiting tips golden
  const tone = hash(instanceIndex.add(3)).mul(0.35).add(0.82);
  const wc = sim.watA.element(cellOf(p.xz)), under = varying(select(wc.x.greaterThan(0.004).and(p.y.lessThan(sim.bed.element(cellOf(p.xz)).add(wc.x))), float(1), float(0)), 'vUnder');
  const dryCol = mix(mix(vec3(0.045, 0.04, 0.015), vec3(0.09, 0.075, 0.025), smoothstep(0.0, 0.3, along)), vec3(0.15, 0.12, 0.04), bladder.mul(0.6).add(smoothstep(0.85, 1.0, along).mul(0.5)));
  const wetCol = mix(mix(vec3(0.07, 0.06, 0.02), vec3(0.17, 0.14, 0.04), smoothstep(0.0, 0.3, along)), vec3(0.3, 0.24, 0.07), bladder.mul(0.6).add(smoothstep(0.85, 1.0, along).mul(0.5)));
  m.colorNode = mix(dryCol, wetCol, under).mul(tone);
  // under the water the light comes through it: gold where the sun is behind a frond
  const sunDir = sea.U.sunDir, sunCol = sea.U.sunCol, V = normalize(cameraPosition.sub(positionWorld)), back = max(dot(V.negate(), sunDir), 0).pow(2.0);
  m.emissiveNode = vec3(0.35, 0.27, 0.06).mul(sunCol).mul(back.mul(0.5).add(0.06)).mul(under).mul(0.4);
  // glossy and slick out in the air (still wet from the tide), no gloss of its own under the water
  m.roughnessNode = mix(mix(float(0.22), float(0.34), bladder), float(0.6), under);
  m.envMapIntensity = 0.45;
  const mesh = new THREE.Mesh(geo, m); mesh.count = S; mesh.frustumCulled = false; mesh.name = 'rockweed'; mesh.castShadow = false;
  return { mesh, strands, count: S, step(dt) { strands.step(dt / 2); strands.step(dt / 2); } };
}
