// The spruce and fir round the cove, grown by Daedala's conifer op (a leader, whorls of limbs, flattened sprays; balsam fir
// and red spruce from its presets) and drawn here: bark on the trunk and the limbs, and the needles as sprays on cards with
// an alpha needle pattern (a midrib, needles slanting forward on both sides, the undersides paler as a fir's are), darker
// deep in the crown and low down (self-shadowing), casting and taking the sun's shadows, swaying with Daedala's layered tree
// wind (the tree leaning in the gusts, limbs bobbing, needles fluttering). Four grown trees, instanced over the near spots.
// Beyond NEAR, each is Daedala's octahedral impostor of its tree (baked at load from these same bark and needle materials,
// tall frames from 64 directions, lit by the scene through the baked normals), handed over pixel by pixel across BAND; only
// the trees in view (with a margin) are drawn.
import * as THREE from 'three/webgpu';
import { treeWind } from 'daedala/nodes/trees';
import { bakeImpostors, impostorNodes, handoff, ditherKeep } from 'daedala/nodes/impostor';
import { int, uniformArray, varying, cos, sin, vec4, transformNormalToView, attribute, uv, vec2, vec3, float, mix, smoothstep, abs, fract, max, length, hash, instanceIndex, texture, positionLocal, frontFacing, select, uniform, mx_noise_float } from 'three/tsl';
import { loadSet } from './textures.js';

const VARIANTS = [['fir_a', 14, 1], ['fir_b', 12, 1], ['spruce_a', 16, 0], ['spruce_b', 13, 0]];
const LOD = { near: 50, band: 6, cut: 0.5, par: 6 };
{ const qs = new URLSearchParams(location.search); if (qs.has('lodnear')) LOD.near = +qs.get('lodnear'); if (qs.has('lodband')) LOD.band = +qs.get('lodband'); if (qs.has('impcut')) LOD.cut = +qs.get('impcut'); if (qs.has('imppar')) LOD.par = +qs.get('imppar'); }

export async function createForest(packs, onTex, renderer) {
  const bark = await loadSet('bark', onTex);
  const spots = packs.tree_spots, n = spots.H.length, group = new THREE.Group();
  const U = { wind: uniform(new THREE.Vector3(4, 0, -2)), gust: uniform(0.4) };
  // which spot gets which tree: firs to the two firs, spruce to the two spruce, by turns
  const mine = VARIANTS.map(() => []);
  let fi = 0, si = 0;
  for (let i = 0; i < n; i++) { const fir = spots.fir[i] > 0.5, v = fir ? (fi++ % 2) : 2 + (si++ % 2); mine[v].push(i); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // the bark: the bark scan wrapped round the trunk (by angle and height), grey-brown, lichen-flecked low down
  const barkMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
  const lp = positionLocal, ang = lp.x.atan(lp.z).div(6.283).add(0.5);
  // (the scan's grain runs across it: turned so it runs up the trunk; greyed toward a spruce's scaly grey-brown)
  const bc = texture(bark.color, vec2(lp.y.div(1.4), ang.mul(2))).rgb, grey = bc.r.add(bc.g).add(bc.b).div(3);
  barkMat.colorNode = mix(vec3(grey), bc, 0.35).mul(vec3(0.42, 0.38, 0.35)).mul(mix(float(1.2), float(1), smoothstep(0.5, 2.5, lp.y)));
  const parts = VARIANTS.map(() => []), sizes = VARIANTS.map(() => ({ r: 0, top: 0 }));
  // (the bark keeps or drops each pixel by its tree's fade; see the needles for the same)
  barkMat.maskNode = ditherKeep(attribute('iFade', 'float'));
  VARIANTS.forEach(([name, H0, fir], v) => {
    const list = mine[v]; if (!list.length) return;
    // (the meshes are filled by update(): the near trees in view, each with its hand-over fade)
    const place = (mesh) => { mesh.geometry.setAttribute('iFade', new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1)); mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); parts[v].push(mesh); };
    // bark
    const wp = packs[name + '_wood'], wg = new THREE.BufferGeometry();
    for (let i = 0; i < wp.position.length; i += 3) { sizes[v].r = Math.max(sizes[v].r, Math.hypot(wp.position[i], wp.position[i + 2])); sizes[v].top = Math.max(sizes[v].top, wp.position[i + 1]); }
    wg.setAttribute('position', new THREE.BufferAttribute(wp.position, 3)); if (wp.normal) wg.setAttribute('normal', new THREE.BufferAttribute(wp.normal, 3)); wg.setIndex(new THREE.BufferAttribute(wp.index, 1)); if (!wp.normal) wg.computeVertexNormals();
    place(new THREE.InstancedMesh(wg, barkMat, list.length));
    // needles: each card a quad along its spray's axis, in its plane, plus a second at an angle across it (body to the spray)
    const c = packs[name + '_cards'], N = c.size.length, P = [], UV = [], H = [], R = [], B = [], idx = [];
    for (let k = 0; k < N; k++) {
      const p = [c.P[k * 3], c.P[k * 3 + 1], c.P[k * 3 + 2]], ax = [c.axis[k * 3], c.axis[k * 3 + 1], c.axis[k * 3 + 2]], nn = [c.N[k * 3], c.N[k * 3 + 1], c.N[k * 3 + 2]], L = c.size[k], Wd = L * 0.42;
      const side = [ax[1] * nn[2] - ax[2] * nn[1], ax[2] * nn[0] - ax[0] * nn[2], ax[0] * nn[1] - ax[1] * nn[0]];
      for (const tilt of [0, 0.6]) {
        const sd = side.map((v2, d) => v2 * Math.cos(tilt) + nn[d] * Math.sin(tilt)), b = P.length / 3;
        for (const [u, w] of [[0, -1], [1, -1], [1, 1], [0, 1]]) {
          for (let d = 0; d < 3; d++) P.push(p[d] + ax[d] * L * u + sd[d] * Wd * 0.5 * w);
          const pe = P.length - 3; sizes[v].r = Math.max(sizes[v].r, Math.hypot(P[pe], P[pe + 2])); sizes[v].top = Math.max(sizes[v].top, P[pe + 1]);
          UV.push(u, w); H.push(c.h[k]); R.push(Math.hypot(p[0], p[2])); B.push(k);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    cg.setAttribute('h', new THREE.Float32BufferAttribute(H, 1)); cg.setAttribute('reach', new THREE.Float32BufferAttribute(R, 1)); cg.setAttribute('branch', new THREE.Float32BufferAttribute(B, 1));
    cg.setIndex(idx); cg.computeVertexNormals();
    const nm = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
    const u0 = uv().x, w0 = uv().y, aw = abs(w0);
    // the spray: needles in two rows off a midrib, slanting forward, shorter toward the tip; a little ragged
    const outline = float(1).sub(smoothstep(0.75, 1.0, u0)).mul(smoothstep(0.0, 0.08, u0)), reachW = mix(float(0.95), float(0.45), u0.mul(u0));
    const lines = abs(fract(u0.mul(26.0).sub(aw.mul(1.6))).sub(0.5)), needle = smoothstep(0.22, 0.08, lines).mul(smoothstep(reachW, reachW.sub(0.08), aw));
    const midrib = smoothstep(0.07, 0.03, aw);
    const ragged = mx_noise_float(vec3(u0.mul(9.0), w0.mul(3.0), attribute('branch', 'float').mul(0.37))).mul(0.25);
    nm.opacityNode = max(needle, midrib).mul(outline).add(ragged.mul(needle));
    nm.maskNode = ditherKeep(attribute('iFade', 'float'));
    // colour: dark blue-green above, paler beneath (a fir's two white lines), new growth lighter at the tips; darker deep in
    // the crown and low down
    const hgt = attribute('h', 'float'), reach = attribute('reach', 'float'), crownR = mix(float(fir ? 2.0 : 2.6), float(0.3), hgt);
    const ao = mix(float(0.32), float(1), smoothstep(0.15, 0.95, reach.div(crownR))).mul(mix(float(0.65), float(1), hgt));
    const top = mix(vec3(0.03, 0.065, 0.04), vec3(0.06, 0.1, 0.05), hash(attribute('branch', 'float')));
    const under = vec3(0.09, 0.15, 0.13);
    nm.colorNode = mix(select(frontFacing, top, under), vec3(0.12, 0.18, 0.07), smoothstep(0.8, 1.0, u0).mul(0.6)).mul(ao);
    nm.roughnessNode = float(0.7);
    // wind: Daedala's layered tree wind (trunk lean in gusts, limbs bobbing, needles fluttering)
    const sway = treeWind({ position: positionLocal, height: positionLocal.y, H: float(H0), reach, seed: hash(instanceIndex.add(v * 1000)), branch: attribute('branch', 'float'), wind: U.wind, gust: U.gust, flutter: float(1) });
    nm.positionNode = positionLocal.add(sway);
    const needles = new THREE.InstancedMesh(cg, nm, list.length); needles.name = 'needles_' + name;
    place(needles); needles.castShadow = false;   // (the trunks and the far woods cast; a needle card's shadow costs a full pass of them)
  });
  // ---- the impostors: each variant baked from its own materials (one instance at the origin, at rest)
  const items = VARIANTS.map(([name, H0], v) => {
    const o = new THREE.Group();
    for (const m of parts[v]) { const one = new THREE.InstancedMesh(m.geometry.clone(), m.material, 1); one.geometry.setAttribute('iFade', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); one.setMatrixAt(0, new THREE.Matrix4()); o.add(one); }
    const { r, top } = sizes[v], R = Math.hypot(top / 2, r) * 1.02;
    return { object: o, center: [0, top / 2, 0], radius: R, extent: [Math.max(r * 1.02, R / 4), R], H0 };
  });
  const atlas = bakeImpostors(renderer, items, { frames: 8, size: 96, height: 288, columns: 4 });
  for (const it of items) it.object.traverse(m => { if (m.isMesh) m.geometry.dispose(); });
  const imp = impostorMesh(atlas, n);
  group.add(imp.mesh);
  // which variant stands at each spot
  const variantOf = new Int32Array(n); mine.forEach((list, v) => list.forEach(i => { variantOf[i] = v; }));
  const fr = new THREE.Frustum(), PV = new THREE.Matrix4(), sp = new THREE.Sphere(), last = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(0, 0, 0, 0);
  function update(camera, force = false) {
    if (!force && camera.position.distanceToSquared(last) < 0.25 && camera.quaternion.angleTo(lastQ) < 0.05) return;
    last.copy(camera.position); lastQ.copy(camera.quaternion);
    camera.updateMatrixWorld(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(PV);
    for (const ps of parts) for (const m of ps) m.count = 0;
    let ni = 0;
    for (let i = 0; i < n; i++) {
      const v = variantOf[i], k = spots.H[i] / VARIANTS[v][1], x = spots.P[i * 3], y = spots.P[i * 3 + 1], z = spots.P[i * 3 + 2];
      sp.center.set(x, y + sizes[v].top * k * 0.5, z); sp.radius = items[v].radius * k + 4;   // (a margin for shadows cast into view)
      if (!fr.intersectsSphere(sp)) continue;
      const fade = handoff(camera.position.distanceTo(sp.center), { at: LOD.near, band: LOD.band });
      if (fade < 1) {
        q.setFromAxisAngle(up, spots.yaw[i]); m4.compose(at.set(x, y, z), q, s.set(k, k, k));
        for (const m of parts[v]) { m.setMatrixAt(m.count, m4); m.geometry.getAttribute('iFade').array[m.count] = fade; m.count++; }
      }
      if (fade > 0) imp.set(ni++, x, y, z, k, spots.yaw[i], v, fade);
    }
    for (const ps of parts) for (const m of ps) for (const [a, w] of [[m.instanceMatrix, 16], [m.geometry.getAttribute('iFade'), 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, m.count) * w); a.needsUpdate = true; }
    imp.commit(ni);
  }
  return { group, U, count: n, update, atlas };
}

// the far trees: a quad each (Daedala's impostorNodes), one draw for all four variants
function impostorMesh(atlas, cap) {
  const quad = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.getAttribute('position')); geo.setAttribute('uv', quad.getAttribute('uv'));
  const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  geo.setAttribute('iA', A); geo.setAttribute('iB', B); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const S = uniformArray(atlas.slots.map(q => new THREE.Vector4(q.center[0], q.center[1], q.center[2], q.radius)), 'vec4'), X = uniformArray(atlas.slots.map(q => q.extent[0]), 'float');
  const ia = attribute('iA', 'vec4'), ib = attribute('iB', 'vec4'), sl = S.element(int(ib.y)), c = cos(ib.x), sn = sin(ib.x);
  const center = ia.xyz.add(vec3(sl.x.mul(c).add(sl.z.mul(sn)), sl.y, sl.z.mul(c).sub(sl.x.mul(sn))).mul(ia.w));
  const N = impostorNodes({ atlas, center, radius: sl.w.mul(ia.w), extent: vec2(X.element(int(ib.y)), sl.w).mul(ia.w), slot: ib.y, turn: ib.x, parallax: LOD.par });
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide });
  m.positionNode = N.position; m.colorNode = N.albedo; m.normalNode = transformNormalToView(N.normal);
  // (needle cards' normals scatter: kept rough so a far crown does not sparkle)
  m.roughnessNode = max(N.roughness, 0.9);
  m.maskNode = N.alpha.greaterThan(LOD.cut).and(ditherKeep(varying(ib.z, 'vTreeFade'), true));
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'tree_impostors';
  return {
    mesh,
    set(k, x, y, z, scale, yaw, slot, fade) { A.array.set([x, y, z, scale], k * 4); B.array.set([yaw, slot, fade, 0], k * 4); },
    commit(count) { geo.instanceCount = count; for (const a of [A, B]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, count) * 4); a.needsUpdate = true; } },
  };
}
