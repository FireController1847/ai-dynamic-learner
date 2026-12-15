// Direct public visits render without loading the workspace or its features.
// LandingPage's native links remain functional without navigation listeners.
import '../styles/tokens.css';
import '../styles/themes.css';
import '../styles/base.css';
import { createApp } from 'vue';
import { initializeTheme } from './theme.ts';
import { LandingPage } from './landing-page.ts';

initializeTheme();
createApp(LandingPage).mount('#app');
