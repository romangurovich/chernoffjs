# chernoffjs

Chernoff faces for the web, in TypeScript. Encode up to 16 variables as facial features and draw them as **2D SVG** or **3D shaded SVG** faces. No runtime dependencies, no canvas or WebGL needed, works in Node and the browser.

![Cars as 2D cartoon faces](docs/images/cars-2d-cartoon.svg)
![A 3D face from three angles](docs/images/hero-3d.svg)

## Install and quick start

```bash
npm install chernoffjs   # or clone this repo and run `npm run build`
```

```ts
import { DATASETS, mapRows, renderGrid, renderFace2D, renderFace3D } from 'chernoffjs';

// 1. One face from hand-set features (each 0..1, 0.5 = neutral)
const svg = renderFace2D({ mouthCurve: 0.9, eyeSize: 0.7 }, { width: 240, height: 240 });

// 2. A data set → faces → labelled grid
const cars = DATASETS.cars;
const faces = mapRows(cars.rows, cars.dimensions);
const grid = renderGrid(
  faces.map((params, i) => ({ params, label: String(cars.rows[i]!.model) })),
  { columns: 5, title: cars.name },
);

// 3. Same faces in 3D
const grid3d = renderGrid(items, { mode: '3d', face3d: { yaw: -18, pitch: 8 } });
```

All render functions return SVG strings. `face2DNode` / `face3DNode` return the underlying node tree if you want to embed or post-process it.

## Concepts

| Layer | What it is | Where |
|---|---|---|
| **Features** | 16 named values in `[0, 1]` (`eyeSize`, `mouthCurve`, `browSlant`, …). `FEATURES` lists them with low/high meanings. | `core/features` |
| **Dimensions** | Your data → features. A `Dimension` maps a column to a feature with optional `domain`, `range`, `invert`, `scale`. | `core/dimensions` |
| **Primitives** | Pure functions returning SVG nodes (2D: `head`, `eye`, `brow`, `nose`, `mouth`, `ear`, …) or meshes (3D: `ellipsoid`, `tube`, `quadratic`). | `face2d/primitives`, `face3d/geometry` |
| **Layout** | Turns features into geometry (positions, sizes, angles) once per face so parts stay consistent. | `face2d/layout`, `face3d/layout` |
| **Templates** | Ordered lists of *parts* built from primitives. Built in: 2D `classic`, `minimal`, `cartoon`; 3D `classic`, `lowpoly`. | `face2d/templates`, `face3d/templates` |
| **Renderers** | `renderFace2D`, `renderFace3D`, `renderGrid`, `toOBJ`. | `render`, `face3d/render` |

See [docs/GUIDE.md](docs/GUIDE.md) for the details below with more examples.

### Customizable dimensions

- **Canvas size**: `width`, `height`; in 2D `fit: 'stretch'` also deforms the face to fill a non-square box.
- **3D head proportions**: `dimensions: { scale: [width, height, depth] }`.
- **Feature ranges**: `ranges` overrides how far each feature swings (e.g. `{ eyeRx: [2, 12], browAngle: [-40, 40] }`).
- **Data mapping**: `domain`, `range`, `invert`, `scale: 'linear' | 'sqrt' | 'log'` per `Dimension`.
- **Style**: `style` colors (2D `skin`, `outline`, …; 3D `skin`, `lips`, `detail` mesh resolution).
- **3D camera**: `yaw`, `pitch`, `distance` (`Infinity` = orthographic), `light`, `ambient`.

### Custom templates

```ts
import { classic2D, replacePart, addPart, removePart, primitives2D as P } from 'chernoffjs';

let t = removePart(classic2D, 'ears');
t = replacePart(t, 'nose', ({ g }) => P.circle(g.cx, g.noseTop + g.noseLen, g.noseWidth / 2, { fill: 'red' }));
t = addPart(t, { id: 'hat', build: ({ g }) => P.path(`M${g.cx - 20} 12h40`, { stroke: '#222' }) }, 'eyes');
renderFace2D({}, { template: t });
```

3D works the same with `replacePart3D`, `addPart3D`, `removePart3D` and `parts3D`. Export meshes with `toOBJ(buildFace3D(params))`.

## Data sets

Bundled in `DATASETS`, each with a hand-picked encoding in `dimensions`:

| id | Rows | Source |
|---|---|---|
| `iris` | 3 species means | Fisher (1936) |
| `cars` | 20 cars | Motor Trend 1974 (`mtcars` subset) |
| `cities` | 12 fictional cities | **Synthetic**, invented for demos |

Pass your own `rows` (arrays of objects) to `mapRows`; use `autoDimensions(columns)` for a quick first look.

## Examples and development

```bash
npm install
npm test            # vitest
npm run build       # → dist/
npm run examples    # renders every data set to examples/output/ (open index.html)
```

`examples/playground.html` has sliders for every feature (build first, then serve the repo root).

## Limitations

- 3D uses a software painter's-algorithm renderer with flat shading: great for dozens of faces, not thousands. Use `lowpoly` or `style.detail` for large grids. Some depth-sorting artifacts at extreme angles are possible.
- Feature perception varies; Chernoff faces suit exploration more than precise comparison. Which variable goes to which feature matters (see `PERCEPTUAL_PRIORITY`).

## Sharing a dev build over Tailscale

`scripts/tunnel` publishes any local port to your tailnet over HTTPS from a container without TUN or root (userspace networking), so it works for any dev server, not just this one.

```bash
export TAILSCALE_AUTHKEY=tskey-auth-...   # reusable + ephemeral + tagged key
scripts/dev-share          # build, serve on :5173, publish; prints the https://<host>.<tailnet>.ts.net URL
scripts/tunnel up 3000     # or publish any other port
scripts/tunnel status
scripts/tunnel stop
```

HTTPS must be enabled for your tailnet (admin console → DNS → HTTPS Certificates). Only devices on your tailnet can open the URL. The first request after start-up can take a few seconds while the Let's Encrypt certificate is issued.

After the first `up`, the login is saved, so `scripts/tunnel restart` and later `up` calls don't need the key. To reach the tailnet from inside the container (e.g. to test the URL), use the local SOCKS5 proxy: `curl --socks5-hostname localhost:1055 https://<node>.<tailnet>.ts.net/`.
