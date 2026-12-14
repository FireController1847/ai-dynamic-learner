import { featureDefinitions, homeFolderDefinitions, homeFolderPath, canonicalFeatureRoute } from '../src/features/feature-definitions.ts';
import type { SiteConfig } from './site-config.mts';
import { appConfig } from '../src/app/app-config.ts';
import { absoluteUrl, pageMetadata, pageMetaTags } from '../src/app/page-metadata.ts';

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

/** Real text and public app links are available in the static document before
 * Vue mounts. No scripted redirect is required to discover the landing page. */
function initialContent(route: string, basePath: string) {
  const href = (path: string) => escapeHtml(basePath + path.slice(1));
  if (route === appConfig.landing.path) {
    const links = [
      ...homeFolderDefinitions.map(folder => ({ label: folder.label, path: homeFolderPath(folder.id) })),
      ...featureDefinitions.filter(feature => !feature.hidden).map(feature => ({ label: feature.label, path: feature.path })),
    ];
    return `<main class="landing-static">
      <h1>Completely free. Designed by students. Designed for students.</h1>
      <p>Dynamic Learner offers free notes, flashcards, quizzes, and learning tools for students.</p>
      <p><a href="${href('/')}?explore=1">Explore the app now →</a></p>
      <h2>Learning apps</h2>
      <ul>${links.map(link => `<li><a href="${href(link.path)}">${escapeHtml(link.label)}</a></li>`).join('')}</ul>
      <noscript><p>Enable JavaScript to use the learning apps.</p></noscript>
    </main>`;
  }
  return `<noscript><p>Dynamic Learner requires JavaScript. <a href="${href(appConfig.landing.path)}">Visit Dynamic Learner</a>.</p></noscript>`;
}

export function pageTemplateData(route: string, { basePath, baseUrl }: Pick<SiteConfig, 'basePath' | 'baseUrl'>) {
  const metadata = pageMetadata(route, baseUrl);
  return {
    basePath: escapeHtml(basePath),
    title: escapeHtml(metadata.title),
    richMetadata: renderRichMetadata(metadata, baseUrl),
    structuredData: `<script type="application/ld+json" data-dl-route-meta>${escapeJson(metadata.structuredData)}</script>`,
    initialContent: initialContent(route, basePath),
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
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Page not found</title><main><h1>Page not found</h1><a href="${escapeHtml(basePath + appConfig.landing.path.slice(1))}">Return to ${escapeHtml(appConfig.name)}</a></main></html>\n`;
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
