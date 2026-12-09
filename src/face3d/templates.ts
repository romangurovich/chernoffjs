import type { FaceParams } from '../core/features.js';
import type { Vec3 } from '../core/math.js';
import { ellipsoid, quadratic, tube, type Mesh } from './geometry.js';
import { layout3D, type Dimensions3D, type Layout3D, type Ranges3D } from './layout.js';

export interface Style3D {
  skin: string; lips: string; eyeWhite: string; pupil: string; brow: string; mouthInside: string;
  /** Mesh resolution multiplier. `1` is default; `0.5` for big grids, `2` for close-ups. */
  detail: number;
}

export const DEFAULT_STYLE_3D: Style3D = {
  skin: '#f2c29b', lips: '#b5465a', eyeWhite: '#fdfdfd', pupil: '#1d1d1f', brow: '#4a3223', mouthInside: '#4a0f1a', detail: 1,
};

export interface PartContext3D {
  params: FaceParams;
  g: Layout3D;
  style: Style3D;
  /** Scale a base segment count by `style.detail` (min 3). */
  seg(n: number): number;
}

export interface Part3D {
  id: string;
  build(ctx: PartContext3D): Mesh | Mesh[] | null;
}

export interface Template3D {
  name: string;
  description: string;
  parts: Part3D[];
  style?: Partial<Style3D>;
  ranges?: Partial<Ranges3D>;
}

export const defineTemplate3D = (t: Template3D): Template3D => t;

export function replacePart3D(t: Template3D, id: string, build: Part3D['build']): Template3D {
  if (!t.parts.some((p) => p.id === id)) throw new Error(`Template "${t.name}" has no part "${id}"`);
  return { ...t, parts: t.parts.map((p) => (p.id === id ? { id, build } : p)) };
}
export function addPart3D(t: Template3D, part: Part3D, before?: string): Template3D {
  const parts = [...t.parts];
  const i = before ? parts.findIndex((p) => p.id === before) : -1;
  parts.splice(i < 0 ? parts.length : i, 0, part);
  return { ...t, parts };
}
export const removePart3D = (t: Template3D, id: string): Template3D => ({ ...t, parts: t.parts.filter((p) => p.id !== id) });

const sides = [-1, 1] as const;
const det = (c: PartContext3D, lon: number, lat: number): [number, number] => [c.seg(lon), c.seg(lat)];

export const parts3D = {
  head: (): Part3D => ({
    id: 'head',
    build: (c) => {
      const { g } = c;
      return ellipsoid({
        id: 'head', center: [0, 0, 0], radii: [g.headA, g.headB, g.headC], color: c.style.skin, detail: det(c, 40, 30),
        deform: (p) => [p[0] * (g.halfWidthAt(p[1]) / g.headA), p[1], p[2]],
      });
    },
  }),
  ears: (): Part3D => ({
    id: 'ears',
    build: (c) =>
      sides.map((s) =>
        ellipsoid({
          id: `ear${s}`, center: [s * c.g.headA * 0.97, c.g.eyeY * 0.2, -c.g.headC * 0.05],
          radii: [c.g.earR * 0.4, c.g.earR * 1.4, c.g.earR * 0.8], color: c.style.skin, detail: det(c, 12, 8),
        }),
      ),
  }),
  eyes: (): Part3D => ({
    id: 'eyes',
    build: (c) => {
      const { g, style } = c;
      return sides.flatMap((s) => {
        const x = s * g.eyeDx;
        const zr = g.eyeR * 0.6;
        const z = g.surfaceZ(x, g.eyeY) - zr * 0.15;
        return [
          ellipsoid({
            id: `eye${s}`, center: [x, g.eyeY, z], radii: [g.eyeR * 1.2, g.eyeR, zr], color: style.eyeWhite,
            // Left eye (s = -1): outer corner up = positive tilt.
            tilt: (-s * g.eyeTilt * Math.PI) / 180, detail: det(c, 16, 10),
          }),
          ellipsoid({
            id: `pupil${s}`, center: [x, g.eyeY, z + zr * 0.7], radii: [g.pupilR, g.pupilR, g.pupilR * 0.5],
            color: style.pupil, detail: det(c, 12, 8), matte: true, zBias: zr,
          }),
        ];
      });
    },
  }),
  brows: (): Part3D => ({
    id: 'brows',
    build: (c) => {
      const { g } = c;
      return sides.map((s) => {
        const mid = s * g.eyeDx, half = g.browLen / 2;
        const pts: Vec3[] = [];
        const n = c.seg(8);
        for (let i = 0; i <= n; i++) {
          const t = i / n; // 0 = inner, 1 = outer
          const x = mid - s * half + s * g.browLen * t;
          const y = g.browY + g.browSlope * half * (1 - 2 * t);
          pts.push([x, y, g.surfaceZ(x, y) + g.browR * 0.4]);
        }
        return tube(`brow${s}`, pts, g.browR, c.style.brow, 6, g.browR * 2);
      });
    },
  }),
  nose: (): Part3D => ({
    id: 'nose',
    build: (c) => {
      const { g } = c;
      return ellipsoid({
        id: 'nose', center: [0, g.noseY, g.surfaceZ(0, g.noseY) + g.noseOut * 0.1],
        radii: [g.noseW / 2, g.noseLen / 2, g.noseOut], color: c.style.skin, detail: det(c, 14, 10),
      });
    },
  }),
  mouth: (): Part3D => ({
    id: 'mouth',
    build: (c) => {
      const { g, style } = c;
      // y is up: a smile (curve > 0) raises the corners and dips the middle.
      const cornerY = g.mouthY + g.mouthCurve * 0.5;
      const ctrlY = g.mouthY - g.mouthCurve * 1.5;
      const corner = (s: number): Vec3 => {
        const x = s * g.mouthRx;
        return [x, cornerY, g.surfaceZ(x, cornerY) + g.lipR * 0.3];
      };
      const snap = (pts: Vec3[]): Vec3[] => pts.map(([x, y]) => [x, y, g.surfaceZ(x, y) + g.lipR * 0.4]);
      const n = c.seg(12);
      const upper = snap(quadratic(corner(-1), [0, ctrlY, 0], corner(1), n));
      const out: Mesh[] = [];
      if (g.mouthOpen > 0.02) {
        const lowerCtrl = ctrlY - g.mouthOpen * 2;
        const lower = snap(quadratic(corner(1), [0, lowerCtrl, 0], corner(-1), n));
        // The mouth interior is a strip stretched between the two lip curves.
        const lowerLtoR = [...lower].reverse();
        const positions: Vec3[] = [...upper, ...lowerLtoR].map(([x, y, z]) => [x, y, z - g.lipR * 0.2]);
        const triangles: Mesh['triangles'] = [];
        for (let k = 0; k < upper.length - 1; k++) {
          const a = k, b = k + 1, d = upper.length + k, e = upper.length + k + 1;
          triangles.push([a, d, b], [b, d, e]);
        }
        out.push(
          { id: 'mouth-inside', positions, triangles, color: style.mouthInside, matte: true, zBias: g.lipR },
          tube('lower-lip', lower, g.lipR, style.lips, 8, g.lipR * 3),
        );
      }
      out.push(tube('upper-lip', upper, g.lipR, style.lips, 8, g.lipR * 3));
      return out;
    },
  }),
};

/** Full-featured faces: ears, brows, bulging eyes, nose and lips on a tapered head. */
export const classic3D: Template3D = defineTemplate3D({
  name: 'classic',
  description: 'Smooth shaded 3D heads with ears, brows, eyes, nose and lips.',
  parts: [parts3D.head(), parts3D.ears(), parts3D.brows(), parts3D.eyes(), parts3D.nose(), parts3D.mouth()],
});

/** Low-poly and quick: good for grids of hundreds of faces. */
export const lowpoly3D: Template3D = defineTemplate3D({
  name: 'lowpoly',
  description: 'Faceted, low-resolution faces. Cheap to render in large grids.',
  style: { detail: 0.5 },
  parts: [parts3D.head(), parts3D.ears(), parts3D.brows(), parts3D.eyes(), parts3D.nose(), parts3D.mouth()],
});

export const TEMPLATES_3D: Record<string, Template3D> = { classic: classic3D, lowpoly: lowpoly3D };

/** Build the meshes for one face. */
export function buildFace3D(
  params: FaceParams,
  template: Template3D = classic3D,
  opts: { style?: Partial<Style3D>; ranges?: Partial<Ranges3D>; dimensions?: Dimensions3D } = {},
): Mesh[] {
  const style = { ...DEFAULT_STYLE_3D, ...template.style, ...opts.style };
  const g = layout3D(params, opts.dimensions, { ...template.ranges, ...opts.ranges });
  const ctx: PartContext3D = { params, g, style, seg: (n) => Math.max(3, Math.round(n * style.detail)) };
  return template.parts.flatMap((p) => {
    const out = p.build(ctx);
    return out === null ? [] : Array.isArray(out) ? out : [out];
  });
}
