# chernoffjs guide

## 1. Features

Every face is 16 numbers in `[0, 1]` ([`FEATURES`](../src/core/features.ts)). `0.5` is neutral, and `faceParams()` fills unset values and clamps the rest. The feature set is renderer-independent, so the same params work in every 2D and 3D template.

![All features, low to high](images/features-2d.svg)

## 2. Mapping data

```ts
const faces = mapRows(rows, [
  { column: 'mpg',  feature: 'mouthCurve' },
  { column: 'hp',   feature: 'browSlant', range: [0.1, 0.9] },   // avoid extreme scowls
  { column: 'qsec', feature: 'eyeSize', invert: true },
  { column: 'price', feature: 'headWidth', scale: 'log' },
]);
```

- Missing/non-numeric cells and unmapped features stay neutral.
- A constant column maps to the middle of its range.
- Use `domain` to share a scale across several `mapRows` calls (e.g. train/test).
- Choose salient features (mouth curve, eye size, head shape) for your most important variables. `autoDimensions` does this in order.

## 3. 2D rendering

`layout2D` computes everything in a 100×100 design space; the renderer scales it. Override per-feature geometry with `ranges`:

```ts
renderFace2D(params, { ranges: { browAngle: [-45, 45], eyeRx: [2, 12] } });
```

Built-in templates: `classic`, `minimal`, `cartoon` (`TEMPLATES_2D`).

## 4. 3D rendering

Heads are tapered ellipsoids (`layout3D`); eyes, nose and ears are ellipsoids, brows and lips are tubes. `renderMeshes` projects, back-face culls, flat-shades and depth-sorts them into SVG polygons.

```ts
renderFace3D(params, {
  yaw: -25, pitch: 8, distance: 4,
  dimensions: { scale: [1.1, 1, 0.7] },   // wider, flatter head
  style: { skin: '#c68642', detail: 1.5 },
});
```

`Mesh.zBias` nudges the sort order so decals (pupils, lips) win over the surface beneath. Add it to your own meshes if they z-fight.

For real GPU rendering, export with `toOBJ(buildFace3D(params))` or read the `Mesh[]` directly (positions + triangles + colour) to build `THREE.BufferGeometry`.

## 5. Writing your own parts

A part is `{ id, build(ctx) }` where `ctx` has `params`, the resolved layout `g`, and `style`. Return a node/mesh, an array, or `null`. Parts draw in order, so put backgrounds (ears, hair) first.

```ts
const monocle = { id: 'monocle', build: ({ g }) => P.circle(g.cx + g.eyeDx, g.eyeY, g.eyeRx * 1.8, { stroke: 'gold', strokeWidth: 1.5 }) };
const t = addPart(classic2D, monocle);
```

## 6. Adding data sets

Implement the `Dataset` interface (`id`, `name`, `description`, `source`, `labelColumn`, `columns`, `rows`, `dimensions`) and say honestly where the numbers come from.
