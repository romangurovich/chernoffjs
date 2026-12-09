/**
 * Renders every bundled data set in 2D and 3D, plus a few feature sweeps, into
 * examples/output/. Run with `npm run examples`.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import {
  DATASETS, FEATURES, NEUTRAL_FACE, cartoon2D, mapRows, minimal2D, renderFace2D, renderFace3D, renderGrid,
  type FaceParams,
} from '../src/index.js';

const out = new URL('./output/', import.meta.url);
mkdirSync(out, { recursive: true });
const write = (name: string, svg: string) => writeFileSync(new URL(name, out), svg);

const files: { file: string; title: string }[] = [];
const add = (file: string, title: string, svg: string) => { write(file, svg); files.push({ file, title }); };

for (const ds of Object.values(DATASETS)) {
  const faces = mapRows(ds.rows, ds.dimensions);
  const items = faces.map((params, i) => ({ params, label: String(ds.rows[i]![ds.labelColumn]) }));
  const cols = ds.rows.length <= 4 ? ds.rows.length : 5;
  add(`${ds.id}-2d.svg`, `${ds.name} — 2D classic`, renderGrid(items, { columns: cols, title: ds.name, background: '#fff', face2d: {} }));
  add(`${ds.id}-2d-cartoon.svg`, `${ds.name} — 2D cartoon`, renderGrid(items, { columns: cols, background: '#fff', face2d: { template: cartoon2D } }));
  add(`${ds.id}-3d.svg`, `${ds.name} — 3D`, renderGrid(items, { mode: '3d', columns: cols, cellWidth: 150, cellHeight: 150, background: '#f4f1ec', face3d: { yaw: -18, pitch: 8 } }));
}

// One sweep per feature: low / neutral / high.
const sweeps = FEATURES.flatMap((f) =>
  [0, 0.5, 1].map((v) => ({ params: { ...NEUTRAL_FACE, [f.name]: v } as FaceParams, label: v === 0 ? f.low : v === 1 ? f.high : f.label })),
);
add('features-2d.svg', 'Every feature, low → high (2D)', renderGrid(sweeps, { columns: 6, cellWidth: 110, cellHeight: 110, background: '#fff', labelHeight: 16, face2d: { template: minimal2D } }));
add('hero-3d.svg', '3D face, three viewing angles', renderGrid(
  [-35, 0, 35].map((yaw) => ({ params: { mouthCurve: 0.9, eyeSize: 0.7, browHeight: 0.7, mouthOpen: 0.8 }, label: `yaw ${yaw}°`, camera: { yaw } })),
  { mode: '3d', columns: 3, cellWidth: 220, cellHeight: 220, background: '#f4f1ec' },
));
add('single-2d.svg', 'Single 2D face', renderFace2D({ mouthCurve: 0.9, eyeSize: 0.7 }, { width: 240, height: 240, background: '#fff' }));
add('single-3d.svg', 'Single 3D face', renderFace3D({ mouthCurve: 0.9, eyeSize: 0.7 }, { width: 240, height: 240, yaw: -20, pitch: 6, background: '#f4f1ec' }));

const html = `<!doctype html><meta charset=utf-8><title>chernoffjs examples</title>
<style>body{font:15px system-ui;max-width:1000px;margin:2rem auto;padding:0 1rem}img{max-width:100%;border:1px solid #ddd;margin:.5rem 0 2rem}</style>
<h1>chernoffjs examples</h1>${files.map((f) => `<h2>${f.title}</h2><img src="${f.file}" alt="${f.title}">`).join('')}`;
writeFileSync(new URL('index.html', out), html);
// Small, README-worthy images are committed under docs/images; the rest of output/ is git-ignored.
const images = new URL('../docs/images/', import.meta.url);
mkdirSync(images, { recursive: true });
for (const f of ['cars-2d.svg', 'cars-2d-cartoon.svg', 'iris-2d.svg', 'iris-3d.svg', 'features-2d.svg', 'hero-3d.svg', 'single-2d.svg', 'single-3d.svg']) copyFileSync(new URL(f, out), new URL(f, images));
console.log(`wrote ${files.length} svgs to examples/output`);
