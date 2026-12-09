<script setup lang="ts">
// The same faces drawn with every template of one kind.
import { TEMPLATES_2D, TEMPLATES_3D } from '../../../../src/index';
import Face from './Face.vue';

const props = withDefaults(defineProps<{ mode?: '2d' | '3d'; size?: number }>(), { mode: '2d', size: 120 });
const samples = [
  { mouthCurve: 0.85, eyeSize: 0.65, browHeight: 0.7 },
  { mouthCurve: 0.15, browSlant: 0.9, headWidth: 0.8, jawWidth: 0.9, noseWidth: 0.8 },
  { eyeSize: 0.3, mouthOpen: 0.85, headHeight: 0.9, jawWidth: 0.1, eyeSlant: 0.8, pupilSize: 0.9 },
];
const templates = props.mode === '2d' ? TEMPLATES_2D : TEMPLATES_3D;
</script>

<template>
  <div class="cf-panel">
    <div v-for="(t, name) in templates" :key="name" style="margin-bottom: 8px">
      <strong><code>{{ name }}</code></strong> <small>— {{ t.description }}</small>
      <div class="cf-faces">
        <Face v-for="(p, i) in samples" :key="i" :params="p" :mode="mode" :template="String(name)" :size="size" :yaw="-20" />
      </div>
    </div>
  </div>
</template>
