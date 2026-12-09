# Gallery

## Templates, 2D

<TemplateGallery mode="2d" :size="130" />

## Templates, 3D

<TemplateGallery mode="3d" :size="150" />

## Motor Trend cars in portrait

<DatasetGallery dataset="cars" template="portrait" :size="120" :table="false" />

## Cities in clay

<DatasetGallery dataset="cities" mode="3d" template="clay" :size="130" :table="false" />

## Iris, every way

<div class="cf-faces">
  <template v-for="t in ['classic', 'portrait', 'cartoon', 'minimal']" :key="t">
    <Face v-for="(p, i) in [{ headHeight: 0, eyeSize: 0, mouthWidth: 0, mouthCurve: 1 }, { headHeight: 0.68, eyeSize: 0.6, mouthWidth: 0.59, mouthCurve: 0 }, { headHeight: 1, eyeSize: 1, mouthWidth: 1, mouthCurve: 0.31 }]" :key="t + i" :params="p" :template="t" :size="100" :label="`${t} · ${['setosa', 'versicolor', 'virginica'][i]}`" />
  </template>
</div>
