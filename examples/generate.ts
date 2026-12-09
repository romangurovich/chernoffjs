/**
 * Renders the README/docs images and the site logo from the library itself.
 * Writes small, committed assets to docs/public/ and a full gallery to examples/output/ (git-ignored).
 * Run with `npm run examples`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  DATASETS, FEATURES, NEUTRAL_FACE, mapRows, renderFace2D, renderFace3D, renderGrid,
  TEMPLATES_2D, TEMPLATES_3D, classic2D, portrait2D, type FaceParams,
} from '../src/index.js';

const out = new URL('./output/', import.meta.url);
const pub = new URL('../docs/public/', import.meta.url);
const images = new URL('images/', pub);
for (const d of [out, pub, images]) mkdirSync(d, { recursive: true });

const files: { file: string; title: string }[] = [];
const add = (file: string, title: string, svg: string, publish = false) => {
  writeFileSync(new URL(file, out), svg);
  if (publish) writeFileSync(new URL(file, images), svg);
  files.push({ file, title });
};
const t0 = performance.now();

// Site logo and hero.
writeFileSync(new URL('logo.svg', pub), renderFace2D({ mouthCurve: 0.9, eyeSize: 0.75, browHeight: 0.6 }, { template: classic2D, width: 64, height: 64 }));
writeFileSync(new URL('hero.svg', pub), renderFace2D({ mouthCurve: 0.8, eyeSize: 0.7, browHeight: 0.6, headWidth: 0.45 }, { template: portrait2D, width: 320, height: 320 }));

// Each data set: 2D classic and portrait, 3D realistic.
for (const ds of Object.values(DATASETS)) {
  const faces = mapRows(ds.rows, ds.dimensions);
  const items = faces.map((params, i) => ({ params, label: String(ds.rows[i]![ds.labelColumn]) }));
  const columns = ds.rows.length <= 4 ? ds.rows.length : 5;
  add(`${ds.id}-2d.svg`, `${ds.name}: 2D classic`, renderGrid(items, { columns, title: ds.name, background: '#fff' }), ds.id === 'iris');
  add(`${ds.id}-portrait.svg`, `${ds.name}: 2D portrait`, renderGrid(items, { columns, background: '#fff', face2d: { template: portrait2D } }), ds.id === 'cars');
  add(`${ds.id}-3d.svg`, `${ds.name}: 3D realistic`, renderGrid(items, { mode: '3d', columns, cellWidth: 150, cellHeight: 150, background: '#f4f0ea', face3d: { yaw: -20, pitch: 4 } }), ds.id === 'cities');
}

// Every feature, low → high.
const sweeps = FEATURES.flatMap((f) =>
  [0, 0.5, 1].map((v) => ({ params: { ...NEUTRAL_FACE, [f.name]: v } as FaceParams, label: v === 0 ? f.low : v === 1 ? f.high : f.label })),
);
add('features-2d.svg', 'Every feature, low → high (2D)', renderGrid(sweeps, { columns: 6, cellWidth: 110, cellHeight: 110, background: '#fff', labelHeight: 16 }), true);

// Templates side by side.
const sample: Partial<FaceParams>[] = [{ mouthCurve: 0.85, eyeSize: 0.7 }, { mouthCurve: 0.15, browSlant: 0.9, jawWidth: 0.9, headWidth: 0.8 }, { mouthOpen: 0.85, eyeSize: 0.35, headHeight: 0.9, jawWidth: 0.1 }];
for (const [name, t] of Object.entries(TEMPLATES_2D)) {
  add(`template-2d-${name}.svg`, `2D ${name}`, renderGrid(sample.map((params) => ({ params })), { columns: 3, cellWidth: 140, cellHeight: 140, background: '#fff', face2d: { template: t } }), true);
}
for (const [name, t] of Object.entries(TEMPLATES_3D)) {
  add(`template-3d-${name}.svg`, `3D ${name}`, renderGrid(sample.map((params) => ({ params })), { mode: '3d', columns: 3, cellWidth: 160, cellHeight: 160, background: '#f4f0ea', face3d: { template: t, yaw: -22, pitch: 4 } }), true);
}

add('hero-3d.svg', '3D face, three angles', renderGrid(
  [-40, 0, 40].map((yaw) => ({ params: { mouthCurve: 0.85, eyeSize: 0.7, browHeight: 0.65 }, label: `yaw ${yaw}°`, camera: { yaw } })),
  { mode: '3d', columns: 3, cellWidth: 220, cellHeight: 220, background: '#f4f0ea' },
), true);
add('single-3d.svg', 'Single 3D face', renderFace3D({ mouthCurve: 0.85, eyeSize: 0.7 }, { width: 320, height: 320, yaw: -25, pitch: 5, background: '#f4f0ea' }), true);

const html = `<!doctype html><meta charset=utf-8><title>chernoffjs examples</title>
<style>body{font:15px system-ui;max-width:1100px;margin:2rem auto;padding:0 1rem}img{max-width:100%;border:1px solid #ddd;margin:.5rem 0 2rem}</style>
<h1>chernoffjs examples</h1>${files.map((f) => `<h2>${f.title}</h2><img src="${f.file}" alt="${f.title}">`).join('')}`;
writeFileSync(new URL('index.html', out), html);
console.log(`wrote ${files.length} images in ${((performance.now() - t0) / 1000).toFixed(1)}s`);
