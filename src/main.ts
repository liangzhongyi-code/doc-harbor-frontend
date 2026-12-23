import {createApp} from 'vue';
import {createPinia} from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/primitives.css';
import './styles/layout-list.css';
import './styles/layout-document.css';
import './styles/layout-workspace.css';

createApp(App).use(createPinia()).use(router).mount('#app');
