// Ledge Cove: the page. Loads the baked shore, then runs the sea, the tide, the weather and the boats live.
import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, packNormalToRGB, unpackRGBToNormal, metalness, roughness, velocity, sample, vec2, vec3, vec4, float, uniform, uv, smoothstep, length, pow } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { film } from 'three/addons/tsl/display/FilmNode.js';
import { createFly } from './fly.js';
import { loadData } from './data.js';
import { createSky, createEnvironment, SUN } from './sky.js';
import { buildLand } from './terrain.js';
import { createSea } from './sea.js';
import { buildWoods } from './woods.js';
import { createDock } from './dock.js';
import { createWeed } from './weed.js';
import { PRESETS, applyLight } from './light.js';
import { createRain, createLighthouse } from './weather.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createDirector } from './director.js';
import { createSpray } from './spray.js';
import { createLife } from './life.js';
import { createUnder } from './under.js';
import { createFish } from './fish.js';
import { createEncrust } from './encrust.js';
import { createBubbles } from './bubbles.js';
import { createPierLiquid, createSets } from './pierliquid.js';
import { createRockLiquid } from './rockliquid.js';
import { createRocks } from './rocks.js';
import { createForest } from './forest.js';

const q = new URLSearchParams(location.search), shot = q.has('shot');
if (shot) document.body.classList.add('shot');
const fail = msg => { const e = document.getElementById('err'); e.style.display = 'flex'; e.textContent = msg; };
// the start screen's bar: each stage a share of it
const bar = document.querySelector('#bar > div'), loadEl = document.getElementById('load');
const stages = { data: [0, 0.33], textures: [0.33, 0.55], build: [0.55, 0.66], settle: [0.66, 0.8], compile: [0.8, 0.97], frames: [0.97, 1] };
const progress = (stage, f, label) => { const [a, b] = stages[stage]; bar.style.width = `${((a + (b - a) * Math.min(1, f)) * 100).toFixed(1)}%`; if (label) loadEl.textContent = label; };

const renderer = new THREE.WebGPURenderer({ antialias: false });
await renderer.init();
if (!renderer.backend.isWebGPUBackend) fail('This page needs WebGPU (Chrome, Edge or Safari 26+).');
const fixedScale = q.has('scale') ? +q.get('scale') : null;
let pixelScale = fixedScale ?? Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(pixelScale); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const sky = createSky(); scene.add(sky.dome);
const fogColor = new THREE.Color(0x7d8389);
scene.fog = new THREE.FogExp2(fogColor, 0.006);
scene.background = fogColor.clone();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 2500);
camera.position.set(8, 6.5, -4);
const controls = createFly(camera, renderer.domElement);
controls.lookAt(new THREE.Vector3(6, 1, 18));
if (q.has('cam')) { const c = q.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); controls.lookAt(new THREE.Vector3(c[3], c[4], c[5])); }
// the light: the sun just set behind cloud (warm, low), the sky's cool fill
const sun = new THREE.DirectionalLight(0xffb27a, 1.1); sun.position.copy(SUN).multiplyScalar(200); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 500 }); sun.shadow.bias = -0.0005;
const hemi = new THREE.HemisphereLight(0x8a98aa, 0x1b1712, 0.9); scene.add(hemi);

progress('data', 0, 'Fetching the shore…');
const { manifest, packs } = await loadData(f => progress('data', f, `Fetching the shore… ${Math.round(f * 100)} %`));
const plan = manifest.plan, half = plan.TIDE.range / 2;
let texDone = 0; const texTotal = 13 * 3;
const onTex = () => { texDone++; progress('textures', texDone / texTotal, `Photo-scanned rock, cobbles and wood… ${texDone} of ${texTotal}`); };
const U = { halfRange: half, wetLine: uniform(0), rain: uniform(0), storm: uniform(0) };
const land = await buildLand(packs.land, packs.bed, manifest, U, onTex);
scene.add(...land.meshes);
progress('build', 0.2, 'Scanned boulders, blocks and cobbles…');
const rocks = await createRocks(manifest, packs.bed, land.heightAt, U, f => progress('build', 0.2 + f * 0.15, null));
scene.add(rocks.group);
progress('build', 0.35, 'Laying out the woods and the ledges…');
const woods = await buildWoods(packs, onTex);
scene.add(...woods.meshes);
const forest = await createForest(packs, onTex, renderer);
scene.add(forest.group);
progress('build', 0.7, 'Filling the cove…');
const sea = createSea(renderer, manifest, packs.bed, { landHeightAt: land.heightAt });
land.attachWater(sea.sim);
scene.add(...sea.meshes);
if (q.has('nowater')) sea.meshes.forEach(m => (m.visible = false));

// ---- the tide: a 3.2 m range, its 12 h 25 min cycle sped up (the slider sets how much)
let tideClock = (q.has('tide') ? +q.get('tide') : 0.1) * plan.TIDE.period, tideSpeed = 240;   // starts just after mean, rising
const tideAt = c => half * Math.sin(2 * Math.PI * c / plan.TIDE.period);
progress('settle', 0, 'Letting the tide down…');
await sea.settle(tideAt(tideClock), tideAt(tideClock) > 1.2 ? 4 : 16, f => progress('settle', f, `Letting the tide down… ${Math.round(f * 100)} %`));
sea.U.tide.value = tideAt(tideClock); sea.sim.U.seaLevel.value = sea.U.tide.value;
progress('settle', 1, 'Tying up the dinghy…');
const dock = await createDock(manifest, packs, sea, U, onTex);
scene.add(...dock.meshes);
const weed = createWeed(renderer, manifest, packs.bed, sea, U);
scene.add(weed.mesh);
const spray = createSpray(renderer, manifest, packs.bed, sea);
scene.add(spray.mesh);
const life = createLife(renderer, manifest, packs.bed, packs.gullsdf, U);
scene.add(life.group);
const fish = createFish(renderer, manifest, sea, life.sdf, packs.bed, { level: sea.U.tide.value });
scene.add(fish.mesh);
const encrust = createEncrust(manifest, packs.bed, sea, { rocks: rocks.group });
scene.add(encrust.group);
const bubbles = createBubbles(renderer, manifest, sea);
// water in 3D round the pier's outer piling when the sea is up, fed from the open sea (?nopier3d: without it)
const bedAt = (x, z) => { const [BX, BZ] = manifest.bed.dims, d = manifest.bed.dx, [bx, , bz] = manifest.bed.origin; return packs.bed.height[Math.min(BZ - 1, Math.max(0, Math.floor((z - bz) / d))) * BX + Math.min(BX - 1, Math.max(0, Math.floor((x - bx) / d)))]; };
const pier = q.has('nopier3d') ? null : createPierLiquid(renderer, manifest, sea, bedAt, { windNode: () => spray.U.wind.mul(0.7) });
if (pier) scene.add(pier.group);
// and at the stack or the gully's mouth, wherever the camera is looking: not yet good enough to show, off unless asked for
// (?rock: following the camera; ?rock=stack|gully: held there)
const rock = !q.has('rock') ? null : createRockLiquid(renderer, manifest, sea, packs, { windNode: () => spray.U.wind.mul(0.7) });
if (rock) scene.add(rock.group);
// the gale's biggest sets at the pier, the stack and the gully, baked (bake-sets.mjs) and played by the tour, the drawn sea run
// from their clock meanwhile
const sets = {};
if (!q.has('nopier3d')) for (const name of ['pier', 'stack', 'gully']) {
  const s1 = await createSets(renderer, sea, `./cache/${name}`).catch(e => { console.warn(`no ${name} sets:`, String(e).slice(0, 200)); return null; });
  if (s1) { sets[name] = s1; scene.add(s1.group); }
}
let setsOn = null;   // (the name of the baked run playing)
// (one on: the sea's clock put a moment before its start (or `at` into it), the patch's water over rock in its box left to it)
// (in the tour the run keeps to the clock on the wall, whatever the frame rate: the sea's clock set from it each frame)
let setsWall = 0;
const playSets = (name, at = -0.25) => { if (setsOn) sets[setsOn]?.hide(); setsOn = sets[name] ? name : null; sea.leaveRock(setsOn && setsOn !== 'pier' ? sets[setsOn].box : null); if (setsOn) { sea.sim.U.time.value = sets[setsOn].time0 + at; setsWall = performance.now() / 1000 - at; } };
// (a cut: the picture dipped to black for a moment, to change the sea's clock unseen)
const veil = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:5' }); document.body.append(veil);
let cutAt = -1, cutLen = 0.5;
scene.add(bubbles.mesh);
// the environment: the sky in a cube (what the water and the wet rock reflect)
const env = createEnvironment(renderer, sky);
env.update(); scene.environment = env.texture; scene.environmentIntensity = 0.85;
weed.mesh.material.envMap = env.texture;   // (its own, fainter sky sheen)
// under the water: Daedala's medium and caustics
const under = createUnder(renderer, { envTexture: env.texture, sun: (PRESETS[q.get('light') ?? 'golden'] ?? PRESETS.golden).sun });
scene.add(under.motes); sea.attachUnder(under); land.attachUnder(under, sea.U.sunDir, sea.U.sunCol);
// (?hide=rockweed,cove_water,...: leave named things out, to see what is what)
if (q.has('hide')) { const hide = q.get('hide').split(','); scene.traverse(o => { if (hide.includes(o.name)) o.visible = false; }); }

let airFog = 0.004;
let wetLine = half;   // the rock is wet up to high water: the tide has just come down from it
// ---- the weather: the light, the storm, the rain, the fog; the lighthouse
const rain = createRain(renderer); scene.add(rain.mesh);
const lighthouse = createLighthouse(plan); scene.add(lighthouse.group);
let preset = q.get('light') ?? 'golden', storm = q.has('storm') ? +q.get('storm') : 0.15, rainLevel = 0, fogAmt = 0.3, P = applyLight(preset, { sky, sun, hemi, scene, renderer, env });
rainLevel = q.has('rain') ? +q.get('rain') : P.rain;
const weather = () => {
  sea.setStorm(storm); sky.U.storm.value = storm * 0.8; U.storm.value = storm;
  scene.fog.density = airFog = P.fogD * (0.4 + fogAmt * 2.2) * (1 + storm * 0.6);
  sky.U.fog.value.copy(scene.fog.color);
  sea.U.sunDir.value.copy(P.sun); sea.U.sunCol.value.copy(P.sunColor).multiplyScalar(P.sunI);
  U.rain.value = rainLevel > 0 ? 0.6 + rainLevel * 0.13 : 0; sea.U.rain.value = rainLevel / 3; rain.U.rate.value = [0, 0.25, 0.65, 1][rainLevel];
  lighthouse.U.fog.value = Math.min(1, fogAmt + storm * 0.5); lighthouse.U.beam.value = preset === 'noon' ? 0 : 1;
  // spray takes the light of the sky round it and a little of the sun's
  spray.U.tint.value.copy(P.hemiSky).multiplyScalar(P.hemiI * 0.85).add(P.sunColor.clone().multiplyScalar(P.sunI * 0.3)).lerp(scene.fog.color, 0.15);
  env.update();
};
weather();
const setLight = name => { preset = name; P = applyLight(name, { sky, sun, hemi, scene, renderer, env }); weather(); };
let audio = null;
const startAudio = async () => { if (!audio) { try { audio = createAudio(); await audio.resume(); } catch (e) { audio = null; } } };
const director = createDirector({ camera, controls, scene, renderer, hooks: {
  storm: v => { storm = v; weather(); ui?.setStorm(v); }, rain: v => { rainLevel = v; weather(); ui?.setRain(v); }, fog: v => { fogAmt = v; weather(); ui?.setFog(v); },
  light: setLight, tideSpeed: v => { tideSpeed = v; }, tide: f => { tideClock = f * plan.TIDE.period; }, flash: k => { sky.U.flash.value = k; }, thunder: (n, d) => audio?.thunder(n, d),
  groundAt: (x, z) => Math.max(land.heightAt(x, z), sea.levelAt(x, z)),
  cut: (len = 0.5) => { cutAt = performance.now() / 1000; cutLen = len; },
  // a baked run of the sets (pier, stack, gully; null: none): the sea's clock put a moment before its start (while the picture
  // is dark), the live regions off
  sets: (name, at) => playSets(name, at) } });
const play = () => { document.body.classList.add('touring'); director.play(() => document.body.classList.remove('touring')); };
const ui = shot ? null : createUI({ storm, rain: rainLevel, fog: fogAmt, onLight: setLight, onStorm: v => { storm = v; weather(); }, onRain: v => { rainLevel = v; weather(); }, onFog: v => { fogAmt = v; weather(); }, onTideSpeed: v => { tideSpeed = v; }, onPlay: play, onMute: m => audio?.setMuted(m) });
if (!shot) {
  const start = document.getElementById('start');
  document.getElementById('watch').onclick = async () => { await startAudio(); start.classList.add('gone'); play(); };
  document.getElementById('explore').onclick = async () => { await startAudio(); start.classList.add('gone'); };
}

// ---- the picture
const post = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);
scenePass.setMRT(mrt({ output, normal: packNormalToRGB(normalView), metalrough: vec2(metalness, roughness), velocity }));
const colorT = scenePass.getTextureNode('output'), depthT = scenePass.getTextureNode('depth'), normalT = scenePass.getTextureNode('normal'), mrT = scenePass.getTextureNode('metalrough'), velT = scenePass.getTextureNode('velocity');
const sceneNormal = sample(c => unpackRGBToNormal(normalT.sample(c)));
const reflections = ssr(colorT, depthT, sceneNormal, { metalnessNode: mrT.r, roughnessNode: mrT.g, reflectNonMetals: true, camera });
reflections.maxDistance.value = 60; reflections.thickness.value = 0.5; reflections.quality.value = 0.7; reflections.resolutionScale = 0.6;
const lit = colorT.rgb.add(reflections.rgb.mul(pow(mrT.g.oneMinus(), 3.0).mul(0.75)));
const smooth = traa(vec4(under.post(lit, depthT), 1), depthT, velT, camera);
const glow = smooth.add(bloom(smooth, 0.25, 0.5, 0.85));
const vignette = smoothstep(1.2, 0.35, length(uv().sub(0.5).mul(vec2(1.2, 1.0))));
post.outputNode = film(vec4(glow.rgb.mul(vignette.mul(0.45).add(0.55)), 1), float(0.12));
if (q.get('debug') === 'ssr') post.outputNode = vec4(reflections.rgb, 1);
if (q.get('debug') === 'waves') { const { texture: tx, screenUV: su } = await import('three/tsl'); post.outputNode = vec4(tx(sea.baked.normal, su).xyz.mul(0.5).add(0.5), 1); }
if (q.get('debug') === 'disp') { const { texture: tx, screenUV: su } = await import('three/tsl'); post.outputNode = vec4(tx(sea.baked.displacement, su).xyz.mul(0.5).add(0.5), 1); }

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
// compile the shaders before the first frame, with the bar moving
progress('compile', 0.1, 'Compiling the sea and the sky for your GPU…');
const compileTick = setInterval(() => progress('compile', Math.min(0.95, (+bar.dataset.c || 0.1) + 0.04), null), 400);
try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn('compileAsync', e); }
clearInterval(compileTick);
progress('frames', 0, 'First frames…');

if (q.has('dbg')) window.__dbg = { dock, sea, land, life, spray, fish, encrust, pier, rock, sets, get setsOn() { return setsOn; }, packs, manifest, THREE, cam: camera };
const state = (window.__demo = { ready: false, fps: 0, frame: 0, webgpu: !!renderer.backend.isWebGPUBackend });
let last = performance.now(), acc = 0, frames = 0, roomy = 0;
const look = new THREE.Vector3(), fwd = new THREE.Vector3();
pier?.compile(camera); rock?.compile(camera);
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 1 / 20); last = now;
  if (!director.active) controls.update(dt);
  // (flying goes anywhere in the air and the water, but not into the rock)
  { const g = land.heightAt(camera.position.x, camera.position.z) + 0.35; if (camera.position.y < g) camera.position.y = g; }
  director.step(now / 1000);
  tideClock += (1 / 60) * tideSpeed;
  const tide = tideAt(tideClock);
  // the wet line: the highest the water has been in the last half hour of tide time (rock stays wet a while)
  wetLine = Math.max(tide + 0.15, wetLine - (1 / 60) * tideSpeed / 1800 * half); U.wetLine.value = wetLine;
  if (setsOn && director.active) sea.sim.U.time.value = sets[setsOn].time0 + (now / 1000 - setsWall) - 1 / 60;
  sea.step(1 / 60, tide, camera);
  dock.step(1 / 60, sea.time);
  weed.step(1 / 60);
  // the wind: onshore, with the waves, 5 m/s on a fair day to 26 in the full gale
  const wind = 5 + storm * 21, wd = sea.windDir;
  rain.U.wind.value.set(wd[0] * wind * 0.8, 0, wd[1] * wind * 0.8); rain.step(1 / 60, now / 1000, camera);
  forest.update(camera);
  forest.U.wind.value.set(wd[0] * wind * 0.55, 0, wd[1] * wind * 0.55); forest.U.gust.value = 0.3 + storm * 0.7;
  spray.step(1 / 60, storm, [wd[0] * wind * 0.6, wd[1] * wind * 0.6]);
  if (pier) pier.step(1 / 60, camera, storm, { off: !!setsOn });
  if (rock) rock.step(1 / 60, camera, storm, { off: !!setsOn, force: q.get('rock') || null });
  if (setsOn) { const S1 = sets[setsOn], ts = sea.time - S1.time0; if (ts >= 0 && ts <= S1.seconds) S1.update(ts, camera); else S1.hide(); }
  if (cutAt >= 0) { const u = (now / 1000 - cutAt) / cutLen; veil.style.opacity = u < 0 || u > 1 ? 0 : String(1 - Math.abs(u * 2 - 1) ** 3); if (u > 1) cutAt = -1; }   // (the particles still throw spray there too: the region adds the water climbing and wrapping round)
  lighthouse.step(now / 1000);
  // under the water: the medium's level where the camera is; the fog is the water's then, the sound dull
  const camLevel = sea.levelAt(camera.position.x, camera.position.z);
  under.step(1 / 60, camera, camLevel, sea.U.sunDir.value, sea.U.sunCol.value, storm);
  const isUnder = under.U.under.value > 0.5;
  scene.fog.density = isUnder ? 0.0005 : airFog; audio?.setUnder(isUnder);
  fish.step(1 / 60, camera, sea.U.tide.value, storm); encrust.step(camera); bubbles.step(1 / 60);
  life.step(now / 1000, storm, 1 / 60, camera, [sea.windDir[0] * (5 + storm * 21), sea.windDir[1] * (5 + storm * 21)]);
  sky.dome.position.copy(camera.position);
  // the sun's shadows cover 120 m round where the camera is looking (snapped to 2 m so they do not crawl as it moves)
  camera.getWorldDirection(look); look.multiplyScalar(25).add(camera.position); look.set(Math.round(look.x / 2) * 2, 0, Math.round(look.z / 2) * 2);
  if (!look.equals(sun.target.position)) { sun.target.position.copy(look); sun.position.copy(look).addScaledVector(PRESETS[preset].sun, 200); sun.target.updateMatrixWorld(); }
  // lightning in a gale, now and then
  if (storm > 0.75 && Math.random() < 0.0015 * storm) director.lightning(0.4 + Math.random() * 0.6);
  if (audio) {
    // the bell buoy heard from where the camera is: to the left or right, fainter with distance
    camera.getWorldDirection(fwd); const bx = plan.BELL.x - camera.position.x, bz = plan.BELL.z - camera.position.z, bd = Math.hypot(bx, bz);
    const bellPan = (bx * -fwd.z + bz * fwd.x) / Math.max(bd, 1) * Math.hypot(fwd.x, fwd.z) ** -1, bellNear = 1 / (1 + bd / 45);
    audio.update({ storm, rain: rainLevel, fog: fogAmt + storm * 0.4, waveEnergy: Math.min(1, sea.ocean.stats.Hs / 2), bellSwing: dock.bellSwing ?? 0, bellPan, bellNear, dinghyKnocks: dock.knocks, t: now / 1000 });
  }
  const hh = (tideClock / plan.TIDE.period) % 1, ph = hh < 0.25 || hh > 0.75 ? 'rising' : 'falling', tEl = document.getElementById('tide');
  if (tEl && state.frame % 15 === 0) tEl.textContent = `Tide ${tide >= 0 ? '+' : '−'}${Math.abs(tide).toFixed(2)} m, ${ph} · ${PRESETS[preset].label}`;
  post.render();
  frames++; acc += dt;
  if (acc > 1) {
    state.fps = Math.round(frames / acc); frames = 0; acc = 0;
    if (!fixedScale && state.frame > 300) { const cap = Math.min(devicePixelRatio, 1.5); if (state.fps < 50 && pixelScale > 0.6) { pixelScale = Math.max(0.6, pixelScale - 0.15); renderer.setPixelRatio(pixelScale); } else if (state.fps >= 59 && pixelScale < cap && ++roomy > 4) { pixelScale = Math.min(cap, pixelScale + 0.1); renderer.setPixelRatio(pixelScale); roomy = 0; } }
    state.scale = pixelScale;
  }
  state.tide = +tide.toFixed(2);
  if (q.has('spraydbg') && state.frame % 120 === 60) spray.alive().then(a => { state.spray = { ...a, cells: spray.cells }; }).catch(e => { state.sprayErr = String(e); });
  state.frame++; if (state.frame > 3) state.ready = true;
  if (state.frame === 30) { progress('frames', 1, ''); document.getElementById('watch').disabled = false; document.getElementById('explore').disabled = false; }
  // (?sets[=pier|stack|gully]: a baked run straight away, as the tour plays it: with ?storm=1&tide=0.08 and a camera;
  // &setsat=s: from that far into it)
  if (state.frame === 40 && q.has('sets')) { const n = q.get('sets') || 'pier'; if (sets[n]) { tideSpeed = 0; playSets(n, +q.get('setsat') || -0.25); } }
  if (state.frame === 40 && q.has('tour')) { document.getElementById('start')?.classList.add('gone'); play(); }
});
