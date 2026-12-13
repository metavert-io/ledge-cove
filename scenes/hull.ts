// A small boat's hull, as functions of s (0 at the stern's transom, 1 at the bow's stem) and the hull's length, beam and
// depth: its half-breadth at the sheer, the sheer's height, the keel's height (rocker), and the shape of each section. Used by
// the scene (to build the mesh) and by the page (to float it: the same shape filled with buoyant slabs).
export type Hull = { length: number, beam: number, depth: number, transom: number, flare: number, sheerRise: number };
export const SKIFF: Hull = { length: 3.2, beam: 1.25, depth: 0.52, transom: 0.62, flare: 0.75, sheerRise: 0.16 };
export const LOBSTER: Hull = { length: 11, beam: 3.7, depth: 1.75, transom: 0.86, flare: 0.65, sheerRise: 0.5 };

// half-breadth at the sheer: full amidships (a bit aft of the middle), narrowing to the stem, the transom wide at the stern
export function halfBeam(h: Hull, s: number) {
  const m = 0.42, t = s < m ? (m - s) / m : (s - m) / (1 - m), shape = s < m ? 1 - (1 - h.transom) * t * t : Math.pow(Math.max(0, 1 - t * t), 0.62);
  return h.beam / 2 * shape;
}
// the sheer's height (above the hull's base line at y = 0): rising toward the bow
export const sheer = (h: Hull, s: number) => h.depth + h.sheerRise * Math.pow(Math.max(0, s - 0.45) / 0.55, 1.8) + 0.04 * h.depth * (1 - s);
// the keel: lowest amidships, rising toward the stem (rocker) and a little at the transom
export const keel = (h: Hull, s: number) => 0.32 * h.depth * Math.pow(Math.max(0, s - 0.55) / 0.45, 2.2) + 0.12 * h.depth * Math.pow(Math.max(0, 0.18 - s) / 0.18, 2);
// a section's half-width at height y between the keel and the sheer: a round bilge flaring out to the sheer
export function sectionX(h: Hull, s: number, y: number) {
  const k = keel(h, s), top = sheer(h, s), u = Math.min(1, Math.max(0, (y - k) / Math.max(top - k, 1e-3)));
  return halfBeam(h, s) * Math.pow(Math.sin(u * Math.PI / 2), h.flare);
}
// a point on the hull: station s, around the section from the keel (a = 0) to the sheer (a = 1) on side +1 or -1; z runs along
// the boat (bow toward +z), the base line at y = 0
export function hullPoint(h: Hull, s: number, a: number, side: number) {
  const k = keel(h, s), top = sheer(h, s), y = k + (top - k) * (1 - Math.cos(a * Math.PI / 2));
  return [side * sectionX(h, s, y), y, (s - 0.5) * h.length];
}
