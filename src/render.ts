import { group, node, svgDocument, type SvgNode } from './core/svg.js';
import { faceParams, type FaceParams } from './core/features.js';
import { buildFace2D, classic2D, type Style2D, type Template2D } from './face2d/templates.js';
import type { Ranges2D } from './face2d/layout.js';
import { buildFace3D, realistic3D, type Style3D, type Template3D } from './face3d/templates.js';
import { FACE_FRAME_RADIUS, type Dimensions3D, type Ranges3D } from './face3d/layout.js';
import { renderMeshes, type Camera3D } from './face3d/render.js';
import { rasterize } from './face3d/raster.js';
import { toDataURL, type RasterImage } from './core/png.js';

export interface Render2DOptions {
  width?: number;
  height?: number;
  /** `contain` (default) keeps the face's proportions; `stretch` fills the box, distorting the face. */
  fit?: 'contain' | 'stretch';
  template?: Template2D;
  style?: Partial<Style2D>;
  /** Override how far each feature can swing, see {@link Ranges2D}. */
  ranges?: Partial<Ranges2D>;
  background?: string;
}

export interface Render3DOptions extends Camera3D {
  width?: number;
  height?: number;
  template?: Template3D;
  style?: Partial<Style3D>;
  ranges?: Partial<Ranges3D>;
  /** Scale the head's width/height/depth independently, see {@link Dimensions3D}. */
  dimensions?: Dimensions3D;
  background?: string;
  /** Override the template's renderer: `raster` (smooth PNG) or `vector` (SVG polygons). */
  renderer?: 'raster' | 'vector';
  /** Raster only: samples per pixel per axis (anti-aliasing). Default 2. */
  supersample?: number;
  /** Raster only: faceted shading. Default from the template. */
  flatShading?: boolean;
}

/** Draw one face as an SVG node in a `width × height` box (no `<svg>` wrapper). */
export function face2DNode(params: Partial<FaceParams>, o: Render2DOptions = {}): SvgNode {
  const w = o.width ?? 200, h = o.height ?? 200;
  const parts = buildFace2D(faceParams(params), o.template ?? classic2D, o);
  const sx = w / 100, sy = h / 100;
  const s = o.fit === 'stretch' ? [sx, sy] : [Math.min(sx, sy), Math.min(sx, sy)];
  const tx = o.fit === 'stretch' ? 0 : (w - 100 * s[0]!) / 2;
  const ty = o.fit === 'stretch' ? 0 : (h - 100 * s[1]!) / 2;
  return group({ transform: `translate(${tx} ${ty}) scale(${s[0]} ${s[1]})` }, parts);
}

/** Draw one face as a standalone 2D SVG string. */
export function renderFace2D(params: Partial<FaceParams>, o: Render2DOptions = {}): string {
  const w = o.width ?? 200, h = o.height ?? 200;
  return svgDocument([face2DNode(params, o)], w, h, { background: o.background });
}

/**
 * Fill in size-dependent defaults: mesh detail follows the output size (small
 * grid cells don't need 40k-vertex heads), and every face is framed at the
 * same scale so head-size differences survive.
 */
function resolve3D(o: Render3DOptions): Render3DOptions & { template: Template3D } {
  const template = o.template ?? realistic3D;
  const w = o.width ?? 200, h = o.height ?? 200;
  const sx = o.dimensions?.scale ? Math.max(...o.dimensions.scale) : 1;
  const style = { ...o.style };
  if (style.detail === undefined && template.style?.detail === undefined) style.detail = Math.min(1, Math.max(0.4, Math.min(w, h) / 380));
  const cam = template.camera ?? {};
  return {
    ...cam, ...o, template, style,
    lighting: { ...cam.lighting, ...o.lighting },
    flatShading: o.flatShading ?? cam.flatShading,
    frameRadius: o.frameRadius ?? FACE_FRAME_RADIUS * sx,
  };
}

/** Render one face to RGBA pixels with the rasterizer (works anywhere, no canvas needed). */
export function rasterizeFace3D(params: Partial<FaceParams>, o: Render3DOptions = {}): RasterImage {
  const r = resolve3D(o);
  return rasterize(buildFace3D(faceParams(params), r.template, r), r.width ?? 200, r.height ?? 200, r);
}

/**
 * Draw one face onto a canvas (browser or OffscreenCanvas), sized to the
 * canvas. Uses the rasterizer regardless of the template's renderer.
 */
export function drawFace3D(
  canvas: { width: number; height: number; getContext(id: '2d'): unknown },
  params: Partial<FaceParams>,
  o: Omit<Render3DOptions, 'width' | 'height'> = {},
): void {
  const img = rasterizeFace3D(params, { ...o, width: canvas.width, height: canvas.height });
  const ctx = canvas.getContext('2d') as { putImageData(d: ImageData, x: number, y: number): void } | null;
  ctx?.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
}

/** Draw one face as an SVG node in a `width × height` box: an embedded PNG (raster) or polygons (vector). */
export function face3DNode(params: Partial<FaceParams>, o: Render3DOptions = {}): SvgNode {
  const r = resolve3D(o);
  const w = r.width ?? 200, h = r.height ?? 200;
  const meshes = buildFace3D(faceParams(params), r.template, r);
  if ((r.renderer ?? r.template.renderer ?? 'raster') === 'vector') return renderMeshes(meshes, w, h, r);
  const img = rasterize(meshes, w, h, { ...r, background: undefined });
  return node('image', { width: w, height: h, href: toDataURL(img) });
}

/** Draw one face as a standalone SVG string. */
export function renderFace3D(params: Partial<FaceParams>, o: Render3DOptions = {}): string {
  return svgDocument([face3DNode(params, o)], o.width ?? 200, o.height ?? 200, { background: o.background });
}

export interface GridItem {
  params: Partial<FaceParams>;
  label?: string;
  /** Per-face camera override in 3D mode (e.g. a different `yaw`). */
  camera?: Camera3D;
}

export interface GridOptions {
  mode?: '2d' | '3d';
  /** Columns; default is a near-square layout. */
  columns?: number;
  cellWidth?: number;
  cellHeight?: number;
  /** Space under each face reserved for its label. */
  labelHeight?: number;
  padding?: number;
  title?: string;
  background?: string;
  textColor?: string;
  fontFamily?: string;
  face2d?: Omit<Render2DOptions, 'width' | 'height' | 'background'>;
  face3d?: Omit<Render3DOptions, 'width' | 'height' | 'background'>;
}

/** Lay faces out in a labelled grid and return one SVG string. */
export function renderGrid(items: GridItem[], o: GridOptions = {}): string {
  const cw = o.cellWidth ?? 120, ch = o.cellHeight ?? 120;
  const hasLabels = items.some((i) => i.label);
  const lh = o.labelHeight ?? (hasLabels ? 18 : 0);
  const pad = o.padding ?? 8;
  const cols = Math.max(1, o.columns ?? Math.ceil(Math.sqrt(items.length)));
  const rows = Math.ceil(items.length / cols);
  const titleH = o.title ? 32 : 0;
  const W = cols * (cw + pad) + pad;
  const H = titleH + rows * (ch + lh + pad) + pad;
  const text = o.textColor ?? '#333';
  const font = o.fontFamily ?? 'system-ui, -apple-system, Segoe UI, sans-serif';

  const cells: SvgNode[] = [];
  if (o.title) cells.push(node('text', { x: W / 2, y: 22, 'text-anchor': 'middle', 'font-family': font, 'font-size': 16, 'font-weight': 600, fill: text }, [o.title]));
  items.forEach((item, i) => {
    const x = pad + (i % cols) * (cw + pad), y = titleH + pad + Math.floor(i / cols) * (ch + lh + pad);
    const face =
      o.mode === '3d'
        ? face3DNode(item.params, { ...o.face3d, ...item.camera, width: cw, height: ch })
        : face2DNode(item.params, { ...o.face2d, width: cw, height: ch });
    const kids = [face];
    if (item.label) kids.push(node('text', { x: cw / 2, y: ch + 13, 'text-anchor': 'middle', 'font-family': font, 'font-size': 11, fill: text }, [item.label]));
    cells.push(group({ transform: `translate(${x} ${y})` }, kids));
  });
  return svgDocument(cells, W, H, { background: o.background });
}
