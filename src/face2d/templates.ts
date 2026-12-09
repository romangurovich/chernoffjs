import type { SvgNode } from '../core/svg.js';
import type { FaceParams } from '../core/features.js';
import { layout2D, type Layout2D, type Ranges2D } from './layout.js';
import * as P from './primitives.js';

/** Colors used by the built-in templates. Override any subset. */
export interface Style2D {
  skin: string;
  outline: string;
  ink: string;
  eyeWhite: string;
  mouthInside: string;
  /** Extra hex/CSS color for blush, hair etc. (used by `cartoon`). */
  accent: string;
  outlineWidth: number;
}

export const DEFAULT_STYLE_2D: Style2D = {
  skin: '#ffe0bd', outline: '#2b2b2b', ink: '#2b2b2b', eyeWhite: '#ffffff',
  mouthInside: '#7a1f2b', accent: '#ff9aa2', outlineWidth: 1.2,
};

/** Everything a part needs to draw itself. */
export interface PartContext2D {
  params: FaceParams;
  g: Layout2D;
  style: Style2D;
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

/** Reusable parts the built-in templates are made of. */
export const parts2D = {
  ears: (filled = true): Part2D => ({
    id: 'ears',
    build: ({ g, style }) =>
      sides.map((s) =>
        P.ear(g.cx + s * g.headRx, g.cy, g.earRx, g.earRy, {
          fill: filled ? style.skin : 'none', stroke: style.outline, strokeWidth: style.outlineWidth,
        }),
      ),
  }),
  head: (): Part2D => ({
    id: 'head',
    build: ({ g, style }) =>
      P.head(g.cx, g.cy, g.headRx, g.headRy, g.jaw, { fill: style.skin, stroke: style.outline, strokeWidth: style.outlineWidth }),
  }),
  eyes: (glint = false): Part2D => ({
    id: 'eyes',
    build: ({ g, style }) =>
      sides.map((s) =>
        P.eye(g.cx + s * g.eyeDx, g.eyeY, {
          rx: g.eyeRx, ry: g.eyeRy, pupil: g.pupil, tilt: -s * g.eyeTilt, glint,
          white: { fill: style.eyeWhite, stroke: style.outline, strokeWidth: style.outlineWidth },
          pupilPaint: { fill: style.ink },
        }),
      ),
  }),
  brows: (width = 1.7): Part2D => ({
    id: 'brows',
    build: ({ g, style }) =>
      sides.map((s) => {
        const mid = g.cx + s * g.eyeDx, half = g.browLen / 2;
        // Positive slope lowers the inner end (angry); negative raises it (worried).
        return P.brow(
          [mid - s * half, g.browY + g.browSlope * half],
          [mid + s * half, g.browY - g.browSlope * half],
          { stroke: style.ink, strokeWidth: width },
        );
      }),
  }),
  nose: (): Part2D => ({
    id: 'nose',
    build: ({ g, style }) => P.nose(g.cx, g.noseTop, g.noseLen, g.noseWidth, { stroke: style.ink, strokeWidth: style.outlineWidth }),
  }),
  mouth: (): Part2D => ({
    id: 'mouth',
    build: ({ g, style }) =>
      P.mouth(g.cx, g.mouthY, {
        rx: g.mouthRx, curve: g.mouthCurve, open: g.mouthOpen, inside: style.mouthInside,
        lips: { stroke: style.ink, strokeWidth: style.outlineWidth + 0.3 },
      }),
  }),
};

/** Chernoff's original look: outline head, round eyes, simple line features. */
export const classic2D: Template2D = defineTemplate2D({
  name: 'classic',
  description: "Line-drawn faces in the style of Chernoff's 1973 paper.",
  parts: [parts2D.ears(), parts2D.head(), parts2D.brows(), parts2D.eyes(), parts2D.nose(), parts2D.mouth()],
});

/** Very quiet faces: no outline on the eyes, solid dots, no ears. Good for dense grids. */
export const minimal2D: Template2D = defineTemplate2D({
  name: 'minimal',
  description: 'Stripped-down faces: dot eyes, no ears, thin outline. Reads well at small sizes.',
  style: { skin: 'none', eyeWhite: 'none' },
  parts: [
    parts2D.head(),
    parts2D.brows(1.3),
    {
      id: 'eyes',
      build: ({ g, style }) => sides.map((s) => P.ellipse(g.cx + s * g.eyeDx, g.eyeY, g.eyeRx * 0.8, g.eyeRy * 0.8 * (0.5 + g.pupil / (g.eyeRy * 1.7)), { fill: style.ink }, -s * g.eyeTilt)),
    },
    parts2D.nose(),
    parts2D.mouth(),
  ],
});

/** Filled, friendly faces with blush, glints and a hair tuft. */
export const cartoon2D: Template2D = defineTemplate2D({
  name: 'cartoon',
  description: 'Colorful faces with blush, eye glints and a hair tuft.',
  style: { skin: '#ffd9a8', accent: '#ff8fa3', outlineWidth: 1.4 },
  parts: [
    parts2D.ears(),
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
      build: ({ g, style }) =>
        sides.map((s) => P.ellipse(g.cx + s * g.eyeDx * 1.15, g.eyeY + g.eyeRy + g.noseLen * 0.8, 4.5, 2.6, { fill: style.accent, opacity: 0.55 })),
    },
    parts2D.brows(2),
    parts2D.eyes(true),
    parts2D.nose(),
    parts2D.mouth(),
  ],
});

export const TEMPLATES_2D: Record<string, Template2D> = {
  classic: classic2D,
  minimal: minimal2D,
  cartoon: cartoon2D,
};

/** Build the node list for one face in the 100 × 100 design space. */
export function buildFace2D(
  params: FaceParams,
  template: Template2D = classic2D,
  opts: { style?: Partial<Style2D>; ranges?: Partial<Ranges2D> } = {},
): SvgNode[] {
  const style = { ...DEFAULT_STYLE_2D, ...template.style, ...opts.style };
  const g = layout2D(params, { ...template.ranges, ...opts.ranges });
  const ctx: PartContext2D = { params, g, style };
  return template.parts.flatMap((part) => {
    const out = part.build(ctx);
    return out === null ? [] : Array.isArray(out) ? out : [out];
  });
}
