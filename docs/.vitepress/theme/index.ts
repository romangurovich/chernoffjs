import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import './custom.css';
import Face from './components/Face.vue';
import FaceRow from './components/FaceRow.vue';
import Playground from './components/Playground.vue';
import FeatureTable from './components/FeatureTable.vue';
import DatasetGallery from './components/DatasetGallery.vue';
import TemplateGallery from './components/TemplateGallery.vue';
import HeroFaces from './components/HeroFaces.vue';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('Face', Face);
    app.component('FaceRow', FaceRow);
    app.component('Playground', Playground);
    app.component('FeatureTable', FeatureTable);
    app.component('DatasetGallery', DatasetGallery);
    app.component('TemplateGallery', TemplateGallery);
    app.component('HeroFaces', HeroFaces);
  },
} satisfies Theme;
