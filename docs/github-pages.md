# GitHub Pages

Dynamic Learner publishes the normal webpack production build; there is no deployment branch and `dist/` is not committed.

## Build

`webpack.config.mts` creates Home, feature-route HTML, `404.html`, copied assets/licenses, and hashed JS/CSS bundles. `build/site-config.mts` owns base-path/site URL validation; `build/page-metadata.mts` owns canonical/social/structured metadata.

The HTML `<base>` and webpack `publicPath` must resolve to the same Pages root. Navigation uses `document.baseURI`, so direct route loads and in-app navigation work under the repository subpath. Legacy feature routes are declared in `src/features/feature-definitions.ts`; the build generates redirect-only HTML pages that replace the browser location before the application loads. The redirects preserve query strings and fragments when JavaScript is enabled, with a fallback link and refresh for non-JavaScript visitors. The local development server responds to legacy GET and HEAD requests with HTTP 308 redirects.

## Automatic verification

`.github/workflows/verify-build.yml` runs on every pushed commit. It installs with `npm ci`, runs `npm run typecheck`, and runs the production build so each commit gets a visible compile/build status in GitHub Actions.

## Deployment

`.github/workflows/deploy-pages.yml` is manually dispatched. It installs with `npm ci`, resolves the Pages URL/base path, runs `npm run pages:prepare`, and uploads `dist/`.

The `deploy` job depends on the `prepare` job. Because `pages:prepare` runs the production build (which includes strict type checking), a type or build failure stops the workflow before GitHub Pages deployment.

Do not hand-edit generated Pages output or maintain a separate publishing branch.

## Local development

`npm start` serves the canonical routes with live reload. Known routes missing their trailing slash redirect to the slash form; unknown routes/assets should remain 404s.

## When changing deployment

Manually check Home and at least one feature by direct URL and refresh, relative assets, navigation/back-forward, the repository base path, `404.html`, metadata image URLs, and the manual Pages workflow configuration. Prefer the automatic Verify Build status for routine compile verification; run additional build/deployment checks only when explicitly requested.
