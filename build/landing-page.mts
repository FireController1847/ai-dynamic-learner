import { landingGuestKey, landingAccountPrefix } from '../src/app/landing/landing-preferences.ts';
import { appConfig } from '../src/app/app-config.ts';
import { featureDefinitions, featureGroups, homeFolderDefinitions, homeFolderPath } from '../src/features/feature-definitions.ts';

const escape = (value: string) => value.replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);

const categories = [
  { id: 'tools', description: 'Explore and calculate.', apps: ['calculator', 'chemistry', 'formal-languages'] },
  { id: 'work', description: 'Capture and organize.', apps: ['notebook', 'todo-list', 'solve-it-grid'] },
  { id: 'study', description: 'Practice and remember.', apps: ['index-cards', 'crossword', 'word-search'] },
  { id: 'master', description: 'Understand and review.', apps: ['guide', 'knowledge-check'] },
] as const;

// Decorative SVGs are in the initial HTML. Interaction clones these same
// elements instead of maintaining a second set of illustrations in JavaScript.
const motifs = [
  { kind: 'book', x: 13, y: 20, size: 94, rotation: -12, delay: -2, duration: 15,
    svg: '<path d="M8 17Q20 12 32 20Q44 12 56 17V48Q44 43 32 51Q20 43 8 48Z M32 20V51"/><path d="M14 25Q22 23 27 28 M14 33Q22 31 27 36 M37 28Q44 23 50 25 M37 36Q44 31 50 33"/>' },
  { kind: 'orbit', x: 85, y: 18, size: 108, rotation: 12, delay: -9, duration: 19,
    svg: [-60, 0, 60].map(angle => `<ellipse cx="32" cy="32" rx="27" ry="11" transform="rotate(${angle} 32 32)"/>`).join('') + '<circle cx="32" cy="32" r="3"/><circle cx="55" cy="32" r="2.5"/>' },
  { kind: 'graph', x: 8, y: 57, size: 76, rotation: -8, delay: -5, duration: 17,
    svg: '<path d="M10 10V53H55 M10 43H55 M10 32H55 M10 21H55 M21 10V53 M32 10V53 M43 10V53"/><path d="M12 45L23 35L33 39L43 20L54 13" stroke-width="2.7"/><circle cx="23" cy="35" r="2.4"/><circle cx="43" cy="20" r="2.4"/>' },
  { kind: 'cards', x: 91, y: 55, size: 90, rotation: 14, delay: -12, duration: 21,
    svg: '<rect x="12" y="15" width="40" height="30" rx="4" transform="rotate(-12 32 30)"/><rect x="16" y="24" width="42" height="30" rx="4" class="landing-motif-paper"/><path d="M24 33H48 M24 40H43 M24 47H36"/>' },
  { kind: 'geometry', x: 20, y: 83, size: 86, rotation: 8, delay: -4, duration: 18,
    svg: '<path d="M10 51L32 10L54 51Z M32 10V51 M25 51V44H32 M15 41Q21 45 21 51"/><circle cx="32" cy="10" r="2"/>' },
  { kind: 'pencil', x: 79, y: 80, size: 92, rotation: -13, delay: -7, duration: 16,
    svg: '<path d="M12 43L42 13Q44 11 46 13L51 18Q53 20 51 22L21 52L9 55Z M12 43L21 52 M37 18L46 27 M16 47L41 22"/><path d="M33 54H55"/>' },
  { kind: 'formula', x: 32, y: 12, size: 52, rotation: -8, delay: -11, duration: 20,
    svg: '<text x="32" y="41" text-anchor="middle" font-size="30" font-weight="500" fill="currentColor" stroke="none">π</text>' },
  { kind: 'checklist', x: 69, y: 91, size: 65, rotation: 11, delay: -3, duration: 19,
    svg: '<rect x="15" y="8" width="36" height="48" rx="5"/><path d="M21 21L24 24L29 17 M34 21H45 M21 33L24 36L29 29 M34 33H45 M21 43H28V49H21Z M34 46H45"/>' },
];

function backdrop() {
  return `<div class="landing-backdrop" aria-hidden="true">
    <div class="landing-backdrop-grid"></div>
    <div class="landing-backdrop-wash landing-backdrop-wash--blue"></div>
    <div class="landing-backdrop-wash landing-backdrop-wash--cyan"></div>
    ${motifs.map(motif => `<div class="landing-motif landing-motif--${motif.kind}" data-landing-motif="${motif.kind}" style="--x:${motif.x}%;--y:${motif.y}%;--size:${motif.size}px;--tilt:${motif.rotation}deg;--delay:${motif.delay}s;--duration:${motif.duration}s"><div class="landing-motif-artwork"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false">${motif.svg}</svg></div></div>`).join('')}
    <div class="landing-backdrop-center"></div>
  </div>`;
}

function icon(name: string, imageClass: string, lazy = false) {
  const file = escape(name);
  return `<picture class="app-icon-picture"><source type="image/webp" srcset="assets/app-icons/webp/${file}.webp"><source type="image/png" srcset="assets/app-icons/png/${file}.png"><img class="${imageClass}" src="assets/app-icons/gif/${file}.gif" loading="${lazy ? 'lazy' : 'eager'}" decoding="async" width="256" height="256" alt="" aria-hidden="true"></picture>`;
}

function previewTitle(name: string, label: string) {
  return `<div class="landing-preview-title">${icon(name, 'landing-preview-icon', true)}<span>${escape(label)}</span></div>`;
}

function productPreview() {
  return `<figure class="landing-product-preview">
    <div class="landing-preview-composition" aria-hidden="true">
      <div class="landing-preview-window landing-preview-notebook">
        ${previewTitle('notebook', 'Notebook')}
        <div class="landing-preview-notebook-body">
          <div class="landing-preview-sidebar"><small>My notebook</small><span>Physics</span><span class="landing-preview-selected">Lecture notes</span><span>Study guide</span></div>
          <div class="landing-preview-paper"><strong>Thermodynamics</strong><p>Energy cannot be created or destroyed, only transferred or transformed.</p><span class="landing-preview-equation">ΔU = Q − W</span><p>Entropy describes the number of possible microscopic arrangements.</p></div>
        </div>
      </div>
      <div class="landing-preview-window landing-preview-cards">
        ${previewTitle('index-cards', 'Index Cards')}
        <div class="landing-preview-flashcard"><small>Card 3 of 12</small><strong>What is entropy?</strong><span class="landing-preview-action">Reveal answer</span></div>
      </div>
      <div class="landing-preview-window landing-preview-review">
        ${previewTitle('knowledge-check', 'Review')}
        <div class="landing-preview-result"><small>Quiz complete</small><strong>100%</strong><div class="landing-preview-progress"><span></span></div><span>10 of 10 correct</span></div>
      </div>
    </div>
    <figcaption class="visually-hidden">Illustrative examples: physics notes in Notebook, a flashcard in Index Cards, and a completed quiz in Review.</figcaption>
  </figure>`;
}

/** The complete public page is built as HTML, not rendered or hydrated in the browser. */
export function landingMarkup(basePath: string) {
  const href = (path: string) => escape(basePath + path.slice(1));
  const explore = (navbar = false) => `<a class="card-primary-button landing-explore" href="${href('/')}?explore=1">${navbar ? '<span class="landing-explore-full">Explore the app now →</span><span class="landing-explore-compact">Explore →</span>' : 'Explore the app now →'}</a>`;
  function categoryApp(name: string) {
    const feature = featureDefinitions.find(feature => feature.id === name && !feature.hidden);
    const folder = homeFolderDefinitions.find(folder => folder.id === name);
    const path = feature?.path ?? (folder ? homeFolderPath(folder.id) : null);
    const label = escape(feature?.label ?? folder?.label ?? name);
    const content = icon(name, 'landing-category-icon', true) + '<span>' + label + '</span>';
    return path ? `<a class="landing-category-app" href="${href(path)}">${content}</a>` : `<span class="landing-category-app">${content}</span>`;
  }
  return `<div class="landing-page">
    <header class="landing-navbar"><nav class="landing-navbar-inner" aria-label="Dynamic Learner">
      <a class="landing-brand" href="${href(appConfig.landing.path)}">${icon('dynamic-learner', 'landing-brand-icon')}<span>${escape(appConfig.name)}</span></a>
      ${explore(true)}
    </nav></header>
    <div class="landing-scroll">
      <main class="landing-main">
        <section class="landing-hero" aria-labelledby="landing-heading">
          ${backdrop()}
          ${icon('dynamic-learner', 'landing-hero-icon')}
          <h1 id="landing-heading"><span>Completely free.</span><span>Designed by students.</span><span class="landing-hero-accent">Designed for students.</span></h1>
          <button type="button" class="icon-button landing-motion-toggle" aria-label="Pause background animation" title="Pause background animation" hidden><svg class="ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 5v14M16 5v14"/></svg></button>
        </section>
        <section class="landing-product" aria-labelledby="landing-product-heading"><div class="landing-section-inner">
          <h2 id="landing-product-heading">Learning, your way.</h2>
          ${productPreview()}
          <p class="landing-section-copy">From taking your first lecture notes to preparing for your final exam.</p>
        </div></section>
        <section class="landing-categories" aria-labelledby="landing-categories-heading"><div class="landing-section-inner">
          <h2 id="landing-categories-heading">Everything you need to learn.</h2>
          <div class="landing-category-grid">${categories.map(category => `<article class="landing-category-card"><h3>${escape(featureGroups.find(group => group.id === category.id)?.label ?? category.id)}</h3><p>${category.description}</p><div class="landing-category-apps">${category.apps.map(categoryApp).join('')}</div></article>`).join('')}</div>
          ${explore()}
          <noscript><p>Enable JavaScript to use the learning apps.</p></noscript>
        </div></section>
      </main>
      <footer class="landing-footer"><span>${escape(appConfig.name)}</span><a href="${escape(appConfig.repositoryUrl)}">GitHub</a><a href="${href('/changelog/')}">Changelog</a></footer>
    </div>
  </div>`;
}

/** If neither possible visitor type has explored, authentication cannot change
 * the welcome decision. Redirect before the hub's deferred Vue scripts run.
 * Ambiguous cases still use the existing account-aware policy. */
export function earlyLandingRedirect() {
  return `<script>(function () {
    if (location.search || location.hash) return;
    try {
      if (sessionStorage.getItem(${JSON.stringify(landingGuestKey)}) === '1') return;
      var now = new Date();
      var month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
      for (var index = 0; index < localStorage.length; index++) {
        var key = localStorage.key(index);
        if (key && key.startsWith(${JSON.stringify(landingAccountPrefix)}) && localStorage.getItem(key) === month) return;
      }
      document.documentElement.setAttribute('data-landing-redirect', '');
      location.replace(new URL('landing/', document.baseURI).href);
    } catch (error) { /* The workspace resolves the policy when storage is unavailable. */ }
  })();</script>`;
}
