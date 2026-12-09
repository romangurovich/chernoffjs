import { mix, parseColor, toHex, toLinear, toSRGB, type RGB } from '../core/color.js';
import { cross, dot, normalize, r2, sub, type Vec3 } from '../core/math.js';
import { node, type SvgNode } from '../core/svg.js';
import { resolveCamera, type Camera3D } from './camera.js';
import type { Mesh } from './geometry.js';

export type { Camera3D, Lighting } from './camera.js';
export { DEFAULT_LIGHTING } from './camera.js';

/**
 * Vector renderer: flat-shaded SVG polygons sorted back to front (painter's
 * algorithm). Each triangle takes the paint color at its centroid. Output
 * stays resolution-independent; for smooth results use `rasterize`.
 */
export function renderMeshes(meshes: Mesh[], width: number, height: number, cam: Camera3D = {}): SvgNode {
  const c = resolveCamera(meshes, width, height, cam);
  const L = c.lighting;
  interface Poly { z: number; pts: [number, number][]; fill: string }
  const polys: Poly[] = [];
  for (const m of meshes) {
    const vp = m.positions.map(c.view);
    const scr = vp.map(c.project);
    const closed = m.closed ?? !!m.center;
    const base = parseColor(m.color);
    for (const [a, b, d] of m.triangles) {
      const A = vp[a]!, B = vp[b]!, C = vp[d]!;
      let n = normalize(cross(sub(B, A), sub(C, A)));
      const sa = scr[a]!, sb = scr[b]!, sc = scr[d]!;
      const area = (sb[0] - sa[0]) * (sc[1] - sa[1]) - (sc[0] - sa[0]) * (sb[1] - sa[1]);
      if (closed && area > 0) continue;
      if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
      const mid: Vec3 = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      let albedo: RGB = base;
      if (m.paint) {
        const pa = m.positions[a]!, pb = m.positions[b]!, pc = m.positions[d]!;
        albedo = m.paint([(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3]);
      }
      let fill: string;
      if (m.matte) fill = toHex(albedo);
      else {
        const ao = m.ao ? (m.ao[a]! + m.ao[b]! + m.ao[d]!) / 3 : 1;
        const wrap = m.material?.wrap ?? 0.3;
        const k = Math.max(0, (dot(n, L.key) + wrap) / (1 + wrap)) * L.keyIntensity * (0.55 + 0.45 * ao)
          + Math.max(0, dot(n, L.fill)) * L.fillIntensity * ao + L.ambient * ao * (0.8 + 0.2 * n[1]);
        const lin = toLinear(albedo);
        fill = toHex(toSRGB(mix([0, 0, 0], lin, Math.min(1.25, k * L.exposure)) as RGB));
      }
      polys.push({ z: mid[2] + (m.zBias ?? 0), pts: [[sa[0], sa[1]], [sb[0], sb[1]], [sc[0], sc[1]]], fill });
    }
  }
  polys.sort((p, q) => p.z - q.z);
  return node('g', { 'stroke-linejoin': 'round' }, polys.map((p) =>
    node('polygon', { points: p.pts.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' '), fill: p.fill, stroke: p.fill, 'stroke-width': 0.5 }),
  ));
}
