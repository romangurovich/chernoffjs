/**
 * A minimal SVG node tree. Primitives return {@link SvgNode}s, templates compose
 * them, and {@link serialize} turns the result into a string. Keeping a tree
 * (rather than concatenating strings) lets grids re-use faces and lets users
 * post-process nodes before output.
 */

export type AttrValue = string | number | undefined;

export interface SvgNode {
  tag: string;
  attrs: Record<string, AttrValue>;
  children?: (SvgNode | string)[];
}

export const node = (
  tag: string,
  attrs: Record<string, AttrValue> = {},
  children?: (SvgNode | string)[],
): SvgNode => ({ tag, attrs, children });

export const group = (attrs: Record<string, AttrValue>, children: SvgNode[]): SvgNode =>
  node('g', attrs, children);

const escapeText = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const fmt = (v: AttrValue): string => (typeof v === 'number' ? String(Math.round(v * 100) / 100) : escapeText(v ?? ''));

/** Serialize a node tree to an SVG/XML string. */
export function serialize(n: SvgNode | string): string {
  if (typeof n === 'string') return escapeText(n);
  const attrs = Object.entries(n.attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${fmt(v)}"`)
    .join('');
  if (!n.children || n.children.length === 0) return `<${n.tag}${attrs}/>`;
  return `<${n.tag}${attrs}>${n.children.map(serialize).join('')}</${n.tag}>`;
}

/** Wrap content in a standalone `<svg>` element. */
export function svgDocument(
  content: SvgNode[],
  width: number,
  height: number,
  opts: { viewBox?: string; background?: string; title?: string } = {},
): string {
  const children: SvgNode[] = [];
  if (opts.title) children.push(node('title', {}, [opts.title]));
  if (opts.background) children.push(node('rect', { width, height, fill: opts.background }));
  return serialize(
    node(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width,
        height,
        viewBox: opts.viewBox ?? `0 0 ${width} ${height}`,
        role: 'img',
      },
      [...children, ...content],
    ),
  );
}
