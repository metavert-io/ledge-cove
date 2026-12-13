# Ledge Cove

![Ledge Cove at golden hour: the pier and its float over green water, granite ledges to the right, gulls overhead and a lighthouse island in the haze](media/cove.jpg)

A small cove on a cold northern coast at the turn of the tide, made with [Daedala](https://github.com/metavert-io/daedala) and shown live in three.js WebGPU. Two granite points close it in: whaleback ledges stepped along their joints, tide pools, a cobble beach with a storm berm, spruce and fir above. A pier stands on the east ledge with a gangway down to a float, and a 3.2 m wooden skiff is tied bow and stern to the float's cleats. Further out are a lobster boat on its mooring, a bell buoy and pot buoys, and across the bay a lighthouse turns its beam through the fog. The place is invented.

https://github.com/user-attachments/assets/ffd90493-e129-42d9-9afc-c72ad1198b70

The page has a directed tour with captions, and a free camera that flies anywhere, over the ledges, through the spray and under the water. The weather runs from calm to a full gale, with rain, fog, lightning and four kinds of light: overcast dawn, golden hour, noon and stormy dusk.

## What is simulated

| What | How |
|---|---|
| The open sea: wind waves and a long swell out to the horizon | Daedala's ocean (`daedala/solvers/ocean`), baked into textures over a repeating tile every frame |
| The water in the cove: the tide (sped up), swash running up the ledges, tide pools filling when waves overtop them and draining by small cascades, foam made where waves break and carried with the flow | The shallow-water solver over the cove (`daedala/solvers/swe`), its open band pulled toward the tide and the ocean's waves |
| Green water climbing a piling and peeling off it, sets breaking over the sea stack and running up the gully | 3D liquid in boxes whose sides and floor take the open sea's waves in and out (`daedala/solvers/liquid`, `liquid-ocean`), with spray, foam and bubbles (`liquid-whitewater`), drawn over the sea (`liquid-surface`); the gale's biggest sets are also baked by the `liquid` op and streamed back for the tour (`daedala/cache`) |
| The float riding the tide between its guide pilings, the gangway steepening as the tide falls, the dinghy tossed on its lines | Rigid bodies with buoyancy against the live water and rope joints (`daedala/solvers/rigid`) |
| Rockweed lifting and swaying with the surge when the tide covers it, lying limp on the rock when it leaves | Strands rooted across the middle of the tide (`daedala/solvers/strands`) |
| Spray thrown up where the sea hits rock standing above it, carried inland by the wind; bubbles fizzing in the foam | GPU particles emitted where the water strikes (`daedala/solvers/particles`) |
| Fish in the cove carried by the water's motion; gulls wheeling over it, fewer in a gale | Boids (`daedala/solvers/boids`), the gulls steering round the shore's distance field (`sdf`) |
| Under the water: colour lost by wavelength, light shafts shadowed by the waves, Snell's window, the bright net on the bottom | `daedala/solvers/medium` and `daedala/solvers/caustics` |
| Spruce and fir moving in the wind | Grown with `conifer`, `treeskeleton`, `sweep` and `needles`; moved by `daedala/nodes/trees`, drawn far off as impostors (`daedala/nodes/impostor`) |

In the bake, one height function makes the land and the sea floor (`heightfield`, `fieldwrangle`), and the scene checks that the cove floods and drains, that the float has water under it at low tide and that the pools hold water (`shallow`, `assert`). The pier, the float, the gangway, the boats and the buoys come from `generate`; each hull is a set of functions of its length, beam and depth, which the page also uses to float it.

## Daedala features used

- **Ops in its scenes:** `heightfield`, `fieldwrangle`, `shallow`, `liquid`, `sdf`, `conifer`, `treeskeleton`, `sweep`, `needles`, `generate`, `sample`, `normal`, `merge`, `points`, `assert`.
- **Live in the page:** `daedala/solvers/ocean`, `daedala/solvers/swe`, `daedala/solvers/liquid`, `daedala/solvers/liquid-ocean`, `daedala/solvers/liquid-whitewater`, `daedala/solvers/liquid-surface`, `daedala/solvers/rigid`, `daedala/solvers/strands`, `daedala/solvers/particles`, `daedala/solvers/boids`, `daedala/solvers/sdf`, `daedala/solvers/medium`, `daedala/solvers/caustics`, `daedala/cache`.
- **Page nodes:** `daedala/nodes/trees`, `daedala/nodes/impostor`.

## Pictures

![A wooden dinghy tied by its bow and stern lines alongside the float, on a grey-green swell](media/dinghy.jpg)

The dinghy on its lines at the float.

![Under the pier in a gale: grey water surging between the cross-braced pilings, spray coming off a piling, rain slanting past the gangway and the float](media/gale.jpg)

The pier's pilings in a gale.

![The cove from above the spruce: the pier and the float, boulders on a cobble beach, surf breaking on the ledges and a boat on its mooring](media/from-above.jpg)

The cove from above the trees.

## Run it

Requirements:

- Node 22.18 or newer;
- a GPU with WebGPU, for the bakes in Node and for the page (Chrome or Edge 113+, Safari 26+);
- ImageMagick (`magick`) and `unzip`, for the textures.

```sh
npm install                       # Daedala comes from github:metavert-io/daedala
npm run assets                    # CC0 textures (ambientCG) and rock models (Poly Haven) into web/public (git-ignored)
npm run daedala -- project trust  # Daedala runs a project's scenes and bakes only once you trust it
npm run bake                      # the shore, the props, the trees and the gulls' field: web/public/data
npm run bake -- sets              # the gale's biggest sets at the pier, for the tour: web/public/cache/pier
npm run dev                       # http://127.0.0.1:5173
```

- `npm run assets` downloads about 880 MB of texture and model archives (kept in `assets-src/`) and packs 51 MB of
  textures and 23 MB of simplified rocks (with `gltfpack`).
- `npm run bake` takes about 5 seconds and writes 12 MB; `npm run bake -- sets` takes about a minute on the GPU and
  writes a 24 MB cache. Without the cache the page still runs, and the tour shows the pier's sets as the cove's own water
  draws them.
- `npm test` runs the scenes' checks; `npm run build` builds the page into `web/dist`.
- To work against a Daedala checkout instead of the installed copy, set `DAEDALA_DIR=/path/to/daedala` for any of these.

In the page:

- **Watch the gale come in:** a 77-second tour with captions: the sea, the tide hours at a time, the float and the
  dinghy, then the gale and its biggest sets at the pier.
- **Explore:** W, A, S, D to fly, Q and E down and up, Shift for speed, drag to look; the camera goes under the water too.
  The panel chooses the light (overcast dawn, golden hour, noon, stormy dusk) and sets the storm (5 to 26 m/s), the rain,
  the fog and how fast the tide runs.
- Address options: `?tour` (start the tour straight away), `?shot` (no overlay), `?cam=x,y,z,tx,ty,tz` (a camera),
  `?light=dawn|golden|noon|storm`, `?storm=0..1`, `?tide=0..1`, `?sets` (play the baked sets at once),
  `?scale=1` (fixed resolution; otherwise it adapts to hold the frame rate).

Tools: `tools/shot.mjs <url> <out.png>` (a screenshot in headless Chromium), `tools/views.mjs <dir>` (six fixed views),
`tools/seq.mjs` and `tools/frames.mjs` (screenshots at times or at frames), `tools/ready.mjs` (time to the first frames),
`tools/heightmap.mjs` and `tools/relief.mjs` (maps of the shore and the sea bed), `tools/where.mjs` (the land's height at
points). The browser tools need `npx playwright install chromium` once.

## Credits

Photo-scanned materials from [ambientCG](https://ambientcg.com) and rock models from [Poly Haven](https://polyhaven.com),
all CC0 1.0 (public domain). They are downloaded by `npm run assets`, not stored here; `CREDITS.md` lists each one.

## Licence

MIT, Copyright (c) 2026 Metavert LLC: see `LICENSE`.

Made with Daedala and Claude Code.
