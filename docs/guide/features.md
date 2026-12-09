# The 16 features

A face is a `FaceParams` object: 16 numbers in `[0, 1]`. `0.5` is neutral, `0` and `1` are the extremes. The same object renders in every 2D and 3D template, so you can switch looks without touching your data mapping.

```ts
import { FEATURES, NEUTRAL_FACE, faceParams } from 'chernoffjs';

FEATURES;        // [{ name: 'headWidth', label: 'Head width', low: 'narrow', high: 'wide' }, ...]
NEUTRAL_FACE;    // every feature at 0.5
faceParams({ eyeSize: 2, mouthCurve: NaN });  // fills in, clamps to [0, 1], NaN → 0.5
```

<FeatureTable />

## How far features move

Each template turns the `[0, 1]` value into geometry with a **range** table: for example, 2D eye half-width runs from 3.2 to 8.2 design units. You can widen or narrow any range per render, which is useful when a feature looks too subtle or too extreme for your audience:

```ts
renderFace2D(params, { ranges: { eyeRx: [2, 12], browAngle: [-40, 40] } });
renderFace3D(params, { ranges: { mouthCurve: [-0.12, 0.12] } });
```

See `DEFAULT_RANGES_2D` and `DEFAULT_RANGES_3D` in the [API reference](/api/) for every range and its units.
