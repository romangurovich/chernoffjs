import { lerp, smoothstep, type Vec3 } from '../core/math.js';
import type { FaceParams } from '../core/features.js';
import type { Range } from '../face2d/layout.js';

/**
 * Resolved 3D proportions for one face. Model space: +Y up, +Z out of the
 * face, origin at the center of the head, head half-height ≈ 1.
 *
 * The head is a "base skull" (an ellipsoid with a tapered jaw, flattened
 * face plane and receding lower face) that sculpt features then displace
 * along +Z. Everything a part needs to place itself is here.
 */
export interface Layout3D {
  /** Half width, half height, front depth and back depth of the base skull. */
  A: number; B: number; C: number; Cb: number;
  /** Jaw taper `0..1` (1 = no taper). */
  jaw: number;
  /** min(width, height) scale from {@link Dimensions3D}, for sizes that shouldn't stretch. */
  s: number;
  /** Map a unit-sphere point onto the base skull (no features). */
  base(u: Vec3): Vec3;
  /** Front surface depth of the base skull at `(x, y)`, or `NaN` outside its silhouette. */
  baseZ(x: number, y: number): number;
  /** How much sculpting applies at `(x, y)`: 1 on the face, fading to 0 towards the sides. */
  frontWeight(x: number, y: number): number;
  /** Half width of the base skull at height `y`. */
  halfWidthAt(y: number): number;

  eye: {
    /** Distance of each eye from the midline, height, opening half-width/half-height, tilt (radians, + = outer corners up). */
    x: number; y: number; w: number; h: number; tilt: number;
    /** Eyeball radius and center depth. */
    r: number; z: number;
    /** Iris and pupil sizes as angles from the gaze axis (radians). */
    iris: number; pupil: number;
    /** Depth of the orbital hollow around the eye. */
    orbit: number;
  };
  brow: { y: number; angle: number; thickness: number };
  nose: { root: number; tip: number; len: number; width: number; out: number };
  mouth: { y: number; halfWidth: number; curve: number; open: number; lip: number };
  cheekY: number;
  chinY: number;
  ear: { size: number; y: number };
}

/** Stretch the whole head independently of the data. */
export interface Dimensions3D {
  /** Multipliers for head width, height and depth. Default `[1, 1, 1]`. */
  scale?: [number, number, number];
}

/** Min/max per feature, in model units or degrees. */
export interface Ranges3D {
  headA: Range; headB: Range; jaw: Range;
  eyeW: Range; eyeX: Range; eyeTilt: Range; pupil: Range;
  browLift: Range; browAngle: Range;
  noseLen: Range; noseWidth: Range; noseOut: Range;
  mouthWidth: Range; mouthCurve: Range; mouthOpen: Range; mouthLevel: Range;
  ear: Range;
}

export const DEFAULT_RANGES_3D: Ranges3D = {
  headA: [0.64, 0.88], headB: [0.88, 1.1], jaw: [0.45, 1.0],
  eyeW: [0.075, 0.17], eyeX: [0.28, 0.46], eyeTilt: [-18, 18], pupil: [0.2, 0.85],
  browLift: [-0.02, 0.1], browAngle: [-24, 24],
  noseLen: [0.2, 0.46], noseWidth: [0.07, 0.15], noseOut: [0.12, 0.26],
  mouthWidth: [0.12, 0.32], mouthCurve: [-0.09, 0.09], mouthOpen: [-0.12, 0.12], mouthLevel: [0, 1],
  ear: [0.18, 0.42],
};

/** Frame radius that fits the largest head any data can produce; see `Camera3D.frameRadius`. */
export const FACE_FRAME_RADIUS = 1.12;

const FRONT_POWER = 0.6; // < 1 flattens the face plane

export function layout3D(p: FaceParams, dims: Dimensions3D = {}, ranges: Partial<Ranges3D> = {}): Layout3D {
  const R = { ...DEFAULT_RANGES_3D, ...ranges };
  const at = (r: Range, t: number) => lerp(r[0], r[1], t);
  const [kx, ky, kz] = dims.scale ?? [1, 1, 1];
  const s = Math.min(kx, ky);
  const A = at(R.headA, p.headWidth) * kx;
  const B = at(R.headB, p.headHeight) * ky;
  const C = 0.84 * kz, Cb = 1.0 * kz;
  const jaw = at(R.jaw, p.jawWidth);

  // Base skull. Each height sy has an elliptical cross-section with half width W(sy), front depth
  // Df(sy) and back depth Db(sy); the front is flattened into a face plane by FRONT_POWER.
  const g1 = (v: number, c: number, w: number) => Math.exp(-(((v - c) / w) ** 2));
  const W = (sy: number) => {
    const rho = Math.sqrt(Math.max(0, 1 - sy * sy));
    const profile = 1 + 0.035 * g1(sy, 0.2, 0.3) - (1 - jaw) * smoothstep(-0.12, -0.85, sy) + 0.12 * smoothstep(-0.7, -1, sy);
    return A * rho ** 0.72 * profile;
  };
  const Df = (sy: number) => C * Math.max(0, 1 - sy * sy) ** 0.3 * (1 - 0.06 * smoothstep(-0.25, -1, sy)) * (1 - 0.06 * smoothstep(0.2, 0.9, sy));
  const Db = (sy: number) => Cb * Math.max(0, 1 - sy * sy) ** 0.36 * (1 + 0.08 * g1(sy, 0.25, 0.4)) * (1 - 0.42 * smoothstep(-0.05, -0.85, sy));
  const halfW = W;
  const zOf = (szn: number, sy: number) => (szn >= 0 ? Df(sy) * szn ** FRONT_POWER : Db(sy) * szn);
  const base = (u: Vec3): Vec3 => {
    const rho = Math.hypot(u[0], u[2]);
    if (rho < 1e-9) return [0, u[1] * B, 0];
    return [(u[0] / rho) * W(u[1]), u[1] * B, zOf(u[2] / rho, u[1])];
  };
  const unitAt = (x: number, y: number) => {
    const sy = y / B;
    if (Math.abs(sy) >= 1) return null;
    const sxn = x / W(sy);
    if (Math.abs(sxn) >= 1) return null;
    const szn = Math.sqrt(1 - sxn * sxn);
    return { sy, szn, sz: szn * Math.sqrt(1 - sy * sy) };
  };
  const baseZ = (x: number, y: number) => { const u = unitAt(x, y); return u ? zOf(u.szn, u.sy) : NaN; };
  const frontWeight = (x: number, y: number) => { const u = unitAt(x, y); return u ? smoothstep(0.1, 0.45, u.sz) : 0; };

  // Eyes
  const ey = 0.05 * B;
  const ex = A * at(R.eyeX, p.eyeSpacing);
  const ew = at(R.eyeW, p.eyeSize) * s;
  const eh = ew * 0.43;
  const er = ew * 1.18;
  const orbit = 0.03 * s;
  const iris = 0.62;
  const eye = {
    x: ex, y: ey, w: ew, h: eh, tilt: (at(R.eyeTilt, p.eyeSlant) * Math.PI) / 180,
    r: er, z: baseZ(ex, ey) - orbit * 0.9 - 0.006 * s - er,
    iris, pupil: iris * at(R.pupil, p.pupilSize), orbit,
  };

  const brow = { y: ey + eh * 2.7 + at(R.browLift, p.browHeight) * ky, angle: (at(R.browAngle, p.browSlant) * Math.PI) / 180, thickness: 0.036 * s };

  const len = at(R.noseLen, p.noseLength) * ky;
  const root = ey - 0.01 * ky;
  const nose = { root, tip: root - len, len, width: at(R.noseWidth, p.noseWidth) * kx, out: at(R.noseOut, p.noseLength) * kz };

  const top = nose.tip - 0.13 * ky, bottom = Math.max(nose.tip - 0.33 * ky, -0.8 * B);
  const my = lerp(top, bottom, at(R.mouthLevel, p.mouthHeight));
  const room = 0.8 * halfW(my / B);
  const mouth = {
    y: my,
    halfWidth: Math.min(at(R.mouthWidth, p.mouthWidth) * kx, room),
    curve: at(R.mouthCurve, p.mouthCurve) * ky,
    open: Math.max(0, at(R.mouthOpen, p.mouthOpen)) * ky,
    lip: 0.042 * s,
  };

  return {
    A, B, C, Cb, jaw, s, base, baseZ, frontWeight, halfWidthAt: (y) => halfW(y / B),
    eye, brow, nose, mouth,
    cheekY: ey - 0.24 * B, chinY: -0.86 * B,
    ear: { size: at(R.ear, p.earSize) * s, y: ey - 0.12 * B },
  };
}
