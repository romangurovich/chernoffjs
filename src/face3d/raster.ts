import { parseColor, toLinear, toSRGB, type RGB } from '../core/color.js';
import { cross, dot, normalize, sub, type Vec3 } from '../core/math.js';
import type { RasterImage } from '../core/png.js';
import { resolveCamera, type Camera3D } from './camera.js';
import { computeNormals, type Mesh } from './geometry.js';

export interface RasterOptions extends Camera3D {
  /** Samples per pixel along each axis, for anti-aliasing. Default 2 (4 samples). */
  supersample?: number;
  /** Background color; omit for a transparent background. */
  background?: string;
  /** Shade each triangle with its own normal: a faceted, low-poly look. */
  flatShading?: boolean;
}

/** Filmic tone curve (Narkowicz's ACES fit): keeps contrast in the midtones and rolls off highlights. */
const aces = (x: number) => Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));

const DEFAULT_MATERIAL = { specular: 0.15, shininess: 24, wrap: 0.3, subsurface: 0 };

/**
 * Software rasterizer: z-buffer, perspective-correct interpolation and
 * per-pixel lighting (wrapped key light, fill, hemisphere ambient with
 * ambient occlusion, Blinn-Phong specular, rim light, subsurface tint).
 * Returns RGBA pixels; see `toDataURL` and `renderFace3D`.
 */
export function rasterize(meshes: Mesh[], width: number, height: number, o: RasterOptions = {}): RasterImage {
  const ss = Math.max(1, Math.min(4, Math.round(o.supersample ?? 2)));
  const W = Math.max(1, Math.round(width * ss)), H = Math.max(1, Math.round(height * ss));
  const cam = resolveCamera(meshes, W, H, o);
  const L = cam.lighting;

  // ---- geometry pass ----
  const N = W * H;
  const depth = new Float32Array(N).fill(-Infinity);
  const triOf = new Int32Array(N).fill(-1);
  const bary1 = new Float32Array(N), bary2 = new Float32Array(N);

  interface Prepared { m: Mesh; vp: Vec3[]; sx: Float64Array; sy: Float64Array; iw: Float64Array; normals: Vec3[]; base: number }
  const prepared: Prepared[] = [];
  const triMesh: number[] = [];
  let base = 0;
  for (const m of meshes) {
    const vp = m.positions.map(cam.view);
    const n = vp.length;
    const sx = new Float64Array(n), sy = new Float64Array(n), iw = new Float64Array(n);
    vp.forEach((v, i) => { const [x, y, w] = cam.project(v); sx[i] = x; sy[i] = y; iw[i] = w; });
    const normals = (m.normals ?? computeNormals(m)).map(cam.view);
    prepared.push({ m, vp, sx, sy, iw, normals, base });
    for (let t = 0; t < m.triangles.length; t++) triMesh.push(prepared.length - 1);
    base += m.triangles.length;
  }

  for (const P of prepared) {
    const { m, vp, sx, sy, iw } = P;
    const closed = m.closed ?? !!m.center;
    for (let t = 0; t < m.triangles.length; t++) {
      const [a, b, c] = m.triangles[t]!;
      const x0 = sx[a]!, y0 = sy[a]!, x1 = sx[b]!, y1 = sy[b]!, x2 = sx[c]!, y2 = sy[c]!;
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      // Screen y points down, so front faces (CCW in model space) have negative area.
      if (Math.abs(area) < 1e-12 || (closed && area > 0)) continue;
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
      if (minX > maxX || minY > maxY) continue;
      const iw0 = iw[a]!, iw1 = iw[b]!, iw2 = iw[c]!;
      const z0 = vp[a]![2], z1 = vp[b]![2], z2 = vp[c]![2];
      const inv = 1 / area;
      const g = P.base + t;
      for (let py = minY; py <= maxY; py++) {
        const cy = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const cx = px + 0.5;
          const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) * inv;
          const w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) * inv;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
          const q0 = w0 * iw0, q1 = w1 * iw1, q2 = w2 * iw2;
          const s = 1 / (q0 + q1 + q2);
          const p1 = q1 * s, p2 = q2 * s, p0 = 1 - p1 - p2;
          const z = p0 * z0 + p1 * z1 + p2 * z2;
          const i = py * W + px;
          if (z > depth[i]!) { depth[i] = z; triOf[i] = g; bary1[i] = p1; bary2[i] = p2; }
        }
      }
    }
  }

  // ---- shading pass ----
  const color = new Float32Array(N * 3);
  const baseColors = prepared.map((P) => toLinear(parseColor(P.m.color)));
  const sky = toLinear(L.sky), ground = toLinear(L.ground);
  const halfOrtho = normalize([L.key[0], L.key[1], L.key[2] + 1]);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const g = triOf[i]!;
      if (g < 0) continue;
      const mi = triMesh[g]!;
      const P = prepared[mi]!, m = P.m;
      const [a, b, c] = m.triangles[g - P.base]!;
      const p1 = bary1[i]!, p2 = bary2[i]!, p0 = 1 - p1 - p2;
      let albedo: RGB = baseColors[mi]!;
      let gloss = 1;
      if (m.paint || m.gloss) {
        const A = m.positions[a]!, B = m.positions[b]!, C = m.positions[c]!;
        const pm: Vec3 = [p0 * A[0] + p1 * B[0] + p2 * C[0], p0 * A[1] + p1 * B[1] + p2 * C[1], p0 * A[2] + p1 * B[2] + p2 * C[2]];
        if (m.paint) albedo = toLinear(m.paint(pm));
        if (m.gloss) gloss = m.gloss(pm);
      }
      const o3 = i * 3;
      if (m.matte) { color[o3] = albedo[0]; color[o3 + 1] = albedo[1]; color[o3 + 2] = albedo[2]; continue; }

      const va = P.vp[a]!, vb = P.vp[b]!, vc = P.vp[c]!;
      let n: Vec3;
      if (o.flatShading) {
        n = normalize(cross(sub(vb, va), sub(vc, va)));
        const na = P.normals[a]!;
        if (dot(n, na) < 0) n = [-n[0], -n[1], -n[2]];
      } else {
        const na = P.normals[a]!, nb = P.normals[b]!, nc = P.normals[c]!;
        n = normalize([p0 * na[0] + p1 * nb[0] + p2 * nc[0], p0 * na[1] + p1 * nb[1] + p2 * nc[1], p0 * na[2] + p1 * nb[2] + p2 * nc[2]]);
      }
      const pv: Vec3 = [p0 * va[0] + p1 * vb[0] + p2 * vc[0], p0 * va[1] + p1 * vb[1] + p2 * vc[1], p0 * va[2] + p1 * vb[2] + p2 * vc[2]];
      const V: Vec3 = cam.eye ? normalize([cam.eye[0] - pv[0], cam.eye[1] - pv[1], cam.eye[2] - pv[2]]) : [0, 0, 1];
      let ndv = dot(n, V);
      if (ndv < 0 && !(m.closed ?? !!m.center)) { n = [-n[0], -n[1], -n[2]]; ndv = -ndv; }
      const ao = m.ao ? p0 * m.ao[a]! + p1 * m.ao[b]! + p2 * m.ao[c]! : 1;
      const mat = { ...DEFAULT_MATERIAL, ...m.material };

      const ndk = dot(n, L.key);
      const key = Math.max(0, (ndk + mat.wrap) / (1 + mat.wrap)) * L.keyIntensity;
      const fill = Math.max(0, (dot(n, L.fill) + 0.5) / 1.5) * L.fillIntensity;
      const hemi = 0.5 + 0.5 * n[1];
      const amb = L.ambient * ao;
      const ambR = (ground[0] + (sky[0] - ground[0]) * hemi) * amb;
      const ambG = (ground[1] + (sky[1] - ground[1]) * hemi) * amb;
      const ambB = (ground[2] + (sky[2] - ground[2]) * hemi) * amb;
      // Occlusion also dims direct light a little, so creases read under the key light.
      const direct = key * (0.55 + 0.45 * ao) + fill * ao;
      // Warm light bleeding through near the terminator.
      const sss = gloss * mat.subsurface * Math.max(0, 1 - Math.abs(ndk)) ** 2 * (0.6 + 0.4 * ao) * L.keyIntensity;
      const H_ = cam.eye ? normalize([L.key[0] + V[0], L.key[1] + V[1], L.key[2] + V[2]]) : halfOrtho;
      const spec = ndk > 0 ? gloss * mat.specular * Math.max(0, dot(n, H_)) ** mat.shininess * ao * L.keyIntensity : 0;
      const rim = L.rim * (1 - Math.max(0, ndv)) ** 3 * ao;
      const e = L.exposure;
      color[o3] = e * (albedo[0] * (ambR + direct + rim) + sss * albedo[0] * 1.0 + spec);
      color[o3 + 1] = e * (albedo[1] * (ambG + direct + rim) + sss * albedo[1] * 0.45 + spec);
      color[o3 + 2] = e * (albedo[2] * (ambB + direct + rim) + sss * albedo[2] * 0.3 + spec);
    }
  }

  // ---- resolve: box-filter supersamples, tone map, sRGB ----
  const out = new Uint8ClampedArray(width * height * 4);
  const bg = o.background ? toLinear(parseColor(o.background)) : null;
  const k = ss * ss;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0, gg = 0, bb = 0, cov = 0;
      for (let sy_ = 0; sy_ < ss; sy_++) {
        for (let sx_ = 0; sx_ < ss; sx_++) {
          const i = (y * ss + sy_) * W + x * ss + sx_;
          if (triOf[i]! < 0) continue;
          cov++;
          r += aces(color[i * 3]!);
          gg += aces(color[i * 3 + 1]!);
          bb += aces(color[i * 3 + 2]!);
        }
      }
      const o4 = (y * width + x) * 4;
      if (cov === 0) {
        if (bg) { const s = toSRGB(bg); out[o4] = s[0] * 255; out[o4 + 1] = s[1] * 255; out[o4 + 2] = s[2] * 255; out[o4 + 3] = 255; }
        continue;
      }
      let lin: RGB = [r / cov, gg / cov, bb / cov];
      const alpha = cov / k;
      if (bg) lin = [lin[0] * alpha + bg[0] * (1 - alpha), lin[1] * alpha + bg[1] * (1 - alpha), lin[2] * alpha + bg[2] * (1 - alpha)];
      const s = toSRGB(lin);
      out[o4] = s[0] * 255; out[o4 + 1] = s[1] * 255; out[o4 + 2] = s[2] * 255;
      out[o4 + 3] = bg ? 255 : alpha * 255;
    }
  }
  return { width, height, data: out };
}
