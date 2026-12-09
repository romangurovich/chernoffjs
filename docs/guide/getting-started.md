# Getting started

## Install

```bash
npm install chernoffjs
```

chernoffjs is an ES module with TypeScript types and no runtime dependencies. It runs in browsers, Node 20+, Deno and Bun.

## One face

Every face is described by up to 16 numbers between 0 and 1. Anything you leave out is neutral (`0.5`).

```ts
import { renderFace2D, renderFace3D } from 'chernoffjs';

const params = { mouthCurve: 0.9, eyeSize: 0.7, browHeight: 0.65 };

const svg2d = renderFace2D(params, { width: 240, height: 240 });           // SVG string
const svg3d = renderFace3D(params, { width: 240, height: 240, yaw: -20 }); // SVG with an embedded PNG
document.querySelector('#face').innerHTML = svg2d;
```

<FaceRow :items="[{ params: { mouthCurve: 0.9, eyeSize: 0.7, browHeight: 0.65 }, label: 'renderFace2D' }]" :size="160" />
<FaceRow :items="[{ params: { mouthCurve: 0.9, eyeSize: 0.7, browHeight: 0.65 }, label: 'renderFace3D' }]" mode="3d" :size="160" />

## Many faces from data

```ts
import { mapRows, renderGrid } from 'chernoffjs';

const rows = [
  { city: 'Avalon', safety: 88, air: 91, jobs: 60 },
  { city: 'Ironvale', safety: 35, air: 25, jobs: 82 },
  { city: 'Glasswick', safety: 48, air: 45, jobs: 92 },
];

const faces = mapRows(rows, [
  { column: 'safety', feature: 'mouthCurve' }, // safer → bigger smile
  { column: 'air', feature: 'eyeSize' },
  { column: 'jobs', feature: 'headHeight' },
]);

const svg = renderGrid(faces.map((params, i) => ({ params, label: rows[i].city })), { columns: 3 });
```

<FaceRow :items="[
  { params: { mouthCurve: 1, eyeSize: 1, headHeight: 0 }, label: 'Avalon' },
  { params: { mouthCurve: 0, eyeSize: 0, headHeight: 0.69 }, label: 'Ironvale' },
  { params: { mouthCurve: 0.25, eyeSize: 0.3, headHeight: 1 }, label: 'Glasswick' },
]" />

`mapRows` scales each column to `[0, 1]` using its minimum and maximum. See [Mapping data to faces](./mapping-data) for domains, inversion and log scales.

## In the browser with a canvas

For interactive 3D, draw straight onto a canvas:

```ts
import { drawFace3D, realistic3D } from 'chernoffjs';

const canvas = document.querySelector('canvas');
drawFace3D(canvas, params, { template: realistic3D, yaw: -25 });
```

A 150 × 150 face renders in about 90 ms and a 300 × 300 one in about a quarter of a second. For many faces or live sliders, render in a Web Worker with `rasterizeFace3D` (it returns plain RGBA pixels that you can transfer) — that is what this site does.

## Next steps

- Browse [the 16 features](./features) to see what each one does.
- Try everything at once in the [playground](/playground).
- Pick a look: [2D templates](./2d) or [3D templates](./3d).
