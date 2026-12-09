import { describe, expect, it } from 'vitest';
import {
  DATASETS, FEATURE_NAMES, NEUTRAL_FACE, addPart, autoDimensions, buildFace2D, buildFace3D, classic2D, classic3D, faceParams,
  mapRows, removePart, renderFace2D, renderFace3D, renderGrid, replacePart, toOBJ, serialize, node,
} from '../src/index.js';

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
  it('stretch fit and custom size change the transform', () => {
    expect(renderFace2D({}, { width: 300, height: 100, fit: 'stretch' })).toContain('scale(3 1)');
  });
});

describe('3D', () => {
  it('produces polygons and valid OBJ', () => {
    const svg = renderFace3D({ mouthOpen: 1 }, { yaw: 20, pitch: 10 });
    expect(svg).toContain('<polygon');
    expect(svg).not.toMatch(/NaN/);
    const meshes = buildFace3D(faceParams({}), classic3D);
    const obj = toOBJ(meshes);
    expect(obj).toMatch(/^o head/m);
    const nv = (obj.match(/^v /gm) ?? []).length;
    const maxIdx = Math.max(...[...obj.matchAll(/^f (\d+) (\d+) (\d+)/gm)].flatMap((m) => [+m[1]!, +m[2]!, +m[3]!]));
    expect(maxIdx).toBeLessThanOrEqual(nv);
  });
  it('dimensions scale the head', () => {
    const w = (s: [number, number, number]) => {
      const head = buildFace3D(faceParams({}), classic3D, { dimensions: { scale: s } }).find((m) => m.id === 'head')!;
      return Math.max(...head.positions.map((p) => p[0])) - Math.min(...head.positions.map((p) => p[0]));
    };
    expect(w([2, 1, 1])).toBeCloseTo(2 * w([1, 1, 1]), 5);
  });
  it('eyes follow the head surface (no floating features)', () => {
    const meshes = buildFace3D(faceParams({ headWidth: 1, jawWidth: 0 }), classic3D);
    for (const id of ['eye-1', 'eye1']) {
      const m = meshes.find((x) => x.id === id)!;
      expect(m.center![2]).toBeGreaterThan(0);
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
      expect(renderGrid(items.slice(0, 2), { mode: '3d', face3d: { template: undefined } })).toContain('<polygon');
    }
  });
  it('escapes text', () => {
    expect(serialize(node('text', {}, ['<a & b>']))).toBe('<text>&lt;a &amp; b&gt;</text>');
    expect(renderGrid([{ params: {}, label: '<script>' }])).not.toContain('<script>');
  });
});
