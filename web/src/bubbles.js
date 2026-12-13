// Bubbles in the foam: where the shallow water's foam lies, bubbles rise into it, sit in clusters on the surface riding the
// flow, swell a little and pop; at a mat's thinning edge they fizz (many small, short-lived). Daedala's particles carry them
// (their "wind" is the water's velocity, so they drift and stretch with it); drawn on the water's surface wherever they are.
import * as THREE from 'three/webgpu';
import { createParticles } from 'daedala/solvers/particles';
import { float, int, vec2, vec3, clamp, max, mix, smoothstep, length, uv, hash, instanceIndex, pow, cameraPosition, uniform } from 'three/tsl';

export function createBubbles(renderer, manifest, sea, { count = 26000, tries = 5000 } = {}) {
  const [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, sim = sea.sim;
  const cellOf = p => clamp(int(p.z.sub(oz).div(dx)), 0, NZ - 1).mul(NX).add(clamp(int(p.x.sub(ox).div(dx)), 0, NX - 1));
  const water = p => { const w = sim.watA.element(cellOf(p)), h = max(w.x, 0.03); return vec3(w.y.div(h), 0, w.z.div(h)).clamp(vec3(-3), vec3(3)); };
  const P = createParticles(renderer, { count, gravity: 0, drag: 6, windNode: p => water(p) });
  const U = { on: uniform(1) };
  const emit = P.emitter((k, rand) => {
    const i = int(rand(2).mul(NX)), j = int(rand(3).mul(NZ)), c = j.mul(NX).add(i), w = sim.watA.element(c), h = w.x, f = clamp(w.w.div(max(h, 1e-4)), 0, 1);
    const x = float(i).add(rand(4)).mul(dx).add(ox), z = float(j).add(rand(5)).mul(dx).add(oz);
    // the edge of a mat fizzes (thin foam), its middle bubbles
    const chance = smoothstep(0.08, 0.5, f).mul(smoothstep(0.03, 0.12, h)).mul(U.on);
    return { chance, at: vec3(x, sim.bed.element(c).add(h), z), velocity: vec3(0) };
  }, { tries, life: [0.4, 1.8] });
  const pos = P.buffers.pos.toAttribute(), vel = P.buffers.vel.toAttribute(), age = clamp(pos.w.div(max(vel.w, 0.01)), 0, 1);
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  // on the surface where the bubble now is (it rides the waves), a touch above it
  const here = sim.watA.element(cellOf(pos.xyz)), surf = sim.bed.element(cellOf(pos.xyz)).add(here.x);
  m.positionNode = vec3(pos.x, surf.add(0.012), pos.z);
  const r = hash(instanceIndex.add(3)), size = mix(0.006, 0.03, pow(r, 2.2));
  // swells as it ages, then pops (gone in the last tenth)
  m.scaleNode = size.mul(age.mul(0.5).add(0.8)).mul(smoothstep(1.0, 0.9, age)).mul(smoothstep(0.03, 0.08, here.x));
  // a bubble: a bright rim and a highlight, clear in the middle
  const d = length(uv().sub(0.5)), rim = smoothstep(0.5, 0.4, d).mul(smoothstep(0.22, 0.4, d)), spec = smoothstep(0.12, 0.0, length(uv().sub(vec2(0.36, 0.64))));
  m.colorNode = vec3(0.92, 0.95, 0.96);
  m.opacityNode = rim.mul(0.8).add(spec).add(smoothstep(0.45, 0.0, d).mul(0.15)).mul(smoothstep(14.0, 5.0, length(pos.xyz.sub(cameraPosition))));
  const mesh = new THREE.Sprite(m); mesh.count = count; mesh.frustumCulled = false; mesh.name = 'bubbles'; mesh.renderOrder = 7;
  return { mesh, U, step(dt) { emit(); P.step(dt); } };
}
