import type { FaceParams } from '../core/features.js';
import { mix, parseColor, scale, type RGB } from '../core/color.js';
import { clamp, normalize, smoothstep, type Vec3 } from '../core/math.js';
import { column, ellipsoid, type Mesh } from './geometry.js';
import { layout3D, type Dimensions3D, type Layout3D, type Ranges3D } from './layout.js';
import { DEFAULT_SCULPT, headMesh, sculpt, surfaceZ, type SculptFeature } from './sculpt.js';
import { DEFAULT_STYLE_3D, type Style3D } from './style.js';
import type { Camera3D } from './camera.js';

export interface PartContext3D {
  params: FaceParams;
  g: Layout3D;
  style: Style3D;
  /** The template's sculpt features (used by the head; other parts can read them). */
  sculpt: SculptFeature[];
  /** Front surface depth of the sculpted face at `(x, y)`. */
  surfaceZ(x: number, y: number): number;
  /** Scale a base segment count by `style.detail` (min 4). */
  seg(n: number): number;
  /** The sculpted head mesh, built once and shared with parts that need it. */
  head(): Mesh;
}

export interface Part3D {
  id: string;
  build(ctx: PartContext3D): Mesh | Mesh[] | null;
}

export interface Template3D {
  name: string;
  description: string;
  parts: Part3D[];
  /** Displacement/paint features applied to the head surface. */
  sculpt: SculptFeature[];
  style?: Partial<Style3D>;
  ranges?: Partial<Ranges3D>;
  /** Default renderer: `raster` (per-pixel, embedded PNG) or `vector` (flat-shaded SVG polygons). */
  renderer?: 'raster' | 'vector';
  /** Default camera/lighting settings for this look (callers' options win). */
  camera?: Camera3D & { flatShading?: boolean };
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

/** Return a copy with sculpt feature `id` replaced (or appended if new). */
export function setSculpt(t: Template3D, feature: SculptFeature): Template3D {
  const exists = t.sculpt.some((f) => f.id === feature.id);
  return { ...t, sculpt: exists ? t.sculpt.map((f) => (f.id === feature.id ? feature : f)) : [...t.sculpt, feature] };
}
export const removeSculpt = (t: Template3D, id: string): Template3D => ({ ...t, sculpt: t.sculpt.filter((f) => f.id !== id) });

const sides = [-1, 1] as const;
const SKIN_MATERIAL = { specular: 0.18, shininess: 22, wrap: 0.35, subsurface: 0.35 };

/** Eyeball albedo: sclera, iris with radial fibers and a dark limbal ring, pupil. */
function eyePaint(center: Vec3, g: Layout3D, style: Style3D): (p: Vec3) => RGB {
  const iris = parseColor(style.iris), sclera = parseColor(style.sclera);
  return (p) => {
    const d = normalize([p[0] - center[0], p[1] - center[1], p[2] - center[2]]);
    const a = Math.acos(clamp(d[2], -1, 1));
    if (a < g.eye.pupil) return [0.02, 0.02, 0.025];
    if (a < g.eye.iris) {
      const t = (a - g.eye.pupil) / (g.eye.iris - g.eye.pupil);
      const phi = Math.atan2(d[1], d[0]);
      const fibers = 0.82 + 0.18 * Math.sin(phi * 38 + Math.sin(phi * 7) * 2.5);
      let c = scale(mix(scale(iris, 1.3), scale(iris, 0.7), t), fibers);
      c = mix(c, [0.05, 0.05, 0.06], smoothstep(0.78, 1, t) * 0.8); // limbal ring
      return mix(c, [0.03, 0.03, 0.03], smoothstep(0.12, 0, t) * 0.6);
    }
    return mix(sclera, [0.92, 0.74, 0.7], smoothstep(g.eye.iris * 1.6, 1.5, a) * 0.6);
  };
}

/** Reusable parts the built-in templates are made of. */
export const parts3D = {
  /** The sculpted head (skull + every sculpt feature). */
  head: (): Part3D => ({ id: 'head', build: (c) => c.head() }),
  /** A neck that fades into the frame's bottom edge; excluded from framing so the head fills the image. */
  neck: (): Part3D => ({
    id: 'neck',
    build: ({ g, style, seg }) => {
      const m = column('neck', {
        center: [0, -0.18 * g.C], y0: -0.3 * g.B, y1: -2.3 * g.B,
        radius: (y) => { const k = 1 + 0.12 * smoothstep(-1.3 * g.B, -2.3 * g.B, y); return [0.58 * g.A * k, 0.6 * g.C * k]; },
        color: style.skin, segments: seg(40), rings: seg(16),
      });
      m.fit = false;
      m.closed = false;
      m.material = SKIN_MATERIAL;
      // The jaw shades the top of the neck.
      m.ao = m.positions.map((p) => 0.45 + 0.55 * smoothstep(g.chinY + 0.05, g.chinY - 0.5, p[1]));
      return m;
    },
  }),
  ears: (): Part3D => ({
    id: 'ears',
    build: ({ g, style, seg }) =>
      sides.map((s) => {
        const ry = g.ear.size * 0.7, rz = g.ear.size * 0.4, rx = 0.05 * g.s;
        const x = s * (g.halfWidthAt(g.ear.y) - 0.01);
        const m = ellipsoid({
          id: `ear${s}`, center: [x, g.ear.y, -0.2 * g.C], radii: [rx, ry, rz], color: style.skin,
          detail: [seg(28), seg(20)], turn: -s * 0.62,
          // Hollow out the outer face (the concha) and curl the rim.
          deform: (p) => {
            const r2 = (p[1] / ry) ** 2 + (p[2] / rz) ** 2;
            const dish = p[0] * s > 0 ? -s * rx * 1.4 * Math.max(0, 1 - r2 * 1.25) : 0;
            return [p[0] + dish, p[1], p[2]];
          },
          material: SKIN_MATERIAL,
          paint: () => mix(parseColor(style.skin), [0.8, 0.45, 0.42], style.blush * 0.4),
        });
        m.ao = m.positions.map((p) => {
          const ly = (p[1] - g.ear.y) / ry;
          return 0.55 + 0.45 * smoothstep(0.2, 0.9, Math.abs(ly) + Math.abs(p[0] - x) / rx * 0.3);
        });
        return m;
      }),
  }),
  /** Eyeballs set into the sculpted sockets; the lids occlude and shade them. */
  eyes: (): Part3D => ({
    id: 'eyes',
    build: (c) => {
      const { g, style } = c;
      return sides.map((s) => {
        const center: Vec3 = [s * g.eye.x, g.eye.y, g.eye.z];
        const m = ellipsoid({
          id: `eye${s}`, center, radii: [g.eye.r, g.eye.r, g.eye.r], color: style.sclera,
          detail: [c.seg(48), c.seg(32)], paint: eyePaint(center, g, style),
          material: { specular: 0.9, shininess: 110, wrap: 0.1, subsurface: 0 },
        });
        m.ao = m.positions.map((p) => {
          const surf = c.surfaceZ(p[0], p[1]);
          const gap = Number.isNaN(surf) ? 1 : (p[2] - surf) / (0.045 * g.s);
          const lidShadow = 1 - 0.35 * smoothstep(-0.2, 1, (p[1] - g.eye.y) / g.eye.h);
          return clamp(gap, 0.2, 1) * lidShadow;
        });
        return m;
      });
    },
  }),
};

const FULL_PARTS = (): Part3D[] => [parts3D.neck(), parts3D.head(), parts3D.ears(), parts3D.eyes()];
const WITH_HAIR: SculptFeature[] = [...DEFAULT_SCULPT, sculpt.hair()];

/** Smooth, sculpted, painted heads: skin, lips, brows, irises, per-pixel light. */
export const realistic3D: Template3D = defineTemplate3D({
  name: 'realistic',
  description: 'Sculpted head with facial planes, painted features and soft per-pixel lighting.',
  parts: FULL_PARTS(),
  sculpt: WITH_HAIR,
  renderer: 'raster',
});

/** Same sculpt in a single clay color: reads the facial planes without the distraction of paint. */
export const clay3D: Template3D = defineTemplate3D({
  name: 'clay',
  description: 'Monochrome clay maquette: the shape of every feature, little color.',
  parts: FULL_PARTS(),
  sculpt: WITH_HAIR,
  renderer: 'raster',
  style: {
    skin: '#b49e89', hair: '#8f7a66', lips: '#a38a77', brow: '#6f5c4d', iris: '#55483e', sclera: '#d9cfc3',
    mouthInside: '#4a3529', teeth: '#d4c8b9', blush: 0, paintStrength: 0.5,
  },
  camera: { lighting: { key: [-0.85, 0.35, 0.4], keyIntensity: 1.5, ambient: 0.16, fillIntensity: 0.1, rim: 0.4, exposure: 0.74 } },
});

/** Faceted, low-resolution faces with crisp painted features. Fast; good for big grids. */
export const lowpoly3D: Template3D = defineTemplate3D({
  name: 'lowpoly',
  description: 'Faceted, flat-shaded low-poly faces. The fastest 3D look, good for large grids.',
  parts: [parts3D.head(), parts3D.ears(), parts3D.eyes()],
  sculpt: WITH_HAIR,
  renderer: 'raster',
  style: { detail: 0.34 },
  camera: { flatShading: true },
});

/** @deprecated Renamed to {@link realistic3D}. */
export const classic3D = realistic3D;

export const TEMPLATES_3D: Record<string, Template3D> = { realistic: realistic3D, clay: clay3D, lowpoly: lowpoly3D };

/** Build the meshes for one face. */
export function buildFace3D(
  params: FaceParams,
  template: Template3D = realistic3D,
  opts: { style?: Partial<Style3D>; ranges?: Partial<Ranges3D>; dimensions?: Dimensions3D } = {},
): Mesh[] {
  const style = { ...DEFAULT_STYLE_3D, ...template.style, ...opts.style };
  const g = layout3D(params, opts.dimensions, { ...template.ranges, ...opts.ranges });
  let head: Mesh | undefined;
  const ctx: PartContext3D = {
    params, g, style, sculpt: template.sculpt, surfaceZ: surfaceZ(g, template.sculpt),
    seg: (n) => Math.max(4, Math.round(n * style.detail)),
    head: () => (head ??= headMesh(g, template.sculpt, style, style.detail)),
  };
  return template.parts.flatMap((p) => {
    const out = p.build(ctx);
    return out === null ? [] : Array.isArray(out) ? out : [out];
  });
}

export type { Style3D } from './style.js';
export { DEFAULT_STYLE_3D, SKIN_TONES } from './style.js';
