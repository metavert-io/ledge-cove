// The shore: one height function for the land and the sea floor, laid on two grids: the land as drawn (0.5 m, wide) and the
// patch where the shallow water runs (0.25 m). Granite: whaleback ledges smoothed by the ice and stretched along its flow,
// broken into slabs along joint planes and cracked; tide pools hollowed where the tide covers the ledges twice a day; a cobble
// beach at the head of the cove with a storm berm at the top; spruce on the land above. Checked: the cove floods and drains,
// the float has water under it at low tide, pools hold water.
import { graph } from 'daedala';
import * as P from './plan.ts';

// the height of the ground at x, z (metres; 0 = mean sea level), and how much of it is rock, beach and pool
const shoreCode = ({ n, x, z, height, rock, beach, pool, crevice, noise, fbm, cellular, smooth, randf, params: { tide, F } }: any) => {
  const box = (X: number, Z: number, x0: number, x1: number, z0: number, z1: number, e: number) => smooth(x0 - e, x0 + e, X) * smooth(x1 + e, x1 - e, X) * smooth(z0 - e, z0 + e, Z) * smooth(z1 + e, z1 - e, Z);
  for (let i = 0; i < n; i++) {
    const X = x[i], Z = z[i];
    // the points: the west one runs far out to sea, the east one (the pier's ledge) ends in deep water off the pier's end
    const west = smooth(-8, -30, X) * (1 - smooth(-70, -95, X)), east = smooth(12, 22, X) * (1 - smooth(36, 52, X)) * (1 - smooth(2, 14, Z));
    const coveB = Math.exp(-(((X - 3) / 10) ** 2)) * (1 - west);
    const bend = fbm(X * 0.02, 3, Z * 0.02, 3) * 18;   // the shoreline wanders
    const zz = Z - 30 * west - 8 * east + 11 * coveB + bend * 0.3;
    // across the shore: land about 6 m up, the shore's slope, the floor falling away out to sea
    let h = 6.3 - 7.6 * smooth(-22, 10, zz) - 7.5 * smooth(6, 62, zz) + 1.2 * fbm(X * 0.012, 7, Z * 0.012, 3);
    // granite: whalebacks along the ice's flow (north to south), lumps, sheets stepped along their joints
    let rk = Math.min(1, Math.max(0, 1 - coveB * 1.3 * smooth(-3.5, -2, h) * (1 - smooth(3, 4, h)))) * (1 - smooth(-6, -9, h));
    const whale = fbm(X * 0.065, 11, Z * 0.022, 4) * 3.2, lump = fbm(X * 0.22, 13, Z * 0.19, 3) * 0.9;
    let r = h + (whale + lump) * rk;
    // (the sheets' steps: on the ledges above low water only, their risers wandering and rounded, not contour-straight walls)
    const s = 0.7, t = (r + 0.35 * fbm(X * 0.3, 63, Z * 0.3, 2)) / s, f = t - Math.floor(t), stepped = s * (Math.floor(t) + smooth(0.62, 0.98, f)) - 0.35 * fbm(X * 0.3, 63, Z * 0.3, 2);
    r += (stepped - r) * 0.45 * rk * smooth(-1.8, -0.8, r);
    let hollow = 0;

    // ---- the west headland, built: a terrace of benches stepping down to the sea with tide pools on them; a gully the waves
    // run up between it and a jointed ridge; a big rock off the ridge's end
    const wob = fbm(X * 0.12, 31, Z * 0.12, 3), mT = box(X + wob * 4.5, Z + fbm(X * 0.11, 33, Z * 0.09, 3) * 5.5, -37, -23.2, 16.5, 31.2, 0.5);   // the terrace (its edges ragged)
    if (mT > 0) {
      // four benches, 3.5 m deep, each 0.5 m below the one behind it (risers sharp), tilting a little seaward
      // (the risers wander, and break along the joints into blocks: each block's edge a little in or out)
      const [jb1, , jid] = cellular(X * 0.45, 9, Z * 0.45);
      const Zw = Z + 1.3 * fbm(X * 0.11, 35, Z * 0.05, 3) + 0.35 * fbm(X * 0.9, 37, Z * 0.9, 2) + (((jid ?? 0) * 0.618) % 1 - 0.5) * 0.7 + 0.12 * jb1;
      const k = Math.max(0, Math.min(3, Math.floor((Zw - 17) / 3.5))), zIn = Zw - 17 - k * 3.5;
      let bench = 1.6 - 0.5 * k - 0.04 * zIn + 0.08 * fbm(X * 0.4, 3, Z * 0.4, 2);
      const riser = smooth(2.85, 3.5, zIn) * (k < 3 ? 0.5 + 0.25 * fbm(X * 0.2, 39 + k, 0, 2) : 2.6) + 0.12 * smooth(2.5, 3.2, zIn) * fbm(X * 1.3, 41, Z * 1.3, 2);   // (its lip rounded and chipped)   // the bench's front edge falls to the next (the last to the floor), higher here, lower there
      bench -= riser;
      // its pools: two or three on each bench, oval, 0.5 to 0.9 m deep with steep sides, each spilling seaward through a notch
      // over the riser into the bench below (or the sea): the notch is what holds the pool's level
      for (let j = 0; j < 3; j++) {
        const id = k * 7 + j, cx = -35 + j * 4.1 + (k % 2) * 1.4 + (randf(id) - 0.5) * 2.2, cz = 17 + k * 3.5 + 1.5 + (randf(id + 50) - 0.5) * 0.9;
        const rx = 0.7 + randf(id + 90) * 1.3, rz = 0.6 + randf(id + 130) * 0.55, dep = 0.45 + randf(id + 170) * 0.5, an = (randf(id + 210) - 0.5) * 1.4;
        if ((k === 0 && j === 2) || randf(id + 250) < 0.15) continue;   // (room for the path down; some benches bare)
        const px = (X - cx) * Math.cos(an) + (Z - cz) * Math.sin(an), pz = -(X - cx) * Math.sin(an) + (Z - cz) * Math.cos(an);
        const d = Math.hypot(px / rx, pz / rz) + 0.38 * (noise(X * 0.9, k + j, Z * 0.9) - 0.5) + 0.16 * (noise(X * 2.6, j, Z * 2.6) - 0.5) + 0.06 * (noise(X * 7, j + 3, Z * 7) - 0.5);   // (a hollow worn along joints: lobed, its rim broken)
        const bowl = dep * smooth(1.0, 0.62, d) * (0.8 + 0.2 * smooth(0.62, 0.1, d)) * (1 + 0.15 * fbm(X * 1.1, 43, Z * 1.1, 2));
        // the notch: a slot 0.4 m wide from the pool's seaward rim to the riser, 0.12 m below the bench
        const slot = smooth(0.28, 0.16, Math.abs(X - cx - 0.3)) * smooth(cz + rz * 0.6, cz + rz * 0.9, Z) * smooth(17 + (k + 1) * 3.5 + 0.1, 17 + (k + 1) * 3.5 - 0.2, Z);
        hollow = Math.max(hollow, bowl * mT);
        bench -= Math.max(bowl, slot * 0.12 * smooth(0.9, 1.05, d));
      }
      r = r * (1 - mT) + bench * mT; rk = Math.max(rk, mT);
    }
    // the gully: from the sea (z 36, 3.4 m wide, its floor 2.8 m under) up into the headland (z 16.5, under a metre wide, its
    // floor 1.9 m up): the waves funnel into it, climb it and spout at its head
    const gz = Math.min(1, Math.max(0, (Z - 16.5) / 19.5)), gcx = -21 + 0.12 * (Z - 25) + 0.25 * fbm(Z * 0.3, 5, 0, 2), gw = 0.45 + 1.25 * gz;
    const ridge = box(X + fbm(X * 0.13, 41, Z * 0.13, 3) * 3.5, Z + fbm(X * 0.12, 43, Z * 0.12, 3) * 4.5, -19.5, -12.5, 15.5, 31.5, 0.6);   // the jointed ridge east of the gully
    if (ridge > 0) {
      // blocks: the ridge's top stepping down seaward by joints, 2 m up at the land to 0.3 m at its end
      const u = X * 0.94 + Z * 0.34, v = -X * 0.34 + Z * 0.94, bu = Math.floor(u / 2.6), bv = Math.floor(v / 3.1);
      const top = 2.1 - 0.12 * (Z - 15.5) + (randf(bu * 31 + bv) - 0.5) * 0.5 + 0.15 * fbm(X * 0.5, 9, Z * 0.5, 2);
      r = r * (1 - ridge) + Math.max(r, top) * ridge; rk = Math.max(rk, ridge);
    }
    if (Z > 15.5 && Z < 37) {
      const across = Math.abs(X - gcx) / gw, floor = 1.9 - 4.7 * gz + 0.12 * fbm(X * 0.8, 2, Z * 0.8, 2);
      const inG = smooth(1.15, 0.9, across) * smooth(15.6, 16.6, Z);
      // its walls: the headland's rock on either side, at least a metre over the floor
      const near = smooth(2.9, 2.4, across * gw) * smooth(32.5, 30.8, Z);   // (within a couple of metres of it, on the headland)
      const wallH = floor + 1.2 * smooth(0.95, 1.5, across), wk = near * smooth(15.5, 16.8, Z);   // (fading in at the gully's head: no step)
      if (wk > 0) r = Math.max(r, r + (wallH - r) * wk);
      r = r * (1 - inG) + Math.min(r, floor) * inG; rk = Math.max(rk, smooth(3, 1.2, across) * smooth(37, 33, Z));
    }
    // the big rock: a granite stack off the ridge's end, two blocks split by a joint, their tops sloping sheets, their sea faces
    // sheer; 2.6 to 3.3 m up (a gale's crests at high water break right over it and pour off)
    for (const [bx, bz, ra, rb, rot, top, tilt] of [[-13.2, 34.0, 3.0, 2.0, 0.55, 2.9, 0.22], [-10.6, 35.6, 1.8, 1.4, -0.3, 2.3, 0.3]] as number[][]) {
      const ax = (X - bx) * Math.cos(rot) - (Z - bz) * Math.sin(rot), az = (X - bx) * Math.sin(rot) + (Z - bz) * Math.cos(rot);
      const d = Math.hypot(ax / ra, az / rb) + 0.28 * (fbm(X * 0.35, 6 + bx, Z * 0.35, 3)) + 0.06 * (noise(X * 2.2, 8, Z * 2.2) - 0.5);
      if (d < 1.5) {
        const crest = top - tilt * (Z - bz) + 0.15 * fbm(X * 0.8, 6, Z * 0.8, 2) - 0.5 * smooth(0.7, 1.0, d), wall = smooth(1.08, 0.95, d);
        r = r * (1 - wall) + Math.max(r, crest) * wall; rk = Math.max(rk, smooth(1.5, 1.0, d));
      }
    }
    // a boulder field at the foot of the headland, below the tide: rounded granite the water runs between
    const fieldB = smooth(-15, -12.5, X) * smooth(1, -1.5, X) * smooth(2, 4.5, Z) * smooth(21, 18.5, Z);   // (fading out at its edges: no boulder cut off)
    if (fieldB > 0) {
      const cs = 1.9, ci = Math.floor(X / cs), cj = Math.floor(Z / cs);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const id = (ci + a) * 977 + (cj + b) * 131;
        if (randf(id) > 0.72) continue;
        const bx = (ci + a + 0.2 + 0.6 * randf(id + 1)) * cs, bz = (cj + b + 0.2 + 0.6 * randf(id + 2)) * cs, br = 0.45 + 0.85 * randf(id + 3) ** 1.5;
        const dd = Math.hypot((X - bx) / br, (Z - bz) / (br * (0.75 + 0.4 * randf(id + 4))));
        if (dd < 1) { const top = h + (0.25 + br * (0.55 + 0.35 * randf(id + 5)) * Math.sqrt(1 - dd * dd)) * fieldB; if (top > r) { r = top; rk = Math.max(rk, fieldB); } }
      }
    }
    // the cove's floor is not smooth: knobs of ledge and scattered boulders on it, so a swell crossing it bends and breaks in
    // pieces instead of in one straight line
    {
      const floor = smooth(-0.8, -1.6, h) * smooth(-6.5, -4.5, h) * smooth(-8, -4, X) * smooth(16, 11, X) * smooth(2, 5, Z) * smooth(30, 24, Z);   // (the west half: the sea still reaches the pier)
      if (floor > 0) {
        r += Math.max(0, fbm(X * 0.22, 51, Z * 0.22, 3) - 0.04) * 1.9 * floor + Math.max(0, fbm(X * 0.7, 53, Z * 0.7, 2) - 0.1) * 0.5 * floor;
        const cs = 3.1, ci = Math.floor(X / cs), cj = Math.floor(Z / cs);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const id = (ci + a) * 613 + (cj + b) * 389 + 7;
          if (randf(id) > 0.4) continue;
          const bx = (ci + a + 0.2 + 0.6 * randf(id + 1)) * cs, bz = (cj + b + 0.2 + 0.6 * randf(id + 2)) * cs, br = 0.5 + 0.9 * randf(id + 3);
          const dd = Math.hypot((X - bx) / br, (Z - bz) / (br * (0.7 + 0.5 * randf(id + 4))));
          if (dd < 1) r = Math.max(r, h + br * (0.5 + 0.4 * randf(id + 5)) * Math.sqrt(1 - dd * dd) * floor);
        }
        rk = Math.max(rk, floor * 0.8);
      }
    }
    // joints everywhere in the rock: two sets of cracks (0.3 to 0.4 m wide, as deep as half a metre) the swash runs up and
    // drains through, and the cellular fracture between them
    const u = X * 0.906 + Z * 0.423 + 0.9 * fbm(X * 0.05, 17, Z * 0.05, 2), v2 = -X * 0.423 + Z * 0.906 + 1.2 * fbm(X * 0.04, 19, Z * 0.04, 2);
    const j1 = Math.abs(((u / 4.3) % 1 + 1) % 1 - 0.5) * 4.3, j2 = Math.abs(((v2 / 5.7) % 1 + 1) % 1 - 0.5) * 5.7;
    const open1 = smooth(0.35, 0.5, noise(u * 0.02, 3, v2 * 0.25)), open2 = smooth(0.45, 0.58, noise(X * 0.15, 1, Z * 0.15));   // (some joints open, some tight)
    const crack = Math.max(smooth(1.98, 2.0, j1) * open1, smooth(2.68, 2.72, j2) * open2);
    const [d1, d2] = cellular(X * 0.16, 0, Z * 0.16), edge = d2 - d1;
    const ledgeBand = smooth(-2.2, -1.2, r) * (1 - 0.8 * mT);   // (open on the ledges; silted and weed-grown below low water)
    const cut = (0.5 * crack + 0.3 * (1 - smooth(0, 0.14, edge))) * rk * ledgeBand;
    r -= cut;
    // the rock's own roughness: knobs and hollows a hand to an arm across (so no slope is a smooth sheet)
    r += rk * smooth(-3.5, -2, r) * (0.11 * fbm(X * 1.5, 61, Z * 1.5, 3) + 0.05 * fbm(X * 3.3, 62, Z * 3.3, 2));
    // tide pools elsewhere on the ledges: hollows where the tide covers and uncovers them
    const band = smooth(-1.5, -0.8, r) * (1 - smooth(1.1, 1.7, r)), q = fbm(X * 0.19, 21, Z * 0.19, 3);
    const hol2 = 0.75 * smooth(0.22, 0.3, q) * band * rk * (1 - mT) * (1 - ridge);
    r -= hol2; hollow = Math.max(hollow, hol2);
    // the cobble beach: a concave slope, cobbles, the storm berm a ridge at the top of the tides
    const bb = Math.min(1, coveB * 1.5) * smooth(-3.2, -2.2, h) * (1 - smooth(2.6, 3.4, h)) * (1 - mT);
    const b = h + 0.06 * (noise(X * 2.1, 3, Z * 2.1) - 0.5) + 0.35 * Math.exp(-(((h - 1.9) / 0.45) ** 2));
    // the float's berth stays deep
    const berth = box(X, Z, F.x - 4.5, F.x + 3, F.z - 5, F.z + 5, 1.5);
    height[i] = Math.min(r * (1 - bb) + b * bb, -3.2 + 9 * (1 - berth));
    rock[i] = Math.min(1, rk) * (1 - bb); beach[i] = bb; pool[i] = hollow; crevice[i] = Math.min(1, cut / 0.35) * (1 - bb);   // (cracks: dark, damp, weedy)
  }
};

export function buildShore(g: any) { return g.once('shore', () => {
  const land0 = g.heightfield('land_cells', { size: P.LAND.size, center: P.LAND.center, dx: P.LAND.dx, layers: { height: 0 } });
  const land = g.fieldwrangle('land', land0, { writes: ['height', 'rock', 'beach', 'pool', 'crevice'], params: { tide: P.TIDE.range, F: P.FLOAT }, seed: 7, code: shoreCode });
  const W = P.WATER, wsz = [W.x1 - W.x0, W.z1 - W.z0], wc = [(W.x0 + W.x1) / 2, (W.z0 + W.z1) / 2];
  const bed0 = g.heightfield('water_cells', { size: wsz, center: wc, dx: W.dx, layers: { height: 0 } });
  const bedShaped = g.fieldwrangle('water_bed', bed0, { writes: ['height', 'rock', 'beach', 'pool', 'crevice'], params: { tide: P.TIDE.range, F: P.FLOAT }, seed: 7, code: shoreCode });
  // the sea's band: along the open edges (the south edge, and the sides where the floor is under water), fading inward
  const bed = g.fieldwrangle('water_sea', bedShaped, { reads: ['height'], writes: ['sea', 'water'], params: { W },
    code: ({ n, x, z, height, sea, water, smooth, params: { W } }: any) => {
      for (let i = 0; i < n; i++) {
        const south = smooth(W.z1 - W.band, W.z1, z[i]), deep = smooth(-0.5, -2, height[i]);
        const west = smooth(W.x0 + W.band, W.x0, x[i]) * deep, east = smooth(W.x1 - W.band, W.x1, x[i]) * deep;
        sea[i] = Math.max(south, west, east); water[i] = Math.max(0 - height[i], 0);
      }
    } });
  return { land, bed };
}); }

export default graph('ledge-cove-shore', g => {
  const { land, bed } = buildShore(g);
  g.output(land, bed);
  g.assert('shore_shape', land, { expect: ['fields.terrain.layers.height.max > 4', 'fields.terrain.layers.height.min < -6', 'fields.terrain.layers.rock.mean > 0.3', 'fields.terrain.layers.beach.max > 0.8', 'fields.terrain.layers.pool.max > 0.3'], values: ['fields.terrain.layers.height.min', 'fields.terrain.layers.height.max', 'fields.terrain.layers.rock.mean', 'fields.terrain.layers.pool.max'] });
  // the float rides in water deep enough at the lowest tide (1.6 m below mean) for itself and the dinghy
  g.assert('water_at_the_float', g.sample('float_depth', bed, { positions: [[P.FLOAT.x, P.FLOAT.z], [P.FLOAT.x - 2.4, P.FLOAT.z]], layers: ['height'] }), { expect: 'point.height.max < -2.6', values: ['point.height.max'] });
  // the terrace's pools are real: the tide falls from high water to low (here in 30 s) and they keep their water; the benches
  // round them drain (water leaves the pools only down to their notches)
  const full = g.fieldwrangle('high_water', bed, { reads: ['height'], writes: ['water'], code: ({ n, height, water }: any) => { for (let i = 0; i < n; i++) water[i] = Math.max(1.6 - height[i], 0); } });
  const ebb = g.shallow('ebb', full, { seconds: 30, manning: 0.03, sea: { layer: 'sea', level: 0, tide: [P.TIDE.range, 60], phase: 15, rate: 3 } });
  const kept = g.fieldwrangle('pools_kept', ebb, { reads: ['water', 'pool', 'height'], writes: ['kept'], code: ({ n, x, z, water, pool, height, kept, detail }: any) => {
    let pd = 0, pn = 0, dry = 0, bd = 0, bn = 0;
    for (let i = 0; i < n; i++) {
      kept[i] = 0; const terrace = x[i] < -24.5 && x[i] > -35 && z[i] > 18 && z[i] < 30;
      if (terrace && pool[i] > 0.4) { pd += water[i]; pn++; if (water[i] < 0.05) dry++; kept[i] = water[i]; }
      if (terrace && pool[i] < 0.02 && height[i] > -1.0) { bd += water[i]; bn++; }
    }
    detail.pools = { cells: pn, meanDepth: pd / pn, dryShare: dry / pn, benchMeanDepth: bd / bn };
  } });
  g.assert('pools_keep_their_water', kept, { expect: ['detail.pools.meanDepth > 0.2', 'detail.pools.dryShare < 0.15', 'detail.pools.benchMeanDepth < 0.03', 'approx(detail.shallow.sea.levelEnd, -1.6, 0.01)'], values: ['detail.pools', 'detail.shallow.sea.levelEnd'] });
  g.assert('sea_band', bed, { expect: ['fields.terrain.layers.sea.max > 0.99', 'fields.terrain.layers.sea.mean > 0.05', 'fields.terrain.layers.sea.mean < 0.3'], values: ['fields.terrain.layers.sea.mean'] });
});
