// What stands on the shore and floats off it: spruce and fir on the land, granite boulders, the pier on its pilings (with the
// float's guide pilings and lobster traps on the deck), the gangway and the float (each in its own frame: the page moves them
// with the tide), the dinghy, a lobster boat, and buoys. Generated here; checked for sizes and for standing on the ground.
import { graph } from 'daedala';
import * as P from './plan.ts';
import { SKIFF, LOBSTER, hullPoint, sheer, halfBeam, keel } from './hull.ts';
import { buildShore } from './shore.ts';

// boxes and prisms with their own points (flat normals), and lofted shells sharing points (smooth normals), for generate code
const kit = (out: { P: number[], polys: number[][], kind: number[], seed?: number[] }) => ({
  // a beam from a to b, w wide (across, horizontal) and t thick, as a box along its axis
  beam(a: number[], b: number[], w: number, t: number, kind: number, sd = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), u = d.map(v => v / L);
    let s1 = [u[2], 0, -u[0]]; const l1 = Math.hypot(...s1); s1 = l1 < 1e-6 ? [1, 0, 0] : s1.map(v => v / l1);
    const s2 = [u[1] * s1[2] - u[2] * s1[1], u[2] * s1[0] - u[0] * s1[2], u[0] * s1[1] - u[1] * s1[0]];
    const c = (e: number[], i: number, j: number) => [e[0] + s1[0] * i * w / 2 + s2[0] * j * t / 2, e[1] + s1[1] * i * w / 2 + s2[1] * j * t / 2, e[2] + s1[2] * i * w / 2 + s2[2] * j * t / 2];
    const A = [c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)], B = [c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)];
    const faces = [[A[0], A[1], B[1], B[0]], [A[1], A[2], B[2], B[1]], [A[2], A[3], B[3], B[2]], [A[3], A[0], B[0], B[3]], [A[3], A[2], A[1], A[0]], [B[0], B[1], B[2], B[3]]];
    for (const f of faces) { const q = out.P.length / 3; for (const pt of f) { out.P.push(...pt); out.kind.push(kind); out.seed?.push(sd); } out.polys.push([q, q + 1, q + 2, q + 3]); }
  },
  // a torus lying flat (a tyre, a coil), centre c, ring radius R, tube radius r
  torus(c: number[], R: number, r: number, kind: number, axis: 'y' | 'x' | 'z' = 'y', seg = 16, tube = 8, sd = 0) {
    const b = out.P.length / 3;
    for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
      const a = i / seg * Math.PI * 2, t = j / tube * Math.PI * 2, rr = R + r * Math.cos(t), loc = [rr * Math.cos(a), r * Math.sin(t), rr * Math.sin(a)];
      const p = axis === 'y' ? loc : axis === 'x' ? [loc[1], loc[0], loc[2]] : [loc[0], loc[2], loc[1]];
      out.P.push(c[0] + p[0], c[1] + p[1], c[2] + p[2]); out.kind.push(kind); out.seed?.push(sd);
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) { const a = b + i * tube + j, n1 = b + ((i + 1) % seg) * tube + j, a2 = b + i * tube + (j + 1) % tube, n2 = b + ((i + 1) % seg) * tube + (j + 1) % tube; out.polys.push([a, a2, n2, n1]); }
  },
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: number, sd = 0) {
    const faces = [[[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]];
    for (const f of faces) { const b = out.P.length / 3; for (const p of f) { out.P.push(...p); out.kind.push(kind); out.seed?.push(sd); } out.polys.push([b, b + 1, b + 2, b + 3]); }
  },
  // a vertical prism (a piling, a trunk), radius r0 at the bottom to r1 at the top, sides only
  post(x: number, y0: number, z: number, y1: number, r0: number, r1: number, kind: number, seg = 10, sd = 0, cap = false) {
    const b = out.P.length / 3;
    for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; out.P.push(x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0, x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1); out.kind.push(kind, kind); out.seed?.push(sd, sd); }
    for (let k = 0; k < seg; k++) out.polys.push([b + k * 2, b + k * 2 + 1, b + k * 2 + 3, b + k * 2 + 2]);
    if (cap) { const c = out.P.length / 3; out.P.push(x, y1, z); out.kind.push(kind); out.seed?.push(sd); for (let k = 0; k < seg; k++) out.polys.push([c, b + (k + 1) * 2 + 1, b + k * 2 + 1]); }
  },
});

export function buildProps(g: any) { return g.once('props', () => {
  const { land } = buildShore(g);

  // ---- spruce and fir above the shore: dark spires, each a trunk and drooping tiers of jagged boughs
  // ---- spruce and fir above the shore. Each spot is decided by its own grid cell (so the two outputs below agree): near the
  // cove (within NEAR m of it) the spots go to the page, which grows them as real conifers (Daedala's conifer, needle sprays,
  // bark); further off they stay the cheap spires (a trunk and drooping tiers of jagged boughs)
  const forest = { PIER: P.PIER, NEAR: 62, C: [4, 6] };
  const trees = g.generate('trees', [land], { seed: 17, params: forest, code: (ctx: any) => {
    const out = { P: [] as number[], polys: [] as number[][], kind: [] as number[] }, K = kit(out);
    const { input, randf, noise, params: { PIER, NEAR, C } } = ctx, f = input(1);
    for (let gz = -70; gz < 30; gz += 3.1) for (let gx = -100; gx < 100; gx += 3.1) {
      const key = Math.round(gx * 7.3) * 1009 + Math.round(gz * 7.3), rr0 = (j: number) => randf(key * 31 + j);
      const x = gx + (rr0(1) - 0.5) * 2.6, z = gz + (rr0(2) - 0.5) * 2.6;
      if (Math.abs(x - PIER.x) < 6 && z > -16) continue;
      const y0 = f.sample('height', Math.max(-99, Math.min(99, x)), Math.max(-69, Math.min(109, z)));
      const edge = (y0 - 4.2) / 1.5;
      if (y0 < 4.2 || rr0(3) > Math.min(0.85, 0.25 + edge * 0.5) || noise(x * 0.05, 9, z * 0.05) < 0.34) continue;
      const H = 8 + rr0(4) * 11 * Math.min(1, 0.6 + edge * 0.3), fir = rr0(5) < 0.35;
      if (Math.hypot(x - C[0], z - C[1]) < NEAR) continue;   // (near: the page grows it)
      let k = key * 31 + 100;
      const R = H * (0.17 + randf(++k) * 0.06);
      K.post(x, y0 - 0.3, z, y0 + H * 0.97, H * 0.016 + 0.08, 0.03, 1, 7);
      const tiers = 11 + Math.floor(randf(++k) * 6), base = y0 + 0.8 + randf(++k) * 1.5;
      for (let t = 0; t < tiers; t++) {
        const u = t / tiers, y = base + (y0 + H - base) * u, r = R * Math.pow(1 - u, fir ? 0.95 : 1.1) * (0.82 + 0.36 * randf(++k)) + 0.12;
        const spikes = 8 + Math.floor(randf(++k) * 4), droop = r * (fir ? 0.32 : 0.48), b = out.P.length / 3, rot = randf(++k) * 6.28;
        out.P.push(x, y + 0.25 * r, z); out.kind.push(2);
        for (let q = 0; q < spikes * 2; q++) {
          const a = rot + q / (spikes * 2) * Math.PI * 2, rr = q % 2 ? r * (0.55 + 0.15 * randf(++k)) : r, dd = q % 2 ? droop * 0.6 : droop;
          out.P.push(x + Math.cos(a) * rr, y - dd, z + Math.sin(a) * rr); out.kind.push(2);
        }
        for (let q = 0; q < spikes * 2; q++) out.polys.push([b, b + 1 + ((q + 1) % (spikes * 2)), b + 1 + q]);
      }
    }
    return { P: out.P, polys: out.polys, attribs: { kind: out.kind } };
  } });
  // the near spots, as points (H: height, fir: 1 fir, 0 spruce, yaw), for the page's conifers
  const treeSpots = g.generate('tree_spots', [land], { seed: 17, params: forest, code: ({ input, randf, noise, params: { PIER, NEAR, C } }: any) => {
    const f = input(1), P: number[] = [], Hs: number[] = [], firs: number[] = [], yaw: number[] = [];
    for (let gz = -70; gz < 30; gz += 3.1) for (let gx = -100; gx < 100; gx += 3.1) {
      const key = Math.round(gx * 7.3) * 1009 + Math.round(gz * 7.3), rr0 = (j: number) => randf(key * 31 + j);
      const x = gx + (rr0(1) - 0.5) * 2.6, z = gz + (rr0(2) - 0.5) * 2.6;
      if (Math.abs(x - PIER.x) < 6 && z > -16) continue;
      const y0 = f.sample('height', Math.max(-99, Math.min(99, x)), Math.max(-69, Math.min(109, z)));
      const edge = (y0 - 4.2) / 1.5;
      if (y0 < 4.2 || rr0(3) > Math.min(0.85, 0.25 + edge * 0.5) || noise(x * 0.05, 9, z * 0.05) < 0.34) continue;
      const H = 8 + rr0(4) * 11 * Math.min(1, 0.6 + edge * 0.3), fir = rr0(5) < 0.35;
      if (Math.hypot(x - C[0], z - C[1]) >= NEAR) continue;
      P.push(x, y0 - 0.2, z); Hs.push(H); firs.push(fir ? 1 : 0); yaw.push(rr0(6) * 6.283);
    }
    return { P, attribs: { H: Hs, fir: firs, yaw } };
  } });
  // the conifers the page instances at those spots: two balsam firs (a narrow spire to the ground, boughs sweeping down) and
  // two red spruce (a fuller cone, drooping boughs with upturned tips); their wood swept as bark, their needles as spray cards
  const conifers: any = {};
  for (const [name, species, height, ov, seed] of [['fir_a', 'subalpine', 14, { crownRadius: 0.13 }, 3], ['fir_b', 'subalpine', 12, { crownRadius: 0.14, droop: 0.7 }, 7],
    ['spruce_a', 'douglas', 16, { crownBase: 0.07, crownRadius: 0.16, whorl: 0.5 }, 5], ['spruce_b', 'douglas', 13, { crownBase: 0.1, crownRadius: 0.17, whorl: 0.45 }, 11]] as any[]) {
    const grown = g.conifer(name + '_grown', [], { species, height, seed, overrides: ov });
    const gr = g.treeskeleton(name + '_graph', grown, { baseRadius: 0.2, tipRadius: 0.003, minBranchRadius: 0.006, trunkNodes: -1, output: 'graph' });
    const curves = g.treeskeleton(name + '_curves', grown, { baseRadius: 0.2, tipRadius: 0.003, minBranchRadius: 0.022, trunkNodes: -1 });   // (bark only on the trunk and the limbs: the needles hide the twigs)
    conifers[name] = { wood: g.normal(name + '_wood', g.sweep(name + '_bark', curves, { divisions: 3, sides: [0.01, 3, 0.05, 7], caps: false }), {}), cards: g.needles(name + '_cards', gr, { style: 'spray', size: [0.55, 0.85], every: 0.26, budget: 1300, seed }) };
  }
  // ---- granite boulders: on the beach's top, in the tide's band, on the floor; half sunk in the ground
  const boulders = g.normal('boulders', g.generate('boulders_raw', [land], { seed: 23, code: ({ input, randf, noise }: any) => {
    const f = input(1), out = { P: [] as number[], polys: [] as number[][], seed: [] as number[] };
    let k = 0, placed = 0;
    while (placed < 70 && k < 20000) {
      const x = -60 + randf(++k) * 110, z = -12 + randf(++k) * 60, y = f.sample('height', x, z);
      if (y > 3.5 || y < -6 || (Math.abs(x - 20) < 3.5 && z > -8 && z < 33) || (x > -38 && x < -8 && z > 14 && z < 38) || (x > -14 && x < 0 && z > 3 && z < 20)) continue;   // (not on the built headland or in the boulder field: those are ground)
      const r = 0.35 + Math.pow(randf(++k), 2.2) * 2.1, sq = 0.55 + randf(++k) * 0.3, s0 = randf(++k) * 100, rows = 9, cols = 14, b = out.P.length / 3;
      for (let a = 0; a <= rows; a++) for (let c = 0; c < cols; c++) {
        const th = a / rows * Math.PI, ph = c / cols * Math.PI * 2, nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
        const bump = 1 + 0.22 * (noise(nx * 1.3 + s0, ny * 1.3, nz * 1.3) - 0.5) + 0.08 * (noise(nx * 4 + s0, ny * 4, nz * 4) - 0.5);
        out.P.push(x + nx * r * bump * 1.15, y - r * sq * 0.35 + ny * r * sq * bump, z + nz * r * bump); out.seed.push(s0);
      }
      for (let a = 0; a < rows; a++) for (let c = 0; c < cols; c++) { const p0 = b + a * cols + c, p1 = b + a * cols + (c + 1) % cols; out.polys.push([p0, p1, p1 + cols, p0 + cols]); }
      placed++;
    }
    return { P: out.P, polys: out.polys, attribs: { seed: out.seed } };
  } }), {});

  // ---- the pier, built as they are on this coast: bents of two round creosoted pilings every 3 m, each with a double cap
  // bolted across them and X bracing between them down to the low water; the same X bracing along each line of pilings every
  // other bay; three stringers on the caps with blocking between them; a deck of separate boards across them, gaps between,
  // each its own tone; posts and two rails; iron cleats; a ladder down to the water at the end; traps stacked and buoys
  // hung on the rail; a coil of line. kind: 1 piling, 2 framing timber, 3 deck board, 4 trap, 5 rope, 6 iron, 9 painted
  // buoy. seed: per part (tone, wear)
  const pier = g.generate('pier', [land], { seed: 5, params: { PIER: P.PIER, FLOAT: P.FLOAT, TIDE: P.TIDE }, code: ({ input, randf, params: { PIER, FLOAT, TIDE } }: any) => {
    const f = input(1), out = { P: [] as number[], polys: [] as number[][], kind: [] as number[], seed: [] as number[] }, K = kit(out), D = PIER.deck, hw = PIER.width / 2, lo = -TIDE.range / 2;
    let q = 0; const r = () => randf(++q);
    const bents: number[] = []; for (let z = PIER.z0; z <= PIER.z1 + 1e-6; z += PIER.bent) bents.push(z);
    const px = (s: number) => PIER.x + s * (hw + 0.12), foot = (x: number, z: number) => f.sample('height', x, z) - 0.6;
    for (const z of bents) for (const s of [-1, 1]) K.post(px(s), foot(px(s), z), z, D + 1.1, 0.17, 0.15, 1, 14, r(), true);
    // the float's two guide pilings, taller than the highest tide and the float on it
    for (const [gx, gz] of FLOAT.guides) K.post(gx, foot(gx, gz), gz, 4.7, 0.2, 0.17, 1, 14, r(), true);
    for (const [bi, z] of bents.entries()) {
      // the double cap, a timber each side of the pilings
      for (const dz of [-0.13, 0.13]) K.box(PIER.x - hw - 0.4, D - 0.66, z + dz - 0.04, PIER.x + hw + 0.4, D - 0.36, z + dz + 0.04, 2, r());
      // X bracing across the bent, from under the cap to just above low water (or the rock)
      const yb = Math.max(lo + 0.4, Math.max(f.sample('height', px(-1), z), f.sample('height', px(1), z)) + 0.3), yt = D - 0.75;
      if (yt - yb > 0.8) { K.beam([px(-1), yt, z + 0.2], [px(1), yb, z + 0.2], 0.2, 0.06, 2, r()); K.beam([px(1), yt, z - 0.2], [px(-1), yb, z - 0.2], 0.2, 0.06, 2, r()); K.beam([px(-1), yb + 0.1, z + 0.24], [px(1), yb + 0.1, z + 0.24], 0.18, 0.06, 2, r()); }
      // along each line of pilings, every other bay
      if (bi + 1 < bents.length && bi % 2 === 0) for (const s of [-1, 1]) {
        const z2 = bents[bi + 1], ybb = Math.max(lo + 0.6, Math.max(f.sample('height', px(s), z), f.sample('height', px(s), z2)) + 0.4);
        if (yt - ybb > 0.8) { K.beam([px(s) + s * 0.2, yt, z], [px(s) + s * 0.2, ybb, z2], 0.2, 0.06, 2, r()); K.beam([px(s) + s * 0.25, ybb, z], [px(s) + s * 0.25, yt, z2], 0.2, 0.06, 2, r()); }
      }
    }
    // stringers on the caps, blocking between them
    for (const sx of [-0.95, 0, 0.95]) K.box(PIER.x + sx - 0.08, D - 0.36, PIER.z0 - 0.4, PIER.x + sx + 0.08, D - 0.08, PIER.z1 + 0.3, 2, r());
    for (let z = PIER.z0 + 0.75; z < PIER.z1; z += 1.5) for (const sx of [-0.475, 0.475]) K.box(PIER.x + sx - 0.4, D - 0.33, z - 0.04, PIER.x + sx + 0.4, D - 0.1, z + 0.04, 2, r());
    // the deck: boards 14 cm wide, 1.2 cm gaps, each a little cupped and its own tone (seed); a few shorter, butted
    for (let z = PIER.z0 - 0.4; z < PIER.z1 + 0.3; z += 0.152) {
      const sd = r(), sag = (r() - 0.5) * 0.006, x0 = PIER.x - hw - 0.08, x1 = PIER.x + hw + 0.08;
      if (r() < 0.12) { const xm = PIER.x + (r() - 0.5) * 1.2; K.box(x0, D - 0.08 + sag, z, xm - 0.006, D + sag, z + 0.14, 3, sd); K.box(xm + 0.006, D - 0.08 - sag, z, x1, D - sag, z + 0.14, 3, r()); }
      else K.box(x0, D - 0.08 + sag, z, x1, D + sag, z + 0.14, 3, sd);
    }
    // posts every 1.5 m on both edges, a top rail and a mid rail
    for (const s of [-1, 1]) {
      for (let z = PIER.z0 + 1.5; z < PIER.z1 - 0.2; z += 1.5) if (!bents.some(b => Math.abs(b - z) < 0.3)) K.box(px(s) - 0.045, D, z - 0.045, px(s) + 0.045, D + 1.05, z + 0.045, 2, r());
      K.box(px(s) - 0.07, D + 1.05, PIER.z0, px(s) + 0.07, D + 1.1, PIER.z1, 2, r()); K.box(px(s) + s * 0.05 - 0.025, D + 0.5, PIER.z0, px(s) + s * 0.05 + 0.025, D + 0.62, PIER.z1, 2, r());
    }
    // iron cleats near the end, a ladder down the east side at the end (stiles and rungs to below low water)
    for (const z of [PIER.z1 - 2.2, PIER.z1 - 0.6]) { const x = px(1) - 0.32; K.box(x - 0.05, D, z - 0.2, x + 0.05, D + 0.1, z + 0.2, 6, 0); K.box(x - 0.04, D, z - 0.06, x + 0.04, D + 0.08, z + 0.06, 6, 0); }
    { const z = PIER.z1 - 1.0, x = px(1) + 0.26, yb = Math.max(lo - 0.8, f.sample('height', x, z) + 0.2); for (const dz of [-0.24, 0.24]) K.box(x - 0.04, yb, z + dz - 0.03, x + 0.04, D + 0.9, z + dz + 0.03, 2, r()); for (let y = yb + 0.25; y < D; y += 0.3) K.box(x - 0.025, y, z - 0.24, x + 0.025, y + 0.04, z + 0.24, 2, r()); }
    // lobster traps stacked by the rail near the shore end (two high), a few buoys hung on the rail
    for (let t = 0; t < 9; t++) { const row = t % 5, lay = Math.floor(t / 5), x0 = PIER.x + hw - 0.72, z0 = PIER.z0 + 2.4 + row * 0.95 + lay * 0.45; K.box(x0, D + lay * 0.52, z0, x0 + 0.6, D + 0.5 + lay * 0.52, z0 + 0.88, 4, r()); }
    for (let b = 0; b < 4; b++) { const z = PIER.z0 + 7.5 + b * 0.55, x = px(-1) - 0.12; K.post(x, D + 0.35, z, D + 0.75, 0.1, 0.1, 9, 10, b / 4, true); K.post(x, D + 0.2, z, D + 0.35, 0.02, 0.1, 9, 10, b / 4); K.post(x, D + 0.75, z, D + 1.05, 0.012, 0.012, 5, 5, 0); }
    // a coil of line on the deck
    for (let c = 0; c < 4; c++) K.torus([PIER.x + 0.6, D + 0.025 + c * 0.03, PIER.z1 - 1.3], 0.22 - c * 0.012, 0.014, 5, 'y', 18, 5, 0.5);
    return { P: out.P, polys: out.polys, attribs: { kind: out.kind, seed: out.seed } };
  } });

  // ---- the gangway, in its own frame: hinged at the origin (the pier's end), running down +z to its wheels at its length:
  // aluminium side trusses and rails, a tread of wooden slats with cleats across them, two wheels on an axle at the foot
  // (kind: 3 slat, 6 hinge iron, 8 rubber wheel, 10 aluminium)
  const gangway = g.generate('gangway', { params: { G: P.GANGWAY }, code: ({ params: { G } }: any) => {
    const out = { P: [] as number[], polys: [] as number[][], kind: [] as number[], seed: [] as number[] }, K = kit(out), hw = G.width / 2;
    for (const s of [-1, 1]) {
      K.box(s * hw - 0.03, -0.22, 0, s * hw + 0.03, 0.02, G.length, 10);   // the side channel
      K.box(s * hw - 0.025, 0.98, 0.15, s * hw + 0.025, 1.03, G.length - 0.25, 10);   // the top rail
      K.box(s * hw - 0.02, 0.5, 0.15, s * hw + 0.02, 0.54, G.length - 0.25, 10);   // the mid rail
      for (let z = 0.2; z < G.length - 0.2; z += 1.2) K.box(s * hw - 0.02, 0.0, z, s * hw + 0.02, 1.0, z + 0.04, 10);   // the uprights
      for (let z = 0.2; z + 1.2 < G.length - 0.2; z += 1.2) K.beam([s * hw, 0.02, z + 0.02], [s * hw, 0.98, z + 1.22], 0.025, 0.025, 10);   // the truss diagonals
    }
    for (let z = 0.08; z < G.length - 0.1; z += 0.26) { K.box(-hw + 0.03, -0.03, z, hw - 0.03, 0.02, z + 0.2, 3, (z * 7.3) % 1); K.box(-hw + 0.05, 0.02, z + 0.08, hw - 0.05, 0.045, z + 0.12, 3, 0.9); }
    K.box(-hw, -0.24, -0.1, hw, -0.12, 0.12, 6);   // the hinge
    K.post(-hw + 0.1, -0.32, G.length - 0.15, -0.3, 0.02, 0.02, 6, 6);
    for (const s of [-1, 1]) K.torus([s * (hw - 0.12), -0.3, G.length - 0.15], 0.1, 0.045, 8, 'x', 14, 6);   // the wheels
    K.beam([-hw + 0.05, -0.3, G.length - 0.15], [hw - 0.05, -0.3, G.length - 0.15], 0.03, 0.03, 6);   // the axle
    return { P: out.P, polys: out.polys, attribs: { kind: out.kind, seed: out.seed } };
  } });

  // ---- the float, in its own frame (its deck's top at y = 0, the water at -freeboard): a timber frame on black plastic drums
  // (algae and barnacles at their waterline), a deck of boards, rubbing strakes, tyres hung as fenders on the dinghy's side,
  // galvanised cleats, hoops round the guide pilings (kind: 2 timber, 3 deck board, 6 metal, 7 float drum, 8 rubber)
  const float = g.generate('float', { seed: 9, params: { F: P.FLOAT, CLEATS: P.CLEATS }, code: ({ randf, params: { F, CLEATS } }: any) => {
    const out = { P: [] as number[], polys: [] as number[][], kind: [] as number[], seed: [] as number[] }, K = kit(out), hw = F.w / 2, hl = F.l / 2;
    let q = 0; const r = () => randf(++q);
    // the drums: rows of black cylinders across, half sunk
    for (const sx of [-0.62, 0.62]) for (let z = -hl + 0.6; z < hl - 0.4; z += 1.15) { const yc = -F.freeboard - 0.05; K.beam([sx * hw - 0.42, yc, z], [sx * hw + 0.42, yc, z], 0.56, 0.56, 7); }
    // the frame: rim joists all round, cross joists, then the deck boards with gaps
    for (const s of [-1, 1]) { K.box(s * hw - 0.05, -0.3, -hl, s * hw + 0.05, -0.04, hl, 2, r()); K.box(-hw, -0.3, s * hl - 0.05, hw, -0.04, s * hl + 0.05, 2, r()); }
    for (let z = -hl + 0.9; z < hl - 0.5; z += 1.15) K.box(-hw + 0.05, -0.3, z - 0.04, hw - 0.05, -0.06, z + 0.04, 2, r());
    for (let z = -hl; z < hl - 0.1; z += 0.152) K.box(-hw - 0.04, -0.05, z, hw + 0.04, 0, z + 0.14, 3, r());
    // rubbing strakes (rubber) along the sides and ends; tyres hung on the west side where the dinghy lies
    for (const s of [-1, 1]) { K.box(s * hw - (s > 0 ? 0.02 : 0.1), -0.3, -hl, s * hw + (s < 0 ? 0.02 : 0.1), -0.12, hl, 8); K.box(-hw, -0.3, s * hl - (s > 0 ? 0.02 : 0.1), hw, -0.12, s * hl + (s < 0 ? 0.02 : 0.1), 8); }
    for (const z of [-1.9, 0, 1.9]) K.torus([-hw - 0.2, -0.32, z + 0.1], 0.24, 0.09, 8, 'x', 16, 7);
    for (const [cx, cz] of CLEATS) { const x = cx - F.x, z = cz - F.z; K.box(x - 0.05, 0, z - 0.18, x + 0.05, 0.09, z + 0.18, 6); K.box(x - 0.03, 0, z - 0.05, x + 0.03, 0.07, z + 0.05, 6); }
    for (const [gx, gz] of F.guides) { const x = gx - F.x, z = gz - F.z; for (const s of [-1, 1]) K.box(x - 0.3, -0.15, z + s * 0.28 - 0.03, x + 0.3, 0.05, z + s * 0.28 + 0.03, 6); K.box(x + 0.27, -0.15, z - 0.3, x + 0.33, 0.05, z + 0.3, 6); }
    return { P: out.P, polys: out.polys, attribs: { kind: out.kind, seed: out.seed } };
  } });

  // ---- a lofted hull (shared points: smooth): the outer skin (kind 1), the inside a little in (kind 2), the transom, a
  // gunwale cap (kind 3), thwarts; in the boat's frame, the base line at y = 0, the bow toward +z
  const hullCode = ({ params: { H, extra } }: any) => {
    const out = { P: [] as number[], polys: [] as number[][], kind: [] as number[] }, K = kit(out), NS = 24, NA = 10;
    for (const [kind, inset, flip] of [[1, 0, false], [2, 0.028, true]] as [number, number, boolean][]) {
      for (const side of [-1, 1]) {
        const b = out.P.length / 3;
        for (let i = 0; i <= NS; i++) for (let j = 0; j <= NA; j++) {
          const s = i / NS, p = hullPoint(H, s, j / NA, side), shrink = inset ? Math.max(0, 1 - inset / Math.max(Math.abs(p[0]), 0.03)) : 1;
          out.P.push(p[0] * shrink, p[1] + (inset ? inset * 0.6 : 0), p[2] * (inset ? 1 - inset / H.length : 1)); out.kind.push(kind);
        }
        for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) { const a = b + i * (NA + 1) + j, q = [a, a + NA + 1, a + NA + 2, a + 1]; out.polys.push((side > 0) !== flip ? q : q.slice().reverse()); }
      }
    }
    // the transom: a flat board across the stern between the two skins' first stations
    { const b = out.P.length / 3, NAt = NA; for (let j = 0; j <= NAt; j++) { const p = hullPoint(H, 0, j / NAt, 1); out.P.push(-p[0], p[1], p[2], p[0], p[1], p[2]); out.kind.push(1, 1); } for (let j = 0; j < NAt; j++) out.polys.push([b + j * 2, b + j * 2 + 2, b + j * 2 + 3, b + j * 2 + 1]); }
    // the gunwale cap along the sheer, each side; thwarts across
    for (const side of [-1, 1]) for (let i = 0; i < NS; i++) {
      const s0 = i / NS, s1 = (i + 1) / NS, a = hullPoint(H, s0, 1, side), c = hullPoint(H, s1, 1, side), w = 0.045 * side;
      const b = out.P.length / 3; out.P.push(a[0], a[1] + 0.025, a[2], c[0], c[1] + 0.025, c[2], c[0] - w, c[1] + 0.025, c[2], a[0] - w, a[1] + 0.025, a[2]); out.kind.push(3, 3, 3, 3);
      out.polys.push(side > 0 ? [b, b + 1, b + 2, b + 3] : [b, b + 3, b + 2, b + 1]);
    }
    for (const s of extra.thwarts) { const y = sheer(H, s) - 0.17 * H.depth / 0.52 * (H.depth > 1 ? 0.4 : 1), hb = halfBeam(H, s) * 0.92, z = (s - 0.5) * H.length; K.box(-hb, y - 0.035, z - 0.11, hb, y, z + 0.11, 3); }
    if (extra.house) {   // the lobster boat's wheelhouse: forward of amidships, windows all round, a mast
      const [s0, s1] = extra.house, z0 = (s0 - 0.5) * H.length, z1 = (s1 - 0.5) * H.length, hb = halfBeam(H, (s0 + s1) / 2) * 0.82, y0 = sheer(H, s0) - 0.25, y1 = y0 + 2.1;
      K.box(-hb, y0, z0, hb, y0 + 1.0, z1, 4); K.box(-hb, y0 + 1.0, z0, hb, y1 - 0.15, z1, 5); K.box(-hb - 0.06, y1 - 0.15, z0 - 0.25, hb + 0.06, y1, z1 + 0.06, 4);
      K.post(0, y1, z1 - 0.6, y1 + 2.8, 0.05, 0.03, 6, 6); K.box(-0.9, y1 + 2.2, z1 - 0.65, 0.9, y1 + 2.27, z1 - 0.55, 6);
      K.box(-hb * 1.05, sheer(H, 0.1) - 0.5, (0.04 - 0.5) * H.length, hb * 1.05, sheer(H, 0.1) - 0.42, (s0 - 0.5) * H.length, 2);   // the cockpit sole
    }
    void keel;
    return { P: out.P, polys: out.polys, attribs: { kind: out.kind } };
  };
  const dinghy = g.normal('dinghy', g.generate('dinghy_raw', { params: { H: SKIFF, extra: { thwarts: [0.12, 0.47, 0.78] } }, code: hullCode }), {});
  const boat = g.normal('boat', g.generate('boat_raw', { params: { H: LOBSTER, extra: { thwarts: [], house: [0.52, 0.74] } }, code: hullCode }), {});

  // ---- buoys: a lobsterman's pot buoy (foam, banded in his colours, a stick through it) and a bell buoy (a red steel float,
  // a cage tower, the bell); one each, in their own frames (the page floats the copies)
  const buoys = g.normal('buoys', g.generate('buoys_raw', { code: () => {
    const out = { P: [] as number[], polys: [] as number[][], kind: [] as number[] }, K = kit(out);
    // the pot buoy at the origin, the bell buoy at x = 10 (the page cuts them apart there)
    const spin = (prof: number[][], kind: number, seed: number, dx = 0) => { const b = out.P.length / 3, seg = 14; void seed; for (const [r, y] of prof) for (let c = 0; c < seg; c++) { const a = c / seg * Math.PI * 2; out.P.push(dx + Math.cos(a) * r, y, Math.sin(a) * r); out.kind.push(kind); } for (let i = 0; i + 1 < prof.length; i++) for (let c = 0; c < seg; c++) { const a = b + i * seg + c, d = b + i * seg + (c + 1) % seg; out.polys.push([a, d, d + seg, a + seg]); } };
    spin([[0.01, -0.32], [0.11, -0.28], [0.14, -0.12], [0.14, 0.12], [0.11, 0.26], [0.01, 0.3]], 1, 0);
    K.post(0, 0.28, 0, 0.75, 0.015, 0.012, 6, 6);
    spin([[0.01, -0.9], [0.9, -0.75], [1.0, -0.2], [0.95, 0.3], [0.2, 0.42]], 2, 1, 10);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; K.box(10 + Math.cos(a) * 0.55 - 0.04, 0.35, Math.sin(a) * 0.55 - 0.04, 10 + Math.cos(a) * 0.25 + 0.04, 2.6, Math.sin(a) * 0.25 + 0.04, 2); }
    spin([[0.01, 1.7], [0.24, 1.75], [0.28, 2.05], [0.18, 2.25], [0.01, 2.3]], 3, 1, 10);
    return { P: out.P, polys: out.polys, attribs: { kind: out.kind } };
  } }), {});
  return { trees, treeSpots, conifers, boulders, pier, gangway, float, dinghy, boat, buoys };
}); }

export default graph('ledge-cove-props', g => {
  const p = buildProps(g);
  g.output(p.trees, p.treeSpots, p.boulders, p.pier, p.gangway, p.float, p.dinghy, p.boat, p.buoys, ...Object.values(p.conifers).flatMap((c: any) => [c.wood, c.cards]));
  g.assert('woods', p.trees, { expect: ['prims > 8000'], values: ['prims', 'bbox.size'] });
  g.assert('near_spots', p.treeSpots, { expect: ['points > 40'], values: ['points'] });
  g.assert('conifer_cards', p.conifers.fir_a.cards, { expect: ['points > 300'], values: ['points'] });
  g.assert('boulders_on_the_shore', p.boulders, { expect: ['prims > 5000'], values: ['prims', 'bbox.min.y'] });
  g.assert('pier_and_float', g.merge('dock_all', [p.pier, p.float, p.gangway]), { expect: ['prims > 400'], values: ['prims'] });
  g.assert('dinghy_size', p.dinghy, { expect: ['approx(bbox.size.z, 3.2, 0.05)', 'approx(bbox.size.x, 1.25, 0.08)'], values: ['bbox.size'] });
});
