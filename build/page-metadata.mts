import { featureDefinitions, homeFolderDefinitions, homeFolderPath, canonicalFeatureRoute } from '../src/features/feature-definitions.ts';
import type { SiteConfig } from './site-config.mts';
import { appConfig } from '../src/app/app-config.ts';

const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g, (character) => htmlEntities[character] ?? character);
const escapeJson = (value: ReturnType<typeof pageMetadata>['structuredData']) => JSON.stringify(value).replace(/</g, '\\u003c');
const meta = (name: string, content: string | number, property = false) =>
  `<meta ${property ? 'property' : 'name'}="${escapeHtml(name)}" content="${escapeHtml(content)}">`;

function absoluteUrl(path: string, baseUrl: URL | null) {
  return baseUrl ? new URL(path.replace(/^\//, ''), baseUrl).href : null;
}

function pageMetadata(route: string, baseUrl: URL | null) {
  const canonicalRoute = canonicalFeatureRoute(route);
  const feature = featureDefinitions.find((candidate) => candidate.path === canonicalRoute);
  const folder = homeFolderDefinitions.find(candidate => homeFolderPath(candidate.id) === canonicalRoute);
  const overrides = feature?.metadata ?? {};
  const isChangelog = canonicalRoute === '/changelog/';
  const isProfile = canonicalRoute === '/profile/';
  const isLanding = canonicalRoute === '/landing/';
  const title = overrides.title ?? (feature ? `${feature.label} · ${appConfig.name}`
    : folder ? `${folder.label} · ${appConfig.name}`
    : isChangelog ? `Changelog · ${appConfig.name}`
      : isProfile ? `Profile · ${appConfig.name}` : isLanding ? `${appConfig.name} · Free learning tools` : appConfig.name);
  const description = overrides.description ?? feature?.description ?? folder?.description ??
    (isChangelog ? 'Release notes and improvements across Dynamic Learner and its learning apps.'
      : isProfile ? 'View and edit your locally stored Dynamic Learner profile.'
      : isLanding ? 'Completely free. Designed by students. Designed for students. Study, organize, and learn at your own pace.' : appConfig.description);
  const canonicalUrl = baseUrl ? new URL(canonicalRoute.slice(1), baseUrl).href : null;
  const siteUrl = baseUrl?.href ?? null;
  const keywords = [...new Set([
    ...appConfig.metadata.keywords,
    ...(feature ? [feature.label] : folder ? [folder.label] : []),
    ...(overrides.keywords ?? []),
  ])];

  const socialImage = {
    ...appConfig.metadata.socialImage,
    ...(overrides.socialImage ?? {}),
  };
  const socialImageUrl = absoluteUrl(socialImage.path, baseUrl);

  const structuredData = feature || folder || isChangelog || isProfile || isLanding ? {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    inLanguage: appConfig.metadata.language,
    keywords: keywords.join(', '),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    ...(socialImageUrl ? { primaryImageOfPage: {
      '@type': 'ImageObject',
      url: socialImageUrl,
      width: socialImage.width,
      height: socialImage.height,
    } } : {}),
    ...(siteUrl ? {
      isPartOf: { '@type': 'WebSite', name: appConfig.name, url: siteUrl },
    } : {}),
  } : {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: appConfig.name,
    description,
    inLanguage: appConfig.metadata.language,
    applicationCategory: appConfig.metadata.applicationCategory,
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript and a modern web browser.',
    isAccessibleForFree: true,
    keywords: keywords.join(', '),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    ...(socialImageUrl ? { image: socialImageUrl } : {}),
  };

  return { title, description, canonicalUrl, keywords, socialImage, socialImageUrl, structuredData, isProfile };
}

function renderRichMetadata(metadata: ReturnType<typeof pageMetadata>) {
  const { title, description, canonicalUrl, keywords, socialImage, socialImageUrl, isProfile } = metadata;
  const tags = [
    meta('description', description),
    meta('keywords', keywords.join(', ')),
    meta('application-name', appConfig.name),
    meta('theme-color', appConfig.metadata.themeColor),
    meta('msapplication-TileColor', appConfig.metadata.themeColor),
    meta('color-scheme', 'light'),
    meta('referrer', 'strict-origin-when-cross-origin'),
    meta('format-detection', 'telephone=no'),
    meta('apple-mobile-web-app-title', appConfig.name),
    meta('og:type', 'website', true),
    meta('og:site_name', appConfig.name, true),
    meta('og:title', title, true),
    meta('og:description', description, true),
    meta('og:locale', appConfig.metadata.locale, true),
    meta('twitter:card', appConfig.metadata.twitterCard),
    meta('twitter:title', title),
    meta('twitter:description', description),
  ];

  if (isProfile) tags.push(meta('robots', 'noindex, nofollow'));

  if (canonicalUrl) {
    tags.push(`<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`);
    tags.push(meta('og:url', canonicalUrl, true));
  }

  if (socialImageUrl) {
    tags.push(
      meta('og:image', socialImageUrl, true),
      meta('og:image:secure_url', socialImageUrl, true),
      meta('og:image:type', socialImage.type, true),
      meta('og:image:width', socialImage.width, true),
      meta('og:image:height', socialImage.height, true),
      meta('og:image:alt', socialImage.alt, true),
      meta('twitter:image', socialImageUrl),
      meta('twitter:image:alt', socialImage.alt),
    );
  }

  return tags.join('\n    ');
}

export function pageTemplateData(route: string, { basePath, baseUrl }: Pick<SiteConfig, 'basePath' | 'baseUrl'>) {
  const metadata = pageMetadata(route, baseUrl);
  return {
    basePath: escapeHtml(basePath),
    title: escapeHtml(metadata.title),
    richMetadata: renderRichMetadata(metadata),
    structuredData: `<script type="application/ld+json">${escapeJson(metadata.structuredData)}</script>`,
  };
}

export function notFoundPage(basePath: string) {
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Page not found</title><main><h1>Page not found</h1><a href="${escapeHtml(basePath)}">Return to ${escapeHtml(appConfig.name)}</a></main></html>\n`;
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
