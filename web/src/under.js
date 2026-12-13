// Under the water, with Daedala's medium (green, cold coastal water, light lost by wavelength) and caustics: when the camera
// is below the surface, what it sees is dimmed and tinted by the water between (a screen pass), with light shafts down through
// it shadowed by the waves; the surface from below shows Snell's window (the sky in a bright circle overhead) and, outside it,
// the water mirrored; the sun on the rocks and the bottom is broken into a moving net by the waves (caustics); motes drift in
// it. Above the water none of it is drawn.
import * as THREE from 'three/webgpu';
import { createMedium } from 'daedala/solvers/medium';
import { createCaustics } from 'daedala/solvers/caustics';
import { Fn, vec2, vec3, vec4, float, uniform, sin, cos, max, mix, smoothstep, positionWorld, cubeTexture, normalize, instancedArray, instanceIndex, hash, fract, uv, length, cameraPosition, screenUV, getViewPosition, If, min, pow } from 'three/tsl';

export function createUnder(renderer, { envTexture, sun }) {
  // (cold coastal water in summer: green, the bottom and the pilings plain at a few metres, gone by ten; the water's own glow kept
  // low so what is in it keeps its contrast)
  const medium = createMedium({ type: { chl: 0.5, cdom: 0.05, particles: 0.08, mineral: 0.12 }, level: 0, sunDir: sun.clone(), maxDistance: 120, bodyGain: 0.2, shaftGain: 1.7 });
  const U = { under: uniform(0), time: uniform(0), ripple: uniform(0.35) };
  // the caustics' surface: short ripples on an 8 m tile (they make the net; the long swell only carries it)
  const waves = [[1, 0, 0.012, 0.0], [0, 1, 0.01, 1.3], [1, 1, 0.008, 2.1], [2, -1, 0.006, 0.7], [-1, 2, 0.006, 3.0], [3, 1, 0.004, 4.4], [1, -3, 0.004, 5.1]];
  const height = xz => waves.reduce((acc, [a, b, amp, ph]) => {
    const k = vec2(a, b).mul(2 * Math.PI / 8), w = Math.sqrt(9.81 * Math.hypot(a, b) * 2 * Math.PI / 8);
    return acc.add(sin(xz.dot(k).sub(U.time.mul(w)).add(ph)).mul(amp * 1.6).mul(U.ripple));
  }, float(0));
  const caustics = createCaustics(renderer, { height, tile: 8, origin: [0, 0], res: 192, rays: 2, depths: [0.5, 1.5, 3, 6, 12], sun: [sun.x, sun.y, sun.z], level: 0, fade: 12 });
  // the sun on a surface under the water: dimmed by the depth it went down through, gathered and spread by the waves
  // (the net sharpened a little: its bright lines brighter, the gaps between them darker)
  const sunOn = p => medium.sunGain(p).mul(pow(caustics.node(p).max(vec3(0)), vec3(1.6))).mul(smoothstep(0.05, -0.3, p.y.sub(medium.U.level)));
  // the surface from below
  const fromBelow = n => {
    const view = normalize(positionWorld.sub(cameraPosition));
    return medium.surfaceFromBelow({ normal: n, view, sky: d => cubeTexture(envTexture, d).rgb.mul(1.7), below: () => medium.body(float(4)).mul(medium.U.bodyLight).mul(0.55) });
  };
  // motes: specks of plankton and silt round the camera, only when it is under
  const MOTES = 2500, box = 7, seed = instancedArray(Float32Array.from({ length: MOTES * 3 }, () => Math.random()), 'vec3').toReadOnly();
  const mm = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const s = seed.element(instanceIndex), drift = vec3(sin(U.time.mul(0.13).add(s.x.mul(40))), cos(U.time.mul(0.11).add(s.y.mul(40))), sin(U.time.mul(0.09).add(s.z.mul(40)))).mul(0.3);
  const local = fract(s.add(cameraPosition.div(box * 2)).negate()).sub(0.5).mul(box * 2);   // wrapped round the camera
  mm.positionNode = cameraPosition.add(local).add(drift);
  mm.scaleNode = float(0.012).add(hash(instanceIndex).mul(0.02));
  mm.colorNode = vec3(0.75, 0.82, 0.7);
  mm.opacityNode = smoothstep(0.5, 0.2, length(uv().sub(0.5))).mul(U.under).mul(smoothstep(box, box * 0.4, length(local))).mul(0.55);
  const motes = new THREE.Sprite(mm); motes.count = MOTES; motes.frustumCulled = false; motes.name = 'motes'; motes.renderOrder = 9;
  return {
    medium, caustics, U, sunOn, fromBelow, motes,
    // each frame: the surface's level where the camera is, the sun, the waves' strength
    step(dt, camera, level, sunDir, sunColor, storm) {
      U.time.value += dt; medium.U.level.value = level; caustics.U.level.value = level;
      medium.U.sunDir.value.copy(sunDir); caustics.U.sun.value.copy(sunDir); medium.U.sunColor.value.copy(sunColor);
      U.ripple.value = 0.35 + storm * 1.2;
      U.under.value = camera.position.y < level - 0.02 ? 1 : 0;
      medium.setCamera(camera);
      caustics.update();
    },
    // the screen pass: the picture through the water, with the light shafts, when under (above, the picture as it was)
    post(color, depthTex) {
      const c = medium.cam;
      // (a branch on a uniform: above the water none of this runs)
      return Fn(() => {
        const out = vec3(color).toVar();
        If(U.under.greaterThan(0.5), () => {
          const d = depthTex.sample(screenUV).r, vp = getViewPosition(screenUV, d, c.projInv), wp0 = c.world.mul(vec4(vp, 1)).xyz;
          // (nothing there, or far: taken 60 m out, past what can be seen, so looking down the water darkens by degrees and the
          // horizon is not a line)
          const toP = wp0.sub(c.pos), wp = c.pos.add(toP.div(max(length(toP), 1e-3)).mul(min(length(toP), 60)));
          out.assign(medium.fog(color, wp, c.pos, U.under.greaterThan(0.5)).add(medium.shafts({ depth: depthTex, light: q => caustics.node(q), steps: 14, maxDistance: 35 })));
        });
        return out;
      })();
    },
  };
}
