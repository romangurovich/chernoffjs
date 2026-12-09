<script setup lang="ts">
// A wrapping row of faces with labels.
import type { FaceParams } from '../../../../src/index';
import Face from './Face.vue';

withDefaults(defineProps<{
  items: { params: Partial<FaceParams>; label?: string }[];
  mode?: '2d' | '3d';
  template?: string;
  size?: number;
  yaw?: number;
  pitch?: number;
}>(), { mode: '2d', size: 130, yaw: -20, pitch: 4 });
</script>

<template>
  <div class="cf-faces">
    <Face v-for="(it, i) in items" :key="i" :params="it.params" :label="it.label" :mode="mode" :template="template" :size="size" :yaw="yaw" :pitch="pitch" />
  </div>
</template>
