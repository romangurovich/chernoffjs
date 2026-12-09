import type { RGB } from '../core/color.js';
import { normalize, type Vec3 } from '../core/math.js';
import { viewRotate, type Mesh } from './geometry.js';

/** Lights are given in camera space, so they stay put when the head turns. */
export interface Lighting {
  /** Direction towards the key light. */
  key: Vec3;
  keyIntensity: number;
  /** Direction towards the (softer) fill light. */
  fill: Vec3;
  fillIntensity: number;
  /** Strength of the edge (rim) light that separates the silhouette from the background. */
  rim: number;
  /** Hemisphere ambient: color from above and from below. */
  sky: RGB;
  ground: RGB;
  ambient: number;
  /** Overall brightness multiplier. */
  exposure: number;
}

export const DEFAULT_LIGHTING: Lighting = {
  key: [-0.72, 0.5, 0.48], keyIntensity: 1.25,
  fill: [0.8, 0.0, 0.5], fillIntensity: 0.16,
  rim: 0.28,
  sky: [0.78, 0.86, 1], ground: [0.45, 0.36, 0.32], ambient: 0.24,
  exposure: 0.92,
};

export interface Camera3D {
  /** Turn about the vertical axis, degrees. Positive turns the face towards the viewer's right. */
  yaw?: number;
  /** Tilt about the horizontal axis, degrees. Positive tilts the face down. */
  pitch?: number;
  /** Camera distance as a multiple of the framed radius. `Infinity` = orthographic. Default 4. */
  distance?: number;
  /** Zoom factor applied after framing. Default 1. */
  zoom?: number;
  /**
   * Radius (model units) that fills the frame. Faces rendered with the same
   * value share one scale, so head-size differences stay visible. Defaults
   * to the meshes' own bounding radius.
   */
  frameRadius?: number;
  /** Shorthand for `lighting.key`. */
  light?: Vec3;
  /** Shorthand for `lighting.ambient`. */
  ambient?: number;
  lighting?: Partial<Lighting>;
}

export interface ResolvedCamera {
  /** Model → view space (rotation only). */
  view(p: Vec3): Vec3;
  /** View space → screen `[x, y]` plus `1/w` for perspective-correct interpolation. */
  project(v: Vec3): [number, number, number];
  /** Camera position in view space (for specular), or `null` when orthographic. */
  eye: Vec3 | null;
  lighting: Lighting;
}

export function resolveCamera(meshes: Mesh[], width: number, height: number, cam: Camera3D = {}): ResolvedCamera {
  const yaw = ((cam.yaw ?? 0) * Math.PI) / 180;
  const pitch = ((cam.pitch ?? 0) * Math.PI) / 180;
  let radius = cam.frameRadius ?? 0;
  if (!radius) {
    for (const m of meshes) {
      if (m.fit === false) continue;
      for (const p of m.positions) radius = Math.max(radius, Math.hypot(p[0], p[1], p[2]));
    }
  }
  radius ||= 1;
  const camDist = (cam.distance ?? 4) * radius;
  const ortho = !Number.isFinite(camDist);
  const scale = (Math.min(width, height) / 2 / radius) * 0.94 * (cam.zoom ?? 1) * (ortho ? 1 : (camDist - radius) / camDist);
  const lighting: Lighting = { ...DEFAULT_LIGHTING, ...cam.lighting };
  if (cam.light) lighting.key = cam.light;
  if (cam.ambient !== undefined) lighting.ambient = cam.ambient;
  lighting.key = normalize(lighting.key);
  lighting.fill = normalize(lighting.fill);
  return {
    view: (p) => viewRotate(p, yaw, pitch),
    project: (v) => {
      const iw = ortho ? 1 : 1 / (camDist - v[2]);
      const f = ortho ? 1 : camDist * iw;
      return [width / 2 + v[0] * f * scale, height / 2 - v[1] * f * scale, iw];
    },
    eye: ortho ? null : [0, 0, camDist],
    lighting,
  };
}
