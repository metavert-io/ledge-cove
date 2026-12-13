// Water in 3D where the sea meets the west headland: one region at sea, moved to whichever of two places the camera is
// looking at: the stack's sea face (green water climbing the rock, breaking over its top and pouring off it) or the gully's
// mouth (a set running up the gully and draining back). The rock is the bed's height field (solid under it); the box's
// sides and floor are at sea, fed from the open sea brought to the depth there (sea.rockSea, which is also what is drawn
// round the stack and the gully's mouth: pierzone.js), so the region meets water of its own size. Drawn over the page's
// water like the pier's (drawn(): only where it stands clear of the sea, faded toward its sides).
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createLiquid } from 'daedala/solvers/liquid';
import { coupleOcean } from 'daedala/solvers/liquid-ocean';
import { createWhitewater } from 'daedala/solvers/liquid-whitewater';
import { drawn } from './pierliquid.js';
import { createLiquidSurface } from 'daedala/solvers/liquid-surface';

// the two places: the box's corner in x and z (5.2 m x 4.4 m), and the point the camera has to be looking at for it
export const ROCK_SPOTS = { stack: { at: [-14.8, 33.6], look: [-12.2, 1.0, 35.4] }, gully: { at: [-22.6, 30.0], look: [-20.0, 0.0, 32.4] } };

export function createRockLiquid(renderer, manifest, sea, packs, { dx = 0.11, sx = 5.2, sz = 4.4, below = 1.3, above = 2.9, perCell = 6, windNode = null } = {}) {
  const NX = Math.round(sx / dx), NZ = Math.round(sz / dx), NY = Math.round((below + above) / dx);
  const [BX, BZ] = manifest.bed.dims, ground = { height: packs.bed.height, nx: BX, nz: BZ, dx: manifest.bed.dx, origin: manifest.bed.origin };
  const clock = sea.ocean.tsl.uniforms.time, src = sea.rockSea;
  let spot = 'stack', level0 = sea.U.tide.value;
  const corner = (name, level) => [ROCK_SPOTS[name].at[0], level - below, ROCK_SPOTS[name].at[1]];
  const liquid = createLiquid(renderer, {
    nx: NX, ny: NY, nz: NZ, dx, origin: corner(spot, level0), particles: Math.ceil(NX * NZ * (below + 0.8) / dx * perCell), perCell,
    pressure: 'multigrid', cycles: 3, ground, sides: { x0: 'flow', x1: 'flow', z0: 'flow', z1: 'flow', y0: 'flow', y1: 'open' }, maxBodies: 0, minSubsteps: 1, maxSubsteps: 4,
  });
  const coupling = coupleOcean(renderer, liquid, src, { level: level0, sides: ['x0', 'x1', 'z0', 'z1', 'y0'], time: clock.value });
  const white = createWhitewater(renderer, liquid, { count: 70000, trappedAir: 7, crest: 11, speed: [1.4, 5], wind: windNode ?? undefined });
  // (the sea as the page draws it there: the cove's own water, or the rock where it is dry, blended into the open sea's by the
  // same weight as the drawn surface's, so the region stands out only where its water really stands higher)
  const hostHeight = xz => sea.hostAt(xz);
  const Q = new URLSearchParams(globalThis.location?.search ?? '');
  const { surface, group } = Q.has('rockraw') ? (() => { const sf = createLiquidSurface(renderer, liquid, { radius: dx * 1.3, smooth: dx * 4, color: [0.02, 0.06, 0.06], absorption: [0.5, 0.18, 0.22] }), g = new THREE.Group(); g.add(sf.mesh); return { surface: sf, group: g }; })() : drawn(renderer, liquid, { dx }, { pool: white.pool, band: coupling.band, hostHeight });
  // (?dbgbox: the region's box drawn as lines, where it is)
  let boxLines = null;
  if (Q.has('dbgbox')) { boxLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(NX * dx, NY * dx, NZ * dx)), new THREE.LineBasicMaterial({ color: 0xff3030 })); group.add(boxLines); }
  group.name = 'rock_liquid';
  const U = { on: uniform(0) };
  let running = false, compiled = false;
  const moveTo = (name, level) => { spot = name; level0 = level; const c = corner(name, level); boxLines?.position.set(c[0] + NX * dx / 2, c[1] + NY * dx / 2, c[2] + NZ * dx / 2); liquid.relocate(c); coupling.U.level.value = level; coupling.fillToSea(); };
  const cam = new THREE.Vector3(), fwd = new THREE.Vector3(), to = new THREE.Vector3();
  // the place the camera is looking at most squarely, near enough (or none)
  const pick = camera => {
    camera.getWorldPosition(cam); camera.getWorldDirection(fwd);
    let best = null, score = 0;
    for (const [name, s] of Object.entries(ROCK_SPOTS)) { to.set(...s.look).sub(cam); const d = to.length(), f = to.normalize().dot(fwd); if (d < 45 && f > 0.55 && f / Math.max(d, 4) > score) { score = f / Math.max(d, 4); best = name; } }
    return best;
  };
  return {
    group, liquid, white, U, get spot() { return spot; },
    compile(camera) { if (compiled) return; compiled = true; moveTo(spot, sea.U.tide.value); liquid.step(1e-4, 1); white.step(1e-4); surface.update(camera); },
    step(dt, camera, storm, { off = false, force = null } = {}) {
      const level = sea.U.tide.value;
      const want = off || storm < 0.2 ? null : (force ?? pick(camera));
      if (!want) { running = false; U.on.value = 0; group.visible = false; return; }
      if (!running || want !== spot || Math.abs(level - level0) > 0.3) moveTo(want, level);
      running = true;
      coupling.U.t0.value = clock.value - liquid.U.time.value; coupling.U.level.value = level;
      liquid.step(dt, 'auto'); white.step(dt);
      U.on.value = 1; group.visible = true; surface.update(camera);
    },
  };
}
