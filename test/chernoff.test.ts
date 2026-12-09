import { describe, expect, it } from 'vitest';
import {
  DATASETS, DEFAULT_SCULPT, FEATURE_NAMES, NEUTRAL_FACE, TEMPLATES_2D, TEMPLATES_3D, addPart, autoDimensions, buildFace2D, buildFace3D,
  classic2D, ellipsoid, encodePNG, faceParams, layout2D, layout3D, lowpoly3D, mapRows, node, rasterize,
  rasterizeFace3D, realistic3D, removePart, renderFace2D, renderFace3D, renderGrid, replacePart, serialize, surfaceZ, toOBJ,
  primitives2D,
} from '../src/index.js';

const { headProfile, profileHalfWidth, smoothPath } = primitives2D;

describe('faceParams', () => {
  it('defaults to neutral, clamps and ignores NaN', () => {
    const p = faceParams({ eyeSize: 4, mouthCurve: -1, noseWidth: NaN });
    expect(p.eyeSize).toBe(1);
    expect(p.mouthCurve).toBe(0);
    expect(p.noseWidth).toBe(0.5);
    expect(Object.keys(p)).toHaveLength(FEATURE_NAMES.length);
  });
});

describe('mapRows', () => {
  const rows = [{ a: 0 }, { a: 5 }, { a: 10 }, { a: null }];
  it('normalizes to the column domain; missing → neutral', () => {
    const f = mapRows(rows, [{ column: 'a', feature: 'eyeSize' }]);
    expect(f.map((x) => x.eyeSize)).toEqual([0, 0.5, 1, 0.5]);
  });
  it('supports invert, range, explicit domain and scale', () => {
    expect(mapRows(rows, [{ column: 'a', feature: 'eyeSize', invert: true }])[0]!.eyeSize).toBe(1);
    expect(mapRows(rows, [{ column: 'a', feature: 'eyeSize', range: [0.2, 0.8] }])[2]!.eyeSize).toBeCloseTo(0.8);
    expect(mapRows(rows, [{ column: 'a', feature: 'eyeSize', domain: [0, 20] }])[2]!.eyeSize).toBe(0.5);
    expect(mapRows(rows, [{ column: 'a', feature: 'eyeSize', scale: 'sqrt' }])[1]!.eyeSize).toBeCloseTo(Math.sqrt(0.5));
  });
  it('rejects duplicate or unknown features', () => {
    expect(() => mapRows(rows, [{ column: 'a', feature: 'eyeSize' }, { column: 'a', feature: 'eyeSize' }])).toThrow();
    expect(() => mapRows(rows, [{ column: 'a', feature: 'nope' as never }])).toThrow();
  });
  it('autoDimensions assigns distinct features', () => {
    const d = autoDimensions(['a', 'b', 'c']);
    expect(new Set(d.map((x) => x.feature)).size).toBe(3);
    expect(() => autoDimensions(Array.from({ length: 17 }, (_, i) => `c${i}`))).toThrow();
  });
});

describe('2D', () => {
  it('produces well-formed SVG with no NaN', () => {
    for (const v of [0, 0.5, 1]) {
      const svg = renderFace2D(Object.fromEntries(FEATURE_NAMES.map((n) => [n, v])), { width: 100, height: 120 });
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined/);
    }
  });
  it('templates are editable', () => {
    const ids = (t: typeof classic2D) => t.parts.map((p) => p.id);
    expect(ids(removePart(classic2D, 'ears'))).not.toContain('ears');
    expect(ids(addPart(classic2D, { id: 'x', build: () => null }, 'mouth'))).toContain('x');
    const t = replacePart(classic2D, 'nose', () => node('rect', { id: 'custom' }));
    expect(buildFace2D(NEUTRAL_FACE as never, t).some((n) => n.attrs.id === 'custom')).toBe(true);
    expect(() => replacePart(classic2D, 'nope', () => null)).toThrow();
  });
  it('every template renders every extreme without NaN', () => {
    for (const t of Object.values(TEMPLATES_2D)) {
      for (const v of [0, 0.5, 1]) {
        const svg = renderFace2D(Object.fromEntries(FEATURE_NAMES.map((n) => [n, v])), { template: t });
        expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });
  it('keeps the mouth inside the jaw', () => {
    for (let i = 0; i < 200; i++) {
      const p = faceParams(Object.fromEntries(FEATURE_NAMES.map((n, k) => [n, ((i * 7919 + k * 104729) % 1000) / 1000])));
      const g = layout2D(p);
      const half = g.headRx * profileHalfWidth(headProfile(g.jaw), (g.mouthY - g.cy) / g.headRy);
      expect(g.mouthRx).toBeLessThan(half);
    }
  });
  it('primitives: smooth paths and unique clip ids', () => {
    expect(smoothPath([[0, 0], [10, 5], [20, 0]])).toMatch(/^M0 0C.* 20 0$/);
    const a = serialize(primitives2D.almondEye(10, 10, { w: 5, h: 2, side: 1, iris: 2, pupil: 1 }));
    const b = serialize(primitives2D.almondEye(10, 10, { w: 5, h: 2, side: 1, iris: 2, pupil: 1 }));
    expect(a.match(/clipPath id="([^"]+)"/)![1]).not.toBe(b.match(/clipPath id="([^"]+)"/)![1]);
  });
  it('stretch fit and custom size change the transform', () => {
    expect(renderFace2D({}, { width: 300, height: 100, fit: 'stretch' })).toContain('scale(3 1)');
  });
});

describe('3D', () => {
  it('renders a raster face as an embedded PNG, and polygons with the vector renderer', () => {
    const svg = renderFace3D({ mouthOpen: 1 }, { yaw: 20, pitch: 10, width: 80, height: 80 });
    expect(svg).toContain('<image');
    expect(svg).toContain('data:image/png;base64,');
    const vec = renderFace3D({}, { renderer: 'vector', template: lowpoly3D, width: 80, height: 80 });
    expect(vec).toContain('<polygon');
    expect(vec).not.toMatch(/NaN/);
  });
  it('every template rasterizes without NaN and fills the middle of the frame', () => {
    for (const t of Object.values(TEMPLATES_3D)) {
      const img = rasterizeFace3D({ eyeSize: 0.8 }, { template: t, width: 48, height: 48, supersample: 1 });
      const mid = (24 * 48 + 24) * 4;
      expect(img.data[mid + 3]).toBe(255);
      expect(img.data[3]).toBe(0); // corner stays transparent
      expect([...img.data].some(Number.isNaN)).toBe(false);
    }
  });
  it('exports a valid OBJ', () => {
    const obj = toOBJ(buildFace3D(faceParams({}), realistic3D, { style: { detail: 0.3 } }));
    expect(obj).toMatch(/^o head/m);
    const nv = (obj.match(/^v /gm) ?? []).length;
    const idx = [...obj.matchAll(/^f (\d+)\/\/\d+ (\d+)\/\/\d+ (\d+)/gm)].flatMap((m) => [+m[1]!, +m[2]!, +m[3]!]);
    expect(idx.length).toBeGreaterThan(0);
    expect(Math.max(...idx)).toBeLessThanOrEqual(nv);
  });
  it('dimensions scale the skull', () => {
    const p = faceParams({});
    expect(layout3D(p, { scale: [2, 1, 1] }).A).toBeCloseTo(2 * layout3D(p).A);
    expect(layout3D(p, { scale: [1, 1, 0.5] }).C).toBeCloseTo(0.5 * layout3D(p).C);
  });
  it('eyes sit in their sockets: visible through the opening, covered by the lids', () => {
    for (const v of [0, 0.5, 1]) {
      const p = faceParams({ eyeSize: v, eyeSpacing: v, headWidth: 1 - v, eyeSlant: v });
      const g = layout3D(p);
      const surf = surfaceZ(g, DEFAULT_SCULPT);
      const eyeFrontAt = (x: number, y: number) => g.eye.z + Math.sqrt(Math.max(0, g.eye.r ** 2 - (x - g.eye.x) ** 2 - (y - g.eye.y) ** 2));
      const [x, y] = [g.eye.x, g.eye.y - g.eye.h * 0.2];
      expect(eyeFrontAt(x, y)).toBeGreaterThan(surf(x, y)); // seen through the opening
      const lid = g.eye.y + g.eye.h * 1.6;
      expect(surf(x, lid)).toBeGreaterThan(eyeFrontAt(x, lid)); // hidden under the upper lid
    }
  });
  it('paints hair on the crown and skin on the face', () => {
    const head = buildFace3D(faceParams({}), realistic3D, { style: { detail: 0.3, hair: '#000000', skin: '#ffffff' } }).find((m) => m.id === 'head')!;
    const g = layout3D(faceParams({}));
    const crown = head.paint!([0, g.B * 0.98, 0.05]);
    const cheek = head.paint!([g.A * 0.45, g.cheekY, g.C * 0.8]);
    expect(Math.max(...crown)).toBeLessThan(0.3);
    expect(Math.min(...cheek)).toBeGreaterThan(0.6);
  });
  it('rasterizer resolves depth: the nearer surface wins', () => {
    const back = ellipsoid({ id: 'b', center: [0, 0, -0.5], radii: [1, 1, 1], color: '#0000ff' });
    const front = ellipsoid({ id: 'f', center: [0, 0, 0.5], radii: [0.4, 0.4, 0.4], color: '#ff0000' });
    for (const order of [[back, front], [front, back]]) {
      const img = rasterize(order, 32, 32, { supersample: 1, lighting: { ambient: 1, keyIntensity: 0, fillIntensity: 0, rim: 0 } });
      const i = (16 * 32 + 16) * 4;
      expect(img.data[i]!).toBeGreaterThan(img.data[i + 2]!);
    }
  });
});

describe('PNG', () => {
  const img = { width: 3, height: 2, data: new Uint8ClampedArray(24).map((_, i) => (i * 37) % 256) };
  it('writes a well-formed PNG with zlib and without it', async () => {
    const { inflateSync } = await import('node:zlib');
    for (const bytes of [encodePNG(img), encodePNG(img, null)]) {
      expect([...bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      const dv = new DataView(bytes.buffer);
      expect(dv.getUint32(16)).toBe(3);
      expect(dv.getUint32(20)).toBe(2);
      const idatLen = dv.getUint32(33);
      const raw = inflateSync(bytes.slice(41, 41 + idatLen));
      expect(raw.length).toBe((3 * 4 + 1) * 2);
      expect([...raw.subarray(1, 13)]).toEqual([...img.data.subarray(0, 12)]);
    }
  });
});

describe('datasets & grid', () => {
  it('every dataset maps cleanly and renders in both modes', () => {
    for (const ds of Object.values(DATASETS)) {
      for (const d of ds.dimensions) expect(ds.columns).toContain(d.column);
      for (const r of ds.rows) for (const c of ds.columns) expect(typeof r[c]).toBe('number');
      const items = mapRows(ds.rows, ds.dimensions).map((params, i) => ({ params, label: String(ds.rows[i]![ds.labelColumn]) }));
      expect(renderGrid(items.slice(0, 2), { title: ds.name })).toContain(String(ds.rows[0]![ds.labelColumn]));
      expect(renderGrid(items.slice(0, 2), { mode: '3d', cellWidth: 40, cellHeight: 40 })).toContain('<image');
    }
  });
  it('escapes text', () => {
    expect(serialize(node('text', {}, ['<a & b>']))).toBe('<text>&lt;a &amp; b&gt;</text>');
    expect(renderGrid([{ params: {}, label: '<script>' }])).not.toContain('<script>');
  });
});
