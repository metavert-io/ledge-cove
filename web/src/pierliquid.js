// Water in 3D round one of the pier's outer pilings (Daedala's liquid): when the sea is up, a box of water 2.4 m across stands
// round the piling, the piling a solid in it, and the open sea's waves pass through it: its four sides and its floor are at
// sea (Daedala's coupleOcean), fed by the open sea brought to the depth at the pier's end (openSea: shoaled, breaking capped
// by the depth), which is also what is drawn round the pier's end (pierzone.js), in step. Inside, the water answers to the
// piling: it climbs its face in a sheet and peels off it, wraps round, churns at its foot, and the churn makes spray, foam
// and bubbles (Daedala's whitewater).
// Drawn over the page's own water ('over'): the drawn sea stays everywhere, and the region shows where its water stands clear
// of it (up the piling, a crest heaped against it, the splash), fading out toward its sides, so it has no edge to see. The
// same drawing plays the gale's biggest sets baked beforehand (a cache player in the region's place) for the tour.
import * as THREE from 'three/webgpu';
import { float, vec3, uniform, smoothstep } from 'three/tsl';
import { createLiquid } from 'daedala/solvers/liquid';
import { coupleOcean } from 'daedala/solvers/liquid-ocean';
import { createWhitewater } from 'daedala/solvers/liquid-whitewater';
import { createLiquidSurface, whitewaterMesh, dropletMesh } from 'daedala/solvers/liquid-surface';
import { createSdf } from 'daedala/solvers/sdf';
import { PIER_PILE } from './pierzone.js';

// the box round the piling and the pilings in it as a signed-distance volume (vertical cylinders: a thin slab of the volume,
// read at its middle whatever the height asked); shared with the bake (scenes/pierSets.ts makes the same box)
export function pierBox(manifest, { half = 1.2, dx = 0.08 } = {}) {
  const PR = manifest.plan.PIER, bents = []; for (let z = PR.z0; z <= PR.z1 + 1e-6; z += PR.bent) bents.push(z);
  const P = PIER_PILE;
  return { P, half, dx, x0: P[0] - half, z0: P[1] - half, N: Math.round(2 * half / dx), piles: bents.flatMap(z => [-1, 1].map(sx => [PR.x + sx * (PR.width / 2 + 0.12), z, 0.17])) };
}
function pilingSdf(B) {
  const SDX = B.dx / 2, n = Math.round((2 * B.half + 0.8) / SDX), so = [B.x0 - 0.4, -20, B.z0 - 0.4], data = new Float32Array(n * 4 * n);
  for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) {
    const x = so[0] + (i + 0.5) * SDX, z = so[2] + (k + 0.5) * SDX; let d = 1e9;
    for (const [px, pz, r] of B.piles) d = Math.min(d, Math.hypot(x - px, z - pz) - r);
    data[i + n * (j + 4 * k)] = d;
  }
  const sdf = createSdf({ data, dims: [n, 4, n], origin: so, dx: SDX }), ym = so[1] + 2 * SDX;
  return { ...sdf, distanceAt: (x, y, z) => sdf.distanceAt(x, ym, z), tsl: { ...sdf.tsl, distance: p => sdf.tsl.distance(vec3(p.x, ym, p.z)), normal: p => sdf.tsl.normal(vec3(p.x, ym, p.z)) } };
}
// the region's look, the same for the live regions and the baked sets' players (B: { dx } and, for a player, the box's corners
// in x and z: x0, z0, x1, z1)
export function drawn(renderer, source, B, { pool = null, band = 0.48, hostHeight, foamBright = 0.06, margin = 0.3, fadeThin = null, white = 0.2, mask = null }) {
  const surface = createLiquidSurface(renderer, source, {
    ...(pool ? { foam: pool, foamBright } : {}), absorption: [0.5, 0.18, 0.22], color: [0.02, 0.06, 0.06], refraction: 0.05, roughness: 0.05, scale: 0.75,
    radius: B.dx * 1.3, smooth: B.dx * 4, sink: 'auto', dropScale: 0, dropDensity: [0.35, 0.8], ...(fadeThin ? { fadeThin } : {}), ...(mask ? { mask } : {}),
    fadeBoxes: [{ ...(source.relocate ? { liquid: source } : { min: [B.x0, -50, B.z0], max: [B.x1 ?? B.x0 + 2 * B.half, 50, B.z1 ?? B.z0 + 2 * B.half] }), width: band, sides: ['x0', 'x1', 'z0', 'z1'] }],
    over: { margin: +(new URLSearchParams(globalThis.location?.search ?? '').get('margin') ?? margin), own: [] }, host: { height: hostHeight, color: () => vec3(0.02, 0.06, 0.06) },
  });
  const group = new THREE.Group(); group.add(surface.mesh); surface.mesh.renderOrder = 6;
  if (pool) { const w = whitewaterMesh(pool, { radius: B.dx * white, color: [0.85, 0.88, 0.9] }); w.mesh.renderOrder = 7; group.add(w.mesh); }
  if (source.relocate) { const d = dropletMesh(source, { color: [0.8, 0.85, 0.88] }); d.mesh.renderOrder = 7; group.add(d.mesh); }
  return { surface, group };
}

export function createPierLiquid(renderer, manifest, sea, bedAt, { below = 1.3, above = 1.8, perCell = 8, windNode = null } = {}) {
  const B = pierBox(manifest), { P, dx, x0, z0, N } = B, NY = Math.round((below + above) / dx);
  const ocean = sea.ocean, clock = ocean.tsl.uniforms.time;
  // the open sea brought to the pier end's depth, in phase with it at the piling: the same as is drawn round the pier's end
  const src = sea.pierSea;
  let level0 = sea.U.tide.value;
  const liquid = createLiquid(renderer, {
    nx: N, ny: NY, nz: N, dx, origin: [x0, level0 - below, z0], particles: Math.ceil(N * N * (below + 0.6) / dx * perCell * 1.3), perCell,
    pressure: 'multigrid', cycles: 3, sdf: pilingSdf(B),
    sides: { x0: 'flow', x1: 'flow', z0: 'flow', z1: 'flow', y0: 'flow', y1: 'open' }, maxBodies: 0, minSubsteps: 1, maxSubsteps: 4,
  });
  const coupling = coupleOcean(renderer, liquid, src, { level: level0, sides: ['x0', 'x1', 'z0', 'z1', 'y0'], time: clock.value });
  const white = createWhitewater(renderer, liquid, { count: 60000, trappedAir: 6, crest: 10, speed: [1.6, 5], wind: windNode ?? undefined });
  // (the sea round it as the page draws it there: mostly the open sea's, a little of the cove's own)
  const { surface, group } = drawn(renderer, liquid, B, { pool: white.pool, band: coupling.band, hostHeight: xz => sea.hostAt(xz) });
  group.name = 'pier_liquid';
  const U = { on: uniform(0) };
  let running = false, compiled = false;
  const bedTop = Math.max(...[0, 1].flatMap(a => [0, 1].map(b => bedAt(x0 + a * 2 * B.half, z0 + b * 2 * B.half))), bedAt(P[0], P[1]));
  // (its floor at sea, over the bottom: never lower than the bed's highest point under it)
  const toLevel = level => { level0 = level; liquid.relocate([x0, Math.max(level - below, bedTop + 0.05), z0]); coupling.U.level.value = level; coupling.fillToSea(); };
  const centre = new THREE.Vector3(P[0], level0, P[1]), toC = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    group, liquid, white, surface, pile: P, U, box: B,
    // (built during loading: every pipeline compiled once, so a page never stalls building them mid-run)
    compile(camera) { if (compiled) return; compiled = true; toLevel(sea.U.tide.value); liquid.step(1e-4, 1); white.step(1e-4); surface.update(camera); },
    step(dt, camera, storm, { off = false } = {}) {
      const level = sea.U.tide.value; centre.y = level;
      camera.getWorldPosition(toC); const dist = toC.distanceTo(centre); camera.getWorldDirection(fwd);
      const facing = toC.subVectors(centre, toC).normalize().dot(fwd);
      // worth running: a sea up, the camera within 40 m and looking roughly at it (and the baked sets not playing)
      const want = !off && storm > 0.2 && level - bedTop > 0.7 && dist < 40 && (facing > 0.3 || dist < 6);   // (and water enough over the bottom)
      if (want && !running) { toLevel(level); running = true; }
      if (!want) { running = false; U.on.value = 0; group.visible = false; return; }
      if (Math.abs(level - level0) > 0.3) toLevel(level);
      // (the sea's clock at the liquid's time 0: the two kept in step)
      coupling.U.t0.value = clock.value - liquid.U.time.value; coupling.U.level.value = level;
      liquid.step(dt, 'auto'); white.step(dt);
      U.on.value = 1; group.visible = true; surface.update(camera);
    },
  };
}

// the gale's biggest sets, baked (bake-sets.mjs: the pier's from scenes/pierSets.ts, the stack's and the gully's from
// scenes/rockSets.ts) and streamed back in the region's place, drawn over the sea as the page draws it there; the box (for
// the fade toward its sides) and the size to draw at from the cache's manifest
// (how each is drawn over the sea: the stack's water stands far above the sea's (the waves reflected off its face, the green
// water over its top), and only what stands well clear of it is shown; the gully's surges over the cove's own water in the
// channel)
// focus: [x0, z0, x1, z1, from, to]: the rock the 3D water is about; from `from` to `to` metres off it the region fades out (its
// mask), so the waves the rock throws back across open water (a metre over the sea's own there, drawn as dark patches on it)
// are left to the sea; thin films and the thin edges of sheets (fadeThin) fade too, broken up by the dither
const SETS_LOOK = {
  stack: { band: 1.2, foamBright: 0.01, margin: 0.6, fadeThin: [0.12, 0.4], white: 0.5, focus: [-15.6, 31.5, -9.2, 36.6, 1.0, 2.5] },
  gully: { band: 0.8, foamBright: 0.08, margin: 0.3, fadeThin: [0.12, 0.4], white: 0.5, focus: [-22.6, 21.0, -20.2, 31.6, 0.3, 1.2] },
};
const focusMask = F => (F ? W => { const dx = W.x.sub((F[0] + F[2]) / 2).abs().sub((F[2] - F[0]) / 2).max(0), dz = W.z.sub((F[1] + F[3]) / 2).abs().sub((F[3] - F[1]) / 2).max(0); return smoothstep(F[5], F[4], dx.mul(dx).add(dz.mul(dz)).sqrt()); } : null);
export async function createSets(renderer, sea, url) {
  const { createCachePlayer } = await import('daedala/cache');
  const meta = await fetch(`${url}/cache.json`).then(r => (r.ok ? r.json() : null)).catch(() => null); if (!meta) return null;
  const player = createCachePlayer(renderer, { url, loop: false });
  const hasWhite = await fetch(`${url}/whitewater/cache.json`).then(r => r.ok).catch(() => false), white = hasWhite ? createCachePlayer(renderer, { url: `${url}/whitewater`, loop: false }) : null;
  await player.ready; if (white) await white.ready;
  const s = meta.meta?.sea ?? {}, [lo, hi] = meta.box, dx = meta.dx ?? (url.endsWith('pier') ? 0.08 : 0.11);
  const raw = new URLSearchParams(globalThis.location?.search ?? '').has('setsraw');   // (?setsraw: drawn plain, no host, to see what is what)
  const { surface, group } = raw ? (() => { const sf = createLiquidSurface(renderer, player, { radius: dx * 1.3, smooth: dx * 4, color: [0.02, 0.06, 0.06] }), g = new THREE.Group(); g.add(sf.mesh); return { surface: sf, group: g }; })()
    : drawn(renderer, player, { dx, x0: lo[0], z0: lo[2], x1: hi[0], z1: hi[2] }, { pool: white, ...(SETS_LOOK[url.split('/').pop()] ?? {}), hostHeight: xz => sea.hostAt(xz), mask: focusMask(SETS_LOOK[url.split('/').pop()]?.focus) });
  group.name = 'sets'; group.visible = false;
  return { group, time0: s.time0 ?? 0, level: s.level ?? 0, seconds: meta.frames / (meta.fps ?? 30), box: [lo[0], lo[2], hi[0], hi[2]],
    update(t, camera) { player.update(t); white?.update(t); group.visible = true; surface.update(camera); }, hide() { group.visible = false; } };
}
