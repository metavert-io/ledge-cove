// usage: node tools/models.mjs  — fetch CC0 photo-scanned rock models from Poly Haven (glTF, 1k textures), simplify them with
// gltfpack (meshoptimizer) to a few thousand triangles each, and write web/public/models/<id>.glb for the page to instance.
// Sources go to assets-src/polyhaven/<id>/ (each in its own folder). Both folders are git-ignored. CC0: see CREDITS.md.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = ROOT + 'assets-src/polyhaven/', OUT = ROOT + 'web/public/models/';
// id: simplify ratio (to reach a few thousand triangles)
export const MODELS = {
  namaqualand_boulder_02: 0.03, namaqualand_boulder_03: 0.04, namaqualand_boulder_04: 0.04, namaqualand_boulder_05: 0.04, boulder_01: 0.04,
  rock_07: 0.025, rock_09: 0.03, stone_01: 0.01, coast_rocks_05: 0.004,   // (cobbles are many: a few hundred triangles each)
};
mkdirSync(OUT, { recursive: true });
for (const [id, ratio] of Object.entries(MODELS)) {
  const dir = SRC + id + '/'; mkdirSync(dir + 'textures', { recursive: true });
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json(), g = files.gltf['1k'].gltf;
  const get = async (url, to) => { if (existsSync(to)) return; const r = await fetch(url); if (!r.ok) throw new Error(`${id}: HTTP ${r.status} for ${url}`); writeFileSync(to, Buffer.from(await r.arrayBuffer())); };
  await get(g.url, dir + id + '.gltf');
  for (const [rel, f] of Object.entries(g.include ?? {})) await get(f.url, dir + rel);
  execFileSync(ROOT + 'node_modules/.bin/gltfpack', ['-i', dir + id + '.gltf', '-o', OUT + id + '.glb', '-si', String(ratio), '-noq'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const info = await (await fetch(`https://api.polyhaven.com/info/${id}`)).json();
  console.log(`${id}: ${info.polycount} triangles in, ratio ${ratio}, ${(readFileSync(OUT + id + '.glb').length / 1e6).toFixed(2)} MB out`);
}
// credits: rewrite the models' part of CREDITS.md
const credits = readFileSync(ROOT + 'CREDITS.md', 'utf8').split('\n## Models')[0].trimEnd();
writeFileSync(ROOT + 'CREDITS.md', `${credits}

## Models

Photo-scanned rock models from [Poly Haven](https://polyhaven.com), all CC0 1.0 (public domain), simplified with gltfpack. Fetched by
\`node tools/models.mjs\`.

${Object.keys(MODELS).map(id => `- [${id}](https://polyhaven.com/a/${id})`).join('\n')}
`);
