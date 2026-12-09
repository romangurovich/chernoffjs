# Data sets

Three small data sets ship with the library, each with a hand-picked encoding. Use them to learn, to test templates, or as a model for your own.

```ts
import { DATASETS, mapRows } from 'chernoffjs';

const { rows, dimensions, labelColumn } = DATASETS.iris;
const faces = mapRows(rows, dimensions);
```

Every data set has `id`, `name`, `description`, `source`, `labelColumn`, `columns`, `rows` and `dimensions`.

## Fisher's Iris (species means)

The mean sepal and petal measurements (cm) of three iris species, from Fisher (1936). Petal size separates the species dramatically; sepal width barely.

<DatasetGallery dataset="iris" :size="150" />

## Motor Trend cars (1974)

Twenty cars from R's `mtcars`: fuel economy, cylinders, displacement, horsepower, rear axle ratio, weight and quarter-mile time. Efficient cars smile; powerful ones scowl.

<DatasetGallery dataset="cars" />

## Fictional city quality-of-life (synthetic)

Twelve **invented** cities scored 0–100 on housing, transit, safety, air quality, jobs, culture and cost. Made up for demos — not real measurements.

<DatasetGallery dataset="cities" mode="3d" :size="130" />

## Adding your own

Any array of objects works with `mapRows`. To package a data set the same way, implement the `Dataset` interface, and say honestly where the numbers come from.
