# Grids & layout

`renderGrid` lays faces out in rows with labels and an optional title, and returns one SVG string.

```ts
import { renderGrid, portrait2D, realistic3D } from 'chernoffjs';

renderGrid(items, {
  columns: 5,                 // default: near-square
  cellWidth: 140, cellHeight: 140,
  labelHeight: 18, padding: 8,
  title: 'Motor Trend cars, 1974',
  background: '#fff', textColor: '#333', fontFamily: 'Inter, sans-serif',
  face2d: { template: portrait2D },            // options for every 2D face
});

renderGrid(items, { mode: '3d', face3d: { template: realistic3D, yaw: -20 } });
```

Each item is `{ params, label?, camera? }`. In 3D mode, `camera` overrides the view per face — e.g. a turntable:

```ts
renderGrid([-40, 0, 40].map((yaw) => ({ params, label: `${yaw}°`, camera: { yaw } })), { mode: '3d', columns: 3 });
```

<div class="cf-faces">
  <Face v-for="y in [-40, 0, 40]" :key="y" :params="{ mouthCurve: 0.2, browSlant: 0.8, jawWidth: 0.9 }" mode="3d" :size="140" :yaw="y" :label="`${y}°`" />
</div>

## Building your own layout

`face2DNode(params, opts)` and `face3DNode(params, opts)` return SVG node trees sized to `width × height`. Wrap them in your own `<g transform>` to place faces on a scatter plot, a map or a timeline, then `serialize` the result:

```ts
import { face2DNode, group, svgDocument } from 'chernoffjs';

const marks = points.map((p) => group({ transform: `translate(${p.x - 20} ${p.y - 20})` }, [face2DNode(p.params, { width: 40, height: 40 })]));
const svg = svgDocument(marks, 800, 500, { background: '#fff' });
```

## Size and performance

- 2D faces are a few kilobytes each and render in well under a millisecond.
- 3D faces cost about 50–90 ms each at 150 px (mesh detail follows the cell size; `lowpoly` is the fastest) and are embedded as PNG. For more than ~50 faces in a browser, render in a Web Worker and draw to canvases.
