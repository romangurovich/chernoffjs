import { mix, parseColor, scale, type RGB } from '../core/color.js';
import { clamp, smoothstep, type Vec3 } from '../core/math.js';
import { computeNormals, sphereGrid, type Mesh } from './geometry.js';
import type { Layout3D } from './layout.js';
import type { Style3D } from './style.js';

/**
 * One sculpted region of the face. `displace` returns height added along +Z
 * at model point `(x, y)`; `paint` adjusts the skin color there. Both are
 * plain functions of position, so features compose by simple addition and
 * can be swapped in templates like 2D parts.
 */
export interface SculptFeature {
  id: string;
  /** Height added along +Z at `(x, y)`; applied to the face, fading out towards the sides. */
  displace?(x: number, y: number, g: Layout3D): number;
  /** Color change at `(x, y)` on the face. */
  paint?(x: number, y: number, c: RGB, g: Layout3D, style: Style3D): RGB;
  /** Outward offset anywhere on the head (e.g. hair volume), at base-skull point `p`. */
  inflate?(p: Vec3, g: Layout3D): number;
  /** Color change anywhere on the head (e.g. hair), at surface point `p`. */
  paintHead?(p: Vec3, c: RGB, g: Layout3D, style: Style3D): RGB;
  /** Specular/subsurface multiplier anywhere on the head; features' values multiply. */
  gloss?(p: Vec3, g: Layout3D): number;
}

/** Deterministic pseudo-random number in [0, 1) for an integer. */
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** 2D Gaussian bump, 1 at the center. */
export { hash };

export const bump = (dx: number, dy: number, sx: number, sy: number): number => Math.exp(-((dx / sx) ** 2) - (dy / sy) ** 2);

/** Eye-local coordinates: `u` along the eye towards the outer corner, `v` up, with tilt removed. */
function eyeLocal(x: number, y: number, g: Layout3D): { u: number; v: number; side: number } {
  const side = x < 0 ? -1 : 1;
  const du = side * x - g.eye.x, dv = y - (g.eye.y - g.eye.h * 0.22);
  const c = Math.cos(g.eye.tilt), s = Math.sin(g.eye.tilt);
  return { u: du * c + dv * s, v: -du * s + dv * c, side };
}

/** Almond distance: < 1 inside the eye opening, 1 on the lid margin. */
function almond(u: number, v: number, g: Layout3D): number {
  const h = v > 0 ? g.eye.h : g.eye.h * 0.82;
  // Corners slightly lower on the inner side, as in real eyes.
  const vv = v + (u < 0 ? 0.15 * g.eye.h * (-u / g.eye.w) : 0);
  return Math.sqrt((Math.abs(u) / g.eye.w) ** 1.7 + (vv / h) ** 2);
}

/** Lip geometry at x: the line where the lips meet, both lips' outer edges, and how open the mouth is there. */
export function lipsAt(x: number, g: Layout3D) {
  const { halfWidth: mw, curve, open, lip } = g.mouth;
  const fall = Math.sqrt(Math.max(0, 1 - (x / (mw * 1.02)) ** 2));
  const line = g.mouth.y + curve * (x / mw) ** 2;
  const o = open * fall;
  const upperIn = line + o / 2, lowerIn = line - o / 2;
  const t = Math.sqrt(fall);
  const cupid = 1 + 0.28 * Math.exp(-(((Math.abs(x) - 0.03 * g.s) / (0.022 * g.s)) ** 2)) - 0.22 * Math.exp(-((x / (0.014 * g.s)) ** 2));
  const upperOut = upperIn + lip * 0.85 * t * cupid;
  const lowerOut = lowerIn - lip * 1.15 * t;
  return { fall, line, open: o, upperIn, lowerIn, upperOut, lowerOut };
}

/** Soft 0..1 mask for `lo < y < hi`. */
const band = (y: number, lo: number, hi: number, soft: number) => smoothstep(lo - soft, lo + soft, y) * (1 - smoothstep(hi - soft, hi + soft, y));

const browSpine = (u: number, g: Layout3D) => {
  const inner = g.eye.x - g.eye.w * 1.1, outer = g.eye.x + g.eye.w * 1.45;
  const t = (u - inner) / (outer - inner);
  const y = g.brow.y + Math.tan(g.brow.angle) * (u - g.eye.x) + 0.024 * g.s * Math.sin(Math.PI * clamp(t) ** 0.85);
  return { t, y, thick: g.brow.thickness * (1 - 0.6 * clamp(t)) };
};

/** The built-in sculpt, from large planes to small details. */
export const sculpt = {
  /** Forehead bulge, temples, cheekbones and the hollows beneath them, chin. */
  planes: (): SculptFeature => ({
    id: 'planes',
    displace: (x, y, g) => {
      const ax = Math.abs(x);
      return (
        0.03 * bump(x, y - 0.55 * g.B, 0.45, 0.28) -
        0.022 * bump(ax - 0.8 * g.A, y - 0.32 * g.B, 0.1, 0.18) +
        0.038 * bump(ax - 0.56 * g.A, y - g.cheekY, 0.19, 0.12) -
        0.02 * bump(ax - 0.5 * g.A, y - g.cheekY + 0.24 * g.B, 0.13, 0.1) +
        0.065 * bump(x, y - g.chinY, 0.15, 0.1) +
        0.045 * bump(x, y - g.mouth.y, 0.24, 0.16) + // dental arch pushes the mouth forward
        0.02 * bump(x, y - (g.nose.tip - 0.02), 0.3, 0.12) + // maxilla
        0.012 * bump(ax - 0.1, y - g.chinY + 0.06, 0.06, 0.06) // chin pads
      ) * g.s;
    },
  }),
  /** Brow ridge, orbital hollows, eye openings with lids and creases. */
  eyes: (): SculptFeature => ({
    id: 'eyes',
    displace: (x, y, g) => {
      const { u, v } = eyeLocal(x, y, g);
      const d = almond(u, v, g);
      const { w, h, r, orbit } = g.eye;
      const upper = v > 0;
      let z = -orbit * bump(u, v + h * 0.2, w * 1.9, h * 3.4);
      z -= r * 1.6 * (1 - smoothstep(0.78, 1.0, d)); // the opening
      z += (upper ? 0.017 : 0.01) * g.s * Math.exp(-(((d - 1.02) / 0.17) ** 2)); // lid margins
      if (upper) z -= 0.008 * g.s * Math.exp(-(((d - 1.55) / 0.18) ** 2)); // upper lid crease
      else z += 0.005 * g.s * bump(u, v + h * 1.7, w * 0.9, h * 0.6); // lower lid fullness
      z += 0.035 * g.s * bump(Math.abs(x) - g.eye.x * 0.85, y - (g.eye.y + h * 2.5), w * 2.3, 0.07); // brow ridge
      z += 0.02 * g.s * bump(x, y - (g.eye.y + h * 2.1), 0.075, 0.07); // glabella
      return z;
    },
    paint: (x, y, c, g) => {
      const { u, v } = eyeLocal(x, y, g);
      const d = almond(u, v, g);
      // Faint shadowy tone around the eyes, darker lash line on the upper lid.
      let out = mix(c, [c[0] * 0.82, c[1] * 0.76, c[2] * 0.78], 0.35 * bump(u, v, g.eye.w * 1.6, g.eye.h * 2.6));
      if (v > 0) out = mix(out, [0.12, 0.08, 0.07], 0.75 * Math.exp(-(((d - 1.0) / 0.09) ** 2)));
      return out;
    },
  }),
  /** Painted brows on a slight raised ridge, following the brow angle and an arch. */
  brows: (): SculptFeature => ({
    id: 'brows',
    displace: (x, y, g) => {
      const b = browSpine(Math.abs(x), g);
      return 0.006 * g.s * Math.exp(-(((y - b.y) / b.thick) ** 2)) * smoothstep(-0.08, 0.05, b.t) * (1 - smoothstep(0.9, 1.05, b.t));
    },
    paint: (x, y, c, g, st) => {
      const u = Math.abs(x);
      const b = browSpine(u, g);
      const m = (1 - smoothstep(b.thick * 0.55, b.thick, Math.abs(y - b.y))) * smoothstep(-0.08, 0.05, b.t) * (1 - smoothstep(0.9, 1.05, b.t));
      if (m <= 0) return c;
      // Individual hairs: each thin column gets its own darkness, angled outwards like real brows.
      const strand = Math.floor((u - (y - b.y) * 0.8) / (0.0035 * g.s));
      const hair = 0.55 + 0.45 * hash(strand);
      return mix(c, parseColor(st.brow), clamp(m * hair * 0.97 * st.paintStrength));
    },
  }),
  /** Bridge, tip, alae (wings) and nostrils. */
  nose: (): SculptFeature => ({
    id: 'nose',
    displace: (x, y, g) => {
      const { root, tip, len, width, out } = g.nose;
      const ax = Math.abs(x);
      const t = (root - y) / len;
      let z = 0;
      if (t > -0.6 && t < 1.6) {
        const tt = clamp(t);
        let hgt = out * (0.14 + 0.86 * tt ** 1.7);
        if (t > 1) hgt *= Math.exp(-((((t - 1) * len) / 0.03) ** 2));
        if (t < 0) hgt *= Math.exp(-(((t * len) / 0.045) ** 2));
        const wdt = 0.042 + (width * 0.62 - 0.042) * tt ** 2;
        z += hgt * Math.exp(-((x / wdt) ** 2));
      }
      z += out * 0.24 * bump(x, y - (tip + 0.012), width * 0.5, 0.05); // tip
      z += out * 0.34 * bump(ax - width * 0.8, y - tip, width * 0.34, 0.048); // alae
      z -= out * 0.45 * bump(ax - width * 0.42, y - (tip - 0.03), width * 0.17, 0.013); // nostrils
      z -= 0.012 * bump(x, y - root, 0.06, 0.04); // nasion
      // Nasolabial folds: shallow grooves from the alae towards the mouth corners.
      const m = g.mouth;
      const ax0 = width * 1.05, ay0 = tip, ax1 = m.halfWidth * 1.15, ay1 = m.y + m.curve - 0.01;
      const dxs = ax1 - ax0, dys = ay1 - ay0;
      const k = clamp(((ax - ax0) * dxs + (y - ay0) * dys) / (dxs * dxs + dys * dys));
      const dist = Math.hypot(ax - (ax0 + k * dxs), y - (ay0 + k * dys));
      z -= 0.006 * g.s * Math.exp(-((dist / 0.017) ** 2)) * Math.sin(Math.PI * k) ** 0.5;
      return z;
    },
    paint: (x, y, c, g, st) => {
      const { tip, width } = g.nose;
      const nostril = bump(Math.abs(x) - width * 0.42, y - (tip - 0.03), width * 0.2, 0.016);
      const warm = st.blush * 0.45 * bump(x, y - tip, width * 0.9, 0.06);
      return mix(mix(c, [0.75, 0.32, 0.3], warm), [0.18, 0.08, 0.07], 0.7 * nostril);
    },
  }),
  /** Lips with a cupid's bow, philtrum, mouth corners, mentolabial fold; an open mouth with teeth. */
  mouth: (): SculptFeature => ({
    id: 'mouth',
    displace: (x, y, g) => {
      const L = lipsAt(x, g);
      if (L.fall <= 0) return -0.006 * g.s * bump(Math.abs(x) - g.mouth.halfWidth * 1.03, y - L.line, 0.016, 0.016);
      const t = Math.sqrt(L.fall);
      const uh = L.upperOut - L.upperIn, lh = L.lowerIn - L.lowerOut;
      let z = 0;
      z += 0.03 * g.s * t * Math.exp(-(((y - (L.upperIn + uh * 0.45)) / (uh * 0.65 + 1e-6)) ** 2));
      z += 0.04 * g.s * t * Math.exp(-(((y - (L.lowerIn - lh * 0.5)) / (lh * 0.65 + 1e-6)) ** 2));
      if (L.open < 0.004) z -= 0.012 * g.s * L.fall * Math.exp(-(((y - L.line) / 0.006) ** 2));
      else z -= 0.22 * band(y, L.lowerIn, L.upperIn, 0.004) * L.fall;
      // Philtrum: a shallow groove with two ridges between upper lip and nose.
      const sub = g.nose.tip - 0.045;
      const ph = band(y, L.upperOut + 0.008 * g.s, sub, 0.006);
      z += ph * (0.004 * Math.exp(-(((Math.abs(x) - 0.022 * g.s) / 0.009) ** 2)) - 0.004 * Math.exp(-((x / 0.012) ** 2))) * g.s;
      z -= 0.013 * g.s * bump(x, y - (L.lowerOut - 0.033), g.mouth.halfWidth * 0.8, 0.02); // mentolabial fold
      z -= 0.006 * g.s * bump(Math.abs(x) - g.mouth.halfWidth * 1.03, y - (g.mouth.y + g.mouth.curve), 0.016, 0.016); // corners
      return z;
    },
    paint: (x, y, c, g, st) => {
      const L = lipsAt(x, g);
      if (L.fall <= 0) return c;
      const soft = 0.004 * g.s;
      const lipMask = Math.max(band(y, L.upperIn, L.upperOut, soft), band(y, L.lowerOut, L.lowerIn, soft)) * smoothstep(0, 0.25, L.fall);
      let out = mix(c, parseColor(st.lips), 0.9 * lipMask * st.paintStrength);
      if (L.open >= 0.004) {
        const inside = band(y, L.lowerIn, L.upperIn, 0.002);
        out = mix(out, parseColor(st.mouthInside), inside * Math.max(0.6, st.paintStrength));
        const teeth = band(y, L.upperIn - L.open * 0.42, L.upperIn, 0.002) * smoothstep(0.35, 0.6, L.fall);
        out = mix(out, parseColor(st.teeth), teeth * 0.95 * st.paintStrength);
      }
      return out;
    },
  }),
  /**
   * Hair as part of the scalp: a painted, strand-textured hairline that grows
   * into volume above it. `line` is the forehead hairline height (fraction of
   * head height), `volume` scales the thickness.
   */
  hair: (opts: { line?: number; volume?: number } = {}): SculptFeature => {
    const line = opts.line ?? 0.6, volume = opts.volume ?? 1;
    // Hairline height by azimuth |θ| (0 = front, π = back): forehead, temple recession,
    // sideburns, over the ear, behind the ear, nape.
    const knots: [number, number][] = [[0, line], [0.3, line - 0.03], [0.6, line - 0.08], [0.85, line - 0.12], [1.08, 0.26], [1.24, -0.12], [1.42, -0.14], [1.62, 0.16], [1.95, 0.08], [2.35, -0.38], [Math.PI, -0.52]];
    const hairY = (theta: number) => {
      const a = Math.abs(theta);
      let i = 0;
      while (i < knots.length - 2 && a > knots[i + 1]![0]) i++;
      const [a0, y0] = knots[i]!, [a1, y1] = knots[i + 1]!;
      const t = smoothstep(a0, a1, a);
      return y0 + (y1 - y0) * t;
    };
    const coverage = (p: Vec3, g: Layout3D, ragged = 0) => {
      const theta = Math.atan2(p[0], p[2]);
      return (p[1] / g.B - hairY(theta) - ragged) / 0.05;
    };
    return {
      id: 'hair',
      inflate: (p, g) => {
        const k = clamp(coverage(p, g) * 0.05 / 0.45);
        return volume * k * k * (3 - 2 * k) * (0.02 + 0.045 * smoothstep(-0.5, 0.9, p[1] / g.B)) * g.s;
      },
      paintHead: (p, c, g, st) => {
        const theta = Math.atan2(p[0], p[2]);
        const strand = Math.floor(theta * 120 + Math.sin(p[1] * 5) * 4);
        const m = smoothstep(-0.3, 1, coverage(p, g, (hash(strand) - 0.5) * 0.03));
        if (m <= 0) return c;
        // Strand contrast follows paint strength, so clay stays sculptural rather than stripy.
        const hair = scale(parseColor(st.hair), 1 + (hash(strand) - 0.45) * 0.55 * st.paintStrength);
        return mix(c, hair, m);
      },
      gloss: (p, g) => 1 - 0.85 * smoothstep(-0.3, 1, coverage(p, g)),
    };
  },
  /** Cheek warmth. */
  skin: (): SculptFeature => ({
    id: 'skin',
    paint: (x, y, c, g, st) => mix(c, [0.82, 0.42, 0.4], st.blush * 0.5 * bump(Math.abs(x) - 0.46 * g.A, y - g.cheekY + 0.05, 0.15, 0.1)),
  }),
};

export const DEFAULT_SCULPT: SculptFeature[] = [sculpt.planes(), sculpt.eyes(), sculpt.brows(), sculpt.nose(), sculpt.mouth(), sculpt.skin()];

/** Total displacement and its 4-neighbor Laplacian (for ambient occlusion). */
const displacement = (features: SculptFeature[], g: Layout3D) => (x: number, y: number) => {
  let d = 0;
  for (const f of features) if (f.displace) d += f.displace(x, y, g);
  return d;
};

/**
 * The full front surface depth at `(x, y)`: base skull plus sculpt. Use it to
 * attach things to the face (glasses, a mustache…).
 */
export function surfaceZ(g: Layout3D, features: SculptFeature[] = DEFAULT_SCULPT): (x: number, y: number) => number {
  const D = displacement(features, g);
  return (x, y) => g.baseZ(x, y) + D(x, y) * g.frontWeight(x, y);
}

/** Skin albedo at `(x, y)` after every feature's paint. */
export function skinPaint(g: Layout3D, features: SculptFeature[], style: Style3D): (x: number, y: number) => RGB {
  const skin = parseColor(style.skin);
  const painters = features.filter((f) => f.paint);
  return (x, y) => {
    let c = skin;
    for (const f of painters) c = f.paint!(x, y, c, g, style);
    return c;
  };
}

/** Front-heavy density: `w(t)` for `t` in [-1, 1] has slope 0.5 at 0 and 2 at the ends. */
const dense = (t: number) => t * (0.5 + 0.5 * t * t);

/** Build the sculpted head mesh, with ambient occlusion from the sculpt's concavity. */
export function headMesh(g: Layout3D, features: SculptFeature[], style: Style3D, detail = 1): Mesh {
  const D = displacement(features, g);
  const rings = Math.max(16, Math.round(140 * detail)), segments = Math.max(24, Math.round(300 * detail));
  const aoOf: number[] = [];
  const h = 0.022;
  const inflaters = features.filter((f) => f.inflate);
  const grid = sphereGrid(rings, segments, (u) => {
    const p = g.base(u);
    let out: Vec3 = p;
    const fw = smoothstep(0.1, 0.45, u[2]);
    if (fw > 0) {
      const d = D(p[0], p[1]);
      const lap = (D(p[0] + h, p[1]) + D(p[0] - h, p[1]) + D(p[0], p[1] + h) + D(p[0], p[1] - h) - 4 * d) / (h * h);
      aoOf.push(clamp(1 - 0.012 * Math.max(0, lap) * fw, 0.3, 1));
      out = [p[0], p[1], p[2] + d * fw];
    } else aoOf.push(1);
    if (inflaters.length) {
      let q = 0;
      for (const f of inflaters) q += f.inflate!(p, g);
      if (q) {
        const r = Math.hypot(p[0], p[1], p[2]) || 1;
        out = [out[0] + (p[0] / r) * q, out[1] + (p[1] / r) * q, out[2] + (p[2] / r) * q];
      }
    }
    return out;
  }, {
    polar: (t) => Math.PI / 2 + (Math.PI / 2) * dense(2 * t - 1),
    azimuth: (t) => Math.PI / 2 + Math.PI * dense(2 * t - 1),
  });
  const paint = skinPaint(g, features, style);
  const skin = parseColor(style.skin);
  const headPainters = features.filter((f) => f.paintHead);
  const glossers = features.filter((f) => f.gloss);
  const mesh: Mesh = {
    id: 'head', positions: grid.positions, triangles: grid.triangles, color: style.skin, closed: true,
    ao: aoOf,
    // Features live on the face; the back of the skull keeps the plain skin color.
    paint: (p: Vec3) => {
      const w = smoothstep(0.15, 0.45, p[2] / g.C);
      let c = w <= 0 ? skin : w >= 1 ? paint(p[0], p[1]) : mix(skin, paint(p[0], p[1]), w);
      for (const f of headPainters) c = f.paintHead!(p, c, g, style);
      return c;
    },
    gloss: glossers.length ? (p: Vec3) => glossers.reduce((k, f) => k * f.gloss!(p, g), 1) : undefined,
    material: { specular: 0.14, shininess: 18, wrap: 0.35, subsurface: 0.35 },
  };
  mesh.normals = computeNormals(mesh);
  return mesh;
}
