import { lerp } from '../core/math.js';
import type { FaceParams } from '../core/features.js';

/**
 * Resolved 2D geometry in a 100 × 100 design space. Computed once per face
 * from {@link FaceParams} and shared by every part of a template, so parts
 * stay consistent (e.g. brows always sit above the eyes, the mouth below the
 * nose).
 *
 * `ranges` lets you widen or narrow how far each feature can swing, i.e. the
 * customizable "dimensions" of the face.
 */
export interface Layout2D {
  cx: number; cy: number;
  headRx: number; headRy: number; jaw: number;
  eyeY: number; eyeDx: number; eyeRx: number; eyeRy: number; eyeTilt: number; pupil: number;
  browY: number; browLen: number; browSlope: number;
  noseTop: number; noseLen: number; noseWidth: number;
  mouthY: number; mouthRx: number; mouthCurve: number; mouthOpen: number;
  earRx: number; earRy: number;
}

export type Range = [number, number];

/** Min/max geometry per feature (in design-space units or degrees). */
export interface Ranges2D {
  headRx: Range; headRy: Range; jaw: Range;
  eyeRx: Range; eyeDx: Range; eyeTilt: Range; pupil: Range;
  browLift: Range; browAngle: Range;
  noseLen: Range; noseWidth: Range;
  mouthRx: Range; mouthCurve: Range; mouthOpen: Range; mouthLevel: Range;
  ear: Range;
}

export const DEFAULT_RANGES_2D: Ranges2D = {
  headRx: [26, 40], headRy: [33, 46], jaw: [0.3, 1],
  eyeRx: [3, 9], eyeDx: [0.25, 0.55], eyeTilt: [-22, 22], pupil: [0.25, 0.85],
  browLift: [1.5, 10], browAngle: [-25, 25],
  noseLen: [4, 17], noseWidth: [3, 14],
  mouthRx: [0.18, 0.7], mouthCurve: [-9, 9], mouthOpen: [-10, 10], mouthLevel: [0, 1],
  ear: [1.5, 7],
};

export function layout2D(p: FaceParams, ranges: Partial<Ranges2D> = {}): Layout2D {
  const R = { ...DEFAULT_RANGES_2D, ...ranges };
  const at = (r: Range, t: number) => lerp(r[0], r[1], t);
  const cx = 50, cy = 50;
  const headRx = at(R.headRx, p.headWidth);
  const headRy = at(R.headRy, p.headHeight);
  const jaw = headRx * at(R.jaw, p.jawWidth);

  const eyeRx = at(R.eyeRx, p.eyeSize);
  const eyeRy = eyeRx * 0.8;
  const eyeY = cy - headRy * 0.2;
  const eyeDx = headRx * at(R.eyeDx, p.eyeSpacing);
  const pupil = eyeRy * at(R.pupil, p.pupilSize);

  const browY = eyeY - eyeRy - at(R.browLift, p.browHeight);
  const browLen = eyeRx * 1.7;
  const browSlope = Math.tan((at(R.browAngle, p.browSlant) * Math.PI) / 180);

  const noseTop = eyeY + eyeRy + 1.5;
  const noseLen = at(R.noseLen, p.noseLength);
  const noseWidth = at(R.noseWidth, p.noseWidth);

  const lowest = cy + headRy - 5;
  const lo = noseTop + noseLen + noseWidth * 0.3 + 4;
  const mouthY = Math.min(lowest, lo + (lowest - lo) * at(R.mouthLevel, p.mouthHeight));

  // Keep the mouth inside the (jaw-narrowed) head outline.
  const u = Math.min(1, Math.max(0, (mouthY - cy) / headRy));
  const roomAtMouth = lerp(headRx, jaw, u) * Math.sqrt(1 - u * u) * 0.8;

  const earRx = at(R.ear, p.earSize);
  return {
    cx, cy, headRx, headRy, jaw,
    eyeY, eyeDx, eyeRx, eyeRy, eyeTilt: at(R.eyeTilt, p.eyeSlant), pupil,
    browY, browLen, browSlope,
    noseTop, noseLen, noseWidth,
    mouthY, mouthRx: Math.min(headRx * at(R.mouthRx, p.mouthWidth), roomAtMouth),
    mouthCurve: at(R.mouthCurve, p.mouthCurve), mouthOpen: Math.max(0, at(R.mouthOpen, p.mouthOpen)),
    earRx, earRy: earRx * 1.6,
  };
}
