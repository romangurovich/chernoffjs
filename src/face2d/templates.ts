import type { SvgNode } from '../core/svg.js';
import type { FaceParams } from '../core/features.js';
import { shade } from '../core/color.js';
import { layout2D, type Layout2D, type Ranges2D } from './layout.js';
import * as P from './primitives.js';

/** Colors used by the built-in templates. Override any subset. */
export interface Style2D {
  skin: string;
  outline: string;
  ink: string;
  eyeWhite: string;
  iris: string;
  lips: string;
  hair: string;
  mouthInside: string;
  teeth: string;
  /** Blush and other accents. */
  accent: string;
  outlineWidth: number;
}

export const DEFAULT_STYLE_2D: Style2D = {
  skin: '#ffe3c8', outline: '#2b2b2b', ink: '#2b2b2b', eyeWhite: '#fbf8f3', iris: '#8a8a8a',
  lips: '#c26e6e', hair: '#3b2a20', mouthInside: '#5a1a22', teeth: '#f3efe6', accent: '#ff9aa2', outlineWidth: 1.2,
};

/** Everything a part needs to draw itself. */
export interface PartContext2D {
  params: FaceParams;
  g: Layout2D;
  style: Style2D;
  /** Unique id for this face's shared defs (gradients), e.g. `url(#${ids.shade})`. */
  ids: { skin: string; shade: string; light: string; hair: string };
}

/** One drawable piece of a face, e.g. `"eyes"` or `"mouth"`. Parts draw in array order. */
export interface Part2D {
  id: string;
  build(ctx: PartContext2D): SvgNode | SvgNode[] | null;
}

/** A 2D face template: an ordered list of parts plus defaults. */
export interface Template2D {
  name: string;
  description: string;
  parts: Part2D[];
  style?: Partial<Style2D>;
  ranges?: Partial<Ranges2D>;
}

/** Define a template (identity helper that gives you type checking). */
export const defineTemplate2D = (t: Template2D): Template2D => t;

/** Return a copy with the part `id` replaced. Throws if `id` is unknown. */
export function replacePart(t: Template2D, id: string, build: Part2D['build']): Template2D {
  if (!t.parts.some((p) => p.id === id)) throw new Error(`Template "${t.name}" has no part "${id}"`);
  return { ...t, parts: t.parts.map((p) => (p.id === id ? { id, build } : p)) };
}

/** Return a copy with `part` inserted before the part `before` (or appended). */
export function addPart(t: Template2D, part: Part2D, before?: string): Template2D {
  const parts = [...t.parts];
  const i = before ? parts.findIndex((p) => p.id === before) : -1;
  parts.splice(i < 0 ? parts.length : i, 0, part);
  return { ...t, parts };
}

/** Return a copy without the part `id`. */
export const removePart = (t: Template2D, id: string): Template2D => ({ ...t, parts: t.parts.filter((p) => p.id !== id) });

const sides = [-1, 1] as const;

/** Soft radial overlay used to model facial planes: `kind` picks the dark or light gradient. */
const plane = (ctx: PartContext2D, kind: 'shade' | 'light', cx: number, cy: number, rx: number, ry: number, opacity: number, rotate = 0) =>
  P.ellipse(cx, cy, rx, ry, { fill: `url(#${ctx.ids[kind]})`, opacity }, rotate);

/** Reusable parts the built-in templates are made of. */
export const parts2D = {
  /** Gradient definitions used by shaded parts. Put it first. */
  defs: (): Part2D => ({
    id: 'defs',
    build: ({ style, ids }) => [
      P.radialGradient(ids.skin, [[0, shade(style.skin, 0.14)], [0.62, style.skin], [1, shade(style.skin, -0.2)]], { cx: '42%', cy: '36%', r: '72%' }),
      P.radialGradient(ids.shade, [[0, '#5a2e1c', 1], [1, '#5a2e1c', 0]]),
      P.radialGradient(ids.light, [[0, '#fff8f0', 1], [1, '#fff8f0', 0]]),
      P.radialGradient(ids.hair, [[0, shade(style.hair, 0.25)], [1, shade(style.hair, -0.25)]], { cx: '38%', cy: '20%', r: '80%' }),
    ],
  }),
  neck: (): Part2D => ({
    id: 'neck',
    build: (ctx) => {
      const { g, style } = ctx;
      const w = g.headRx * 0.5, top = g.cy + g.headRy * 0.4;
      return [
        P.path(`M${g.cx - w} ${top}C${g.cx - w} ${top + 20} ${g.cx - w * 1.15} 92 ${g.cx - w * 1.6} 100H${g.cx + w * 1.6}C${g.cx + w * 1.15} 92 ${g.cx + w} ${top + 20} ${g.cx + w} ${top}Z`,
          { fill: shade(style.skin, -0.08), stroke: style.outline, strokeWidth: style.outlineWidth * 0.8 }),
        plane(ctx, 'shade', g.cx, g.cy + g.headRy * 0.98, g.headRx * 0.6, 7, 0.45),
      ];
    },
  }),
  /** Ears; `detailed` draws helix and lobe, otherwise simple ellipses. */
  ears: (detailed = true, filled = true): Part2D => ({
    id: 'ears',
    build: ({ g, style }) =>
      sides.map((s) => {
        const x = g.cx + s * g.headRx * 0.96, y = g.eyeY + g.earH * 0.22;
        const paint = { fill: filled ? style.skin : 'none', stroke: style.outline, strokeWidth: style.outlineWidth };
        return detailed ? P.earDetail(x, y, g.earH, s, { ...paint, ink: style.ink }) : P.ear(g.cx + s * g.headRx, g.cy, g.earRx, g.earRy, paint);
      }),
  }),
  /** Head outline; `shaded` fills it with the skin gradient. */
  head: (shaded = false): Part2D => ({
    id: 'head',
    build: ({ g, style, ids }) =>
      P.head(g.cx, g.cy, g.headRx, g.headRy, { jaw: g.jaw }, {
        fill: shaded ? `url(#${ids.skin})` : style.skin, stroke: style.outline, strokeWidth: style.outlineWidth,
      }),
  }),
  /** Light and shadow over the facial planes: forehead, temples, cheekbones, eye sockets, nose, chin. */
  planes: (strength = 1): Part2D => ({
    id: 'planes',
    build: (ctx) => {
      const { g } = ctx;
      const k = strength;
      const base = g.noseTop + g.noseLen;
      return [
        plane(ctx, 'light', g.cx - g.headRx * 0.18, g.cy - g.headRy * 0.55, g.headRx * 0.45, g.headRy * 0.22, 0.35 * k),
        ...sides.flatMap((s) => [
          plane(ctx, 'shade', g.cx + s * g.headRx * 0.88, g.cy - g.headRy * 0.28, g.headRx * 0.2, g.headRy * 0.34, (s > 0 ? 0.22 : 0.12) * k),
          plane(ctx, 'light', g.cx + s * g.headRx * 0.5, g.eyeY + g.eyeRy * 3.6, g.headRx * 0.24, g.headRy * 0.1, (s < 0 ? 0.4 : 0.2) * k, s * -12),
          plane(ctx, 'shade', g.cx + s * g.headRx * 0.66, g.eyeY + g.headRy * 0.42, g.headRx * 0.32, g.headRy * 0.3, (s > 0 ? 0.08 : 0.04) * k),
          plane(ctx, 'shade', g.cx + s * g.eyeDx, g.eyeY - g.eyeRy * 0.4, g.eyeRx * 1.7, g.eyeRy * 3.2, 0.28 * k),
        ]),
        plane(ctx, 'shade', g.cx + g.noseHalf * 0.75, g.noseTop + g.noseLen * 0.55, g.noseHalf * 0.55, g.noseLen * 0.42, 0.38 * k),
        plane(ctx, 'light', g.cx - g.noseHalf * 0.1, g.noseTop + g.noseLen * 0.55, g.noseHalf * 0.28, g.noseLen * 0.36, 0.55 * k),
        plane(ctx, 'light', g.cx - g.noseHalf * 0.15, base - g.noseHalf * 0.35, g.noseHalf * 0.38, g.noseHalf * 0.3, 0.55 * k),
        plane(ctx, 'shade', g.cx, base + g.noseHalf * 0.75, g.noseHalf * 1.1, g.noseHalf * 0.35, 0.35 * k),
        plane(ctx, 'shade', g.cx, g.mouthY + g.lipThickness * 2.9 + g.mouthOpen / 2, g.mouthRx * 0.55, g.lipThickness * 0.8, 0.35 * k),
        plane(ctx, 'light', g.cx - 1, g.cy + g.headRy * 0.84, g.headRx * 0.18, g.headRy * 0.07, 0.4 * k),
        plane(ctx, 'shade', g.cx + g.headRx * 0.8, g.cy + g.headRy * 0.5, g.headRx * 0.22, g.headRy * 0.36, 0.12 * k, -25),
      ];
    },
  }),
  /** Hair over the top of the head with a natural hairline. */
  hair: (line = 0.58): Part2D => ({
    id: 'hair',
    build: ({ g, style, ids }) => {
      const { cx, cy, headRx: rx, headRy: ry } = g;
      // Outer silhouette (a little volume beyond the skull), then the hairline back across the forehead.
      const right: P.Pt[] = [
        [0, -1.08], [0.5, -1.03], [0.85, -0.84], [1.04, -0.55], [1.04, -0.22], [0.98, -0.02],
        [0.9, -0.3], [0.78, -line + 0.1], [0.5, -line + 0.02], [0.2, -line - 0.01],
      ];
      const pts: P.Pt[] = [
        ...right.slice(0, 6).map(([x, y]): P.Pt => [cx + x * rx, cy + y * ry]),
        ...right.slice(6).map(([x, y]): P.Pt => [cx + x * rx, cy + y * ry]),
        [cx, cy - line * ry],
        ...right.slice(6).reverse().map(([x, y]): P.Pt => [cx - x * rx, cy + y * ry]),
        ...right.slice(1, 6).reverse().map(([x, y]): P.Pt => [cx - x * rx, cy + y * ry]),
      ];
      const strands = [-0.55, -0.25, 0.1, 0.4].map((t) =>
        P.path(P.smoothPath([[cx + rx * t * 1.1, cy - ry * (line + 0.04)], [cx + rx * (t * 0.8 - 0.05), cy - ry * 0.82], [cx + rx * t * 0.4, cy - ry * 1.02]]), { stroke: shade(style.hair, 0.35), strokeWidth: 0.7, opacity: 0.45 }));
      return [P.path(P.smoothPath(pts, true, 0.85), { fill: `url(#${ids.hair})`, stroke: shade(style.hair, -0.3), strokeWidth: style.outlineWidth * 0.8 }), ...strands];
    },
  }),
  /** Tapered, arched brows; `scale` thickens them. */
  brows: (scale = 1): Part2D => ({
    id: 'brows',
    build: ({ g, style }) =>
      sides.map((s) =>
        P.taperedBrow(g.cx + s * (g.eyeDx + g.eyeRx * 0.15), g.browY, {
          length: g.browLen, thickness: g.browThickness * scale, side: s, angle: g.browAngle, fill: style.ink,
        })),
  }),
  /** Almond eyes with lids and iris; `color` uses the style's iris color, otherwise gray. */
  eyes: (opts: { color?: boolean; glint?: boolean; crease?: boolean } = {}): Part2D => ({
    id: 'eyes',
    build: ({ g, style }) =>
      sides.map((s) =>
        P.almondEye(g.cx + s * g.eyeDx, g.eyeY, {
          w: g.eyeRx, h: g.eyeRy, side: s, tilt: g.eyeTilt, iris: g.iris, pupil: g.pupil,
          irisColor: opts.color ? style.iris : '#9a9a9a', white: style.eyeWhite, ink: style.ink,
          lash: style.outlineWidth * 1.15, glint: opts.glint ?? true, crease: opts.crease,
        })),
  }),
  nose: (opts: { bridge?: boolean } = {}): Part2D => ({
    id: 'nose',
    build: ({ g, style }) => P.noseDetail(g.cx, g.noseTop, { length: g.noseLen, width: g.noseHalf, ink: style.ink, strokeWidth: style.outlineWidth * 0.85, bridge: opts.bridge }),
  }),
  /** Lips; `filled` paints them with the lip color. */
  mouth: (filled = false): Part2D => ({
    id: 'mouth',
    build: ({ g, style }) =>
      P.lips(g.cx, g.mouthY, {
        rx: g.mouthRx, curve: g.mouthCurve, open: g.mouthOpen, thickness: g.lipThickness,
        color: filled ? style.lips : undefined, ink: style.ink, strokeWidth: style.outlineWidth, inside: style.mouthInside, teeth: style.teeth,
      }),
  }),
};

/** Line-art faces in the spirit of Chernoff's 1973 drawings, with anatomical contours. */
export const classic2D: Template2D = defineTemplate2D({
  name: 'classic',
  description: 'Clean line art: contoured head, almond eyes, tapered brows, drawn nose and lips.',
  parts: [parts2D.ears(), parts2D.head(), parts2D.brows(), parts2D.eyes(), parts2D.nose(), parts2D.mouth()],
});

/** Shaded portrait: skin gradient, light and shadow on the facial planes, hair, colored features. */
export const portrait2D: Template2D = defineTemplate2D({
  name: 'portrait',
  description: 'Shaded faces: skin gradient, facial planes in light and shadow, hair, colored eyes and lips.',
  style: { skin: '#e9b896', outline: '#7a4e36', ink: '#2a1c16', iris: '#5d7f99', lips: '#b5555f', outlineWidth: 0.9 },
  parts: [
    parts2D.defs(), parts2D.neck(), parts2D.ears(), parts2D.head(true), parts2D.planes(), parts2D.hair(),
    parts2D.brows(1.1), parts2D.eyes({ color: true }), parts2D.nose(), parts2D.mouth(true),
  ],
});

/** Very quiet faces: dots for eyes, single lines elsewhere. Good for dense grids. */
export const minimal2D: Template2D = defineTemplate2D({
  name: 'minimal',
  description: 'Stripped-down faces: dot eyes, line features, no ears. Reads well at small sizes.',
  style: { skin: 'none' },
  parts: [
    parts2D.head(),
    {
      id: 'brows',
      build: ({ g, style }) => sides.map((s) => {
        const mid = g.cx + s * g.eyeDx, half = g.browLen * 0.4;
        return P.brow([mid - s * half, g.browY + g.browSlope * half], [mid + s * half, g.browY - g.browSlope * half], { stroke: style.ink, strokeWidth: 1.4 });
      }),
    },
    {
      id: 'eyes',
      build: ({ g, style }) => sides.map((s) => P.ellipse(g.cx + s * g.eyeDx, g.eyeY, g.eyeRx * 0.55, g.eyeRx * (0.25 + 0.45 * (g.pupil / g.iris)), { fill: style.ink }, -s * g.eyeTilt)),
    },
    { id: 'nose', build: ({ g, style }) => P.nose(g.cx, g.noseTop + g.noseLen * 0.35, g.noseLen * 0.65, g.noseHalf * 1.2, { stroke: style.ink, strokeWidth: 1 }) },
    {
      id: 'mouth',
      build: ({ g, style }) => P.mouth(g.cx, g.mouthY, { rx: g.mouthRx, curve: g.mouthCurve, open: g.mouthOpen, lips: { stroke: style.ink, strokeWidth: 1.4 }, inside: style.ink }),
    },
  ],
});

/** Filled, friendly faces with round eyes, blush and a hair tuft. */
export const cartoon2D: Template2D = defineTemplate2D({
  name: 'cartoon',
  description: 'Colorful faces with round eyes, blush and a hair tuft.',
  style: { skin: '#ffd9a8', accent: '#ff8fa3', outlineWidth: 1.4, lips: '#e0606e' },
  parts: [
    parts2D.ears(false),
    {
      id: 'hair',
      build: ({ g, style }) =>
        P.path(
          `M${g.cx - g.headRx * 0.55} ${g.cy - g.headRy * 0.88}Q${g.cx - g.headRx * 0.2} ${g.cy - g.headRy * 1.25} ${g.cx + g.headRx * 0.1} ${g.cy - g.headRy * 0.98}` +
            `Q${g.cx + g.headRx * 0.2} ${g.cy - g.headRy * 1.18} ${g.cx + g.headRx * 0.5} ${g.cy - g.headRy * 0.85}`,
          { stroke: style.ink, strokeWidth: 2.4 },
        ),
    },
    parts2D.head(),
    {
      id: 'blush',
      build: ({ g, style }) => sides.map((s) => P.ellipse(g.cx + s * g.eyeDx * 1.15, g.eyeY + g.eyeRy * 2 + g.noseLen * 0.55, 4.5, 2.6, { fill: style.accent, opacity: 0.55 })),
    },
    parts2D.brows(0.9),
    {
      id: 'eyes',
      build: ({ g, style }) => sides.map((s) => P.eye(g.cx + s * g.eyeDx, g.eyeY, {
        rx: g.eyeRx * 0.85, ry: g.eyeRx * 0.75, pupil: g.eyeRx * 0.75 * (0.25 + 0.6 * (g.pupil / g.iris)), tilt: -s * g.eyeTilt, glint: true,
        white: { fill: style.eyeWhite, stroke: style.outline, strokeWidth: style.outlineWidth }, pupilPaint: { fill: style.ink },
      })),
    },
    { id: 'nose', build: ({ g, style }) => P.path(`M${g.cx - g.noseHalf * 0.5} ${g.noseTop + g.noseLen}Q${g.cx} ${g.noseTop + g.noseLen + g.noseHalf * 0.6} ${g.cx + g.noseHalf * 0.5} ${g.noseTop + g.noseLen}`, { stroke: style.ink, strokeWidth: style.outlineWidth }) },
    {
      id: 'mouth',
      build: ({ g, style }) => P.mouth(g.cx, g.mouthY, { rx: g.mouthRx, curve: g.mouthCurve, open: g.mouthOpen, lips: { stroke: style.ink, strokeWidth: style.outlineWidth + 0.3 }, inside: style.mouthInside }),
    },
  ],
});

export const TEMPLATES_2D: Record<string, Template2D> = {
  classic: classic2D,
  portrait: portrait2D,
  cartoon: cartoon2D,
  minimal: minimal2D,
};

/** Build the node list for one face in the 100 × 100 design space. */
export function buildFace2D(
  params: FaceParams,
  template: Template2D = classic2D,
  opts: { style?: Partial<Style2D>; ranges?: Partial<Ranges2D> } = {},
): SvgNode[] {
  const style = { ...DEFAULT_STYLE_2D, ...template.style, ...opts.style };
  const g = layout2D(params, { ...template.ranges, ...opts.ranges });
  const ids = { skin: P.uid('skin'), shade: P.uid('shd'), light: P.uid('lgt'), hair: P.uid('hair') };
  const ctx: PartContext2D = { params, g, style, ids };
  return template.parts.flatMap((part) => {
    const out = part.build(ctx);
    return out === null ? [] : Array.isArray(out) ? out : [out];
  });
}

