// The woods and the boulders, as Daedala baked them: spruce and fir (bark-brown trunks, boughs nearly black-green), granite
// boulders with the shore's zones on them (wet and weedy where the tide reaches).
import * as THREE from 'three/webgpu';
import { attribute, positionWorld, normalWorld, texture, vec3, float, mix, smoothstep, mx_noise_float, abs } from 'three/tsl';
import { loadSet } from './textures.js';

const geometryOf = (pack, attrs = []) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pack.position, 3));
  for (const a of attrs) if (pack[a]) g.setAttribute(a, new THREE.BufferAttribute(pack[a], 1));
  g.setIndex(new THREE.BufferAttribute(pack.index, 1));
  if (pack.normal) g.setAttribute('normal', new THREE.BufferAttribute(pack.normal, 3)); else g.computeVertexNormals();
  return g;
};

export async function buildWoods(packs, onTex) {
  const [bark, granite] = await Promise.all(['bark', 'granite'].map(n => loadSet(n, onTex)));
  const tg = geometryOf(packs.trees, ['kind']);
  const tm = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
  const kind = attribute('kind', 'float'), p = positionWorld, n = mx_noise_float(p.mul(0.9)).mul(0.5).add(0.5);
  tm.colorNode = mix(texture(bark.color, p.xy.mul(0.8)).rgb.mul(0.35), mix(vec3(0.025, 0.045, 0.03), vec3(0.05, 0.07, 0.04), n), smoothstep(1.5, 1.6, kind));
  const trees = new THREE.Mesh(tg, tm); trees.castShadow = true; trees.receiveShadow = true; trees.name = 'trees';
  const bg = geometryOf(packs.boulders, ['seed']);
  const bm = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  const tri = s => texture(granite.color, abs(normalWorld.y).greaterThan(0.6).select(p.xz, p.xy).div(s)).rgb;
  bm.colorNode = mix(tri(2.4).mul(vec3(1.05, 0.96, 0.92)).mul(0.9), vec3(0.06, 0.06, 0.04), smoothstep(1.8, 0.5, p.y).mul(0.6));
  const boulders = new THREE.Mesh(bg, bm); boulders.castShadow = boulders.receiveShadow = true; boulders.name = 'boulders';
  return { meshes: [trees, boulders] };
}
