// The light the viewer can choose: overcast dawn, golden hour, noon, stormy dusk. Each sets the sun (where, what colour, how
// strong), the sky's colours and clouds, the fog, the fill light and the exposure, and redraws the sky the water reflects, so
// the glitter path, the sky in the water and the fog's colour all agree.
import * as THREE from 'three/webgpu';

const v = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), c = (r, g, b) => new THREE.Color(r, g, b);
export const PRESETS = {
  dawn: { label: 'Overcast dawn', sun: v(0.82, 0.07, 0.56), sunColor: c(1.0, 0.78, 0.7), sunI: 0.45, zenith: c(0.16, 0.18, 0.22), horizon: c(0.62, 0.58, 0.6), glow: c(1.0, 0.7, 0.62), glowSize: 4,
    cover: 0.2, cloudLit: c(0.66, 0.55, 0.55), cloudDark: c(0.32, 0.33, 0.36), sunDisc: 0.4, fog: c(0.6, 0.6, 0.63), fogD: 0.011, hemiSky: c(0.6, 0.62, 0.68), hemiGround: c(0.12, 0.11, 0.1), hemiI: 1.1, exposure: 1.05, rain: 0 },
  golden: { label: 'Golden hour', sun: v(-0.62, 0.075, 0.78), sunColor: c(1.0, 0.68, 0.42), sunI: 1.45, zenith: c(0.09, 0.14, 0.24), horizon: c(0.85, 0.62, 0.42), glow: c(1.0, 0.55, 0.22), glowSize: 5,
    cover: 0.5, cloudLit: c(1.0, 0.55, 0.3), cloudDark: c(0.22, 0.2, 0.24), sunDisc: 2.4, fog: c(0.72, 0.62, 0.55), fogD: 0.004, hemiSky: c(0.55, 0.58, 0.68), hemiGround: c(0.14, 0.1, 0.07), hemiI: 0.8, exposure: 0.95, rain: 0 },
  noon: { label: 'Noon', sun: v(0.25, 0.9, 0.35), sunColor: c(1.0, 0.96, 0.9), sunI: 2.2, zenith: c(0.16, 0.32, 0.62), horizon: c(0.62, 0.72, 0.82), glow: c(1.0, 0.95, 0.85), glowSize: 30,
    cover: 0.58, cloudLit: c(0.98, 0.98, 1.0), cloudDark: c(0.55, 0.6, 0.68), sunDisc: 3.0, fog: c(0.7, 0.77, 0.84), fogD: 0.0025, hemiSky: c(0.6, 0.68, 0.82), hemiGround: c(0.2, 0.18, 0.14), hemiI: 0.75, exposure: 0.8, rain: 0 },
  storm: { label: 'Stormy dusk', sun: v(-0.75, 0.03, 0.66), sunColor: c(0.9, 0.55, 0.38), sunI: 0.25, zenith: c(0.05, 0.06, 0.075), horizon: c(0.3, 0.3, 0.32), glow: c(0.85, 0.42, 0.22), glowSize: 5,
    cover: 0.08, cloudLit: c(0.4, 0.31, 0.28), cloudDark: c(0.13, 0.135, 0.15), sunDisc: 0.15, fog: c(0.3, 0.32, 0.35), fogD: 0.008, hemiSky: c(0.42, 0.46, 0.52), hemiGround: c(0.06, 0.06, 0.06), hemiI: 0.9, exposure: 1.25, rain: 2 },
};

export function applyLight(name, { sky, sun, hemi, scene, renderer, env }) {
  const P = PRESETS[name];
  const s = sky.U;
  s.sun.value.copy(P.sun); s.zenith.value.copy(P.zenith); s.horizon.value.copy(P.horizon); s.glow.value.copy(P.glow); s.glowSize.value = P.glowSize;
  s.cover.value = P.cover; s.cloudLit.value.copy(P.cloudLit); s.cloudDark.value.copy(P.cloudDark); s.sunDisc.value = P.sunDisc; s.fog.value.copy(P.fog);
  sun.position.copy(P.sun).multiplyScalar(200); sun.color.copy(P.sunColor); sun.intensity = P.sunI;
  hemi.color.copy(P.hemiSky); hemi.groundColor.copy(P.hemiGround); hemi.intensity = P.hemiI;
  scene.fog.color.copy(P.fog); scene.fog.density = P.fogD; scene.background.copy(P.fog);
  renderer.toneMappingExposure = P.exposure;
  env.update();
  return P;
}
