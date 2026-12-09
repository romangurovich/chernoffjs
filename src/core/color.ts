/**
 * Colors as `[r, g, b]` in sRGB, each `0..1`. Lighting happens in linear
 * space; use {@link toLinear} / {@link toSRGB} around it.
 */
export type RGB = [number, number, number];

/** Parse `#rgb`, `#rrggbb` or `rgb(r, g, b)` into an {@link RGB}. Unknown strings give mid gray. */
export function parseColor(c: string): RGB {
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255) as RGB;
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (m) return m[1]!.split(',').slice(0, 3).map((v) => Number(v) / 255) as RGB;
  return [0.5, 0.5, 0.5];
}

export const toHex = (c: RGB): string =>
  '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const scale = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** Lighten (`amount > 0`) or darken (`amount < 0`) a CSS color, returning hex. */
export const shade = (c: string, amount: number): string =>
  toHex(amount >= 0 ? mix(parseColor(c), [1, 1, 1], amount) : mix(parseColor(c), [0, 0, 0], -amount));

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const toLinear = (c: RGB): RGB => [lin(c[0]), lin(c[1]), lin(c[2])];
export const toSRGB = (c: RGB): RGB => [srgb(Math.max(0, c[0])), srgb(Math.max(0, c[1])), srgb(Math.max(0, c[2]))];
