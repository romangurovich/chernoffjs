import type { RGB } from '../core/color.js';
import { cross, dot, normalize, rotateX, rotateY, rotateZ, sub, type Vec3 } from '../core/math.js';

/** Surface response used by the renderers. All fields optional. */
export interface Material {
  /** Specular strength `0..1`. Default 0.15 (skin-like). */
  specular?: number;
  /** Specular exponent; higher is glossier. Default 24. */
  shininess?: number;
  /** Wrap lighting `0..1`: light bleeding past the terminator, softens skin. Default 0.3. */
  wrap?: number;
  /** Warm tint added near the terminator, a cheap subsurface-scattering look. Default 0. */
  subsurface?: number;
}

/**
 * A triangle mesh. Triangles wind counter-clockwise seen from outside.
 *
 * Only `positions`, `triangles` and `color` are required. The rest refine
 * how it looks: `normals` give smooth shading (computed when missing),
 * `ao` darkens creases, `paint` colors each point (lips, brows, irises).
 */
export interface Mesh {
  id: string;
  positions: Vec3[];
  triangles: [number, number, number][];
  /** Base color (CSS hex). Used when there's no `paint`. */
  color: string;
  /** Per-vertex unit normals for smooth shading. */
  normals?: Vec3[];
  /** Per-vertex ambient occlusion, `1` = fully open, `0` = fully occluded. */
  ao?: number[];
  /** Albedo at a point of the surface (mesh space). Overrides `color`. */
  paint?: (p: Vec3) => RGB;
  /** Per-point multiplier `0..1` on specular and subsurface (e.g. matte hair on shiny skin). */
  gloss?: (p: Vec3) => number;
  material?: Material;
  /** Closed meshes are back-face culled; open ones (tubes, sheets) are drawn two-sided. */
  closed?: boolean;
  /** Draw with the base color only, ignoring light. */
  matte?: boolean;
  /** Vector renderer only: added to a triangle's depth when sorting, so decals win over the surface below. */
  zBias?: number;
  /** Include in the camera framing (default true). The neck sets this to false so heads fill the frame. */
  fit?: boolean;
  /** @deprecated Kept for compatibility; set `closed` instead. */
  center?: Vec3;
}

/** Compute area-weighted smooth vertex normals from the triangles. */
export function computeNormals(m: Pick<Mesh, 'positions' | 'triangles'>): Vec3[] {
  const n: Vec3[] = m.positions.map(() => [0, 0, 0]);
  for (const [a, b, c] of m.triangles) {
    const A = m.positions[a]!, B = m.positions[b]!, C = m.positions[c]!;
    const f = cross(sub(B, A), sub(C, A)); // length = 2 × area, so this is area-weighted
    for (const i of [a, b, c]) { const v = n[i]!; v[0] += f[0]; v[1] += f[1]; v[2] += f[2]; }
  }
  return n.map(normalize);
}

/** Flip all triangles if the mesh winds inside-out relative to `center`. */
function orientOutward(positions: Vec3[], triangles: Mesh['triangles'], center: Vec3): void {
  let score = 0;
  for (let i = 0; i < triangles.length; i += Math.max(1, Math.floor(triangles.length / 64))) {
    const [a, b, c] = triangles[i]!;
    const A = positions[a]!, B = positions[b]!, C = positions[c]!;
    const mid: Vec3 = [(A[0] + B[0] + C[0]) / 3 - center[0], (A[1] + B[1] + C[1]) / 3 - center[1], (A[2] + B[2] + C[2]) / 3 - center[2]];
    score += Math.sign(dot(cross(sub(B, A), sub(C, A)), mid));
  }
  if (score < 0) for (const t of triangles) [t[1], t[2]] = [t[2], t[1]];
}

/**
 * A closed lat/long sphere grid with its poles on the ±X axis, so the front
 * of a head (+Z) gets an even grid instead of a pole. `place` maps each unit
 * sphere point to its final position.
 */
export function sphereGrid(
  rings: number,
  segments: number,
  place: (s: Vec3) => Vec3,
  /** Optional angle remapping: ring fraction → polar angle, segment fraction → azimuth (radians). */
  warp: { polar?: (t: number) => number; azimuth?: (t: number) => number } = {},
): Pick<Mesh, 'positions' | 'triangles'> & { unit: Vec3[] } {
  const polar = warp.polar ?? ((t: number) => t * Math.PI);
  const azimuth = warp.azimuth ?? ((t: number) => t * Math.PI * 2);
  const positions: Vec3[] = [], unit: Vec3[] = [];
  const add = (s: Vec3) => { unit.push(s); positions.push(place(s)); return positions.length - 1; };
  const north = add([1, 0, 0]);
  for (let i = 1; i < rings; i++) {
    const a = polar(i / rings);
    for (let j = 0; j < segments; j++) {
      const b = azimuth(j / segments);
      add([Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)]);
    }
  }
  const south = add([-1, 0, 0]);
  const at = (i: number, j: number) => 1 + (i - 1) * segments + (j % segments);
  const triangles: Mesh['triangles'] = [];
  for (let j = 0; j < segments; j++) {
    triangles.push([north, at(1, j + 1), at(1, j)]);
    triangles.push([south, at(rings - 1, j), at(rings - 1, j + 1)]);
  }
  for (let i = 1; i < rings - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1);
      triangles.push([a, b, c], [b, d, c]);
    }
  }
  orientOutward(positions, triangles, [0, 0, 0].map((_, k) => positions.reduce((s, p) => s + p[k]!, 0) / positions.length) as Vec3);
  return { positions, triangles, unit };
}

export interface EllipsoidOptions {
  id: string;
  center: Vec3;
  radii: Vec3;
  color: string;
  /** Segment counts `[around, along]`. Default `[24, 16]`. */
  detail?: [number, number];
  /** Rotation about Z (radians), applied around `center`. */
  tilt?: number;
  /** Rotation about Y (radians), applied after `tilt`. */
  turn?: number;
  /** Deform each point (relative to center, before rotation). */
  deform?: (p: Vec3) => Vec3;
  paint?: Mesh['paint'];
  material?: Material;
  matte?: boolean;
  zBias?: number;
}

/** A (deformable) ellipsoid. */
export function ellipsoid(o: EllipsoidOptions): Mesh {
  const [seg, rings] = o.detail ?? [24, 16];
  const grid = sphereGrid(rings, seg, (s) => {
    let p: Vec3 = [s[0] * o.radii[0], s[1] * o.radii[1], s[2] * o.radii[2]];
    if (o.deform) p = o.deform(p);
    if (o.tilt) p = rotateZ(p, o.tilt);
    if (o.turn) p = rotateY(p, o.turn);
    return [p[0] + o.center[0], p[1] + o.center[1], p[2] + o.center[2]];
  });
  const mesh: Mesh = {
    id: o.id, positions: grid.positions, triangles: grid.triangles, color: o.color, closed: true,
    paint: o.paint, material: o.material, matte: o.matte, zBias: o.zBias,
  };
  mesh.normals = computeNormals(mesh);
  return mesh;
}

/**
 * An open elliptic tube along the Y axis from `y0` down to `y1` (e.g. a neck).
 * `radius(y)` may vary the cross-section.
 */
export function column(id: string, opts: { center: [number, number]; y0: number; y1: number; radius: (y: number) => [number, number]; color: string; segments?: number; rings?: number }): Mesh {
  const seg = opts.segments ?? 32, rings = opts.rings ?? 12;
  const positions: Vec3[] = [];
  for (let i = 0; i <= rings; i++) {
    const y = opts.y0 + ((opts.y1 - opts.y0) * i) / rings;
    const [rx, rz] = opts.radius(y);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      positions.push([opts.center[0] + Math.sin(a) * rx, y, opts.center[1] + Math.cos(a) * rz]);
    }
  }
  const triangles: Mesh['triangles'] = [];
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = (i + 1) * seg + j, d = (i + 1) * seg + ((j + 1) % seg);
      triangles.push([a, c, b], [b, c, d]);
    }
  }
  const mesh: Mesh = { id, positions, triangles, color: opts.color };
  mesh.normals = computeNormals(mesh);
  return mesh;
}

/** A round tube of constant radius following `points`. Rendered two-sided. */
export function tube(id: string, points: Vec3[], radius: number, color: string, sides = 8, zBias = 0): Mesh {
  const positions: Vec3[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)]!, next = points[Math.min(n - 1, i + 1)]!;
    const t = normalize(sub(next, prev));
    const ref: Vec3 = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = normalize(cross(t, ref));
    const v = cross(t, u);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const c = Math.cos(a) * radius, s = Math.sin(a) * radius;
      positions.push([points[i]![0] + u[0] * c + v[0] * s, points[i]![1] + u[1] * c + v[1] * s, points[i]![2] + u[2] * c + v[2] * s]);
    }
  }
  const triangles: Mesh['triangles'] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k, b = i * sides + ((k + 1) % sides);
      const c = (i + 1) * sides + k, d = (i + 1) * sides + ((k + 1) % sides);
      triangles.push([a, c, b], [b, c, d]);
    }
  }
  const mesh: Mesh = { id, positions, triangles, color, zBias };
  mesh.normals = computeNormals(mesh);
  return mesh;
}

/** Sample a quadratic Bézier. */
export function quadratic(a: Vec3, c: Vec3, b: Vec3, steps = 10): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([0, 1, 2].map((k) => u * u * a[k]! + 2 * u * t * c[k]! + t * t * b[k]!) as Vec3);
  }
  return out;
}

/** Export meshes as Wavefront OBJ (positions, normals, one object per mesh) for Blender, three.js, etc. */
export function toOBJ(meshes: Mesh[]): string {
  const lines: string[] = ['# chernoffjs'];
  let offset = 1;
  for (const m of meshes) {
    const normals = m.normals ?? computeNormals(m);
    lines.push(`o ${m.id}`);
    for (const p of m.positions) lines.push(`v ${p[0].toFixed(4)} ${p[1].toFixed(4)} ${p[2].toFixed(4)}`);
    for (const n of normals) lines.push(`vn ${n[0].toFixed(4)} ${n[1].toFixed(4)} ${n[2].toFixed(4)}`);
    for (const t of m.triangles) lines.push(`f ${t.map((i) => `${i + offset}//${i + offset}`).join(' ')}`);
    offset += m.positions.length;
  }
  return lines.join('\n') + '\n';
}

/** Camera rotation used by both renderers. */
export const viewRotate = (p: Vec3, yaw: number, pitch: number): Vec3 => rotateX(rotateY(p, yaw), pitch);
