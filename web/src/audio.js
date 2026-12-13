// The cove's sound, made in the browser (Web Audio): the surf (noise shaped by the waves that reach the ledges, a boom when a
// big one hits), wind in the spruce, rain, the bell buoy (rung by its own rocking: each time it swings hard enough its clapper
// strikes, louder the harder), gulls now and then, the dinghy knocking the float, a foghorn in the fog.
export function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  // (under the water everything goes dull: a low-pass on the whole mix)
  const master = ctx.createGain(), muffle = ctx.createBiquadFilter(); master.gain.value = 0.85; muffle.type = 'lowpass'; muffle.frequency.value = 20000; master.connect(muffle).connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3.5; comp.connect(master);
  const verb = ctx.createConvolver(), verbG = ctx.createGain(); verbG.gain.value = 0.25; verb.connect(verbG).connect(comp);
  { const len = ctx.sampleRate * 3, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); } verb.buffer = ir; }
  const len = ctx.sampleRate * 4, white = ctx.createBuffer(1, len, ctx.sampleRate), brown = ctx.createBuffer(1, len, ctx.sampleRate);
  { const w = white.getChannelData(0), b = brown.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; } }
  const loop = (buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
  const filter = (type, f, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const chain = (...n) => { for (let k = 0; k + 1 < n.length; k++) n[k].connect(n[k + 1]); return n[n.length - 1]; };
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  // beds: surf (low and hissing), wind, rain
  const surfLo = gain(0), surfHi = gain(0), windG = gain(0), rainG = gain(0), windF = filter('lowpass', 300, 1.1);
  chain(loop(brown, 0.8), filter('lowpass', 420), surfLo, comp); chain(loop(white, 0.7), filter('bandpass', 1400, 0.5), surfHi, comp);
  chain(loop(brown), windF, windG, comp); chain(loop(white), filter('highpass', 1500), filter('lowpass', 8000), rainG, comp);
  const burst = (buf, { type = 'lowpass', f = 800, q = 0.7, g = 0.5, attack = 0.02, decay = 1, at = 0, rate = 1, wet = 0 } = {}) => {
    const t = ctx.currentTime + at, s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + attack); e.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    const f2 = filter(type, f, q); chain(s, f2, e, comp); if (wet) e.connect(verb); s.start(t, Math.random() * 3); s.stop(t + attack + decay + 0.1);
  };
  // a bell: inharmonic partials of a bronze bell, decaying at different rates
  const bell = (loud, pan = 0) => {
    const t = ctx.currentTime, f0 = 480, pn = ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan)); pn.connect(comp);
    for (const [r, a, d] of [[0.5, 0.5, 4.5], [1, 1, 3.6], [1.183, 0.6, 2.8], [1.506, 0.45, 2.2], [2.0, 0.35, 1.6], [2.74, 0.25, 1.1]]) {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = f0 * r; o.type = 'sine';
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.06 * a * loud, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      chain(o, e, pn); e.connect(verb); o.start(t); o.stop(t + d + 0.1);
    }
  };
  const gull = () => { const t = ctx.currentTime, o = ctx.createOscillator(), e = ctx.createGain(), f = filter('bandpass', 1800, 2); o.type = 'sawtooth';
    for (let k = 0; k < 3; k++) { const a = t + k * 0.22; o.frequency.setValueAtTime(1500, a); o.frequency.exponentialRampToValueAtTime(900, a + 0.18); e.gain.setValueAtTime(0, a); e.gain.linearRampToValueAtTime(0.03, a + 0.02); e.gain.linearRampToValueAtTime(0, a + 0.2); }
    chain(o, f, e, comp); e.connect(verb); o.start(t); o.stop(t + 0.8); };
  const horn = () => { const t = ctx.currentTime; for (const f of [110, 165]) { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.05, t + 0.3); e.gain.setValueAtTime(0.05, t + 2.2); e.gain.linearRampToValueAtTime(0, t + 2.8); chain(o, filter('lowpass', 500), e, comp); e.connect(verb); o.start(t); o.stop(t + 3); } };
  let lastSwing = 0, lastSign = 0, lastRing = 0, swingRate = 0, nextGull = 4, nextHorn = 20, knocks = 0;
  return {
    ctx, resume: () => ctx.resume(), setUnder(u) { muffle.frequency.setTargetAtTime(u ? 420 : 20000, ctx.currentTime, 0.12); },
    setMuted(m) { master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05); },
    // per frame: the sea's state, the bell buoy's swing rate, the dinghy's knocks
    // (bell: its swing, and where it is from the listener: pan -1..1, near 0..1)
    update({ storm, rain, fog, waveEnergy, bellSwing, bellPan = 0, bellNear = 1, dinghyKnocks, t }) {
      const now = ctx.currentTime;
      surfLo.gain.setTargetAtTime(0.06 + 0.3 * storm + 0.25 * waveEnergy, now, 0.4); surfHi.gain.setTargetAtTime(0.03 + 0.14 * storm + 0.12 * waveEnergy, now, 0.4);
      windG.gain.setTargetAtTime(0.02 + 0.3 * storm * storm, now, 0.6); windF.frequency.setTargetAtTime(220 + 600 * storm, now, 0.6);
      rainG.gain.setTargetAtTime([0, 0.06, 0.14, 0.22][rain] ?? 0, now, 0.5);
      // a big wave on the ledges: a boom
      if (waveEnergy > 0.55 && Math.random() < 0.02 + storm * 0.04) burst(brown, { f: 160, g: 0.5 + storm * 0.4, attack: 0.05, decay: 1.8, rate: 0.6, wet: 1 });
      // the bell: its clapper strikes when its swing reverses hard
      // (the clapper lags the hull: it strikes as the swing reverses, as hard as the hull was swinging just before)
      const d = bellSwing - lastSwing, sign = Math.sign(d); swingRate = Math.max(swingRate * 0.92, Math.abs(d) * 60);
      if (sign !== 0 && lastSign !== 0 && sign !== lastSign && Math.abs(bellSwing) > 0.04 && swingRate > 0.05 && t - lastRing > 0.4) { bell(Math.min(1, swingRate * 1.6 + Math.abs(bellSwing)) * bellNear, bellPan); lastRing = t; }
      if (sign !== 0) lastSign = sign; lastSwing = bellSwing;
      if (dinghyKnocks > knocks) { knocks = dinghyKnocks; burst(brown, { type: 'bandpass', f: 320, q: 3, g: 0.35, attack: 0.002, decay: 0.25 }); }
      if (t > nextGull) { nextGull = t + 6 + Math.random() * 18 + storm * 30; if (storm < 0.7) gull(); }
      if (t > nextHorn) { nextHorn = t + 28; if (fog > 0.45) horn(); }
    },
    thunder(near = 0.6, delay = 1) { burst(white, { type: 'bandpass', f: 1300, q: 0.5, g: 0.4 * near, attack: 0.003, decay: 0.3, at: delay }); burst(brown, { f: 140, g: 0.9, attack: 0.1, decay: 5, at: delay + 0.05, rate: 0.6, wet: 1 }); },
  };
}
