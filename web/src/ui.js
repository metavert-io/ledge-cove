// The controls: the light (four choices), the storm (calm to gale), the rain, the fog, how fast the tide runs; the storm again
// and the sound.
import { PRESETS } from './light.js';

export function createUI(o) {
  const panel = document.getElementById('panel');
  const slider = (label, min, max, value, fmt, on) => {
    const l = document.createElement('label');
    l.innerHTML = `<div class="row"><span>${label}</span><span class="v"></span></div><input type="range" min="${min}" max="${max}" value="${value}">`;
    const input = l.querySelector('input'), v = l.querySelector('.v'), show = () => (v.textContent = fmt(+input.value));
    input.addEventListener('input', () => { show(); on(+input.value); }); show();
    panel.appendChild(l); return { set: x => { input.value = x; show(); } };
  };
  const light = document.createElement('label');
  light.innerHTML = '<div class="row"><span>Light</span></div><div class="row" style="gap:6px;flex-wrap:wrap"></div>';
  const row = light.querySelectorAll('.row')[1];
  for (const [k, p] of Object.entries(PRESETS)) { const b = document.createElement('button'); b.textContent = p.label; b.style.cssText = 'flex:1 1 45%;padding:6px 4px;font-size:11px'; b.onclick = () => o.onLight(k); row.appendChild(b); }
  panel.appendChild(light);
  const beaufort = w => ['calm', 'light air', 'light breeze', 'gentle breeze', 'moderate breeze', 'fresh breeze', 'strong breeze', 'near gale', 'gale', 'strong gale', 'storm'][Math.min(10, Math.round(Math.cbrt((w / 0.836) ** 2)))];
  const storm = slider('Storm', 0, 100, o.storm * 100, v => { const w = 5 + v / 100 * 21; return `${Math.round(w)} m/s, ${beaufort(w)}`; }, v => o.onStorm(v / 100));
  const rain = slider('Rain', 0, 3, o.rain, v => ['off', 'light', 'heavy', 'downpour'][v], o.onRain);
  const fog = slider('Fog', 0, 100, o.fog * 100, v => (v < 15 ? 'clear' : v < 50 ? 'haze' : v < 80 ? 'fog' : 'thick fog'), v => o.onFog(v / 100));
  slider('Tide runs', 0, 100, 40, v => `${Math.round(Math.pow(10, 1 + v / 100 * 2.6))}x`, v => o.onTideSpeed(Math.pow(10, 1 + v / 100 * 2.6)));
  const button = (text, on) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => on(b); panel.appendChild(b); return b; };
  button('Watch the gale come in', () => o.onPlay());
  button('Sound off', b => { const off = b.textContent === 'Sound off'; b.textContent = off ? 'Sound on' : 'Sound off'; o.onMute(off); });
  return { setStorm: v => storm.set(v * 100), setRain: v => rain.set(v), setFog: v => fog.set(v * 100) };
}
