// Browser-neutral page identity shared by the static build and History API navigation.
import { appConfig } from '../app-config.ts';
import { featureDefinitions, homeFolderDefinitions, homeFolderPath, canonicalFeatureRoute } from '../../features/feature-definitions.ts';

export function absoluteUrl(path: string, baseUrl: URL | null): string | null {
  return baseUrl ? new URL(path.replace(/^\//, ''), baseUrl).href : null;
}

export function pageMetadata(route: string, baseUrl: URL | null) {
  const canonicalRoute = canonicalFeatureRoute(route);
  const feature = featureDefinitions.find(candidate => candidate.path === canonicalRoute);
  const folder = homeFolderDefinitions.find(candidate => homeFolderPath(candidate.id) === canonicalRoute);
  const overrides = feature?.metadata ?? {};
  const isLanding = canonicalRoute === appConfig.landing.path;
  const isHub = canonicalRoute === '/';
  const isChangelog = canonicalRoute === '/changelog/';
  const isDonate = canonicalRoute === '/donate/';
  const isFeedback = canonicalRoute === '/feedback/';
  const isProfile = canonicalRoute === '/profile/';
  const known = !!(feature || folder || isLanding || isHub || isChangelog || isDonate || isFeedback || isProfile);
  const indexable = known && !isHub && !isProfile && !feature?.hidden;
  const title = overrides.title ?? (feature ? `${feature.label} · ${appConfig.name}`
    : folder ? `${folder.label} · ${appConfig.name}`
    : isLanding ? appConfig.landing.title
    : isHub ? `All apps · ${appConfig.name}`
    : isChangelog ? `Changelog · ${appConfig.name}`
    : isDonate ? `Donate · ${appConfig.name}`
    : isFeedback ? `Feedback · ${appConfig.name}`
    : isProfile ? `Profile · ${appConfig.name}` : `Page not found · ${appConfig.name}`);
  const description = overrides.description ?? feature?.description ?? folder?.description ??
    (isLanding ? appConfig.landing.description
      : isHub ? 'Open your Dynamic Learner workspace and find all your learning apps.'
      : isChangelog ? 'Release notes and improvements across Dynamic Learner and its learning apps.'
      : isDonate ? 'Support Dynamic Learner development through GitHub Sponsors.'
      : isFeedback ? 'Report a bug or request a feature for Dynamic Learner.'
      : isProfile ? 'Manage your Dynamic Learner account and workspace synchronization.' : 'This page could not be found.');
  const canonicalUrl = known ? absoluteUrl(canonicalRoute, baseUrl) : null;
  const landingUrl = absoluteUrl(appConfig.landing.path, baseUrl);
  // The hub is a distinct utility page, but shared hub links should introduce
  // the public website rather than promote an account-dependent app screen.
  const shareUrl = isHub ? landingUrl : canonicalUrl;
  const shareTitle = isHub ? appConfig.landing.title : title;
  const shareDescription = isHub ? appConfig.landing.description : description;
  const keywords = [...new Set([
    ...appConfig.metadata.keywords,
    ...(isLanding ? appConfig.landing.keywords : []),
    ...(feature ? [feature.label] : folder ? [folder.label] : []),
    ...(overrides.keywords ?? []),
  ])];
  const socialImage = { ...appConfig.metadata.socialImage, ...(overrides.socialImage ?? {}) };
  const socialImageUrl = absoluteUrl(socialImage.path, baseUrl);
  const structuredData = isLanding ? {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: appConfig.name,
    description,
    inLanguage: appConfig.metadata.language,
    applicationCategory: appConfig.metadata.applicationCategory,
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript and a modern web browser.',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    keywords: keywords.join(', '),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    ...(socialImageUrl ? { image: socialImageUrl } : {}),
  } : {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    inLanguage: appConfig.metadata.language,
    keywords: keywords.join(', '),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    ...(socialImageUrl ? { primaryImageOfPage: {
      '@type': 'ImageObject', url: socialImageUrl,
      width: socialImage.width, height: socialImage.height,
    } } : {}),
    ...(landingUrl ? {
      isPartOf: { '@type': 'WebSite', name: appConfig.name, url: landingUrl },
    } : {}),
  };
  const robots = indexable ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    : isProfile || !known ? 'noindex, nofollow' : 'noindex, follow';
  return { title, description, canonicalUrl, shareUrl, shareTitle, shareDescription, keywords,
    socialImage, socialImageUrl, structuredData, robots, indexable };
}

export interface PageMetaTag {
  key: string;
  content: string | number;
  property?: boolean;
}

export function pageMetaTags(metadata: ReturnType<typeof pageMetadata>): PageMetaTag[] {
  const { description, shareTitle, shareDescription, shareUrl, keywords, socialImage, socialImageUrl, robots } = metadata;
  const tags: PageMetaTag[] = [
    { key: 'description', content: description },
    { key: 'keywords', content: keywords.join(', ') },
    { key: 'robots', content: robots },
    { key: 'application-name', content: appConfig.name },
    { key: 'theme-color', content: appConfig.metadata.themeColor },
    { key: 'msapplication-TileColor', content: appConfig.metadata.themeColor },
    { key: 'color-scheme', content: 'light dark' },
    { key: 'referrer', content: 'strict-origin-when-cross-origin' },
    { key: 'format-detection', content: 'telephone=no' },
    { key: 'apple-mobile-web-app-title', content: appConfig.name },
    { key: 'og:type', content: 'website', property: true },
    { key: 'og:site_name', content: appConfig.name, property: true },
    { key: 'og:title', content: shareTitle, property: true },
    { key: 'og:description', content: shareDescription, property: true },
    { key: 'og:locale', content: appConfig.metadata.locale, property: true },
    { key: 'twitter:card', content: appConfig.metadata.twitterCard },
    { key: 'twitter:title', content: shareTitle },
    { key: 'twitter:description', content: shareDescription },
  ];
  if (shareUrl) tags.push({ key: 'og:url', content: shareUrl, property: true });
  if (socialImageUrl) tags.push(
    { key: 'og:image', content: socialImageUrl, property: true },
    ...(socialImageUrl.startsWith('https:') ? [{ key: 'og:image:secure_url', content: socialImageUrl, property: true }] : []),
    { key: 'og:image:type', content: socialImage.type, property: true },
    { key: 'og:image:width', content: socialImage.width, property: true },
    { key: 'og:image:height', content: socialImage.height, property: true },
    { key: 'og:image:alt', content: socialImage.alt, property: true },
    { key: 'twitter:image', content: socialImageUrl },
    { key: 'twitter:image:alt', content: socialImage.alt },
  );
  return tags;
}
