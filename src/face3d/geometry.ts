import { cross, normalize, rotateZ, sub, type Vec3 } from '../core/math.js';

/**
 * A triangle mesh with one flat color. Faces wind counter-clockwise when seen
 * from outside. If `center` is set the renderer back-face culls against it;
 * thin shapes such as tubes leave it unset and are drawn two-sided.
 */
export interface Mesh {
  id: string;
  positions: Vec3[];
  triangles: [number, number, number][];
  color: string;
  center?: Vec3;
  /** Draw with the flat base color, ignoring lighting (useful for dark mouth interiors). */
  matte?: boolean;
  /**
   * Added to the depth used for painter's sorting, so details (pupils, lips,
   * brows) reliably draw on top of the surface they sit on. In mesh units.
   */
  zBias?: number;
}

export interface EllipsoidOptions {
  id: string;
  center: Vec3;
  radii: Vec3;
  color: string;
  /** Render unlit, see {@link Mesh.matte}. */
  matte?: boolean;
  zBias?: number;
  /** Longitudinal / latitudinal segment counts. */
  detail?: [number, number];
  /** Rotation about the Z axis in radians, applied around `center`. */
  tilt?: number;
  /** Optional per-vertex deformation of the unit-sphere-scaled point (before translation). */
  deform?: (p: Vec3) => Vec3;
}

/** A (deformable) ellipsoid built as a latitude/longitude sphere. */
export function ellipsoid(o: EllipsoidOptions): Mesh {
  const [lon, lat] = o.detail ?? [20, 14];
  const positions: Vec3[] = [];
  for (let i = 0; i <= lat; i++) {
    const phi = (i / lat) * Math.PI; // 0 = +Y pole
    for (let j = 0; j < lon; j++) {
      const theta = (j / lon) * Math.PI * 2;
      let p: Vec3 = [
        o.radii[0] * Math.sin(phi) * Math.sin(theta),
        o.radii[1] * Math.cos(phi),
        o.radii[2] * Math.sin(phi) * Math.cos(theta), // theta = 0 faces +Z (the front)
      ];
      if (o.deform) p = o.deform(p);
      if (o.tilt) p = rotateZ(p, o.tilt);
      positions.push([p[0] + o.center[0], p[1] + o.center[1], p[2] + o.center[2]]);
    }
  }
  const triangles: Mesh['triangles'] = [];
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * lon + j, b = i * lon + ((j + 1) % lon);
      const c = (i + 1) * lon + j, d = (i + 1) * lon + ((j + 1) % lon);
      if (i > 0) triangles.push([a, c, b]);
      if (i < lat - 1) triangles.push([b, c, d]);
    }
  }
  return { id: o.id, positions, triangles, color: o.color, center: o.center, matte: o.matte, zBias: o.zBias };
}

/** A round tube of constant radius following `points`. Rendered two-sided. */
export function tube(id: string, points: Vec3[], radius: number, color: string, sides = 6, zBias = 0): Mesh {
  const positions: Vec3[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)]!, next = points[Math.min(n - 1, i + 1)]!;
    const t = normalize(sub(next, prev));
    // Pick a stable perpendicular basis.
    const ref: Vec3 = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = normalize(cross(t, ref));
    const v = cross(t, u);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const c = Math.cos(a) * radius, s = Math.sin(a) * radius;
      positions.push([
        points[i]![0] + u[0] * c + v[0] * s,
        points[i]![1] + u[1] * c + v[1] * s,
        points[i]![2] + u[2] * c + v[2] * s,
      ]);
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
  return { id, positions, triangles, color, zBias };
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

/** Export meshes as a Wavefront OBJ string (one object per mesh) for use in Blender, three.js, etc. */
export function toOBJ(meshes: Mesh[]): string {
  const lines: string[] = ['# chernoffjs'];
  let offset = 1;
  for (const m of meshes) {
    lines.push(`o ${m.id}`);
    for (const p of m.positions) lines.push(`v ${p[0].toFixed(4)} ${p[1].toFixed(4)} ${p[2].toFixed(4)}`);
    for (const t of m.triangles) lines.push(`f ${t[0] + offset} ${t[1] + offset} ${t[2] + offset}`);
    offset += m.positions.length;
  }
  return lines.join('\n') + '\n';
}
