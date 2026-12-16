/** Native startup overlay: deliberately independent of the Vue bundle and app CSS. */
export function appSplashStyles(): string {
  return `<style>
    :root {
      --dl-splash-background: #fff;
      --dl-splash-text: #242424;
      --dl-splash-scheme: light;
    }
    :root[data-theme="dark"] {
      --dl-splash-background: #1f1f1f;
      --dl-splash-text: #f5f5f5;
      --dl-splash-scheme: dark;
    }
    html:root[data-app-starting] { background: var(--page-background, var(--dl-splash-background)); }
    #app-splash { display: none; }
    :root[data-app-starting] #app-splash {
      position: fixed; inset: 0; z-index: 2147483647;
      display: grid; place-items: center;
      background: var(--page-background, var(--dl-splash-background));
      color: var(--text-color, var(--dl-splash-text));
      color-scheme: var(--dl-splash-scheme); font: 14px/1.5 system-ui, sans-serif;
    }
    #app-splash-brand {
      display: flex; align-items: center; justify-content: center;
      gap: clamp(10px, 2.5vw, 18px); max-width: calc(100vw - 32px);
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: clamp(20px, 5.5vw, 36px); font-weight: 600;
      line-height: 1.2; letter-spacing: -.025em; white-space: nowrap;
    }
    #app-splash-logo { width: clamp(44px, 16vw, 96px); height: auto; aspect-ratio: 1; object-fit: contain; flex: none; }
    :root[data-app-starting] #app-splash-brand {
      animation: dl-splash-scale 300ms cubic-bezier(.2,.65,.3,1) both;
    }
    #app-splash-recovery { position: absolute; top: calc(50% + 76px); inset-inline: 16px; text-align: center; }
    #app-splash-recovery button { font: inherit; padding: 6px 14px; cursor: pointer; }
    @media (max-width: 300px) {
      #app-splash-brand { flex-direction: column; gap: 8px; white-space: normal; text-align: center; }
    }
    @media (max-height: 320px) {
      #app-splash-recovery { top: calc(50% + 48px); }
    }
    @keyframes dl-splash-scale { from { transform: scale(.9); } to { transform: scale(1); } }
    @media (prefers-reduced-motion: reduce) { #app-splash-brand { animation: none !important; } }
  </style><script>(function () {
    var root = document.documentElement;
    if (root.hasAttribute('data-landing-redirect')) return;
    // Explicit Explore links always replay the splash, including in an
    // existing session. The workspace removes this query when it initializes.
    var explicitExplore = location.pathname === new URL('.', document.baseURI).pathname &&
      location.search === '?explore=1' && !location.hash;
    try {
      if (!explicitExplore && sessionStorage.getItem('dynamic-learner.ui.app-started.v1') === '1') return;
    } catch (error) { /* Storage is optional; still show the splash. */ }
    root.setAttribute('data-app-starting', '');
    var preload = document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'image';
    preload.href = new URL('assets/app-icons/webp/dynamic-learner.webp', document.baseURI).href;
    document.head.append(preload);
  })();</script>`;
}

export function appSplashMarkup(): string {
  return `<div id="app-splash" role="status" aria-label="Opening Dynamic Learner">
    <div id="app-splash-brand" aria-hidden="true">
      <img id="app-splash-logo" width="96" height="96" alt="" fetchpriority="high">
      <span>Dynamic Learner</span>
    </div>
    <div id="app-splash-recovery" hidden>
      <p>Dynamic Learner is taking longer than expected to open.</p>
      <button type="button" id="app-splash-retry">Reload</button>
    </div>
  </div>
  <script>(function () {
    var root = document.documentElement;
    var splash = document.getElementById('app-splash');
    var app = document.getElementById('app');
    if (!root.hasAttribute('data-app-starting')) { splash.remove(); return; }
    var key = 'dynamic-learner.ui.app-started.v1';
    app.inert = true;
    document.getElementById('app-splash-logo').src = new URL('assets/app-icons/webp/dynamic-learner.webp', document.baseURI).href;
    var started = null, ready = false, finishing = false;
    var recovery = document.getElementById('app-splash-recovery');
    var recoveryTimer = setTimeout(function () { recovery.hidden = false; }, 30000);
    document.getElementById('app-splash-retry').addEventListener('click', function () { location.reload(); });
    function finish() {
      if (!ready || started === null || finishing) return;
      finishing = true;
      setTimeout(function () {
        requestAnimationFrame(function () {
          clearTimeout(recoveryTimer);
          try { sessionStorage.setItem(key, '1'); } catch (error) { /* Best effort. */ }
          root.removeAttribute('data-app-starting');
          app.inert = false;
          splash.remove();
        });
      }, Math.max(0, 300 - (performance.now() - started)));
    }
    window.addEventListener('dynamic-learner:startup-ready', function () { ready = true; finish(); }, { once: true });
    // Count from the first available animation frame, not the start of network loading.
    requestAnimationFrame(function () { started = performance.now(); finish(); });
  })();</script>`;
}
