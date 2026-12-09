<script setup lang="ts">
// A bundled data set as faces, with its encoding and (optionally) the raw table.
import { computed, ref } from 'vue';
import { DATASETS, FEATURES, mapRows } from '../../../../src/index';
import Face from './Face.vue';

const props = withDefaults(defineProps<{ dataset: string; mode?: '2d' | '3d'; template?: string; size?: number; table?: boolean }>(), { mode: '2d', size: 120, table: true });
const mode = ref(props.mode);
const template = ref(props.template ?? (props.mode === '2d' ? 'classic' : 'realistic'));
const ds = computed(() => DATASETS[props.dataset]!);
const faces = computed(() => mapRows(ds.value.rows, ds.value.dimensions));
const label = (name: string) => FEATURES.find((f) => f.name === name)?.label ?? name;
const setMode = (m: '2d' | '3d') => { mode.value = m; template.value = m === '2d' ? 'classic' : 'realistic'; };
const showTable = ref(false);
</script>

<template>
  <div class="cf-panel">
    <div class="cf-toolbar">
      <button class="cf-btn" :style="{ fontWeight: mode === '2d' ? 700 : 400 }" @click="setMode('2d')">2D</button>
      <button class="cf-btn" :style="{ fontWeight: mode === '3d' ? 700 : 400 }" @click="setMode('3d')">3D</button>
      <label>template
        <select v-model="template">
          <template v-if="mode === '2d'"><option>classic</option><option>portrait</option><option>cartoon</option><option>minimal</option></template>
          <template v-else><option>realistic</option><option>clay</option><option>lowpoly</option></template>
        </select>
      </label>
      <button v-if="table" class="cf-btn" @click="showTable = !showTable">{{ showTable ? 'Hide' : 'Show' }} data</button>
    </div>
    <div class="cf-chips">
      <span v-for="d in ds.dimensions" :key="d.column" class="cf-chip"><b>{{ d.column }}</b> → {{ label(d.feature) }}<span v-if="d.invert"> (inverted)</span></span>
    </div>
    <div class="cf-faces">
      <Face v-for="(p, i) in faces" :key="i" :params="p" :label="String(ds.rows[i]![ds.labelColumn])" :mode="mode" :template="template" :size="size" />
    </div>
    <table v-if="showTable">
      <thead><tr><th>{{ ds.labelColumn }}</th><th v-for="c in ds.columns" :key="c">{{ c }}</th></tr></thead>
      <tbody><tr v-for="(r, i) in ds.rows" :key="i"><td>{{ r[ds.labelColumn] }}</td><td v-for="c in ds.columns" :key="c">{{ r[c] }}</td></tr></tbody>
    </table>
  </div>
</template>
