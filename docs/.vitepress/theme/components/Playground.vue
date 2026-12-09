<script setup lang="ts">
// Interactive playground: every feature on a slider, 2D and 3D side by side.
import { computed, reactive, ref } from 'vue';
import { FEATURES, NEUTRAL_FACE, SKIN_TONES, renderFace2D, TEMPLATES_2D, type FaceParams, type FeatureName } from '../../../../src/index';
import Face from './Face.vue';
import { render3D } from '../render3d';

const groups: { title: string; names: FeatureName[] }[] = [
  { title: 'Head', names: ['headWidth', 'headHeight', 'jawWidth', 'earSize'] },
  { title: 'Eyes', names: ['eyeSize', 'eyeSpacing', 'eyeSlant', 'pupilSize'] },
  { title: 'Brows & nose', names: ['browHeight', 'browSlant', 'noseLength', 'noseWidth'] },
  { title: 'Mouth', names: ['mouthWidth', 'mouthCurve', 'mouthOpen', 'mouthHeight'] },
];
const meta = Object.fromEntries(FEATURES.map((f) => [f.name, f]));

const params = reactive<FaceParams>({ ...NEUTRAL_FACE });
const t2 = ref('portrait');
const t3 = ref('realistic');
const yaw = ref(-22);
const pitch = ref(4);
const skin = ref<keyof typeof SKIN_TONES | ''>('');
const style3 = computed(() => (skin.value ? { skin: SKIN_TONES[skin.value] } : undefined));
const style2 = computed(() => (skin.value && t2.value === 'portrait' ? { skin: SKIN_TONES[skin.value] } : undefined));

const randomize = () => { for (const f of FEATURES) params[f.name] = Math.round(Math.random() * 100) / 100; };
const reset = () => Object.assign(params, NEUTRAL_FACE);

const changed = computed(() => Object.fromEntries(FEATURES.filter((f) => params[f.name] !== 0.5).map((f) => [f.name, params[f.name]])));
const code = computed(() => {
  const p = JSON.stringify(changed.value, null, 2).replace(/"(\w+)":/g, '$1:');
  const s3 = skin.value ? `, style: { skin: SKIN_TONES.${skin.value} }` : '';
  return `import { renderFace2D, renderFace3D, ${t2.value}2D, ${t3.value}3D${skin.value ? ', SKIN_TONES' : ''} } from 'chernoffjs';

const params = ${p};

const svg2d = renderFace2D(params, { template: ${t2.value}2D, width: 300, height: 300 });
const svg3d = renderFace3D(params, { template: ${t3.value}3D, width: 300, height: 300, yaw: ${yaw.value}, pitch: ${pitch.value}${s3} });`;
});
const copied = ref(false);
const copy = async () => { await navigator.clipboard.writeText(code.value); copied.value = true; setTimeout(() => (copied.value = false), 1500); };

const download = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const downloadSvg = () => download(new Blob([renderFace2D(params, { template: TEMPLATES_2D[t2.value], width: 600, height: 600, style: style2.value })], { type: 'image/svg+xml' }), 'face.svg');
const downloadPng = async () => {
  const img = await render3D({ params: { ...params }, template: t3.value, width: 800, height: 800, yaw: yaw.value, pitch: pitch.value, style: style3.value });
  if (!img) return;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  c.toBlob((b) => b && download(b, 'face.png'));
};
</script>

<template>
  <div class="pg">
    <div class="pg-controls cf-panel">
      <div class="cf-toolbar">
        <button class="cf-btn" @click="randomize">Randomize</button>
        <button class="cf-btn" @click="reset">Reset</button>
      </div>
      <fieldset v-for="g in groups" :key="g.title">
        <legend>{{ g.title }}</legend>
        <label v-for="n in g.names" :key="n" class="pg-slider" :title="`${meta[n]!.low} → ${meta[n]!.high}`">
          <span>{{ meta[n]!.label }}</span>
          <input v-model.number="params[n]" type="range" min="0" max="1" step="0.01">
          <output>{{ params[n].toFixed(2) }}</output>
        </label>
      </fieldset>
    </div>
    <div class="pg-preview">
      <div class="cf-panel pg-faces">
        <div>
          <div class="cf-toolbar">
            <label>2D <select v-model="t2"><option v-for="(_, n) in TEMPLATES_2D" :key="n">{{ n }}</option></select></label>
            <button class="cf-btn" @click="downloadSvg">SVG</button>
          </div>
          <Face :params="params" mode="2d" :template="t2" :size="280" :face-style="style2" />
        </div>
        <div>
          <div class="cf-toolbar">
            <label>3D <select v-model="t3"><option>realistic</option><option>clay</option><option>lowpoly</option></select></label>
            <button class="cf-btn" @click="downloadPng">PNG</button>
          </div>
          <Face :params="params" mode="3d" :template="t3" :size="280" :yaw="yaw" :pitch="pitch" :face-style="style3" channel="playground" />
        </div>
      </div>
      <div class="cf-panel">
        <div class="cf-toolbar">
          <label>yaw <input v-model.number="yaw" type="range" min="-80" max="80"> {{ yaw }}°</label>
          <label>pitch <input v-model.number="pitch" type="range" min="-30" max="30"> {{ pitch }}°</label>
          <label>skin
            <select v-model="skin"><option value="">template default</option><option v-for="(_, n) in SKIN_TONES" :key="n" :value="n">{{ n }}</option></select>
          </label>
        </div>
      </div>
      <div class="pg-code">
        <button class="cf-btn pg-copy" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
        <pre><code>{{ code }}</code></pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pg { display: grid; grid-template-columns: minmax(260px, 340px) 1fr; gap: 16px; align-items: start; }
@media (max-width: 860px) { .pg { grid-template-columns: 1fr; } }
fieldset { border: 0; padding: 0; margin: 0 0 10px; }
legend { font-weight: 600; font-size: 13px; margin-bottom: 4px; }
.pg-slider { display: grid; grid-template-columns: 100px minmax(0, 1fr) 34px; gap: 6px; align-items: center; font-size: 13px; }
.pg-slider input { width: 100%; min-width: 0; }
.pg-slider output { font-variant-numeric: tabular-nums; color: var(--vp-c-text-2); text-align: right; }
.pg-faces { display: flex; flex-wrap: wrap; gap: 24px; justify-content: center; }
.pg-code { position: relative; }
.pg-code pre { background: var(--vp-code-block-bg); border-radius: 12px; padding: 16px; overflow-x: auto; font-size: 13px; margin: 0; }
.pg-copy { position: absolute; top: 8px; right: 8px; }
</style>
