// The pier's outer end, where the cove's water is drawn as the open sea's own (the waves as they come in from offshore, a
// little shoaled), not the cove's simulation, which carries only about a quarter of their height that far in: so the 3D water
// round the outer piling, fed from the open sea, meets water of its own size, and a gale's sets reach the pier. A box with
// soft edges (3 m), over water deeper than a metre or so; the same weight in the page's shaders (TSL) and on the CPU.
import { smoothstep, float } from 'three/tsl';

export const PIER_ZONE = { x0: 14.5, x1: 27, z0: 4.5, z1: 19.5, soft: 3 };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const pierZone = (x, z) => { const Z = PIER_ZONE; return sm(Z.x0, Z.x0 + Z.soft, x) * sm(Z.x1, Z.x1 - Z.soft, x) * sm(Z.z0, Z.z0 + Z.soft, z) * sm(Z.z1, Z.z1 - Z.soft, z); };
export const pierZoneNode = (x, z) => { const Z = PIER_ZONE; return smoothstep(Z.x0, Z.x0 + Z.soft, x).mul(smoothstep(Z.x1, Z.x1 - Z.soft, x)).mul(smoothstep(Z.z0, Z.z0 + Z.soft, z)).mul(smoothstep(Z.z1, Z.z1 - Z.soft, z)).mul(float(1)); };
// (and only where it is deep: over a shoal or the rock the cove's own water stays)
export const deepNode = bed => smoothstep(-0.3, -2.3, bed);

// the outer piling the 3D water stands round (the east one of the pier's last bent), the water's depth there that the open
// sea is brought to (at the level the tour's gale holds: shared with the bake, scenes/pierSets.ts), and that level
export const PIER_PILE = [21.32, 14, 0.17], PIER_DEPTH = 2.9, GALE_LEVEL = 0.77, GALE_TIDE = 0.08, GALE_STORM = 1;

// the same at the west headland's sea end: round the stack and the gully's mouth (the 3D water there: rockliquid.js)
export const ROCK_ZONE = { x0: -25.5, x1: -6, z0: 28, z1: 48, soft: 3 }, ROCK_ANCHOR = [-16, 35.5], ROCK_DEPTH = 2.8;
export const rockZone = (x, z) => { const Z = ROCK_ZONE; return sm(Z.x0, Z.x0 + Z.soft, x) * sm(Z.x1, Z.x1 - Z.soft, x) * sm(Z.z0, Z.z0 + Z.soft, z) * sm(Z.z1, Z.z1 - Z.soft, z); };
export const rockZoneNode = (x, z) => { const Z = ROCK_ZONE; return smoothstep(Z.x0, Z.x0 + Z.soft, x).mul(smoothstep(Z.x1, Z.x1 - Z.soft, x)).mul(smoothstep(Z.z0, Z.z0 + Z.soft, z)).mul(smoothstep(Z.z1, Z.z1 - Z.soft, z)); };
