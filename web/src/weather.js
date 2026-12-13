// The weather: rain round the camera (streaks lit by the scene, slanted by the wind), lightning in a gale, and the lighthouse on
// its headland across the bay, its beam turning through the fog (brighter the thicker the fog, as beams are).
import * as THREE from 'three/webgpu';
import { Fn, instancedArray, instanceIndex, uniform, vec3, vec4, hash, float, If, uv, smoothstep, abs, positionWorld, positionLocal, normalWorld, cameraPosition, normalize, dot, cross, max, pow, mix, length, exp } from 'three/tsl';

export function createRain(renderer, { count = 30000 } = {}) {
  const half = [14, 14, 14], pos = instancedArray(count, 'vec3');
  const U = { dt: uniform(1 / 60), wind: uniform(new THREE.Vector3()), rate: uniform(0), centre: uniform(new THREE.Vector3()), time: uniform(0) };
  const seed = (i, k) => hash(float(i).mul(7.13).add(k * 131.7));
  renderer.compute(Fn(() => { pos.element(instanceIndex).assign(vec3(seed(instanceIndex, 1).sub(0.5).mul(2 * half[0]), seed(instanceIndex, 2).mul(2 * half[1]), seed(instanceIndex, 3).sub(0.5).mul(2 * half[2]))); })().compute(count));
  const update = Fn(() => {
    const p = pos.element(instanceIndex);
    p.addAssign(vec3(U.wind.x, float(-9.0), U.wind.z).mul(U.dt));
    // the drops live in a box that follows the camera; a drop leaving it comes back in on the other side
    If(p.y.lessThan(0), () => { p.y.addAssign(2 * half[1]); });
    for (const [c, h] of [['x', half[0]], ['z', half[2]]]) { If(p[c].lessThan(-h), () => { p[c].addAssign(2 * h); }); If(p[c].greaterThan(h), () => { p[c].subAssign(2 * h); }); }
  })().compute(count);
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, roughness: 0.4, metalness: 0 });
  const local = pos.toAttribute();
  // each drop a streak along its fall (slanted by the wind), turned about that line to face the camera
  const centre = local.add(U.centre).sub(vec3(0, half[1] * 0.4, 0)), axis = normalize(vec3(U.wind.x, -9.0, U.wind.z));
  const side = normalize(cross(axis, normalize(cameraPosition.sub(centre))));
  m.positionNode = centre.add(axis.mul(positionLocal.y)).add(side.mul(positionLocal.x));
  m.normalNode = vec3(0, 0, 1);
  const on = smoothstep(U.rate.sub(0.02), U.rate, hash(float(instanceIndex).mul(3.3))).oneMinus(), streak = smoothstep(0.5, 0.0, abs(uv().y.sub(0.5))).mul(smoothstep(0.5, 0.2, abs(uv().x.sub(0.5))));
  m.colorNode = vec3(0.8, 0.85, 0.9); m.opacityNode = float(0.42).mul(streak).mul(on); m.emissiveNode = vec3(0.05, 0.055, 0.06).mul(streak).mul(on);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.5), m); mesh.count = count; mesh.frustumCulled = false; mesh.name = 'rain';
  return { mesh, U, step(dt, t, camera) { U.dt.value = dt; U.time.value = t; U.centre.value.set(camera.position.x, camera.position.y, camera.position.z); renderer.compute(update); } };
}

export function createLighthouse(plan) {
  const L = plan.LIGHTHOUSE, group = new THREE.Group();
  // the headland it stands on, the white tower, the lantern
  // (a low granite island: a lumpy dome falling to the water in ledges, dark spruce on its back away from the tower)
  const ig = new THREE.SphereGeometry(40, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2), ip = ig.attributes.position;
  for (let i = 0; i < ip.count; i++) {
    const x = ip.getX(i), y = ip.getY(i), z = ip.getZ(i), a = Math.atan2(z, x), lump = 1 + 0.22 * Math.sin(a * 3 + 1) + 0.12 * Math.sin(a * 7 + 2) + 0.06 * Math.sin(a * 13);
    const yy = y / 40, ledge = Math.floor(yy * 6) / 6 * 0.7 + yy * 0.3;
    ip.setXYZ(i, x * lump, ledge * 40 * (0.85 + 0.15 * Math.sin(a * 5)), z * lump);
  }
  ig.computeVertexNormals();
  const im = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  im.colorNode = mix(vec3(0.17, 0.16, 0.15), vec3(0.05, 0.08, 0.05), smoothstep(5.0, 8.0, positionWorld.y.add(2)));   // rock, then the woods on top
  const rock = new THREE.Mesh(ig, im);
  rock.scale.set(1.6, 0.3, 1); rock.position.set(L.x, -2, L.z);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.0, L.height, 16), new THREE.MeshStandardNodeMaterial({ color: 0xd8d6d0, roughness: 0.7 }));
  tower.position.set(L.x, 7 + L.height / 2, L.z);
  const lampMat = new THREE.MeshBasicNodeMaterial(); const U = { beam: uniform(1), fog: uniform(0.5), angle: uniform(0) };
  lampMat.colorNode = vec3(6.0, 5.2, 3.8).mul(U.beam);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.2, 12), lampMat); lamp.position.set(L.x, 7 + L.height + 1.1, L.z);
  // the beam: two long cones from the lantern, turning; brightest along its axis and close to the lamp, stronger in fog
  const beamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  // (seen from the side, a ray through the middle of the cone crosses more lit fog than one grazing its edge: brightness by
  // how square the view meets the surface, so the edges are soft; fading along the beam as the fog scatters it away)
  const V = normalize(cameraPosition.sub(positionWorld)), across = pow(abs(dot(V, normalWorld)), 1.6), fade = exp(positionLocal.x.negate().div(140));
  beamMat.colorNode = vec3(1.0, 0.9, 0.7).mul(across).mul(fade).mul(U.fog.mul(0.3).add(0.03)).mul(U.beam);
  const beams = new THREE.Group(); beams.position.copy(lamp.position);
  for (const s of [0, Math.PI]) { const g = new THREE.ConeGeometry(14, 420, 24, 1, true); g.translate(0, -210, 0); g.rotateZ(Math.PI / 2); const b = new THREE.Mesh(g, beamMat); b.rotation.y = s; beams.add(b); }
  group.add(rock, tower, lamp, beams);
  return { group, U, step(t) { beams.rotation.y = t * 0.6; } };
}
