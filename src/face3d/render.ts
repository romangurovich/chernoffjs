import { cross, dot, normalize, rotateX, rotateY, sub, r2, type Vec3 } from '../core/math.js';
import { node, type SvgNode } from '../core/svg.js';
import type { Mesh } from './geometry.js';

export interface Camera3D {
  /** Rotation about the vertical axis in degrees. Positive turns the face towards the viewer's right. */
  yaw?: number;
  /** Rotation about the horizontal axis in degrees. Positive tilts the face down (towards the viewer's chin side). */
  pitch?: number;
  /** Perspective strength: camera distance as a multiple of the bounding radius. `Infinity` = orthographic. Default 4. */
  distance?: number;
  /** Light direction in camera space (pointing *towards* the light). */
  light?: Vec3;
  /** Ambient light fraction `0..1`. Default 0.45. */
  ambient?: number;
}

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
};
const toHex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/**
 * Rasterize meshes into SVG polygons (painter's algorithm, flat shading).
 * Output is a `<g>` in a `width × height` pixel box, centred on the origin
 * of the mesh space. No WebGL or canvas required.
 */
export function renderMeshes(meshes: Mesh[], width: number, height: number, cam: Camera3D = {}): SvgNode {
  const yaw = ((cam.yaw ?? 0) * Math.PI) / 180;
  const pitch = ((cam.pitch ?? 0) * Math.PI) / 180;
  const light = normalize(cam.light ?? [-0.4, 0.55, 0.75]);
  const ambient = cam.ambient ?? 0.45;

  let radius = 0;
  for (const m of meshes) for (const p of m.positions) radius = Math.max(radius, Math.hypot(p[0], p[1], p[2]));
  radius ||= 1;
  const camDist = (cam.distance ?? 4) * radius;
  const scale = (Math.min(width, height) / 2 / radius) * 0.9 * (Number.isFinite(camDist) ? (camDist - radius) / camDist : 1);

  const view = (p: Vec3): Vec3 => rotateX(rotateY(p, yaw), pitch);
  const project = (p: Vec3): [number, number] => {
    const f = Number.isFinite(camDist) ? camDist / (camDist - p[2]) : 1;
    return [width / 2 + p[0] * f * scale, height / 2 - p[1] * f * scale];
  };

  interface Poly { z: number; pts: [number, number][]; fill: string }
  const polys: Poly[] = [];
  for (const m of meshes) {
    const vp = m.positions.map(view);
    const center = m.center ? view(m.center) : undefined;
    const base = hexToRgb(m.color);
    for (const [a, b, c] of m.triangles) {
      const A = vp[a]!, B = vp[b]!, C = vp[c]!;
      let n = normalize(cross(sub(B, A), sub(C, A)));
      const mid: Vec3 = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      if (center) {
        const outward = sub(mid, center);
        if (dot(n, outward) < 0) n = [-n[0], -n[1], -n[2]];
        if (n[2] <= 0.0) continue; // facing away from the camera
      } else if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
      const k = m.matte ? 1 : Math.min(1.1, ambient + (1 - ambient) * Math.max(0, dot(n, light)));
      polys.push({ z: mid[2] + (m.zBias ?? 0), pts: [project(A), project(B), project(C)], fill: toHex(base.map((v) => v * k)) });
    }
  }
  polys.sort((p, q) => p.z - q.z);
  return node(
    'g',
    { 'stroke-linejoin': 'round' },
    polys.map((p) =>
      node('polygon', {
        points: p.pts.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' '),
        fill: p.fill,
        stroke: p.fill,
        'stroke-width': 0.6,
      }),
    ),
  );
}
