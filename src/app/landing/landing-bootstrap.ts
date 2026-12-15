// Direct public visits render without loading the workspace or its features.
// LandingPage's native links remain functional without navigation listeners.
import '../../styles/foundation/tokens.css';
import '../../styles/foundation/themes.css';
import '../../styles/foundation/base.css';
import { createApp } from 'vue';
import { initializeTheme } from '../theme/theme.ts';
import { LandingPage } from './landing-page.ts';

initializeTheme();
createApp(LandingPage).mount('#app');
