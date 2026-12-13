// usage: node tools/frames.mjs <url> <out-prefix> <frame,frame,...>  — screenshots at given frame numbers of the page's own
// clock (window.__demo.frame), so a sequence lands on the same moments of a baked run whatever the frame rate
import { chromium } from 'playwright';
if (process.argv.length < 5) { console.error('usage: node tools/frames.mjs <url> <out-prefix> <frame,frame,...>'); process.exit(1); }
const [url, out, list] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => { const m = String(e); if (!m.includes('Failed to fetch')) console.log('[pageerror]', m.slice(0, 400)); });
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 300)); });
await p.goto(url);
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 120000 });
for (const [k, f] of list.split(',').map(Number).entries()) {
  await p.waitForFunction(n => window.__demo.frame >= n, f, { timeout: 300000, polling: 16 });
  await p.screenshot({ path: `${out}-${k}.png` });
}
console.log('fps', await p.evaluate(() => window.__demo.fps));
await b.close();
