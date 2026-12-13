// usage: node tools/views.mjs <out-dir> [base-url] [only,names]  — the same six camera views every time, for before/after
// comparisons. Prints each view's frame rate and any console errors.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
if (process.argv.length < 3) { console.error('usage: node tools/views.mjs <out-dir> [base-url] [only,names]'); process.exit(1); }

export const VIEWS = {
  cove: '-9,5.5,7,18,1,24',             // from the foot of the west headland across the cove to the pier and the float
  pier: '20.4,6.0,15.2,18.4,0.3,27.5',  // from the pier's end down the gangway to the float and the dinghy
  ledges: '28,3.6,2,10,0,34',           // low on the east ledge, the sea coming in
  pools: '-25,5.0,21,-31,-0.8,29',      // down onto the tide pools on the west ledges
  sea: '8,2.8,-10,6,0.6,60',            // from the beach out to sea
  aerial: '-34,42,-40,10,0,25',         // over the cove
};

const [out, base = 'http://127.0.0.1:5173/', only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const names = only ? only.split(',') : Object.keys(VIEWS);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const name of names) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${name}][${m.type()}]`, m.text().slice(0, 300)); });
  p.on('pageerror', e => console.log(`[${name}][pageerror]`, String(e).slice(0, 500)));
  await p.goto(`${base}?shot&tide=${process.env.TIDE ?? 0.62}&cam=${VIEWS[name]}${process.env.EXTRA ? '&' + process.env.EXTRA : ''}`);   // EXTRA: more query, e.g. light=storm&storm=1
  await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 60000 });
  await p.waitForTimeout(5000);
  const s = await p.evaluate(() => ({ fps: window.__demo.fps, frame: window.__demo.frame }));
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log(`${name}: ${s.fps} fps`);
  await p.close();
}
await b.close();
