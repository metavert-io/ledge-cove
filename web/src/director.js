// The cove, directed: a camera flying a path through keyframes (where it is, what it looks at), events at set times (the tide
// sped up and slowed, the gale building, the light changing, lightning) and a caption for each part saying what is being
// simulated. Ends by handing the camera back to the viewer. The camera never goes below a hand's breadth over ground or water.
import * as THREE from 'three/webgpu';
import { GALE_TIDE, GALE_STORM } from './pierzone.js';

const KEYS = [
  [0, [-34, 42, -40], [10, 0, 25]],
  [8, [40, 15, -10], [14, 0, 30]],
  [15, [30, 2.9, 6], [8, 0, 34]],
  [22, [-21, 9.0, 15], [-31, -0.5, 28]],
  [30, [-25, 5.6, 21], [-31, -0.8, 29]],
  [36, [15.5, 1.8, 23.5], [18.5, 0.4, 28]],
  [43, [20.4, 6.2, 15.0], [18.4, 0.3, 27.5]],
  [50, [2, 9.5, -6], [10, 1, 30]],
  // (cuts, each under a dip to black: the same key twice either side of it, so the path holds still into it and out of it)
  [53.43, [3.5, 9.0, -4.8], [10, 1, 30]], [53.44, [3.5, 9.0, -4.8], [10, 1, 30]],
  // (the gale's biggest sets, baked: round the pier's outer piling, over the stack, up the gully)
  [53.45, [26.6, 3.5, 9.6], [21.3, 1.3, 14]], [53.46, [26.6, 3.5, 9.6], [21.3, 1.3, 14]],
  [59.23, [25.6, 3.1, 10.4], [21.3, 1.2, 14]], [59.24, [25.6, 3.1, 10.4], [21.3, 1.2, 14]],
  // (then the stack and the gully as the cove's own water and spray draw them, the 3D runs there kept for ?sets=stack|gully)
  [59.25, [-4.0, 4.0, 44.5], [-12.5, 1.5, 35.5]], [59.26, [-4.0, 4.0, 44.5], [-12.5, 1.5, 35.5]],
  [62.78, [-5.0, 3.8, 43.2], [-12.5, 1.5, 35.5]], [62.79, [-5.0, 3.8, 43.2], [-12.5, 1.5, 35.5]],
  [62.8, [-21.2, 7.5, 38], [-21.4, 0, 24]], [62.81, [-21.2, 7.5, 38], [-21.4, 0, 24]],
  [66.5, [-21.0, 8.5, 36.0], [-21.4, 0, 24]],
  // (up and away over the cove, well clear of the headland)
  [69.5, [-16, 22, 40], [2, 0, 24]],
  [77, [16, 30, 74], [9, 0, 16]],
];
const CAPTIONS = [
  [0, 12, 'Ledge Cove', 'A small rocky cove at the turn of the tide. The sea, the tide and the boats are simulated live in your browser.'],
  [12, 22, 'The sea', 'Wind waves and a long swell from offshore run in over the granite, break, and wash back.'],
  [22, 33, 'The tide', 'Hours pass in seconds: the tide falls, the rockweed drops onto the rock, the pools keep their water.'],
  [33, 45, 'The float', 'The float rides the tide up its pilings; the dinghy rides the waves on its two lines.'],
  [45, 66.5, 'A gale', 'The wind rises and the sea builds; the biggest sets break round the pier\'s pilings in 3D water, over the stack and up the gully.'],
  [66.5, 77, 'Made with Daedala', 'Ocean, tides and surf, 3D water, floating boats on lines, seaweed: solvers written for this cove.'],
];
const CLEAR = 0.45;
const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
function at(T, which) {
  let i = 0; while (i + 1 < KEYS.length && KEYS[i + 1][0] <= T) i++;
  if (i >= KEYS.length - 1) return KEYS[KEYS.length - 1][which].slice();
  const k = j => KEYS[Math.max(0, Math.min(KEYS.length - 1, j))][which], a = KEYS[i][0], b = KEYS[i + 1][0], s = (T - a) / (b - a), e = s * s * (3 - 2 * s) * 0.35 + s * 0.65;
  return [0, 1, 2].map(c => cr(k(i - 1)[c], k(i)[c], k(i + 1)[c], k(i + 2)[c], e));
}

export function createDirector({ camera, controls, hooks }) {
  let flashes = [];
  const lightning = (near = 0.6) => { const t = performance.now() / 1000; flashes.push(...[[0, 1.2], [0.08, 0.2], [0.16, 1.6], [0.26, 0.4], [0.36, 0.9]].map(([d, k]) => [t + d, k * near])); hooks.thunder?.(near, 0.8 + (1 - near) * 3); };
  const EVENTS = [
    [0, () => { hooks.light('golden'); hooks.storm(0.12); hooks.rain(0); hooks.fog(0.2); hooks.tideSpeed(240); hooks.tide(0.18); }],
    [20, () => { hooks.tide(0.3); hooks.tideSpeed(1100); }],   // (no faster: the water on the ledges has to keep up with the sea as it drains)
    [30, () => { hooks.tideSpeed(240); }],
    [33, () => { hooks.tide(0.8); hooks.tideSpeed(900); }],
    [42, () => { hooks.tideSpeed(240); hooks.storm(0.4); hooks.fog(0.4); }],
    [46, () => { hooks.light('storm'); hooks.storm(0.75); hooks.rain(2); hooks.fog(0.55); }],
    [49, () => { hooks.tide(GALE_TIDE); hooks.tideSpeed(0); }],   // (the tide held where the gale's sets were baked)
    [52, () => { hooks.storm(GALE_STORM); hooks.rain(3); lightning(0.8); }],
    [53.2, () => { hooks.cut(0.5); }],
    [53.45, () => { hooks.sets('pier'); }],
    [59.0, () => { hooks.cut(0.5); }],
    [59.25, () => { hooks.sets(null); }],
    [62.55, () => { hooks.cut(0.5); }],
    [66.5, () => { hooks.tideSpeed(240); lightning(0.5); }],
    [69, () => { hooks.storm(0.45); hooks.rain(1); hooks.fog(0.08); }],
  ];
  const END = KEYS[KEYS.length - 1][0], capEl = document.getElementById('caption');
  let t0 = 0, active = false, fired = new Set(), onEnd = null;
  return {
    get active() { return active; },
    lightning,
    play(done) { t0 = performance.now() / 1000; active = true; fired = new Set(); onEnd = done; controls.enabled = false; },
    stop() { if (!active) return; active = false; controls.enabled = true; controls.lookAt(new THREE.Vector3(...at(END, 2))); capEl.classList.remove('on'); onEnd?.(); },
    step(now) {
      let k = 0; flashes = flashes.filter(([t, v]) => { if (now >= t && now < t + 0.09) k = Math.max(k, v); return now < t + 0.09; });
      hooks.flash(k);
      if (!active) return;
      const T = now - t0;
      for (const [t, fn] of EVENTS) if (T >= t && !fired.has(t)) { fired.add(t); fn(); }
      const p = at(T, 1), q = at(T, 2);
      p[1] = Math.max(p[1], hooks.groundAt(p[0], p[2]) + CLEAR);
      camera.position.set(...p); camera.lookAt(...q);
      const cap = CAPTIONS.find(([a, b]) => T >= a && T < b);
      if (cap) { if (capEl.dataset.k !== String(cap[0])) { capEl.dataset.k = cap[0]; capEl.innerHTML = `<div class="t">${cap[2]}</div><div class="s">${cap[3]}</div>`; } capEl.classList.add('on'); } else capEl.classList.remove('on');
      if (T > END) this.stop();
    },
  };
}
