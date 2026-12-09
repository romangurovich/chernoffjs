# chernoffjs

Chernoff faces for the web, in TypeScript. Encode up to 16 variables as facial features and draw them as **2D SVG** or **sculpted, softly lit 3D heads**. No runtime dependencies; works in Node and the browser.

**Documentation, live playground and gallery:** https://chernoffjs.0to1.pro (or run `npm run docs:dev` locally).

![Motor Trend cars as 2D portrait faces](docs/public/images/cars-portrait.svg)
![A 3D face from three angles](docs/public/images/hero-3d.svg)

## Quick start

```bash
npm install chernoffjs
```

```ts
import { DATASETS, mapRows, renderGrid, renderFace2D, renderFace3D, portrait2D } from 'chernoffjs';

// One face: 16 features in [0, 1], anything omitted is neutral (0.5)
const svg2d = renderFace2D({ mouthCurve: 0.9, eyeSize: 0.7 }, { width: 240, height: 240, template: portrait2D });
const svg3d = renderFace3D({ mouthCurve: 0.9, eyeSize: 0.7 }, { width: 240, height: 240, yaw: -20 });

// A data set → faces → labelled grid
const cars = DATASETS.cars;
const faces = mapRows(cars.rows, cars.dimensions);
const grid = renderGrid(faces.map((params, i) => ({ params, label: String(cars.rows[i]!.model) })), { columns: 5 });
```

## What's inside

| | |
|---|---|
| **Features** | `headWidth`, `headHeight`, `jawWidth`, `eyeSize`, `eyeSpacing`, `eyeSlant`, `pupilSize`, `browHeight`, `browSlant`, `noseLength`, `noseWidth`, `mouthWidth`, `mouthCurve`, `mouthOpen`, `mouthHeight`, `earSize` |
| **Mapping** | `mapRows(rows, dimensions)` with per-column `domain`, `range`, `invert`, `scale: 'linear' \| 'sqrt' \| 'log'`; `autoDimensions` for quick looks |
| **2D templates** | `classic` (line art), `portrait` (shaded facial planes, hair, color), `cartoon`, `minimal` |
| **3D templates** | `realistic` (painted, soft light), `clay` (monochrome sculpt), `lowpoly` (faceted, fastest) |
| **2D primitives** | smooth head contour, almond eyes with lids and iris, tapered brows, drawn nose, lips with cupid's bow, detailed ears, `smoothPath` |
| **3D sculpt** | skull with a face plane and tapered jaw; brow ridge, eye sockets and lids, cheekbones, nose (bridge, alae, nostrils), lips, philtrum, chin, hair — each a swappable sculpt feature |
| **3D rendering** | built-in rasterizer: z-buffer, per-pixel lighting, ambient occlusion, anti-aliasing; PNG/data-URL/canvas output; optional vector (SVG polygon) renderer; OBJ export |
| **Data sets** | `iris` (species means), `cars` (20 rows of `mtcars`), `cities` (synthetic) |

![2D templates](docs/public/images/template-2d-classic.svg)
![Portrait template](docs/public/images/template-2d-portrait.svg)
![Clay template](docs/public/images/template-3d-clay.svg)

## Customizing

```ts
import { classic2D, replacePart, addPart, primitives2D as P, realistic3D, setSculpt, bump, SKIN_TONES } from 'chernoffjs';

// 2D: swap or add parts
const t2 = replacePart(classic2D, 'nose', ({ g }) => P.circle(g.cx, g.noseTop + g.noseLen, g.noseHalf, { fill: '#d33' }));

// 3D: add a sculpt feature, restyle, reshape
const t3 = setSculpt(realistic3D, {
  id: 'dimples',
  displace: (x, y, g) => -0.012 * bump(Math.abs(x) - g.mouth.halfWidth * 1.25, y - g.mouth.y, 0.025, 0.03),
});
renderFace3D(params, { template: t3, style: { skin: SKIN_TONES.tan }, dimensions: { scale: [1.1, 1, 0.85] }, ranges: { mouthCurve: [-0.12, 0.12] } });
```

## Docs site

The `docs/` folder is a VitePress site with live, interactive examples (3D faces render in a Web Worker) and a generated API reference.

```bash
npm run docs:dev       # dev server on 0.0.0.0:5173 (regenerates the API reference first)
npm run docs:build     # static site in docs/.vitepress/dist
npm run preview        # build, then serve the built site on 0.0.0.0:5173
```

`.github/workflows/docs.yml` deploys it to Cloudflare Pages at https://chernoffjs.0to1.pro on pushes to `main` (pull requests get preview URLs). It needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Development

```bash
npm install
npm test               # vitest
npm run typecheck
npm run build          # → dist/
npm run examples       # regenerates docs/public images; full gallery in examples/output/
```

## Limitations

- 3D faces are rendered on the CPU: about 90 ms at 150 px and 280 ms at 300 px in Node. For many faces in a browser, render in a Web Worker (`rasterizeFace3D` returns transferable pixels), or use 2D.
- The vector 3D renderer sorts triangles back to front and can show small sorting artifacts; the raster renderer is the default for that reason.
- Chernoff faces suit exploration more than precise comparison. Which variable goes to which feature matters — see the guide's "Designing good encodings".
