// The sky at dusk over a cold northern bay: a sun just down in the south-west behind broken cloud, the light warm under the
// cloud and grey-blue above; a gale fills it in and darkens it. Drawn on a dome round the camera; the same sky, rendered into
// a cube now and then, is what the water and the wet rock reflect.
import * as THREE from 'three/webgpu';
import { Fn, positionLocal, normalize, vec2, vec3, float, mix, max, dot, pow, smoothstep, uniform, time, mx_fractal_noise_float, clamp, exp } from 'three/tsl';

export const SUN = new THREE.Vector3(-0.62, 0.075, 0.78).normalize();

export function createSky() {
  const U = { storm: uniform(0), fog: uniform(new THREE.Color(0x8b8f94)), sun: uniform(SUN.clone()), flash: uniform(0),
    zenith: uniform(new THREE.Color(0.07, 0.1, 0.15)), horizon: uniform(new THREE.Color(0.62, 0.52, 0.46)), glow: uniform(new THREE.Color(1.0, 0.55, 0.26)), glowSize: uniform(6),
    cover: uniform(0.42), cloudLit: uniform(new THREE.Color(0.85, 0.48, 0.28)), cloudDark: uniform(new THREE.Color(0.16, 0.17, 0.19)), sunDisc: uniform(1.6) };
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  m.colorNode = Fn(() => {
    const d = normalize(positionLocal), up = max(d.y, 0), sunD = max(dot(d, U.sun), 0);
    // the clear-ish sky: deep slate overhead, a warm haze toward the horizon, warmest round the sun
    const zenith = mix(U.zenith, vec3(0.15, 0.16, 0.18), U.storm), horizon = mix(U.horizon, vec3(0.32, 0.34, 0.36), U.storm);
    let sky = mix(horizon, zenith, pow(up, 0.45));
    const glow = U.glow.mul(pow(sunD, U.glowSize).mul(0.9).add(pow(sunD, 400.0).mul(U.sunDisc).add(pow(sunD, 40.0).mul(U.sunDisc.mul(0.5))))).mul(float(1).sub(U.storm.mul(0.85)));
    sky = sky.add(glow);
    // clouds: two layers on a plane above, drifting; thicker and darker in a gale; lit warm underneath toward the sun
    const uv = d.xz.div(max(d.y.add(0.12), 0.02)), drift = time.mul(vec2(0.012, -0.02));
    const c1 = mx_fractal_noise_float(vec3(uv.mul(0.9).add(drift), time.mul(0.01)), 5, 2.1, 0.55).mul(0.5).add(0.5);
    const c2 = mx_fractal_noise_float(vec3(uv.mul(3.1).add(drift.mul(2.0)), 4.0), 4, 2.0, 0.5).mul(0.5).add(0.5);
    const cover = mix(U.cover, float(0.12), U.storm), dens = smoothstep(cover, cover.add(0.35), c1.mul(0.75).add(c2.mul(0.25))).mul(smoothstep(-0.02, 0.12, d.y));
    const lit = mix(U.cloudDark.mul(1.5), U.cloudLit, pow(sunD, 3.0).mul(float(1).sub(U.storm))), dark = mix(U.cloudDark, vec3(0.15, 0.16, 0.18), U.storm);
    const cloud = mix(dark, lit, smoothstep(0.3, 0.9, c2).mul(0.6).add(0.2));
    sky = mix(sky, cloud, dens.mul(mix(float(0.92), float(1.0), U.storm)));
    // in the haze at the horizon: the fog's colour. Below it (never seen past the sea, only in the water's reflections: a wave
    // face tilted away reflects the back of the next wave, not the sky) darkening to the sea's own grey
    const below = mix(U.fog.mul(0.2), U.fog, smoothstep(-0.3, -0.015, d.y));
    // (in a gale the rain and the spray thicken the haze, so it reaches higher up the sky)
    sky = mix(below, sky, smoothstep(-0.04, U.storm.mul(0.3).add(0.08), d.y));
    return sky.add(vec3(0.7, 0.75, 0.85).mul(U.flash));
  })();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), m);
  dome.renderOrder = -10; dome.frustumCulled = false; dome.name = 'sky';
  return { dome, U };
}

// the environment the water and the wet rock reflect: the sky alone, rendered into a cube (redone when the weather changes)
export function createEnvironment(renderer, sky) {
  const envScene = new THREE.Scene(), dome = sky.dome.clone(); envScene.add(dome);
  const rt = new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.1, 2000, rt); envScene.add(cam);
  return { texture: rt.texture, update() { cam.update(renderer, envScene); } };
}
