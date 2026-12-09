<script setup lang="ts">
// Every feature with its low, neutral and high face.
import { ref } from 'vue';
import { FEATURES, NEUTRAL_FACE } from '../../../../src/index';
import Face from './Face.vue';

const mode = ref<'2d' | '3d'>('2d');
const template = ref('classic');
const setMode = (m: '2d' | '3d') => { mode.value = m; template.value = m === '2d' ? 'classic' : 'realistic'; };
const face = (name: string, v: number) => ({ ...NEUTRAL_FACE, [name]: v });
</script>

<template>
  <div class="cf-panel">
    <div class="cf-toolbar">
      <button class="cf-btn" :style="{ fontWeight: mode === '2d' ? 700 : 400 }" @click="setMode('2d')">2D</button>
      <button class="cf-btn" :style="{ fontWeight: mode === '3d' ? 700 : 400 }" @click="setMode('3d')">3D</button>
      <label v-if="mode === '2d'">template
        <select v-model="template"><option>classic</option><option>portrait</option><option>cartoon</option><option>minimal</option></select>
      </label>
      <label v-else>template
        <select v-model="template"><option>realistic</option><option>clay</option><option>lowpoly</option></select>
      </label>
    </div>
    <table>
      <thead><tr><th>Feature</th><th>0 (low)</th><th>0.5</th><th>1 (high)</th></tr></thead>
      <tbody>
        <tr v-for="f in FEATURES" :key="f.name">
          <td><code>{{ f.name }}</code><br><small>{{ f.label }}: {{ f.low }} → {{ f.high }}</small></td>
          <td v-for="v in [0, 0.5, 1]" :key="v"><Face :params="face(f.name, v)" :mode="mode" :template="template" :size="88" :yaw="-18" /></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
