import { node, group, type SvgNode } from '../core/svg.js';
import { r2 } from '../core/math.js';

/**
 * 2D primitives. Each is a pure function returning an {@link SvgNode}; use them
 * directly to compose custom parts, or let a template do it for you.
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
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  opacity: p.opacity,
});

export const ellipse = (cx: number, cy: number, rx: number, ry: number, p?: Paint, rotateDeg = 0): SvgNode =>
  node('ellipse', {
    cx: r2(cx), cy: r2(cy), rx: r2(rx), ry: r2(ry), ...paint(p),
    transform: rotateDeg ? `rotate(${r2(rotateDeg)} ${r2(cx)} ${r2(cy)})` : undefined,
  });

export const circle = (cx: number, cy: number, r: number, p?: Paint): SvgNode =>
  node('circle', { cx: r2(cx), cy: r2(cy), r: r2(r), ...paint(p) });

export const line = (x1: number, y1: number, x2: number, y2: number, p?: Paint): SvgNode =>
  node('line', { x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), ...paint(p) });

export const path = (d: string, p?: Paint): SvgNode => node('path', { d, ...paint(p) });

/**
 * Head outline. The upper half is an ellipse; the lower half narrows towards
 * the chin according to `jaw` (the half-width at the chin curve, `jaw = rx`
 * gives a plain ellipse).
 */
export function head(cx: number, cy: number, rx: number, ry: number, jaw: number, p?: Paint): SvgNode {
  const k = 0.5523;
  const d =
    `M${r2(cx - rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 0 1 ${r2(cx + rx)} ${r2(cy)}` +
    `C${r2(cx + rx)} ${r2(cy + ry * k)} ${r2(cx + jaw * k)} ${r2(cy + ry)} ${r2(cx)} ${r2(cy + ry)}` +
    `C${r2(cx - jaw * k)} ${r2(cy + ry)} ${r2(cx - rx)} ${r2(cy + ry * k)} ${r2(cx - rx)} ${r2(cy)}Z`;
  return path(d, p);
}

export interface EyeOptions {
  /** Half-width and half-height of the eye white. */
  rx: number;
  ry: number;
  /** Pupil radius. */
  pupil: number;
  /** Rotation in degrees (clockwise positive). */
  tilt?: number;
  /** Pupil offset in eye-local units, e.g. to make faces look sideways. */
  gaze?: [number, number];
  white?: Paint;
  pupilPaint?: Paint;
  /** Add a small specular highlight. */
  glint?: boolean;
}

/** An eye: white, pupil, optional highlight. */
export function eye(cx: number, cy: number, o: EyeOptions): SvgNode {
  const [gx, gy] = o.gaze ?? [0, 0];
  const parts: SvgNode[] = [
    ellipse(cx, cy, o.rx, o.ry, o.white ?? { fill: '#fff', stroke: '#222', strokeWidth: 1 }),
    circle(cx + gx, cy + gy, Math.min(o.pupil, o.ry * 0.95), o.pupilPaint ?? { fill: '#222' }),
  ];
  if (o.glint) parts.push(circle(cx + gx - o.pupil * 0.3, cy + gy - o.pupil * 0.3, Math.max(o.pupil * 0.25, 0.4), { fill: '#fff' }));
  return group({ transform: o.tilt ? `rotate(${r2(o.tilt)} ${r2(cx)} ${r2(cy)})` : undefined }, parts);
}

/**
 * An eyebrow as a line from the `inner` (nose-side) point to the `outer` point.
 */
export function brow(inner: [number, number], outer: [number, number], p?: Paint): SvgNode {
  return line(inner[0], inner[1], outer[0], outer[1], p ?? { stroke: '#222', strokeWidth: 1.6 });
}

/** An open nose outline: a vertical bridge ending in a rounded base. */
export function nose(cx: number, top: number, length: number, width: number, p?: Paint): SvgNode {
  const bottom = top + length;
  const d = `M${r2(cx)} ${r2(top)}L${r2(cx - width / 2)} ${r2(bottom)}Q${r2(cx)} ${r2(bottom + width * 0.3)} ${r2(cx + width / 2)} ${r2(bottom)}`;
  return path(d, p ?? { stroke: '#222', strokeWidth: 1 });
}

export interface MouthOptions {
  /** Half-width. */
  rx: number;
  /** Positive = smile, negative = frown (apex displacement in px). */
  curve: number;
  /** Extra vertical gap between lips. `0` draws a single line. */
  open: number;
  lips?: Paint;
  inside?: string;
}

/** A mouth: one stroked curve, or a filled lens when open. */
export function mouth(cx: number, cy: number, o: MouthOptions): SvgNode {
  const x1 = cx - o.rx, x2 = cx + o.rx;
  const cornerY = cy - o.curve * 0.5;
  const ctrlUp = cy + o.curve * 1.5;
  const lips = o.lips ?? { stroke: '#222', strokeWidth: 1.4 };
  if (o.open < 0.6) return path(`M${r2(x1)} ${r2(cornerY)}Q${r2(cx)} ${r2(ctrlUp)} ${r2(x2)} ${r2(cornerY)}`, lips);
  const ctrlLow = ctrlUp + o.open * 2;
  return path(
    `M${r2(x1)} ${r2(cornerY)}Q${r2(cx)} ${r2(ctrlUp)} ${r2(x2)} ${r2(cornerY)}Q${r2(cx)} ${r2(ctrlLow)} ${r2(x1)} ${r2(cornerY)}Z`,
    { ...lips, fill: o.inside ?? '#7a1f2b' },
  );
}

/** An ear (drawn behind the head). */
export const ear = (cx: number, cy: number, rx: number, ry: number, p?: Paint): SvgNode => ellipse(cx, cy, rx, ry, p);
