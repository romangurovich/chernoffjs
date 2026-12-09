import { lerp, smoothstep } from '../core/math.js';
import type { FaceParams } from '../core/features.js';
import type { Range } from '../face2d/layout.js';

/**
 * Resolved 3D geometry. The head is an ellipsoid with semi-axes
 * `(headA, headB, headC)` centered at the origin; +Z is the front, +Y is up.
 * `dimensions` scales the whole head so you can ask for flatter, deeper or
 * wider faces regardless of the data.
 */
export interface Dimensions3D {
  /** Overall multiplier of the head's width, height and depth. Default `[1, 1, 1]`. */
  scale?: [number, number, number];
}

export interface Layout3D {
  headA: number; headB: number; headC: number;
  /** Chin taper `0..1` (1 = no taper). */
  jaw: number;
  /** Half extent of the head at height `y` (accounts for the jaw taper). */
  halfWidthAt(y: number): number;
  /** Z coordinate of the head surface at `(x, y)`; `0` outside the silhouette. */
  surfaceZ(x: number, y: number): number;
  eyeY: number; eyeDx: number; eyeR: number; eyeTilt: number; pupilR: number;
  browY: number; browLen: number; browSlope: number; browR: number;
  noseY: number; noseLen: number; noseW: number; noseOut: number;
  mouthY: number; mouthRx: number; mouthCurve: number; mouthOpen: number; lipR: number;
  earR: number;
}

export interface Ranges3D {
  headA: Range; headB: Range; headC: Range; jaw: Range;
  eyeR: Range; eyeDx: Range; eyeTilt: Range; pupil: Range;
  browLift: Range; browAngle: Range;
  noseLen: Range; noseW: Range; noseOut: Range;
  mouthRx: Range; mouthCurve: Range; mouthOpen: Range;
  ear: Range;
}

export const DEFAULT_RANGES_3D: Ranges3D = {
  headA: [0.65, 1.0], headB: [0.85, 1.15], headC: [0.8, 0.8], jaw: [0.35, 1],
  eyeR: [0.07, 0.19], eyeDx: [0.25, 0.55], eyeTilt: [-22, 22], pupil: [0.3, 0.85],
  browLift: [0.05, 0.22], browAngle: [-25, 25],
  noseLen: [0.12, 0.42], noseW: [0.07, 0.24], noseOut: [0.1, 0.3],
  mouthRx: [0.18, 0.7], mouthCurve: [-0.16, 0.16], mouthOpen: [-0.2, 0.2],
  ear: [0.05, 0.2],
};

export function layout3D(p: FaceParams, dims: Dimensions3D = {}, ranges: Partial<Ranges3D> = {}): Layout3D {
  const R = { ...DEFAULT_RANGES_3D, ...ranges };
  const at = (r: Range, t: number) => lerp(r[0], r[1], t);
  const [sx, sy, sz] = dims.scale ?? [1, 1, 1];
  const headA = at(R.headA, p.headWidth) * sx;
  const headB = at(R.headB, p.headHeight) * sy;
  const headC = at(R.headC, 0.5) * sz;
  const jaw = at(R.jaw, p.jawWidth);

  const taper = (y: number) => 1 - (1 - jaw) * smoothstep(0, -1, y / headB);
  const halfWidthAt = (y: number) => headA * taper(y);
  const surfaceZ = (x: number, y: number) => {
    const a = halfWidthAt(y);
    const q = 1 - (x / a) ** 2 - (y / headB) ** 2;
    return q > 0 ? headC * Math.sqrt(q) : 0;
  };

  const eyeR = at(R.eyeR, p.eyeSize) * Math.min(sx, sy);
  const eyeY = headB * 0.18;
  const noseLen = at(R.noseLen, p.noseLength) * sy;
  const noseY = eyeY - eyeR * 0.6 - noseLen * 0.5;
  const mouthTop = noseY - noseLen * 0.5 - 0.12 * sy;
  const mouthBottom = -headB * 0.78;
  const mouthY = Math.max(mouthBottom, lerp(mouthTop, mouthBottom, p.mouthHeight));

  return {
    headA, headB, headC, jaw, halfWidthAt, surfaceZ,
    eyeY, eyeDx: headA * at(R.eyeDx, p.eyeSpacing), eyeR, eyeTilt: at(R.eyeTilt, p.eyeSlant),
    pupilR: eyeR * at(R.pupil, p.pupilSize),
    browY: eyeY + eyeR * 0.9 + at(R.browLift, p.browHeight) * sy, browLen: eyeR * 3.2,
    browSlope: Math.tan((at(R.browAngle, p.browSlant) * Math.PI) / 180), browR: 0.028 * Math.min(sx, sy),
    noseY, noseLen, noseW: at(R.noseW, p.noseWidth) * sx, noseOut: at(R.noseOut, p.noseLength) * sz,
    mouthY,
    mouthRx: Math.min(headA * at(R.mouthRx, p.mouthWidth), 0.8 * halfWidthAt(mouthY) * Math.sqrt(Math.max(0, 1 - (mouthY / headB) ** 2))),
    mouthCurve: at(R.mouthCurve, p.mouthCurve) * sy, mouthOpen: Math.max(0, at(R.mouthOpen, p.mouthOpen)) * sy,
    lipR: 0.032 * Math.min(sx, sy),
    earR: at(R.ear, p.earSize) * Math.min(sx, sy),
  };
}
