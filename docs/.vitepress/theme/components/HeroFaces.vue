<script setup lang="ts">
// Home page: one data row drawn three ways. The 3D face turns towards the pointer.
import { ref } from 'vue';
import { FEATURE_NAMES, type FaceParams } from '../../../../src/index';
import Face from './Face.vue';

const presets: Partial<FaceParams>[] = [
  { mouthCurve: 0.85, eyeSize: 0.7, browHeight: 0.65, headWidth: 0.45 },
  { mouthCurve: 0.2, browSlant: 0.85, jawWidth: 0.85, headWidth: 0.75, noseWidth: 0.7 },
  { mouthOpen: 0.8, eyeSize: 0.85, pupilSize: 0.8, browHeight: 0.9, mouthCurve: 0.7 },
];
const i = ref(0);
const params = ref<Partial<FaceParams>>(presets[0]!);
const shuffle = () => {
  i.value++;
  params.value = i.value < presets.length ? presets[i.value]! : Object.fromEntries(FEATURE_NAMES.map((n) => [n, Math.round(Math.random() * 100) / 100]));
};
const yaw = ref(-22);
const pitch = ref(4);
const onMove = (e: PointerEvent) => {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  yaw.value = Math.round(((e.clientX - r.left) / r.width - 0.5) * 70);
  pitch.value = Math.round(((e.clientY - r.top) / r.height - 0.5) * 24);
};
</script>

<template>
  <div class="cf-hero" @pointermove="onMove">
    <Face :params="params" mode="2d" template="classic" :size="190" label="2D classic" />
    <Face :params="params" mode="3d" template="realistic" :size="250" :yaw="yaw" :pitch="pitch" channel="hero" label="3D realistic — move your pointer" />
    <Face :params="params" mode="2d" template="portrait" :size="190" label="2D portrait" />
  </div>
  <p style="text-align: center"><button class="cf-btn" @click="shuffle">Another face</button></p>
</template>

<style scoped>
.cf-hero { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 24px; margin: 24px 0 8px; }
</style>
