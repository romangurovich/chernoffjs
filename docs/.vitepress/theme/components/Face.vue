<script setup lang="ts">
// One face, 2D (SVG, renders at build time) or 3D (canvas, rendered in a worker).
import { computed, onMounted, ref, watch } from 'vue';
import { renderFace2D, TEMPLATES_2D, type FaceParams } from '../../../../src/index';
import { render3D } from '../render3d';

const props = withDefaults(defineProps<{
  params?: Partial<FaceParams>;
  mode?: '2d' | '3d';
  template?: string;
  size?: number;
  yaw?: number;
  pitch?: number;
  faceStyle?: Record<string, unknown>;
  label?: string;
  /** 3D: jobs on the same channel replace each other (use for interactive faces). */
  channel?: string;
  supersample?: number;
}>(), { params: () => ({}), mode: '2d', size: 160, yaw: -20, pitch: 4 });

const svg = computed(() =>
  props.mode === '2d'
    ? renderFace2D(props.params, {
        template: TEMPLATES_2D[props.template ?? 'classic'] ?? TEMPLATES_2D.classic,
        width: props.size, height: props.size, style: props.faceStyle as never,
      })
    : '');

const canvas = ref<HTMLCanvasElement | null>(null);
const loading = ref(true);
async function draw() {
  if (props.mode !== '3d' || !canvas.value) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(props.size * dpr);
  loading.value = true;
  const img = await render3D({
    params: props.params, template: props.template ?? 'realistic', width: px, height: px,
    yaw: props.yaw, pitch: props.pitch, style: props.faceStyle as never, channel: props.channel, supersample: props.supersample,
  });
  if (!img || !canvas.value) return;
  canvas.value.width = img.width;
  canvas.value.height = img.height;
  canvas.value.getContext('2d')!.putImageData(img, 0, 0);
  loading.value = false;
}
onMounted(draw);
watch(() => [props.params, props.template, props.size, props.yaw, props.pitch, props.faceStyle, props.mode], draw, { deep: true });
</script>

<template>
  <figure class="cf-face">
    <div v-if="mode === '2d'" class="cf-svg" :style="{ width: size + 'px', height: size + 'px' }" v-html="svg" />
    <canvas v-else ref="canvas" class="cf-canvas" :class="{ 'cf-loading': loading }" :style="{ width: size + 'px', height: size + 'px' }" />
    <figcaption v-if="label">{{ label }}</figcaption>
  </figure>
</template>
