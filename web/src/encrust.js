// What lives stuck to the rock between the tides, as shells you can see close up: acorn barnacles packed in clusters through
// the middle of the tides, blue mussels in beds low down and in the cracks, limpets, periwinkles and dog whelks scattered
// over the rock and in the pools. Thicker on the faces the waves hit, thinner in shelter, none above the splash zone.
// Placed on the surfaces as drawn: every triangle of the ground's mesh in the tides (its 25 cm grid, split as it is drawn) and
// of the scanned boulders and blocks, each given shells in proportion to its own area (so a wall carries as many as a ledge of
// the same size, and none are lost to the height map), sitting flush on the triangle, turned to its facing. Drawn only near
// the camera (the places in the tiles round it, fading out at the edge); further off the ground's own colours carry the pale
// barnacle band and the dark mussel band.
import * as THREE from 'three/webgpu';
import { int, float, vec3, uniform, hash, mix, max, smoothstep, normalize, cross, select, attribute, transformNormalToView, length, abs, mx_noise_float, positionWorld, fract, instancedBufferAttribute, instanceIndex } from 'three/tsl';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createEncrust(manifest, bedPack, sea, { rocks = null } = {}) {
  const [NX, NZ] = manifest.bed.dims, dx = manifest.bed.dx, [ox, , oz] = manifest.bed.origin, half = manifest.plan.TIDE.range / 2, W = manifest.plan.WATER;
  const lo = -half, hi = half, wd = sea.windDir, t0 = performance.now();
  const KINDS = [
    // barnacles: the middle of the tides and up into the splash on exposed faces; crowded where exposed
    { name: 'barnacles', geo: barnacleCluster(), spacing: 0.18, reach: 5, scale: 1.3,
      live: ({ y, exposure, rock }) => sm(lo + 0.3, lo + 0.9, y) * (1 - sm(hi - 0.2, hi + 0.5, y - exposure * 0.4)) * Math.min(1, exposure * 1.3) * sm(0.3, 0.7, rock),
      color: ({ L, h }) => mix(vec3(0.5, 0.48, 0.44), vec3(0.72, 0.7, 0.64), h).mul(smoothstep(0.0, 0.006, L.y).mul(0.35).add(0.65)),   // (grey-white, darker at the foot)
      rough: float(0.85) },
    // mussels: low in the tides, packed in beds, and in the cracks a little higher
    { name: 'mussels', geo: musselClump(), spacing: 0.22, reach: 6, scale: 1.4,
      live: ({ y, crevice, rock, exposure }) => Math.max(sm(lo - 0.6, lo - 0.1, y) * (1 - sm(lo + 0.5, lo + 0.9, y)), sm(0.25, 0.6, crevice) * (1 - sm(0.4, 0.9, y))) * sm(0.3, 0.7, rock) * (exposure * 0.4 + 0.6) * 0.9,
      color: ({ h }) => mix(vec3(0.03, 0.035, 0.05), vec3(0.08, 0.09, 0.12), h), rough: float(0.3), metal: 0.1 },
    // limpets: cones on the open rock through the middle of the tides
    { name: 'limpets', geo: limpet(), spacing: 0.55, reach: 6, scale: 1,
      live: ({ y, rock }) => sm(lo + 0.2, lo + 0.7, y) * (1 - sm(hi - 0.6, hi - 0.1, y)) * sm(0.4, 0.8, rock) * 0.35,
      color: ({ L, h }) => mix(vec3(0.42, 0.38, 0.32), vec3(0.62, 0.58, 0.5), smoothstep(0.4, 0.6, mx_noise_float(vec3(L.x.mul(400), L.z.mul(400), h.mul(9))).mul(0.5).add(0.5))), rough: float(0.75) },
    // periwinkles and dog whelks: snails over the rock and in the pools, low and middle
    { name: 'snails', geo: snail(), spacing: 0.45, reach: 6, scale: 1,
      live: ({ y, rock }) => sm(lo - 0.5, lo, y) * (1 - sm(hi - 0.8, hi - 0.3, y)) * sm(0.3, 0.7, rock) * 0.4,
      color: ({ L, h }) => select(h.greaterThan(0.75), mix(vec3(0.75, 0.72, 0.62), vec3(0.35, 0.28, 0.2), smoothstep(0.4, 0.6, fract(L.y.mul(260)))), mix(vec3(0.12, 0.1, 0.08), vec3(0.3, 0.25, 0.18), h)), rough: float(0.45) },
  ];
  const yMin = lo - 0.9, yMax = hi + 0.8;
  // ---- the places, per kind: x, y, z, size; the facing (nx, ny, nz) and a random number
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lists = KINDS.map(() => []);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
  const tri = (A, B, C, rock, crevice, out) => {
    e1.subVectors(B, A); e2.subVectors(C, A); nrm.crossVectors(e1, e2); const area = nrm.length() / 2; if (area < 1e-6) return;
    nrm.normalize(); if (out && nrm.dot(out) < 0) nrm.negate();
    const y = (A.y + B.y + C.y) / 3, hz = Math.hypot(nrm.x, nrm.z);
    // exposure: a face turned to the coming waves (and steep) takes them; a face turned away is sheltered
    const facing = hz > 1e-3 ? (-(nrm.x * wd[0] + nrm.z * wd[1]) / hz) * Math.min(1, hz * 2) : 0, exposure = sm(-0.4, 0.5, facing) * 0.75 + 0.25;
    KINDS.forEach((K, k) => {
      const w = K.live({ y, exposure, crevice, rock }); if (w <= 0.003) return;
      const expect = area / (K.spacing * K.spacing) * w; let n = Math.floor(expect); if (rnd() < expect - n) n++;
      for (let j = 0; j < n; j++) {
        let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        lists[k].push(A.x + e1.x * u + e2.x * v, A.y + e1.y * u + e2.y * v, A.z + e1.z * u + e2.z * v, K.scale * (0.75 + rnd() * 0.5), nrm.x, nrm.y, nrm.z, rnd());
      }
    });
  };
  // the ground in the tides: its triangles as drawn (two a cell, on the diagonal from (1, 0) to (0, 1)); up is up
  const H = bedPack.height, RK = bedPack.rock, CR = bedPack.crevice ?? new Float32Array(NX * NZ), UP = new THREE.Vector3(0, 1, 0);
  const vtx = (v, i, k) => v.set(ox + (i + 0.5) * dx, H[k * NX + i], oz + (k + 0.5) * dx);
  for (let k = 0; k + 1 < NZ; k++) for (let i = 0; i + 1 < NX; i++) {
    const q = k * NX + i, ys = [H[q], H[q + 1], H[q + NX], H[q + NX + 1]];
    if (Math.max(...ys) < yMin || Math.min(...ys) > yMax) continue;
    const rk = (RK[q] + RK[q + 1] + RK[q + NX] + RK[q + NX + 1]) / 4; if (rk < 0.3) continue;
    const cr = (CR[q] + CR[q + 1] + CR[q + NX] + CR[q + NX + 1]) / 4;
    tri(vtx(a, i, k), vtx(b, i, k + 1), vtx(c, i + 1, k), rk, cr, UP);
    tri(vtx(a, i + 1, k), vtx(b, i, k + 1), vtx(c, i + 1, k + 1), rk, cr, UP);
  }
  // the scanned boulders and blocks: their triangles where they stand in the tides, facing out (the model's own normals)
  let onRocks = 0;
  if (rocks) rocks.traverse(o => {
    if (!o.isInstancedMesh || /cobble|rock_0|stone_/.test(o.name)) return;
    const g = o.geometry, P = g.attributes.position, Nm = g.attributes.normal, I = g.index, m = new THREE.Matrix4(), nm = new THREE.Matrix3();
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), out = new THREE.Vector3(), t = new THREE.Vector3();
    const nT = I ? I.count / 3 : P.count / 3, before = lists[0].length;
    for (let j = 0; j < o.count; j++) {
      o.getMatrixAt(j, m); nm.getNormalMatrix(m);
      const bb = g.boundingBox.clone().applyMatrix4(m); if (bb.max.y < yMin || bb.min.y > yMax) continue;
      for (let f = 0; f < nT; f++) {
        const ia = I ? I.getX(f * 3) : f * 3, ib = I ? I.getX(f * 3 + 1) : f * 3 + 1, ic = I ? I.getX(f * 3 + 2) : f * 3 + 2;
        A.fromBufferAttribute(P, ia).applyMatrix4(m); B.fromBufferAttribute(P, ib).applyMatrix4(m); C.fromBufferAttribute(P, ic).applyMatrix4(m);
        if (Math.max(A.y, B.y, C.y) < yMin || Math.min(A.y, B.y, C.y) > yMax) continue;
        out.set(0, 0, 0); if (Nm) for (const v of [ia, ib, ic]) out.add(t.fromBufferAttribute(Nm, v).applyMatrix3(nm));
        tri(A, B, C, 1, 0, Nm ? out : null);
      }
    }
    onRocks += (lists[0].length - before) / 8;
  });
  // ---- tiles of 2 m, so the places round the camera are found quickly
  const T = 2, key = (x, z) => (Math.floor((x - W.x0) / T) + 1) + (Math.floor((z - W.z0) / T) + 1) * 1000;
  const sets = lists.map((L, k) => {
    const n = L.length / 8, order = Array.from({ length: n }, (_, j) => j), keys = new Int32Array(n);
    for (let j = 0; j < n; j++) keys[j] = key(L[j * 8], L[j * 8 + 2]);
    order.sort((p, q) => keys[p] - keys[q]);
    const data = new Float32Array(n * 8), tiles = new Map();
    order.forEach((j, r) => { data.set(L.slice(j * 8, j * 8 + 8), r * 8); const kk = keys[j], t = tiles.get(kk); if (t) t[1]++; else tiles.set(kk, [r, 1]); });
    return { data, tiles, n };
  });
  const cam = uniform(new THREE.Vector3());
  const group = new THREE.Group();
  const meshes = KINDS.map((K, k) => {
    const cap = Math.min(sets[k].n, Math.ceil(Math.PI * (K.reach + 2) ** 2 / (K.spacing * K.spacing) * 3));   // (walls carry more than their footprint)
    const posA = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * 4), 4), rotA = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * 4), 4);
    // (not dynamic: three's WebGPU renderer would send a dynamic buffer whole on every render call; needsUpdate sends it once
    // when the shells round the camera change)
    const iP = instancedBufferAttribute(posA, 'vec4'), iR = instancedBufferAttribute(rotA, 'vec4');
    const m = new THREE.MeshStandardNodeMaterial();
    // placed on its triangle (sunk 2 mm into it, so its foot is in the rock), turned to its facing, spun about it; it shrinks
    // away toward the edge of its reach
    const up = normalize(iR.xyz), h = iR.w, t0 = normalize(cross(up, select(abs(up.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0)))), b0 = cross(up, t0);
    const spin = h.mul(6.283), tx = t0.mul(spin.cos()).add(b0.mul(spin.sin())), tz = cross(tx, up);
    const L = attribute('position', 'vec3'), s = iP.w.mul(smoothstep(K.reach, K.reach * 0.75, length(iP.xyz.sub(cam))));
    m.positionNode = iP.xyz.sub(up.mul(0.002)).add(tx.mul(L.x.mul(s))).add(up.mul(L.y.mul(s))).add(tz.mul(L.z.mul(s)));
    const Nl = attribute('normal', 'vec3');
    m.normalNode = transformNormalToView(normalize(tx.mul(Nl.x).add(up.mul(Nl.y)).add(tz.mul(Nl.z))));
    m.colorNode = K.color({ L, h: fract(h.mul(7.31)), p: positionWorld });
    m.roughnessNode = K.rough; m.metalnessNode = float(K.metal ?? 0);
    const mesh = new THREE.Mesh(K.geo, m); mesh.count = 0; mesh.frustumCulled = false; mesh.name = K.name; mesh.castShadow = false; mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, posA, rotA, cap, K, set: sets[k] };
  });
  let lastKey = null;
  // the places in the tiles within reach of the camera, into each kind's instances (only when the camera moves to another tile)
  const gather = (x, z) => {
    for (const M of meshes) {
      const { set, K, posA, rotA, cap } = M, P = posA.array, R = rotA.array, r = Math.ceil(K.reach / T) + 1, cx = Math.floor((x - W.x0) / T) + 1, cz = Math.floor((z - W.z0) / T) + 1;
      let n = 0;
      for (let tz = cz - r; tz <= cz + r; tz++) for (let tx = cx - r; tx <= cx + r; tx++) {
        const t = set.tiles.get(tx + tz * 1000); if (!t) continue;
        const ddx = Math.max(0, Math.abs((tx - 1 + 0.5) * T + W.x0 - x) - T / 2), ddz = Math.max(0, Math.abs((tz - 1 + 0.5) * T + W.z0 - z) - T / 2); if (ddx * ddx + ddz * ddz > K.reach * K.reach) continue;
        for (let j = t[0]; j < t[0] + t[1] && n < cap; j++, n++) { const o = j * 8; P[n * 4] = set.data[o]; P[n * 4 + 1] = set.data[o + 1]; P[n * 4 + 2] = set.data[o + 2]; P[n * 4 + 3] = set.data[o + 3]; R[n * 4] = set.data[o + 4]; R[n * 4 + 1] = set.data[o + 5]; R[n * 4 + 2] = set.data[o + 6]; R[n * 4 + 3] = set.data[o + 7]; }
      }
      M.mesh.count = n; for (const a of [posA, rotA]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * 4); a.needsUpdate = true; }
    }
  };
  return {
    group, counts: Object.fromEntries(KINDS.map((K, k) => [K.name, sets[k].n])), onRocks, buildMs: Math.round(performance.now() - t0),
    step(camera) {
      cam.value.copy(camera.position);
      const k = `${Math.floor(camera.position.x / T)},${Math.floor(camera.position.z / T)}`;
      if (k !== lastKey) { lastKey = k; gather(camera.position.x, camera.position.z); }
    },
    drawn() { return Object.fromEntries(meshes.map(M => [M.K.name, M.mesh.count])); },
  };
}

// ---- shells, in metres, up along +y from the rock
function merge(parts) {
  const geos = parts.map(g => (g.index ? g.toNonIndexed() : g)); const n = geos.reduce((t, g) => t + g.attributes.position.count, 0);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { g.computeVertexNormals(); P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return out;
}
// acorn barnacles: a cluster of truncated cones with a dark hole in each top
function barnacleCluster() {
  const parts = [], r = (a, b) => a + Math.random() * (b - a);
  for (let k = 0; k < 9; k++) { const R = r(0.004, 0.009), H = R * r(0.8, 1.3), g = new THREE.CylinderGeometry(R * 0.45, R, H, 5, 1, true); g.translate(r(-0.04, 0.04), H / 2, r(-0.04, 0.04)); parts.push(g); }
  return merge(parts);
}
// a clump of blue mussels: long shells half on their sides, pointing every way
function musselClump() {
  const parts = [], r = (a, b) => a + Math.random() * (b - a);
  for (let k = 0; k < 6; k++) { const g = new THREE.SphereGeometry(0.012, 7, 5); g.scale(r(0.9, 1.2), 0.6, r(2.6, 3.4)); g.rotateZ(r(-0.6, 0.6)); g.rotateY(r(0, 6.28)); g.rotateX(r(-0.4, 0.4)); g.translate(r(-0.05, 0.05), 0.008, r(-0.05, 0.05)); parts.push(g); }
  return merge(parts);
}
function limpet() { const g = new THREE.ConeGeometry(0.014, 0.008, 9, 1, true); g.translate(0, 0.004, 0); return merge([g]); }
// a snail: a whorled shell (three spheres stepping up and in)
function snail() { return merge([0, 1, 2].map(k => { const g = new THREE.SphereGeometry(0.008 * (1 - k * 0.28), 7, 5); g.translate(k * 0.003, 0.006 + k * 0.004, 0); return g; })); }
