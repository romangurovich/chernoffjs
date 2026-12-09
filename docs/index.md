---
layout: home

hero:
  name: chernoffjs
  text: Faces for your data
  tagline: Encode up to 16 variables as facial features, drawn as crisp 2D SVG or sculpted, softly lit 3D heads. TypeScript, zero runtime dependencies, works in Node and the browser.
  image:
    src: /hero.svg
    alt: A Chernoff face
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Open the playground
      link: /playground
    - theme: alt
      text: Gallery
      link: /gallery

features:
  - title: 16 perceptual features
    details: Head shape, jaw, eyes, pupils, brows, nose, mouth curve and opening, ears… each a value in [0, 1], the same for every renderer.
  - title: 2D that reads at any size
    details: Anatomical contours, almond eyes, tapered brows, drawn noses and lips. Four templates from minimal line art to shaded portraits.
  - title: Sculpted 3D
    details: A head sculpted from facial planes — brow ridge, eye sockets, cheekbones, nose, lips, chin — rendered by a built-in rasterizer with soft light and ambient occlusion.
  - title: Data in, faces out
    details: Map columns to features with domains, ranges, inversion and log/sqrt scales. Bundled example data sets to start from.
  - title: Make it yours
    details: Templates are lists of parts. Swap a nose, add glasses, re-sculpt the 3D face or restyle colors without forking anything.
  - title: No dependencies
    details: Pure TypeScript. Output is SVG strings, RGBA pixels, PNG data URLs or a canvas — plus OBJ export for Blender and three.js.
---

<HeroFaces />

## Thirty seconds of code

```ts
import { DATASETS, mapRows, renderGrid, portrait2D } from 'chernoffjs';

const cars = DATASETS.cars;
const faces = mapRows(cars.rows, cars.dimensions);   // data → features in [0, 1]

const svg = renderGrid(
  faces.map((params, i) => ({ params, label: String(cars.rows[i].model) })),
  { columns: 5, face2d: { template: portrait2D } },
);
```

<DatasetGallery dataset="cars" :size="110" />
