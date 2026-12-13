// The dock and the boats, live. The pier stands on its pilings. The float rides the water's level between its two guide
// pilings (a kinematic body: wherever the sea puts it), rolling and pitching a little with the waves under its corners; the
// gangway, hinged at the pier's end, rests on it and steepens as the tide falls. The dinghy floats for real in Daedala's
// rigid world: its hull filled with buoyant slabs (the same shape the scene built it from), pushed by the water's level and
// flow from the live simulation, tied bow and stern to the float's cleats by lines that only pull, knocking against the
// float. Further out the lobster boat swings on its mooring and the buoys bob and lean on the open sea.
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-simd-compat';
import { createRigidWorld } from 'daedala/solvers/rigid';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { attribute, positionWorld, positionLocal, normalWorld, texture, vec2, vec3, float, mix, abs, smoothstep, step, select, fract, mx_noise_float, mx_worley_noise_float, max, normalize, transformNormalToView } from 'three/tsl';
import { SKIFF, LOBSTER, hullPoint, sectionX, keel, sheer } from '../../scenes/hull.ts';
import { loadSet } from './textures.js';

const geometryOf = (pack, attrs = ['kind']) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pack.position, 3));
  for (const a of attrs) if (pack[a]) g.setAttribute(a, new THREE.BufferAttribute(pack[a], 1));
  g.setIndex(new THREE.BufferAttribute(pack.index, 1));
  if (pack.normal) g.setAttribute('normal', new THREE.BufferAttribute(pack.normal, 3)); else g.computeVertexNormals();
  return g;
};

export async function createDock(manifest, packs, sea, U, onTex) {
  const plan = manifest.plan, F = plan.FLOAT, PR = plan.PIER, D = plan.DINGHY, half = plan.TIDE.range / 2;
  const [paint, varnish, weathered, timber, creosote] = await Promise.all(['paint', 'varnish', 'weathered', 'timber', 'creosote'].map(n => loadSet(n, onTex)));
  const kind = attribute('kind', 'float'), seed = attribute('seed', 'float'), p = positionWorld, nW = normalWorld, is = k => step(k - 0.5, kind).mul(step(kind, k + 0.5));
  // the sea's bands are by height on the pier (the tide's range); on the float, which rides the water, by height over its own
  // waterline (always awash there: barnacles and weed along its underside edge, wet above it)
  const woodMat = floating => {
  const Y = floating ? positionLocal.y.add(F.freeboard) : p.y, lo = floating ? -0.4 : -half, hi = floating ? 0.35 : half;
  // wood laid along its length: the grain runs along whichever horizontal axis the part is long in (boards across the pier
  // run in x, stringers and rails in z; posts and pilings up)
  const ax = abs(nW), alongX = (s, sc) => texture(s.color, vec2(p.x.div(sc * 3), select(ax.y.greaterThan(0.5), p.z, p.y).div(sc))).rgb;
  const grain = (s, sc) => select(ax.x.greaterThan(0.5), texture(s.color, vec2(p.z.div(sc * 3), p.y.div(sc))).rgb, select(ax.y.greaterThan(0.5), texture(s.color, vec2(p.x.div(sc * 3), p.z.div(sc))).rgb, texture(s.color, vec2(p.x.div(sc * 3), p.y.div(sc))).rgb));
  const tone = seed.mul(0.35).add(0.82);   // (each board, post and timber its own weathering)
  // deck boards: silver-grey weathered wood, a worn darker path down the middle where boots go, nail heads over the stringers
  let board = alongX(weathered, 0.9).mul(vec3(0.9, 0.88, 0.84)).mul(tone);
  const worn = smoothstep(0.7, 0.15, abs(p.x.sub(PR.x))).mul(smoothstep(-0.2, 0.2, mx_noise_float(p.mul(vec3(0.6, 1, 0.15))))).mul(is(3));
  board = mix(board, board.mul(vec3(0.82, 0.78, 0.72)), worn.mul(0.6));
  const nailX = abs(fract(p.x.sub(PR.x).add(0.95).div(0.95).add(0.5)).sub(0.5)).mul(0.95), nailZ = abs(fract(p.z.div(0.152).add(0.24)).sub(0.5)).mul(0.152);
  const nails = smoothstep(0.012, 0.006, nailX.max(abs(nailZ.sub(0.035)))).mul(is(3)).mul(step(0.5, nW.y));
  board = mix(board, vec3(0.08, 0.06, 0.05), nails);
  // framing: darker, older timber; pilings: creosote black-brown, checked
  const frame = grain(timber, 1.1).mul(vec3(0.62, 0.58, 0.54)).mul(tone);
  const pile = texture(creosote.color, vec2(mx_noise_float(p.mul(0.01)).add(p.x.add(p.z).mul(1.6)), p.y.div(1.4))).rgb.mul(vec3(0.42, 0.36, 0.3));
  let wcol = mix(mix(frame, board, is(3)), pile, is(1));
  // the sea's marks on everything that stands in it, by height: a weedy mussel band at low water, barnacles above it up through
  // the middle of the tides, then wet dark wood up to the high-water line, dry above; gull droppings on the tops of the pilings
  const cellN = mx_worley_noise_float(p.mul(vec3(46, 40, 46))), cellM = mx_worley_noise_float(p.mul(vec3(9, 5, 9)).add(3.3));
  const tidal = smoothstep(hi + 0.15, hi - 0.1, Y).mul(is(1).add(is(2)).add(is(7)));
  const musselZ = smoothstep(lo + 0.7, lo + 0.2, Y).mul(tidal), barnZ = smoothstep(lo + 0.2, lo + 0.7, Y).mul(smoothstep(hi - 0.3, hi - 0.8, Y)).mul(tidal);
  const mussels = smoothstep(0.55, 0.25, cellM).mul(musselZ).mul(smoothstep(0.35, 0.55, mx_noise_float(p.mul(1.7)).mul(0.5).add(0.5)));
  // (a crust: packed grey-white cones, dark only in the cracks between them, thinning out toward the band's edges)
  const barnacles = smoothstep(0.62, 0.3, cellN).mul(barnZ).mul(smoothstep(0.2, 0.55, mx_noise_float(p.mul(2.3).add(1.7)).mul(0.5).add(0.5)).mul(0.5).add(0.5));
  const weedP = smoothstep(0.45, 0.62, mx_noise_float(p.mul(vec3(4, 1.2, 4))).mul(0.5).add(0.5)).mul(musselZ.max(smoothstep(lo + 1.2, lo + 0.4, Y).mul(tidal)));
  wcol = mix(wcol, wcol.mul(0.38), tidal);                                    // wet and dark below high water
  wcol = mix(wcol, mix(vec3(0.22, 0.21, 0.19), vec3(0.5, 0.48, 0.44), smoothstep(0.45, 0.1, cellN)), barnacles.mul(0.9));   // barnacles: grey-white cones
  wcol = mix(wcol, vec3(0.035, 0.04, 0.055), mussels.mul(0.95));             // mussels: blue-black clumps
  wcol = mix(wcol, vec3(0.12, 0.1, 0.03), weedP.mul(0.85));                   // rockweed hanging off them
  const tops = smoothstep(0.6, 0.9, nW.y).mul(is(1)).add(is(1).mul(smoothstep(PR.deck + 0.95, PR.deck + 1.1, p.y)).mul(smoothstep(0.62, 0.7, mx_noise_float(p.mul(vec3(9, 2.5, 9))).mul(0.5).add(0.5))));
  wcol = mix(wcol, vec3(0.86, 0.85, 0.8), tops.clamp(0, 1).mul(smoothstep(0.4, 0.6, mx_noise_float(p.mul(7.0)).mul(0.5).add(0.5))).mul(0.8));   // gull droppings
  // traps: green-coated wire (a grid), coiled line, galvanised metal, black floats and rubber, painted buoys, aluminium
  const grid = step(0.82, fract(p.x.mul(16))).max(step(0.82, fract(p.y.mul(16)))).max(step(0.82, fract(p.z.mul(16))));
  wcol = mix(wcol, mix(vec3(0.03, 0.03, 0.03), vec3(0.18, 0.32, 0.12), grid), is(4));
  wcol = mix(wcol, vec3(0.55, 0.45, 0.2), is(5));
  wcol = mix(wcol, vec3(0.2, 0.2, 0.21), is(6));
  wcol = mix(wcol, mix(vec3(0.02, 0.02, 0.022), vec3(0.08, 0.12, 0.03), smoothstep(-F.freeboard + 0.12, -F.freeboard - 0.05, positionLocal.y).mul(is(7))), is(7).add(is(8)));   // (algae at the drums' waterline)
  wcol = mix(wcol, select(fract(p.y.mul(6.0).add(seed.mul(3.0))).greaterThan(0.5), vec3(0.85, 0.55, 0.05), vec3(0.08, 0.25, 0.6)), is(9));   // a lobsterman's colours
  wcol = mix(wcol, vec3(0.62, 0.64, 0.66), is(10));
  const wood = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  wood.colorNode = wcol.mul(mix(float(1), float(0.62), U.rain.mul(float(1).sub(is(10)))));
  const wetWood = tidal.max(U.rain);
  wood.roughnessNode = mix(mix(mix(float(0.88), float(0.5), is(6)), float(0.32), is(10)), float(0.38), wetWood).sub(mussels.mul(0.25));
  wood.metalnessNode = is(6).mul(0.5).add(is(10).mul(0.85));
  // bumps: barnacles and mussels stand out of the wood
  const bump = barnacles.mul(0.9).add(mussels.mul(0.6));
  wood.normalNode = transformNormalToView(normalize(nW.add(vec3(mx_noise_float(p.mul(40.0)), 0, mx_noise_float(p.mul(40.0).add(5.0))).mul(bump))));
  return wood;
  };
  const wood = woodMat(false), floatWood = woodMat(true);
  const pier = new THREE.Mesh(geometryOf(packs.pier, ['kind', 'seed']), wood); pier.castShadow = pier.receiveShadow = true; pier.name = 'pier';
  const gangway = new THREE.Mesh(geometryOf(packs.gangway, ['kind', 'seed']), wood); gangway.castShadow = gangway.receiveShadow = true;
  const floatMesh = new THREE.Mesh(geometryOf(packs.float, ['kind', 'seed']), floatWood); floatMesh.castShadow = floatMesh.receiveShadow = true;
  // boats: white paint outside with a green bottom below the waterline, painted grey-green inside, varnished wood
  const boatMat = (waterline, bottom) => {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide });
    const lp = attribute('position', 'vec3'), paintCol = texture(paint.color, vec2(lp.z, lp.y).div(1.4)).rgb.mul(vec3(1.0, 0.99, 0.96));
    const below = smoothstep(waterline + 0.02, waterline - 0.02, lp.y);
    let c = mix(paintCol, vec3(...bottom), below.mul(is(1)));
    c = mix(c, vec3(0.42, 0.48, 0.44), is(2));
    c = mix(c, texture(varnish.color, vec2(lp.z, lp.x).div(1.2)).rgb.mul(0.8), is(3));
    c = mix(c, vec3(0.88, 0.88, 0.86), is(4));
    c = mix(c, vec3(0.02, 0.03, 0.035), is(5));
    c = mix(c, vec3(0.45, 0.45, 0.46), is(6));
    m.colorNode = c; m.roughnessNode = mix(mix(float(0.45), float(0.3), is(3)), float(0.05), is(5));
    return m;
  };
  const dinghy = new THREE.Mesh(geometryOf(packs.dinghy), boatMat(0.17, [0.12, 0.3, 0.2])); dinghy.castShadow = dinghy.receiveShadow = true; dinghy.name = 'dinghy';
  const boat = new THREE.Mesh(geometryOf(packs.boat), boatMat(0.75, [0.5, 0.08, 0.06])); boat.castShadow = true; boat.name = 'lobster_boat';
  // buoys: the template holds the pot buoy (at x 0) and the bell buoy (at x 10); split them
  const bp = packs.buoys, potIdx = [], bellIdx = [];
  for (let t = 0; t < bp.index.length; t += 3) (bp.position[bp.index[t] * 3] > 5 ? bellIdx : potIdx).push(bp.index[t], bp.index[t + 1], bp.index[t + 2]);
  const buoyGeo = ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(bp.position), 3)); g.setAttribute('normal', new THREE.BufferAttribute(bp.normal, 3)); g.setAttribute('kind', new THREE.BufferAttribute(bp.kind, 1)); g.setIndex(ix); return g; };
  const buoyMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 }), bl = attribute('position', 'vec3');
  const bands = select(fract(bl.y.mul(3.2).add(0.5)).lessThan(0.5), vec3(0.85, 0.75, 0.1), vec3(0.08, 0.2, 0.55));
  buoyMat.colorNode = mix(mix(mix(bands, vec3(0.6, 0.08, 0.05), is(2)), vec3(0.55, 0.42, 0.2), is(3)), vec3(0.35, 0.3, 0.25), is(6));
  buoyMat.metalnessNode = is(3).mul(0.8).add(is(2).mul(0.3));
  const pots = plan.POT_BUOYS.map(([x, z]) => { const m = new THREE.Mesh(buoyGeo(potIdx), buoyMat); m.position.set(x, 0, z); return { m, x, z, draft: 0.12, lean: Math.random() * 6.28 }; });
  const bell = new THREE.Mesh(buoyGeo(bellIdx), buoyMat); const bellB = { m: bell, x: plan.BELL.x, z: plan.BELL.z, draft: 0.6, off: -10, lean: 0 };
  bell.geometry.translate(-10, 0, 0);

  // ---- the rigid world: the float (kinematic), the guide pilings (fixed), the dinghy (floating, tied)
  await RAPIER.init();
  const world = createRigidWorld(RAPIER, { dt: 1 / 240, size: 0.5, friction: 0.5, restitution: 0.15, linearDamping: 0.02, angularDamping: 0.2 });
  const box = (hx, hy, hz) => Float32Array.from([-hx, -hy, -hz, hx, -hy, -hz, hx, hy, -hz, -hx, hy, -hz, -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz]);
  const floatDeck = t => t + F.freeboard;   // the float's deck stands its freeboard above the water
  const tide0 = sea.U.tide.value;
  // (its body reaches 0.5 m under the water, as its drums do, so a boat beside it cannot slip under its edge and be rolled)
  const FH = 0.46;
  const [floatK] = world.addKinematic([{ c: [F.x, floatDeck(tide0) - FH, F.z], local: box(F.w / 2, FH, F.l / 2), density: 500 }]);
  // and along its side where the dinghy lies, its fenders: a soft wall from under the water to well over the deck, riding with
  // it, so a sea that throws the dinghy against the float cannot lift it on board
  const wallOff = new THREE.Vector3(-F.w / 2 - 0.12, FH + 0.15, 0);
  const [wallK] = world.addKinematic([{ c: [F.x + wallOff.x, floatDeck(tide0) - FH + wallOff.y, F.z], local: box(0.1, 0.65, F.l / 2), density: 500 }]);
  for (const [gx, gz] of F.guides) world.addStatic(new Float32Array([gx - 0.2, -8, gz - 0.2, gx + 0.2, -8, gz - 0.2, gx + 0.2, 6, gz - 0.2, gx - 0.2, 6, gz - 0.2, gx - 0.2, -8, gz + 0.2, gx + 0.2, -8, gz + 0.2, gx + 0.2, 6, gz + 0.2, gx - 0.2, 6, gz + 0.2]), new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3]));
  // the dinghy: its hull's points for the collision shape; its centre where the mesh's points average
  const H = SKIFF, hullPts = [];
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) for (const sd of [-1, 1]) hullPts.push(...hullPoint(H, i / 12, j / 4, sd));
  const n = hullPts.length / 3, cen = [0, 1, 2].map(c => { let t = 0; for (let i = 0; i < n; i++) t += hullPts[i * 3 + c]; return t / n; });
  const local = Float32Array.from(hullPts, (v, i) => v - cen[i % 3]);
  // its buoyant slabs: eight stations along it, four layers up from the keel, three across each layer, each its share of the hull
  const fpts = [], fvol = [], fh = [];
  for (let i = 0; i < 8; i++) { const s = (i + 0.5) / 8, k = keel(H, s), top = sheer(H, s), dy = (top - k) / 4; for (let j = 0; j < 4; j++) { const y = k + dy * (j + 0.5), hw = sectionX(H, s, y); for (const a of [-0.66, 0, 0.66]) { fpts.push(a * hw - cen[0], y - cen[1], (s - 0.5) * H.length - cen[2]); fvol.push(H.length / 8 * dy * hw * 2 / 3); fh.push(dy); } } }
  const hullVol = fvol.reduce((a, b) => a + b, 0), restY = tide0 - 0.17 + cen[1];   // floats with its base line about 0.17 m under
  const [boatK] = world.addPieces([{ c: [D.x, restY, D.z], local, density: D.mass / (hullVol * 1.05) }]);
  // (in its berth behind the float the current is a fraction of the cove's, never more than half a metre a second)
  world.addFloater(boatK, { points: fpts, volumes: fvol, heights: fh, water: (x, z) => sea.levelAt(x, z), flow: (x, y, z) => sea.flowAt(x, y, z).map(v => Math.max(-0.5, Math.min(0.5, v * 0.5))), linearDrag: 1.2, quadraticDrag: 0.6 });
  // its weight is low: oars, a bailer, a stone for an anchor, water in the bilge; and it rolls slowly (water and the lines damp it)
  { const db = world.bodies().find(b => b.isDynamic()); if (db) { db.setAdditionalMassProperties(35, { x: 0, y: -0.18, z: 0 }, { x: 3, y: 3, z: 3 }, { x: 0, y: 0, z: 0, w: 1 }, true); db.setAngularDamping(1.2); } }
  // its lines: the painter from the bow's ring to the forward cleat, the stern line from the transom to the aft cleat
  const bowAt = hullPoint(H, 0.97, 1, 0).map((v, c) => v - cen[c]), sternAt = hullPoint(H, 0.02, 1, 0).map((v, c) => v - cen[c]);
  const cleat = ([cx, cz]) => [cx - F.x, 0.06 + FH, cz - F.z];
  const [cA, cB] = plan.CLEATS.map(cleat).sort((a, b) => b[2] - a[2]);
  const bowLen = 1.9, sternLen = 1.6;
  world.addRope(boatK, bowAt, { piece: floatK, at: cA }, bowLen);
  world.addRope(boatK, sternAt, { piece: floatK, at: cB }, sternLen);
  // the lines drawn as hanging curves: straight when taut, sagging by their slack
  const lineGeo = new LineSegmentsGeometry(); const SEG = 16; lineGeo.setPositions(new Float32Array(2 * SEG * 6));
  const lines = new LineSegments2(lineGeo, new THREE.Line2NodeMaterial({ color: 0xc9b98f, linewidth: 0.018, worldUnits: true })); lines.frustumCulled = false;
  const hang = (a, b, len, arr, off) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = d < len ? Math.sqrt(Math.max(0, len * len - d * d)) * 0.45 : 0;
    for (let k = 0; k < SEG; k++) for (const [j, t] of [[0, k / SEG], [3, (k + 1) / SEG]]) { const o = off + k * 6 + j; arr[o] = a[0] + (b[0] - a[0]) * t; arr[o + 1] = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t); arr[o + 2] = a[2] + (b[2] - a[2]) * t; }
  };

  // ---- each frame: the float to the water, the gangway to the float, the dinghy's physics, the boats on the sea
  const smoothY = { v: floatDeck(tide0) }, tilt = { p: 0, r: 0 };
  let knocks = 0, lastSpeed = 0, bellSwing = 0;
  const ride = (o, t, len = 1, beam = 0.5) => {   // a thing riding the sea: its level, and its pitch and roll from the slopes
    const y = sea.levelAt(o.x, o.z), ya = sea.levelAt(o.x, o.z + len), yb = sea.levelAt(o.x, o.z - len), yl = sea.levelAt(o.x - beam, o.z), yr = sea.levelAt(o.x + beam, o.z);
    return { y, pitch: Math.atan2(ya - yb, 2 * len), roll: Math.atan2(yr - yl, 2 * beam) };
  };
  const meshes = [pier, gangway, floatMesh, dinghy, boat, lines, bell, ...pots.map(b => b.m)];
  return {
    meshes, world,
    get knocks() { return knocks; }, get bellSwing() { return bellSwing; },
    step(dt, t) {
      // the float: the mean level under its corners, smoothed (it is heavy), its tilt from the corners' difference
      const c = [[-F.w / 2, -F.l / 2], [F.w / 2, -F.l / 2], [-F.w / 2, F.l / 2], [F.w / 2, F.l / 2]].map(([x, z]) => sea.levelAt(F.x + x, F.z + z));
      const target = floatDeck((c[0] + c[1] + c[2] + c[3]) / 4);
      smoothY.v += (target - smoothY.v) * Math.min(1, dt * 3);
      tilt.p += (Math.atan2((c[2] + c[3]) - (c[0] + c[1]), 2 * F.l) * 0.6 - tilt.p) * Math.min(1, dt * 2.5);
      tilt.r += (Math.atan2((c[1] + c[3]) - (c[0] + c[2]), 2 * F.w) * 0.6 - tilt.r) * Math.min(1, dt * 2.5);
      const qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt.p, 0, tilt.r));
      world.moveKinematic(floatK, [F.x, smoothY.v - FH, F.z], { x: qf.x, y: qf.y, z: qf.z, w: qf.w });
      const wo = wallOff.clone().applyQuaternion(qf); world.moveKinematic(wallK, [F.x + wo.x, smoothY.v - FH + wo.y, F.z + wo.z], { x: qf.x, y: qf.y, z: qf.z, w: qf.w });
      for (let s = 0; s < Math.round(dt * 240); s++) world.step();
      const ft = world.transform(floatK);
      floatMesh.quaternion.set(ft.q.x, ft.q.y, ft.q.z, ft.q.w); floatMesh.position.copy(new THREE.Vector3(0, FH, 0).applyQuaternion(floatMesh.quaternion).add(new THREE.Vector3(ft.t.x, ft.t.y, ft.t.z)));
      // the gangway: hinged at the pier's end, its foot on the float wherever the float is
      const hinge = new THREE.Vector3(PR.x, PR.deck, PR.z1), drop = PR.deck - (ft.t.y + FH), ang = Math.asin(Math.min(0.99, Math.max(-0.99, drop / plan.GANGWAY.length)));
      gangway.position.copy(hinge); gangway.rotation.set(ang, 0, 0);
      // the dinghy
      const bt = world.transform(boatK); dinghy.quaternion.set(bt.q.x, bt.q.y, bt.q.z, bt.q.w);
      // its mesh's origin is the hull's base line: place it so the hull's centre is where the body is
      const off = new THREE.Vector3(-cen[0], -cen[1], -cen[2]).applyQuaternion(dinghy.quaternion); dinghy.position.set(bt.t.x + off.x, bt.t.y + off.y, bt.t.z + off.z);
      const v = world.velocity(boatK), sp = Math.hypot(v.x, v.y, v.z); if (lastSpeed - sp > 0.35) knocks++; lastSpeed = sp;
      // its lines
      const arr = lineGeo.attributes.instanceStart.data.array;
      hang(world.pointOf(boatK, bowAt), world.pointOf(floatK, cA), bowLen, arr, 0); hang(world.pointOf(boatK, sternAt), world.pointOf(floatK, cB), sternLen, arr, SEG * 6);
      lineGeo.attributes.instanceStart.data.needsUpdate = true;
      // the lobster boat swings to the wind on its mooring and rides the swell; the buoys bob and lean
      const lb = plan.LOBSTER_BOAT, swing = lb.heading + Math.sin(t * 0.05) * 0.35, r = ride({ x: lb.x, z: lb.z }, t, LOBSTER.length * 0.35, LOBSTER.beam * 0.4);
      boat.position.set(lb.x, r.y - 0.75, lb.z); boat.rotation.set(-r.pitch, swing, r.roll, 'YXZ');
      for (const b of [...pots, bellB]) { const rr = ride(b, t, 0.4, 0.4); b.m.position.set(b.x, rr.y - b.draft, b.z); b.m.rotation.set(-rr.pitch * 1.6 + Math.sin(t * 0.7 + b.lean) * 0.08, b.lean, rr.roll * 1.6); }
      bellSwing = bellB.m.rotation.x + bellB.m.rotation.z * 0.7;
    },
  };
}
