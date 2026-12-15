/** Native startup overlay: deliberately independent of the Vue bundle and app CSS. */
export function appSplashStyles(): string {
  return `<style>
    html:root[data-app-starting] { background: #fff; }
    #app-splash { display: none; }
    :root[data-app-starting] #app-splash {
      position: fixed; inset: 0; z-index: 2147483647;
      display: grid; place-items: center; background: #fff; color: #222;
      color-scheme: light; font: 14px/1.5 system-ui, sans-serif;
    }
    #app-splash-logo { width: 112px; height: 112px; object-fit: contain; }
    :root[data-app-starting] #app-splash-logo {
      animation: dl-splash-scale 300ms cubic-bezier(.2,.65,.3,1) both;
    }
    #app-splash-recovery { position: absolute; top: calc(50% + 76px); inset-inline: 16px; text-align: center; }
    #app-splash-recovery button { font: inherit; padding: 6px 14px; cursor: pointer; }
    @keyframes dl-splash-scale { from { transform: scale(.9); } to { transform: scale(1); } }
    @media (prefers-reduced-motion: reduce) { #app-splash-logo { animation: none !important; } }
  </style><script>(function () {
    var root = document.documentElement;
    if (root.hasAttribute('data-landing-redirect')) return;
    try {
      if (sessionStorage.getItem('dynamic-learner.ui.app-started.v1') === '1') return;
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
    <img id="app-splash-logo" width="112" height="112" alt="" aria-hidden="true" fetchpriority="high">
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
