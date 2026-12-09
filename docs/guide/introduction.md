# What are Chernoff faces?

In 1973 the statistician Herman Chernoff proposed drawing each row of a multivariate data set as a cartoon face, with every variable controlling one facial feature: one sets the width of the head, another the curve of the mouth, another the size of the eyes. People are extraordinarily good at reading faces, so differences between rows jump out — a cluster of wide, smiling faces next to a cluster of narrow, frowning ones is easier to spot than the same pattern in a table of numbers.

<FaceRow :items="[
  { params: { mouthCurve: 0.9, eyeSize: 0.7, headWidth: 0.4 }, label: 'Row A' },
  { params: { mouthCurve: 0.85, eyeSize: 0.75, headWidth: 0.35 }, label: 'Row B' },
  { params: { mouthCurve: 0.15, eyeSize: 0.3, headWidth: 0.85, browSlant: 0.85 }, label: 'Row C' },
  { params: { mouthCurve: 0.1, eyeSize: 0.25, headWidth: 0.9, browSlant: 0.9 }, label: 'Row D' },
]" template="portrait" />

## When they work well

- **Spotting groups and outliers** among a few dozen items with 4–16 variables each.
- **Gestalt comparisons**: "these two are alike, that one is different" without reading values.
- **Engaging presentations** where a chart of bars would be ignored.

## When to reach for something else

- **Precise comparisons.** Nobody can read "eye size 0.62" off a face. Use bar charts or tables when exact values matter.
- **Hundreds of items.** Faces need room; past ~100, consider small multiples of simpler marks.
- **Unequal salience.** Viewers notice the mouth and eyes far more than ear size. chernoffjs lets you choose which variable goes where — put the important ones on salient features ([Designing good encodings](./best-practices)).

## What chernoffjs gives you

- The **16 features** of a face as numbers in `[0, 1]` — see [The 16 features](./features).
- **Mapping helpers** to turn data columns into features — see [Mapping data](./mapping-data).
- **2D renderers** that produce SVG with four templates — see [2D faces](./2d).
- **A 3D renderer** with sculpted heads and a software rasterizer — see [3D faces](./3d).
- **Customization** at every level: colors, feature ranges, head proportions, and templates built from swappable parts — see [Custom templates](./custom-templates).
