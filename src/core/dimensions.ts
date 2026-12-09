import { clamp, lerp } from './math.js';
import { FEATURE_NAMES, PERCEPTUAL_PRIORITY, faceParams, type FaceParams, type FeatureName } from './features.js';

export type Row = Record<string, number | string | null | undefined>;

/** Maps one data column onto one facial feature. */
export interface Dimension {
  /** Column name in each data row. */
  column: string;
  /** Facial feature that encodes the column. */
  feature: FeatureName;
  /** Data range mapped onto the feature range. Defaults to the column's min/max. */
  domain?: [number, number];
  /**
   * Sub-range of the feature `[0, 1]` that the domain maps onto. Use e.g.
   * `[0.2, 0.8]` to stop extreme values producing grotesque faces.
   * Default `[0, 1]`.
   */
  range?: [number, number];
  /** Flip the direction (high data values → low feature values). */
  invert?: boolean;
  /** Pre-scaling of the data. Default `'linear'`. */
  scale?: 'linear' | 'sqrt' | 'log';
}

const scaleFn = {
  linear: (x: number) => x,
  sqrt: (x: number) => Math.sqrt(Math.max(0, x)),
  log: (x: number) => Math.log(Math.max(x, Number.MIN_VALUE)),
};

const num = (v: Row[string]): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/** Compute a column's `[min, max]`, ignoring non-numeric cells. */
export function columnDomain(rows: Row[], column: string, scale: Dimension['scale'] = 'linear'): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const r of rows) {
    const v = scaleFn[scale](num(r[column]));
    if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  return lo === Infinity ? [0, 1] : [lo, hi];
}

/**
 * Convert data rows into face parameters.
 *
 * Features without a mapped dimension stay neutral (`0.5`). Missing or
 * non-numeric cells also become neutral. A constant column maps to the middle
 * of its range.
 */
export function mapRows(rows: Row[], dimensions: Dimension[]): FaceParams[] {
  const seen = new Set<FeatureName>();
  for (const d of dimensions) {
    if (!FEATURE_NAMES.includes(d.feature)) throw new Error(`Unknown feature "${d.feature}"`);
    if (seen.has(d.feature)) throw new Error(`Feature "${d.feature}" is mapped twice`);
    seen.add(d.feature);
  }
  const resolved = dimensions.map((d) => {
    const scale = d.scale ?? 'linear';
    const f = scaleFn[scale];
    const [lo, hi] = d.domain ? [f(d.domain[0]), f(d.domain[1])] : columnDomain(rows, d.column, scale);
    return { d, f, lo, hi, range: d.range ?? ([0, 1] as [number, number]) };
  });
  return rows.map((row) => {
    const p: Partial<FaceParams> = {};
    for (const { d, f, lo, hi, range } of resolved) {
      const v = f(num(row[d.column]));
      if (!Number.isFinite(v)) continue;
      let t = hi === lo ? 0.5 : clamp((v - lo) / (hi - lo));
      if (d.invert) t = 1 - t;
      p[d.feature] = lerp(range[0], range[1], t);
    }
    return faceParams(p);
  });
}

/**
 * Assign columns to features in order of perceptual salience. Handy for
 * exploration; hand-written dimensions are better for presentation.
 *
 * @param columns Column names, most important first.
 * @param features Features to use, most salient first. Defaults to {@link PERCEPTUAL_PRIORITY}.
 */
export function autoDimensions(columns: string[], features: readonly FeatureName[] = PERCEPTUAL_PRIORITY): Dimension[] {
  if (columns.length > features.length) {
    throw new Error(`Cannot encode ${columns.length} columns with ${features.length} features`);
  }
  return columns.map((column, i) => ({ column, feature: features[i]! }));
}
