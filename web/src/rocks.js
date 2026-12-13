// Rocks on the shore, photo-scanned (Poly Haven, CC0, simplified): granite boulders strewn along the tide line, blocks fallen
// at the feet of the ledges, cobbles and stones in the gully and the cracks and along the low beach. Placed by rules on the
// baked ground, sunk into it a quarter of their height, tipped to its slope; each drawn with its own scanned colour and
// normals, and the shore's marks over them by height: dark and wet below the high-water line, weed low, barnacles through the
// middle, the black lichen band above.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { texture, uv, vec3, float, mix, smoothstep, positionWorld, mx_noise_float, mx_worley_noise_float, normalMap, max } from 'three/tsl';

const BOULDERS = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'boulder_01'];
const BLOCKS = ['coast_rocks_05'], COBBLES = ['rock_07', 'rock_09', 'stone_01'];

export async function createRocks(manifest, bedPack, landHeightAt, U, onProgress) {
  const loader = new GLTFLoader(), half = manifest.plan.TIDE.range / 2, lo = -half, hi = half;
  const [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, bed = bedPack.height, rockL = bedPack.rock;
  let seed = 91; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ids = [...BOULDERS, ...BLOCKS, ...COBBLES];
  let done = 0;
  const models = Object.fromEntries(await Promise.all(ids.map(async id => {
    const g = await loader.loadAsync(`./models/${id}.glb`); onProgress?.(++done / ids.length);
    let mesh = null; g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
    const geo = mesh.geometry.clone(); mesh.updateWorldMatrix(true, false); geo.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox(); const bb = geo.boundingBox, c = new THREE.Vector3(); bb.getCenter(c); geo.translate(-c.x, -bb.min.y, -c.z); geo.computeBoundingBox();
    return [id, { geo, mat: mesh.material, size: bb.getSize(new THREE.Vector3()) }];
  })));
  const group = new THREE.Group();
  // the ground at a point, its slope, and whether it is rock
  const cell = (x, z) => { const i = Math.round((x - ox) / dx - 0.5), k = Math.round((z - oz) / dx - 0.5); return i < 1 || k < 1 || i >= NX - 1 || k >= NZ - 1 ? -1 : k * NX + i; };
  const slopeAt = (x, z) => { const e = 0.5; return [landHeightAt(x + e, z) - landHeightAt(x - e, z), landHeightAt(x, z + e) - landHeightAt(x, z - e)].map(v => v / (2 * e)); };
  const riseNear = (x, z, r) => { let m = -99; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) m = Math.max(m, landHeightAt(x + a, z + b)); return m - landHeightAt(x, z); };
  const places = { boulders: [], blocks: [], cobbles: [] };
  for (let t = 0; t < 60000 && (places.boulders.length < 46 || places.blocks.length < 12 || places.cobbles.length < 420); t++) {
    const x = ox + 1 + rnd() * (NX * dx - 2), z = oz + 1 + rnd() * (NZ * dx - 2), c = cell(x, z); if (c < 0) continue;
    const y = landHeightAt(x, z), rk = rockL[c], [sx, sz] = slopeAt(x, z), slope = Math.hypot(sx, sz);
    // boulders: on the rock round the tide line (where the sea leaves them), not on a cliff
    if (places.boulders.length < 46 && rk > 0.5 && y > hi - 1.2 && y < hi + 0.8 && slope < 0.7) places.boulders.push([x, y, z, sx, sz, 0.45 + rnd() * 0.8]);
    // blocks: fallen at the foot of a ledge (ground rising a metre and more close by), in the tides
    else if (places.blocks.length < 12 && rk > 0.5 && y > lo - 1.5 && y < hi - 0.3 && riseNear(x, z, 2.2) > 1.1 && slope < 0.9) places.blocks.push([x, y, z, sx, sz, 0.35 + rnd() * 0.3]);
    // cobbles: in hollows (the gully, cracks, the low beach), where the ground round them is higher
    else if (places.cobbles.length < 420 && y > lo - 1.2 && y < hi && riseNear(x, z, 0.8) > 0.15 && slope < 0.6) places.cobbles.push([x, y, z, sx, sz, 1.6 + rnd() * 2.2]);
  }
  // the shore's marks over the scanned rock, by height
  const mark = (base, p) => {
    const y = p.y, wet = smoothstep(hi + 0.4, hi - 0.1, y.sub(U.wetLine).add(hi)).max(U.rain);
    let col = base.mul(vec3(1.02, 0.98, 0.95));
    const black = smoothstep(hi - 0.2, hi + 0.1, y).mul(float(1).sub(smoothstep(hi + 0.7, hi + 1.0, y)));
    col = mix(col, vec3(0.03, 0.03, 0.028), black.mul(0.85));
    const barn = smoothstep(lo + 0.3, lo + 0.8, y).mul(float(1).sub(smoothstep(hi - 0.4, hi, y)));
    col = mix(col, mix(vec3(0.3, 0.29, 0.27), vec3(0.6, 0.58, 0.53), smoothstep(0.05, 0.02, mx_worley_noise_float(p.mul(30.0)))), barn.mul(0.55));
    const weed = smoothstep(lo - 1.0, lo - 0.2, y).mul(float(1).sub(smoothstep(lo + 0.6, lo + 1.2, y))).mul(smoothstep(0.4, 0.55, mx_noise_float(p.mul(1.4)).mul(0.5).add(0.5)));
    col = mix(col, vec3(0.08, 0.07, 0.025), weed.mul(0.85));
    col = mix(col, vec3(0.05, 0.07, 0.05), smoothstep(lo - 0.5, lo - 2.5, y).mul(0.75));
    return { col: col.mul(mix(float(1), float(0.6), wet)), wet };
  };
  const place = (ids, list, sink) => {
    ids.forEach((id, n) => {
      const mine = list.filter((_, k) => k % ids.length === n); if (!mine.length) return;
      const M = models[id], src = M.mat, m = new THREE.MeshStandardNodeMaterial();
      const base = src.map ? texture(src.map, uv()).rgb : vec3(0.4), mk = mark(base, positionWorld);
      m.colorNode = mk.col;
      if (src.normalMap) m.normalNode = normalMap(texture(src.normalMap, uv()));
      const arm = src.roughnessMap ? texture(src.roughnessMap, uv()) : null;
      m.roughnessNode = mix(arm ? arm.g : float(0.85), float(0.35), mk.wet);
      if (arm) m.aoNode = arm.r;
      const inst = new THREE.InstancedMesh(M.geo, m, mine.length); inst.castShadow = inst.receiveShadow = true; inst.name = 'rocks_' + id;
      const q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), at = new THREE.Vector3(), mat4 = new THREE.Matrix4();
      mine.forEach(([x, y, z, sx, sz, k], j) => {
        const scale = k * (0.85 + rnd() * 0.3);
        q.setFromEuler(e.set(Math.atan(sz) * 0.6 + (rnd() - 0.5) * 0.3, rnd() * 6.283, -Math.atan(sx) * 0.6 + (rnd() - 0.5) * 0.3, 'YXZ'));
        mat4.compose(at.set(x, y - M.size.y * scale * sink, z), q, s.set(scale, scale * (0.8 + rnd() * 0.4), scale));
        inst.setMatrixAt(j, mat4);
      });
      group.add(inst);
    });
  };
  place(BOULDERS, places.boulders, 0.25);
  place(BLOCKS, places.blocks, 0.3);
  place(COBBLES, places.cobbles, 0.35);
  return { group, counts: { boulders: places.boulders.length, blocks: places.blocks.length, cobbles: places.cobbles.length } };
}
