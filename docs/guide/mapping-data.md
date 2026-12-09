# Mapping data to faces

`mapRows(rows, dimensions)` turns an array of objects into an array of `FaceParams`. Each **dimension** maps one column onto one feature.

```ts
import { mapRows, type Dimension } from 'chernoffjs';

const dimensions: Dimension[] = [
  { column: 'mpg',  feature: 'mouthCurve' },                     // efficient cars smile
  { column: 'hp',   feature: 'browSlant', range: [0.1, 0.9] },   // powerful cars scowl, but not grotesquely
  { column: 'qsec', feature: 'eyeSize', invert: true },          // quicker cars (low qsec) get bigger eyes
  { column: 'price', feature: 'headWidth', scale: 'log' },
  { column: 'year', feature: 'headHeight', domain: [1970, 2030] },
];

const faces = mapRows(rows, dimensions);
```

## Dimension options

| Option | Default | What it does |
|---|---|---|
| `column` | — | Key in each row. Numbers and numeric strings are used; anything else counts as missing. |
| `feature` | — | One of the [16 features](./features). Each feature may be used once. |
| `domain` | column min/max | Data values mapped to the ends of the range. Values outside are clamped. Fix it to compare several data sets on the same scale. |
| `range` | `[0, 1]` | Part of the feature's span to use. `[0.2, 0.8]` avoids extreme faces. |
| `invert` | `false` | High values give low features. |
| `scale` | `'linear'` | `'sqrt'` or `'log'` for skewed data (applied before the domain). |

Missing cells and unmapped features stay neutral (`0.5`); a constant column maps to the middle of its range.

## Quick exploration

`autoDimensions(columns)` assigns columns to features in order of perceptual salience (mouth curve first, ear size last). It's a fast way to look at a new data set; for anything you show others, choose mappings deliberately.

```ts
import { autoDimensions, mapRows } from 'chernoffjs';
const faces = mapRows(rows, autoDimensions(['revenue', 'growth', 'churn', 'nps']));
```

## Choosing what goes where

- Put your **most important variable on `mouthCurve`** — smiles and frowns are read instantly — and the next ones on `eyeSize`, head shape and `browSlant`.
- Match **meaning to expression** where you can: good → smile, risky → angry brows.
- Use `invert` rather than pre-processing so the mapping documents itself.
- Show a **legend** (a neutral face plus the mapping list) next to your faces.

More in [Designing good encodings](./best-practices).
