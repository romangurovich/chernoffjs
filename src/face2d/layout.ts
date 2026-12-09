import { lerp } from '../core/math.js';
import type { FaceParams } from '../core/features.js';
import { headProfile, profileHalfWidth } from './primitives.js';

/**
 * Resolved 2D geometry in a 100 × 100 design space (y grows downwards),
 * computed once per face so every part agrees: brows sit above the eyes,
 * the mouth below the nose, the mouth stays inside the jaw.
 */
export interface Layout2D {
  cx: number; cy: number;
  headRx: number; headRy: number;
  /** Jaw width `0..1` (0 = pointed chin, 1 = square jaw). */
  jaw: number;
  eyeY: number; eyeDx: number;
  /** Half width and half height of the eye opening. */
  eyeRx: number; eyeRy: number;
  /** Degrees, positive = outer corners up. */
  eyeTilt: number;
  iris: number; pupil: number;
  browY: number; browLen: number; browThickness: number;
  /** Degrees, positive = inner ends down (angry). */
  browAngle: number;
  /** `tan(browAngle)`, kept for simple line brows. */
  browSlope: number;
  /** Nose root (eye line), length to the base, half width of the wings. */
  noseTop: number; noseLen: number; noseHalf: number;
  /** Full nose width (= 2 × noseHalf). */
  noseWidth: number;
  mouthY: number; mouthRx: number; mouthCurve: number; mouthOpen: number; lipThickness: number;
  /** Ear height; `earRx`/`earRy` give an elliptical approximation. */
  earH: number; earRx: number; earRy: number;
}

export type Range = [number, number];

/** Min/max geometry per feature (design-space units or degrees). */
export interface Ranges2D {
  headRx: Range; headRy: Range; jaw: Range;
  eyeRx: Range; eyeDx: Range; eyeTilt: Range; pupil: Range;
  browLift: Range; browAngle: Range;
  noseLen: Range; noseWidth: Range;
  mouthRx: Range; mouthCurve: Range; mouthOpen: Range; mouthLevel: Range;
  ear: Range;
}

export const DEFAULT_RANGES_2D: Ranges2D = {
  headRx: [27, 39], headRy: [35, 45], jaw: [0, 1],
  eyeRx: [3.2, 8.2], eyeDx: [0.3, 0.5], eyeTilt: [-18, 18], pupil: [0.22, 0.78],
  browLift: [0, 6.5], browAngle: [-24, 24],
  noseLen: [11, 22], noseWidth: [5.5, 12],
  mouthRx: [0.2, 0.55], mouthCurve: [-6, 6], mouthOpen: [-9, 9], mouthLevel: [0.1, 0.8],
  ear: [12, 25],
};

export function layout2D(p: FaceParams, ranges: Partial<Ranges2D> = {}): Layout2D {
  const R = { ...DEFAULT_RANGES_2D, ...ranges };
  const at = (r: Range, t: number) => lerp(r[0], r[1], t);
  const cx = 50, cy = 50;
  const headRx = at(R.headRx, p.headWidth);
  const headRy = at(R.headRy, p.headHeight);
  const jaw = at(R.jaw, p.jawWidth);

  const eyeY = cy - headRy * 0.06;
  const eyeRx = at(R.eyeRx, p.eyeSize);
  const eyeRy = eyeRx * 0.46;
  const iris = eyeRy * 1.3;
  const browAngle = at(R.browAngle, p.browSlant);

  const noseTop = eyeY;
  const noseLen = at(R.noseLen, p.noseLength);
  const noseHalf = at(R.noseWidth, p.noseWidth) / 2;

  const lowest = cy + headRy * 0.8;
  const lo = noseTop + noseLen + noseHalf * 0.6 + 3.5;
  const mouthY = Math.min(lowest, lo + (lowest - lo) * at(R.mouthLevel, p.mouthHeight));
  // Keep the mouth well inside the jaw at its height (and at the lower lip, a little lower).
  const profile = headProfile(jaw);
  const room = headRx * Math.min(profileHalfWidth(profile, (mouthY - cy) / headRy), profileHalfWidth(profile, (mouthY + 4 - cy) / headRy)) * 0.72;

  const earH = at(R.ear, p.earSize);
  return {
    cx, cy, headRx, headRy, jaw,
    eyeY, eyeDx: headRx * at(R.eyeDx, p.eyeSpacing), eyeRx, eyeRy, eyeTilt: at(R.eyeTilt, p.eyeSlant),
    iris, pupil: iris * at(R.pupil, p.pupilSize),
    browY: eyeY - eyeRy * 2.6 - at(R.browLift, p.browHeight), browLen: eyeRx * 2.5, browThickness: 2.6,
    browAngle, browSlope: Math.tan((browAngle * Math.PI) / 180),
    noseTop, noseLen, noseHalf, noseWidth: noseHalf * 2,
    mouthY, mouthRx: Math.min(headRx * at(R.mouthRx, p.mouthWidth), room),
    mouthCurve: at(R.mouthCurve, p.mouthCurve), mouthOpen: Math.max(0, at(R.mouthOpen, p.mouthOpen)),
    lipThickness: 2.3,
    earH, earRx: earH * 0.3, earRy: earH * 0.5,
  };
}
