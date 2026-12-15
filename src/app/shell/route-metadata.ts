import { pageMetadata, pageMetaTags } from './page-metadata.ts';

// The generated public base remains authoritative on a custom domain or
// repository subpath. Local builds without a configured base omit canonicals.
const publicBase = document.head.querySelector<HTMLMetaElement>('meta[name="dynamic-learner-public-base"]')?.content;
const baseUrl = publicBase ? new URL(publicBase) : null;

export function applyRouteMetadata(path: string) {
  const metadata = pageMetadata(path, baseUrl);
  document.title = metadata.title;

  // Update only route-dependent tags. Leave live theme and browser policies
  // alone, and never accumulate duplicate robots/canonical/description tags.
  const fragment = document.createDocumentFragment();
  for (const tag of pageMetaTags(metadata)) {
    if (!tag.property && !['description', 'keywords', 'robots'].includes(tag.key) && !tag.key.startsWith('twitter:')) continue;
    const element = document.createElement('meta');
    element.setAttribute(tag.property ? 'property' : 'name', tag.key);
    element.content = String(tag.content);
    element.setAttribute('data-dl-route-meta', '');
    fragment.append(element);
  }
  if (metadata.canonicalUrl) {
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = metadata.canonicalUrl;
    canonical.setAttribute('data-dl-route-meta', '');
    fragment.append(canonical);
  }
  const schema = document.createElement('script');
  schema.type = 'application/ld+json';
  schema.textContent = JSON.stringify(metadata.structuredData);
  schema.setAttribute('data-dl-route-meta', '');
  fragment.append(schema);
  document.head.querySelectorAll('[data-dl-route-meta]').forEach(element => element.remove());
  document.head.append(fragment);
}
