# Custom templates

A template is an ordered list of **parts**. Each part receives the face's resolved layout and style and returns what to draw. Change a face by replacing, adding or removing parts — no forking required.

## 2D parts

```ts
import { classic2D, replacePart, addPart, removePart, primitives2D as P, renderFace2D } from 'chernoffjs';

let t = removePart(classic2D, 'ears');

// A round red nose instead of the drawn one.
t = replacePart(t, 'nose', ({ g }) => P.circle(g.cx, g.noseTop + g.noseLen, g.noseHalf, { fill: '#d33' }));

// Glasses, drawn after the eyes.
t = addPart(t, {
  id: 'glasses',
  build: ({ g, style }) => [-1, 1].map((s) =>
    P.circle(g.cx + s * g.eyeDx, g.eyeY, g.eyeRx * 1.35, { stroke: style.ink, strokeWidth: 1.2 })),
}, 'nose');

renderFace2D({ mouthCurve: 0.9 }, { template: t });
```

A part's `build(ctx)` gets:

- `ctx.g` — the `Layout2D`: positions and sizes of everything (`cx`, `headRx`, `eyeY`, `eyeDx`, `eyeRx`, `browY`, `noseTop`, `noseLen`, `mouthY`, `mouthRx`, …) in the 100 × 100 design space;
- `ctx.style` — the merged `Style2D`;
- `ctx.params` — the raw feature values, if you want to encode something yourself;
- `ctx.ids` — unique gradient ids for this face (used by shaded parts).

The built-in parts are exported as `parts2D` (`defs`, `neck`, `ears`, `head`, `planes`, `hair`, `brows`, `eyes`, `nose`, `mouth`), so you can assemble your own look:

```ts
import { defineTemplate2D, parts2D } from 'chernoffjs';

export const sketch = defineTemplate2D({
  name: 'sketch',
  description: 'Portrait shading without hair or color.',
  style: { skin: '#f6efe6' },
  parts: [parts2D.defs(), parts2D.head(true), parts2D.planes(0.6), parts2D.brows(), parts2D.eyes(), parts2D.nose(), parts2D.mouth()],
});
```

## 3D parts and sculpt features

3D templates have **parts** (meshes: `head`, `neck`, `ears`, `eyes`) and **sculpt features** (displacement and paint on the head surface).

A sculpt feature is a set of plain functions of position on the face — they compose by addition:

```ts
import { realistic3D, setSculpt, removeSculpt, bump } from 'chernoffjs';

// Dimples.
let t = setSculpt(realistic3D, {
  id: 'dimples',
  displace: (x, y, g) => -0.012 * bump(Math.abs(x) - g.mouth.halfWidth * 1.25, y - g.mouth.y, 0.025, 0.03),
});

// A painted beauty mark.
t = setSculpt(t, {
  id: 'mark',
  paint: (x, y, c, g) => (Math.hypot(x - 0.2, y - g.mouth.y - 0.08) < 0.012 ? [0.2, 0.12, 0.1] : c),
});

t = removeSculpt(t, 'hair');   // bald
```

- `displace(x, y, g)` returns height added along +Z (out of the face) at model point `(x, y)`.
- `paint(x, y, color, g, style)` returns a new color for the face there.
- `inflate(p, g)` / `paintHead(p, color, g, style)` act anywhere on the head (that's how hair works).
- `g` is the `Layout3D`: skull size (`A`, `B`, `C`), `eye`, `brow`, `nose`, `mouth`, `cheekY`, `chinY`, `ear`, plus `baseZ(x, y)` and helpers.

Mesh parts return `Mesh` objects; build them with `ellipsoid`, `column`, `tube` or your own triangles, and attach them to the face with `ctx.surfaceZ(x, y)`:

```ts
import { addPart3D, ellipsoid, realistic3D } from 'chernoffjs';

const clownNose = addPart3D(realistic3D, {
  id: 'clown-nose',
  build: ({ g, surfaceZ }) => ellipsoid({
    id: 'ball', color: '#d22', radii: [0.07, 0.07, 0.07],
    center: [0, g.nose.tip + 0.02, surfaceZ(0, g.nose.tip) + 0.03],
    material: { specular: 0.6, shininess: 60 },
  }),
});
```

## Your own data features

Parts get `ctx.params`, so a custom part can encode a feature chernoffjs doesn't have — hat height, glasses, a tie color. Map your data into a feature you don't otherwise use (say `earSize`) and read it in your part.
