// The document and CSS already render before this deferred script executes.
import '../../styles/foundation/tokens.css';
import '../../styles/foundation/themes.css';
import '../../styles/foundation/base.css';
import '../../styles/landing/landing.css';
import '../../styles/landing/landing-backdrop.css';
import { enableLandingBackdrop } from './landing-backdrop.ts';

const appearance = window.matchMedia('(prefers-color-scheme: dark)');
function updateTheme() {
  let theme = appearance.matches ? 'dark' : 'light';
  try {
    const raw = localStorage.getItem('dynamic-learner.theme-preferences');
    if (raw) {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === 'object' && 'followSystem' in value && value.followSystem !== true) {
        theme = 'theme' in value && value.theme === 'dark' ? 'dark' : 'light';
      }
    }
  } catch { /* System theme works without storage access. */ }
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1f1f1f' : '#0f6cbd');
}
appearance.addEventListener('change', updateTheme);
window.addEventListener('storage', event => {
  if (event.key === 'dynamic-learner.theme-preferences' || event.key === null) updateTheme();
});
window.addEventListener('pageshow', updateTheme);
updateTheme();

enableLandingBackdrop();
