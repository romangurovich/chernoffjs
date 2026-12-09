import { node, group, type SvgNode } from '../core/svg.js';
import { r2 } from '../core/math.js';

/**
 * 2D primitives. Each is a pure function returning an {@link SvgNode}; use them
 * directly to compose custom parts, or let a template do it for you.
 * Coordinates are SVG user units (y grows downwards).
 */

export interface Paint {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

const paint = (p: Paint = {}) => ({
  fill: p.fill ?? 'none',
  stroke: p.stroke,
  'stroke-width': p.stroke ? (p.strokeWidth ?? 1) : undefined,
  'stroke-linecap': p.stroke ? 'round' : undefined,
  'stroke-linejoin': p.stroke ? 'round' : undefined,
  opacity: p.opacity,
});

let idCounter = 0;
/** A document-unique id for clip paths and gradients. */
export const uid = (prefix = 'cf'): string => `${prefix}${(++idCounter).toString(36)}`;

export type Pt = [number, number];

export const ellipse = (cx: number, cy: number, rx: number, ry: number, p?: Paint, rotateDeg = 0): SvgNode =>
  node('ellipse', {
    cx: r2(cx), cy: r2(cy), rx: r2(Math.max(0, rx)), ry: r2(Math.max(0, ry)), ...paint(p),
    transform: rotateDeg ? `rotate(${r2(rotateDeg)} ${r2(cx)} ${r2(cy)})` : undefined,
  });

export const circle = (cx: number, cy: number, r: number, p?: Paint): SvgNode =>
  node('circle', { cx: r2(cx), cy: r2(cy), r: r2(Math.max(0, r)), ...paint(p) });

export const line = (x1: number, y1: number, x2: number, y2: number, p?: Paint): SvgNode =>
  node('line', { x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), ...paint(p) });

export const path = (d: string, p?: Paint): SvgNode => node('path', { d, ...paint(p) });

const P = (p: Pt) => `${r2(p[0])} ${r2(p[1])}`;

/**
 * A smooth curve through `points` (Catmull-Rom converted to cubic Béziers).
 * `tension` 1 is standard Catmull-Rom; lower is tighter.
 */
export function smoothPath(points: Pt[], closed = false, tension = 1): string {
  const n = points.length;
  if (n < 2) return '';
  const at = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
  let d = `M${P(points[0]!)}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const k = tension / 6;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return closed ? d + 'Z' : d;
}

/** Mirror right-side points (relative to `cx`) to build a symmetric closed outline, top to bottom. */
const mirrorClosed = (cx: number, right: Pt[]): Pt[] => {
  // `right` runs from the top midline point down to the bottom midline point.
  const left = right.slice(1, -1).reverse().map(([x, y]): Pt => [2 * cx - x, y]);
  return [...right, ...left];
};

export interface HeadShape {
  /** Jaw width `0..1`: 0 = narrow, pointed chin; 1 = square jaw. */
  jaw: number;
  /** Cheekbone prominence `0..1`. Default 0.5. */
  cheekbones?: number;
}

/**
 * Right half of the head outline, normalized (x by half width, y by half
 * height, y down), from the crown to the chin. `jaw` 0..1 narrows or squares
 * the jaw; `cheekbones` 0..1 widens the cheeks.
 */
export function headProfile(jaw: number, cheekbones = 0.5): Pt[] {
  const jawX = 0.6 + 0.28 * jaw, chinX = 0.13 + 0.17 * jaw;
  return [
    [0, -1], [0.45, -0.96], [0.78, -0.8], [0.95, -0.5], [1, -0.15], [0.96 + 0.03 * cheekbones, 0.14],
    [(0.96 + jawX) / 2, 0.4], [jawX, 0.62], [chinX + 0.12, 0.84], [chinX, 0.96], [0, 1],
  ];
}

/** Half width of the head at height `t` (-1 = crown, 1 = chin), from {@link headProfile}. */
export function profileHalfWidth(profile: Pt[], t: number): number {
  for (let i = 0; i < profile.length - 1; i++) {
    const [x0, y0] = profile[i]!, [x1, y1] = profile[i + 1]!;
    if (t >= y0 && t <= y1) return y1 === y0 ? x0 : x0 + ((x1 - x0) * (t - y0)) / (y1 - y0);
  }
  return 0;
}

/** Outline points of a head (right side then mirrored), for reuse in shading and hair. */
export function headPoints(cx: number, cy: number, rx: number, ry: number, shape: HeadShape): Pt[] {
  return mirrorClosed(cx, headProfile(shape.jaw, shape.cheekbones).map(([x, y]): Pt => [cx + x * rx, cy + y * ry]));
}

/** Head outline: cranium, temples, cheekbones, jaw angle and chin as one smooth contour. */
export function head(cx: number, cy: number, rx: number, ry: number, shape: HeadShape | number, p?: Paint): SvgNode {
  // A number is accepted for compatibility: the old API took the chin half-width in units.
  const s: HeadShape = typeof shape === 'number' ? { jaw: Math.max(0, Math.min(1, (shape / rx - 0.3) / 0.7)) } : shape;
  return path(smoothPath(headPoints(cx, cy, rx, ry, s), true, 1), p);
}

/** Rotate local eye coordinates (u outward, v up) into SVG space. */
const eyeFrame = (cx: number, cy: number, side: number, tiltDeg: number) => {
  const t = (tiltDeg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return (u: number, v: number): Pt => [cx + side * (u * c - v * s), cy - (u * s + v * c)];
};

export interface AlmondEyeOptions {
  /** Half width and half height of the opening. */
  w: number;
  h: number;
  /** Which eye: -1 = left (viewer's left), 1 = right. Mirrors the shape. */
  side: -1 | 1;
  /** Outer corners up (positive) or down (negative), degrees. */
  tilt?: number;
  iris: number;
  pupil: number;
  irisColor?: string;
  white?: string;
  ink?: string;
  /** Stroke width of the upper lid / lash line. */
  lash?: number;
  /** Draw the upper lid crease. Default true. */
  crease?: boolean;
  glint?: boolean;
  gaze?: Pt;
}

/** Almond-shaped eye: white, clipped iris and pupil, lash line, lower lid and crease. */
export function almondEye(cx: number, cy: number, o: AlmondEyeOptions): SvgNode {
  const f = eyeFrame(cx, cy, o.side, o.tilt ?? 0);
  const { w, h } = o;
  const inner = f(-w, -0.12 * h), outer = f(w, 0.05 * h);
  const upper = `M${P(inner)}C${P(f(-0.55 * w, 1.5 * h))} ${P(f(0.45 * w, 1.45 * h))} ${P(outer)}`;
  const lower = `C${P(f(0.45 * w, -1.05 * h))} ${P(f(-0.5 * w, -1.1 * h))} ${P(inner)}`;
  const outline = upper + lower + 'Z';
  const id = uid('eye');
  const ink = o.ink ?? '#222';
  const [gx, gy] = o.gaze ?? [0, 0];
  const ix = cx + gx, iy = cy + gy + h * 0.08;
  const parts: SvgNode[] = [
    node('clipPath', { id }, [path(outline)]),
    path(outline, { fill: o.white ?? '#fbf8f3' }),
    group({ 'clip-path': `url(#${id})` }, [
      circle(ix, iy, o.iris, { fill: o.irisColor ?? '#5b4636' }),
      circle(ix, iy, o.iris, { stroke: ink, strokeWidth: Math.max(0.25, o.iris * 0.12), opacity: 0.55 }),
      circle(ix, iy, o.pupil, { fill: ink }),
      // Shadow cast by the upper lid.
      path(upper + `L${P(f(w, 0.6 * h))}L${P(f(-w, 0.6 * h))}Z`, { fill: ink, opacity: 0.12 }),
      ...(o.glint ? [circle(ix - o.iris * 0.32, iy - o.iris * 0.35, Math.max(0.35, o.iris * 0.22), { fill: '#fff' })] : []),
    ]),
    path(upper + `C${P(f(w * 1.05, 0.2 * h))} ${P(f(w * 1.1, 0.25 * h))} ${P(f(w * 1.18, 0.35 * h))}`, { stroke: ink, strokeWidth: o.lash ?? 1.2 }),
    path(`M${P(outer)}` + lower, { stroke: ink, strokeWidth: (o.lash ?? 1.2) * 0.4, opacity: 0.7 }),
  ];
  if (o.crease !== false) {
    parts.push(path(`M${P(f(-0.55 * w, 1.35 * h))}C${P(f(-0.2 * w, 2.25 * h))} ${P(f(0.5 * w, 2.15 * h))} ${P(f(0.95 * w, 1.15 * h))}`, { stroke: ink, strokeWidth: (o.lash ?? 1.2) * 0.35, opacity: 0.45 }));
  }
  return group({}, parts);
}

export interface EyeOptions {
  /** Half-width and half-height of the eye white. */
  rx: number;
  ry: number;
  /** Pupil radius. */
  pupil: number;
  /** Rotation in degrees (clockwise positive). */
  tilt?: number;
  /** Pupil offset, e.g. to make faces look sideways. */
  gaze?: [number, number];
  white?: Paint;
  pupilPaint?: Paint;
  /** Add a small specular highlight. */
  glint?: boolean;
}

/** A round cartoon eye: white, pupil, optional highlight. */
export function eye(cx: number, cy: number, o: EyeOptions): SvgNode {
  const [gx, gy] = o.gaze ?? [0, 0];
  const parts: SvgNode[] = [
    ellipse(cx, cy, o.rx, o.ry, o.white ?? { fill: '#fff', stroke: '#222', strokeWidth: 1 }),
    circle(cx + gx, cy + gy, Math.min(o.pupil, o.ry * 0.95), o.pupilPaint ?? { fill: '#222' }),
  ];
  if (o.glint) parts.push(circle(cx + gx - o.pupil * 0.3, cy + gy - o.pupil * 0.3, Math.max(o.pupil * 0.25, 0.4), { fill: '#fff' }));
  return group({ transform: o.tilt ? `rotate(${r2(o.tilt)} ${r2(cx)} ${r2(cy)})` : undefined }, parts);
}

export interface BrowOptions {
  /** Brow length and maximum thickness (at the inner end). */
  length: number;
  thickness: number;
  /** -1 = left brow, 1 = right brow. */
  side: -1 | 1;
  /** Degrees; positive lowers the inner end (angry), negative raises it (worried). */
  angle: number;
  /** Height of the arch. */
  arch?: number;
  fill?: string;
}

/**
 * A tapered, arched brow. `(cx, cy)` is the middle of the brow; it is
 * thickest at the inner (nose-side) end.
 */
export function taperedBrow(cx: number, cy: number, o: BrowOptions): SvgNode {
  const tan = Math.tan((o.angle * Math.PI) / 180);
  const arch = o.arch ?? o.length * 0.12;
  // t = 0 at the inner end, 1 at the tail. A positive angle lowers the inner end.
  const pt = (t: number): Pt => [
    cx + o.side * (t - 0.5) * o.length,
    cy + tan * o.length * (0.5 - t) - arch * Math.sin(Math.PI * t ** 0.8),
  ];
  const top: Pt[] = [], bottom: Pt[] = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = pt(Math.max(0, t - 0.01)), b = pt(Math.min(1, t + 0.01));
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    const th = (o.thickness / 2) * (1 - 0.68 * t) * (t < 0.08 ? 0.75 + 3 * t : 1);
    const c = pt(t);
    const sgn = ny < 0 ? 1 : -1; // make "top" the upper side
    top.push([c[0] + nx * th * sgn, c[1] + ny * th * sgn]);
    bottom.push([c[0] - nx * th * sgn, c[1] - ny * th * sgn]);
  }
  return path(smoothPath([...top, ...bottom.reverse()], true, 0.8), { fill: o.fill ?? '#2b2b2b' });
}

/** An eyebrow as a straight line from the `inner` (nose-side) point to the `outer` point. */
export function brow(inner: [number, number], outer: [number, number], p?: Paint): SvgNode {
  return line(inner[0], inner[1], outer[0], outer[1], p ?? { stroke: '#222', strokeWidth: 1.6 });
}

export interface NoseOptions {
  /** Distance from the root (between the eyes) to the base of the nose. */
  length: number;
  /** Half width of the nostril wings (alae). */
  width: number;
  ink?: string;
  strokeWidth?: number;
  /** Draw the bridge line on the shadow side. Default true. */
  bridge?: boolean;
  /** Which side the light comes from: shadow lines go on the other side. Default -1 (light from the left). */
  light?: -1 | 1;
}

/** A drawn nose: faint bridge, wings (alae), nostrils and the base. */
export function noseDetail(cx: number, top: number, o: NoseOptions): SvgNode {
  const by = top + o.length, w = o.width, ink = o.ink ?? '#2b2b2b', sw = o.strokeWidth ?? 1;
  const sh = -(o.light ?? -1);
  const parts: SvgNode[] = [];
  if (o.bridge !== false) {
    parts.push(path(smoothPath([[cx + sh * w * 0.18, top + o.length * 0.18], [cx + sh * w * 0.3, top + o.length * 0.6], [cx + sh * w * 0.55, by - w * 0.45]]), { stroke: ink, strokeWidth: sw * 0.7, opacity: 0.35 }));
  }
  for (const s of [-1, 1]) {
    parts.push(path(`M${P([cx + s * w * 0.5, by - w * 0.5])}C${P([cx + s * w * 1.05, by - w * 0.45])} ${P([cx + s * w * 1.12, by + w * 0.25])} ${P([cx + s * w * 0.62, by + w * 0.3])}`, { stroke: ink, strokeWidth: sw }));
    parts.push(ellipse(cx + s * w * 0.38, by + w * 0.2, w * 0.22, w * 0.1, { fill: ink, opacity: 0.75 }, s * 15));
  }
  parts.push(path(`M${P([cx - w * 0.28, by + w * 0.36])}Q${P([cx, by + w * 0.52])} ${P([cx + w * 0.28, by + w * 0.36])}`, { stroke: ink, strokeWidth: sw * 0.8, opacity: 0.8 }));
  return group({}, parts);
}

/** A simple open nose outline: a bridge line ending in a rounded base. */
export function nose(cx: number, top: number, length: number, width: number, p?: Paint): SvgNode {
  const bottom = top + length;
  const d = `M${r2(cx)} ${r2(top)}L${r2(cx - width / 2)} ${r2(bottom)}Q${r2(cx)} ${r2(bottom + width * 0.3)} ${r2(cx + width / 2)} ${r2(bottom)}`;
  return path(d, p ?? { stroke: '#222', strokeWidth: 1 });
}

export interface LipsOptions {
  /** Half width of the mouth. */
  rx: number;
  /** Positive = smile (corners up), negative = frown. */
  curve: number;
  /** Gap between the lips at the center. */
  open: number;
  /** Lip thickness. */
  thickness: number;
  /** Fill lips with this color; omit for line art. */
  color?: string;
  ink?: string;
  strokeWidth?: number;
  inside?: string;
  teeth?: string;
}

/**
 * Lips: a cupid's-bow upper lip, a fuller lower lip and the line where they
 * meet; when `open > 0`, the mouth interior with a row of teeth.
 */
export function lips(cx: number, cy: number, o: LipsOptions): SvgNode {
  const { rx: w, curve: c, open: op, thickness: t } = o;
  const ink = o.ink ?? '#2b2b2b', sw = o.strokeWidth ?? 1.2;
  const L: Pt = [cx - w, cy - c], R: Pt = [cx + w, cy - c];
  const ctrl = cy + c; // quadratic control: the lip line passes through cy at the center
  const upperIn = `Q${P([cx, ctrl - op])} ${P(L)}`; // R → L along the inner upper edge
  const lowerIn = `Q${P([cx, ctrl + op])} ${P(R)}`; // L → R along the inner lower edge
  const topEdge =
    `M${P(L)}C${P([cx - w * 0.7, cy - c - t * 0.35])} ${P([cx - w * 0.48, cy - op / 2 - t * 1.15])} ${P([cx - w * 0.2, cy - op / 2 - t * 1.05])}` +
    `Q${P([cx, cy - op / 2 - t * 0.6])} ${P([cx + w * 0.2, cy - op / 2 - t * 1.05])}` +
    `C${P([cx + w * 0.48, cy - op / 2 - t * 1.15])} ${P([cx + w * 0.7, cy - c - t * 0.35])} ${P(R)}`;
  const bottomEdge = `C${P([cx + w * 0.55, cy + op / 2 + t * 1.55])} ${P([cx - w * 0.55, cy + op / 2 + t * 1.55])} ${P(L)}`;
  const parts: SvgNode[] = [];
  if (op > 0.3) {
    const id = uid('mouth');
    const inside = `M${P(L)}${lowerIn}${upperIn}Z`;
    parts.push(
      node('clipPath', { id }, [path(inside)]),
      path(inside, { fill: o.inside ?? '#5a1a22' }),
      group({ 'clip-path': `url(#${id})` }, [
        node('rect', { x: r2(cx - w), y: r2(cy - op / 2 - t), width: r2(2 * w), height: r2(t + op * 0.42), fill: o.teeth ?? '#f3efe6' }),
      ]),
    );
  }
  if (o.color) {
    parts.push(path(topEdge + upperIn + 'Z', { fill: o.color }));
    parts.push(path(`M${P(L)}${lowerIn}${bottomEdge}Z`, { fill: o.color }));
    parts.push(path(`M${P([cx - w * 0.3, cy + op / 2 + t * 0.55])}Q${P([cx, cy + op / 2 + t * 0.75])} ${P([cx + w * 0.3, cy + op / 2 + t * 0.55])}`, { stroke: '#fff', strokeWidth: t * 0.35, opacity: 0.25 }));
  }
  // The line where the lips meet (or the outline of the opening), darkest at the corners.
  parts.push(path(op > 0.3 ? `M${P(L)}${lowerIn}${upperIn}Z` : `M${P(L)}Q${P([cx, ctrl])} ${P(R)}`, { stroke: ink, strokeWidth: sw }));
  if (!o.color) {
    // Line art: hint at the lower lip and the cupid's bow.
    parts.push(path(`M${P([cx - w * 0.35, cy + op / 2 + t * 1.25])}Q${P([cx, cy + op / 2 + t * 1.6])} ${P([cx + w * 0.35, cy + op / 2 + t * 1.25])}`, { stroke: ink, strokeWidth: sw * 0.6, opacity: 0.55 }));
    parts.push(path(`M${P([cx - w * 0.22, cy - op / 2 - t * 0.95])}Q${P([cx, cy - op / 2 - t * 0.55])} ${P([cx + w * 0.22, cy - op / 2 - t * 0.95])}`, { stroke: ink, strokeWidth: sw * 0.5, opacity: 0.4 }));
  } else {
    parts.push(path(topEdge, { stroke: ink, strokeWidth: sw * 0.35, opacity: 0.35 }));
  }
  return group({}, parts);
}

export interface MouthOptions {
  /** Half-width. */
  rx: number;
  /** Positive = smile, negative = frown (apex displacement). */
  curve: number;
  /** Extra vertical gap between lips. `0` draws a single line. */
  open: number;
  lips?: Paint;
  inside?: string;
}

/** A simple mouth: one stroked curve, or a filled lens when open. */
export function mouth(cx: number, cy: number, o: MouthOptions): SvgNode {
  const x1 = cx - o.rx, x2 = cx + o.rx;
  const cornerY = cy - o.curve * 0.5;
  const ctrlUp = cy + o.curve * 1.5;
  const lp = o.lips ?? { stroke: '#222', strokeWidth: 1.4 };
  if (o.open < 0.6) return path(`M${r2(x1)} ${r2(cornerY)}Q${r2(cx)} ${r2(ctrlUp)} ${r2(x2)} ${r2(cornerY)}`, lp);
  const ctrlLow = ctrlUp + o.open * 2;
  return path(
    `M${r2(x1)} ${r2(cornerY)}Q${r2(cx)} ${r2(ctrlUp)} ${r2(x2)} ${r2(cornerY)}Q${r2(cx)} ${r2(ctrlLow)} ${r2(x1)} ${r2(cornerY)}Z`,
    { ...lp, fill: o.inside ?? '#7a1f2b' },
  );
}

/** A detailed ear: outer helix, inner fold and lobe. `side` -1 = left of the head. */
export function earDetail(x: number, cy: number, h: number, side: -1 | 1, p: Paint & { ink?: string }): SvgNode {
  const w = h * 0.42, s = side;
  const outer = `M${P([x, cy - h * 0.42])}C${P([x + s * w * 0.9, cy - h * 0.62])} ${P([x + s * w * 1.25, cy - h * 0.2])} ${P([x + s * w * 1.0, cy + h * 0.12])}` +
    `C${P([x + s * w * 0.8, cy + h * 0.38])} ${P([x + s * w * 0.75, cy + h * 0.58])} ${P([x + s * w * 0.3, cy + h * 0.55])}` +
    `C${P([x + s * w * 0.05, cy + h * 0.53])} ${P([x - s * w * 0.05, cy + h * 0.35])} ${P([x, cy + h * 0.25])}Z`;
  const inner = `M${P([x + s * w * 0.25, cy - h * 0.25])}C${P([x + s * w * 0.75, cy - h * 0.32])} ${P([x + s * w * 0.8, cy + h * 0.05])} ${P([x + s * w * 0.45, cy + h * 0.15])}` +
    `C${P([x + s * w * 0.3, cy + h * 0.2])} ${P([x + s * w * 0.35, cy + h * 0.32])} ${P([x + s * w * 0.2, cy + h * 0.35])}`;
  return group({}, [
    path(outer, { fill: p.fill, stroke: p.stroke, strokeWidth: p.strokeWidth }),
    path(inner, { stroke: p.ink ?? p.stroke, strokeWidth: (p.strokeWidth ?? 1) * 0.7, opacity: 0.6 }),
  ]);
}

/** A simple elliptical ear (drawn behind the head). */
export const ear = (cx: number, cy: number, rx: number, ry: number, p?: Paint): SvgNode => ellipse(cx, cy, rx, ry, p);

/** Gradient definitions (place inside the face's nodes; SVG allows `<defs>` anywhere). */
export function radialGradient(id: string, stops: [offset: number, color: string, opacity?: number][], attrs: Record<string, string | number> = {}): SvgNode {
  return node('defs', {}, [
    node('radialGradient', { id, ...attrs }, stops.map(([o, c, a]) => node('stop', { offset: o, 'stop-color': c, 'stop-opacity': a ?? 1 }))),
  ]);
}
