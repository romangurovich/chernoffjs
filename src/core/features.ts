import { clamp } from './math.js';

/**
 * The facial features that can encode a data dimension. Every feature takes a
 * normalized value in `[0, 1]`; `0.5` is the neutral face. Templates decide
 * how a value turns into geometry, so the same {@link FaceParams} can be drawn
 * in 2D or 3D, in any template.
 */
export const FEATURES = [
  { name: 'headWidth', label: 'Head width', low: 'narrow', high: 'wide' },
  { name: 'headHeight', label: 'Head height', low: 'short', high: 'tall' },
  { name: 'jawWidth', label: 'Jaw width', low: 'pointed chin', high: 'round / square jaw' },
  { name: 'eyeSize', label: 'Eye size', low: 'small', high: 'large' },
  { name: 'eyeSpacing', label: 'Eye spacing', low: 'close together', high: 'far apart' },
  { name: 'eyeSlant', label: 'Eye slant', low: 'outer corners down', high: 'outer corners up' },
  { name: 'pupilSize', label: 'Pupil size', low: 'tiny', high: 'large' },
  { name: 'browHeight', label: 'Brow height', low: 'low', high: 'raised' },
  { name: 'browSlant', label: 'Brow slant', low: 'worried', high: 'angry' },
  { name: 'noseLength', label: 'Nose length', low: 'short', high: 'long' },
  { name: 'noseWidth', label: 'Nose width', low: 'narrow', high: 'wide' },
  { name: 'mouthWidth', label: 'Mouth width', low: 'narrow', high: 'wide' },
  { name: 'mouthCurve', label: 'Mouth curve', low: 'frown', high: 'smile' },
  { name: 'mouthOpen', label: 'Mouth opening', low: 'closed', high: 'open' },
  { name: 'mouthHeight', label: 'Mouth height', low: 'high (near nose)', high: 'low (near chin)' },
  { name: 'earSize', label: 'Ear size', low: 'small', high: 'large' },
] as const;

export type FeatureName = (typeof FEATURES)[number]['name'];

/** A complete set of normalized feature values, each in `[0, 1]`. */
export type FaceParams = Record<FeatureName, number>;

export const FEATURE_NAMES: readonly FeatureName[] = FEATURES.map((f) => f.name);

/** All features at `0.5`. */
export const NEUTRAL_FACE: Readonly<FaceParams> = Object.freeze(
  Object.fromEntries(FEATURE_NAMES.map((n) => [n, 0.5])) as FaceParams,
);

/**
 * Build a full {@link FaceParams} from a partial one. Missing features default
 * to neutral; values are clamped to `[0, 1]`; NaN becomes neutral.
 */
export function faceParams(partial: Partial<FaceParams> = {}): FaceParams {
  const out = { ...NEUTRAL_FACE };
  for (const name of FEATURE_NAMES) {
    const v = partial[name];
    if (v !== undefined && !Number.isNaN(v)) out[name] = clamp(v);
  }
  return out;
}

/**
 * Features ordered roughly by how readily people perceive them. Used by
 * {@link autoDimensions} so that the first columns of a data set land on the
 * most noticeable features.
 */
export const PERCEPTUAL_PRIORITY: readonly FeatureName[] = [
  'mouthCurve', 'eyeSize', 'headHeight', 'mouthWidth', 'browSlant', 'headWidth',
  'eyeSpacing', 'noseLength', 'mouthOpen', 'browHeight', 'jawWidth', 'eyeSlant',
  'pupilSize', 'noseWidth', 'earSize', 'mouthHeight',
];
