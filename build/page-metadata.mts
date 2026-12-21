import { canonicalFeatureRoute } from '../src/features/feature-definitions.ts';
import { landingMarkup, earlyLandingRedirect } from './landing-page.mts';
import { appSplashStyles, appSplashMarkup } from './app-splash.mts';
import type { SiteConfig } from './site-config.mts';
import { appConfig } from '../src/app/app-config.ts';
import { absoluteUrl, pageMetadata, pageMetaTags } from '../src/app/shell/page-metadata.ts';

const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g, character => htmlEntities[character] ?? character);
const escapeJson = (value: ReturnType<typeof pageMetadata>['structuredData']) => JSON.stringify(value).replace(/</g, '\\u003c');

function renderRichMetadata(metadata: ReturnType<typeof pageMetadata>, baseUrl: URL | null) {
  const tags = pageMetaTags(metadata).map(tag => {
    const dynamic = tag.property || ['description', 'keywords', 'robots'].includes(tag.key) || tag.key.startsWith('twitter:');
    return `<meta ${tag.property ? 'property' : 'name'}="${escapeHtml(tag.key)}" content="${escapeHtml(tag.content)}"${dynamic ? ' data-dl-route-meta' : ''}>`;
  });
  if (baseUrl) tags.push(`<meta name="dynamic-learner-public-base" content="${escapeHtml(baseUrl.href)}">`);
  if (metadata.canonicalUrl) tags.push(`<link rel="canonical" href="${escapeHtml(metadata.canonicalUrl)}" data-dl-route-meta>`);
  return tags.join('\n    ');
}

/** The landing page is the real, crawlable document, not a startup placeholder. */
function initialContent(route: string, basePath: string) {
  if (route === appConfig.landing.path) return landingMarkup(basePath);
  const href = escapeHtml(basePath + appConfig.landing.path.slice(1));
  return `<noscript><p>Dynamic Learner requires JavaScript. <a href="${href}">Visit Dynamic Learner</a>.</p></noscript>`;
}

export function pageTemplateData(route: string, { basePath, baseUrl }: Pick<SiteConfig, 'basePath' | 'baseUrl'>) {
  const metadata = pageMetadata(route, baseUrl);
  return {
    basePath: escapeHtml(basePath),
    title: escapeHtml(metadata.title),
    richMetadata: renderRichMetadata(metadata, baseUrl),
    structuredData: `<script type="application/ld+json" data-dl-route-meta>${escapeJson(metadata.structuredData)}</script>`,
    initialContent: initialContent(route, basePath),
    isLanding: route === appConfig.landing.path,
    splashStyles: route === appConfig.landing.path ? '' : appSplashStyles(),
    splashMarkup: route === appConfig.landing.path ? '' : appSplashMarkup(),
    earlyLandingRedirect: route === '/' ? earlyLandingRedirect() : '',
  };
}

export function sitemapXml(site: SiteConfig) {
  if (!site.baseUrl) return null;
  const urls = site.routes.filter(route => canonicalFeatureRoute(route) === route)
    .map(route => pageMetadata(route, site.baseUrl))
    .filter(metadata => metadata.indexable && metadata.canonicalUrl);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(metadata => `  <url><loc>${escapeHtml(metadata.canonicalUrl)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export function notFoundPage(basePath: string) {
  const home = escapeHtml(basePath + appConfig.landing.path.slice(1));
  const icon = escapeHtml(basePath + 'assets/dynamic-learner.ico');
  const brandIcon = escapeHtml(basePath + 'assets/app-icons/webp/dynamic-learner.webp');
  const appName = escapeHtml(appConfig.name);
  const themeScript = `<script>
  (function () {
    var root = document.documentElement;
    var colorMeta = document.querySelector('meta[name="theme-color"]');
    var appearance = window.matchMedia('(prefers-color-scheme: dark)');
    function applyTheme() {
      var theme = appearance.matches ? 'dark' : 'light';
      try {
        var saved = localStorage.getItem('dynamic-learner.theme-preferences');
        if (saved) {
          var preferences = JSON.parse(saved);
          if (preferences && typeof preferences === 'object' && preferences.followSystem !== true) {
            theme = preferences.theme === 'dark' ? 'dark' : 'light';
          }
        }
      } catch (error) { /* Keep the system-default theme if storage is unavailable. */ }
      root.dataset.theme = theme;
      if (colorMeta) colorMeta.setAttribute('content', theme === 'dark' ? '#1f1f1f' : '#0f6cbd');
    }
    applyTheme();
    appearance.addEventListener('change', applyTheme);
    window.addEventListener('storage', function (event) {
      if (event.key === 'dynamic-learner.theme-preferences' || event.key === null) applyTheme();
    });
  })();
</script>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0f6cbd">
<title>Page not found · ${appName}</title>
<link rel="icon" href="${icon}" sizes="16x16 32x32 48x48 64x64 128x128 256x256">
${themeScript}
</head>
<body>
<header class="not-found-header">
  <div class="not-found-header-inner">
    <a class="not-found-brand" href="${home}"><img class="not-found-brand-icon" src="${brandIcon}" width="36" height="36" alt="" aria-hidden="true"><span>${appName}</span></a>
  </div>
</header>
<main class="not-found-main">
  <section class="not-found-content" aria-labelledby="not-found-title">
    <span class="not-found-mark" aria-hidden="true"><svg class="ui-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9.1 9a3 3 0 1 1 5.1 2.2c-.9.8-2.2 1.3-2.2 3.1M12 18h.01"/></svg></span>
    <h1 id="not-found-title">404 · Page not found</h1>
    <p class="not-found-description">This page doesn’t exist or may have moved.</p>
    <a class="card-primary-button not-found-action" href="${home}">Return to ${appName}</a>
  </section>
</main>
</body>
</html>
`;
}

/** Static hosts cannot emit arbitrary HTTP redirects. Generate a redirect-only
 * document rather than loading the application at the old address. */
export function redirectPage(route: string, { basePath, baseUrl }: Pick<SiteConfig, 'basePath' | 'baseUrl'>) {
  const target = basePath + route.slice(1);
  const canonical = absoluteUrl(route, baseUrl) ?? target;
  const scriptTarget = JSON.stringify(target).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page moved · ${escapeHtml(appConfig.name)}</title>
<link rel="canonical" href="${escapeHtml(canonical)}">
<script>window.location.replace(${scriptTarget} + window.location.search + window.location.hash);</script>
<noscript><meta http-equiv="refresh" content="0; url=${escapeHtml(target)}"></noscript>
</head>
<body><main><h1>Page moved</h1><p><a href="${escapeHtml(target)}">Continue to the new page</a>.</p></main></body>
</html>
`;
}
