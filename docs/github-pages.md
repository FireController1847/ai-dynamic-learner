# GitHub Pages

Dynamic Learner publishes the normal webpack production build; there is no deployment branch and `dist/` is not committed.

## Build

`webpack.config.mts` creates the public landing page, app hub, feature-route HTML, `404.html`, copied assets/licenses, and hashed JS/CSS bundles. `build/site-config.mts` owns base-path/site URL validation; `src/app/shell/page-metadata.ts` defines shared page identity for both generated HTML and client navigation. `build/page-metadata.mts` renders that identity for static crawlers and generates the sitemap.

The public introduction is `/landing/`, with its own canonical URL, search description, social metadata, and free WebApplication structured data. The hub at `/` remains a direct utility route (noindex, follow) and uses landing metadata when shared; individual public apps and folders keep their own canonicals and search metadata. Profile is not indexed. Production builds with a configured base URL emit `sitemap.xml` for the landing page and public routes, plus a root `robots.txt` when deployed at the origin root. The landing document is complete native HTML with inline CSS and crawlable text, illustrations, and links; Vue is never loaded. Deferred JavaScript only enables background interactions and live theme changes. A bare hub visit with no guest exploration marker or current-month account marker redirects before the workspace initializes; ambiguous visits preserve the account-aware welcome decision.

The standalone 404 document also inlines the shared Fluent foundation and its own stylesheet, with no external CSS or application bundle. The HTML `<base>` and webpack `publicPath` must resolve to the same Pages root. Navigation uses `document.baseURI`, so direct route loads and in-app navigation work under the repository subpath. Legacy feature routes are declared in `src/features/feature-definitions.ts`; the build generates redirect-only HTML pages that replace the browser location before the application loads. The redirects preserve query strings and fragments when JavaScript is enabled, with a fallback link and refresh for non-JavaScript visitors. The local development server responds to legacy GET and HEAD requests with HTTP 308 redirects.

## Automatic verification

`.github/workflows/verify-build.yml` runs on every pushed commit. It installs with `npm ci`, runs `npm run typecheck`, and runs the production build so each commit gets a visible compile/build status in GitHub Actions.

## Deployment

`.github/workflows/deploy-pages.yml` is manually dispatched. It installs with `npm ci`, resolves the Pages URL/base path, runs `npm run pages:prepare`, and uploads `dist/`.

The `deploy` job depends on the `prepare` job. Because `pages:prepare` runs the production build (which includes strict type checking), a type or build failure stops the workflow before GitHub Pages deployment.

Do not hand-edit generated Pages output or maintain a separate publishing branch.

## Local development

`npm start` serves the canonical routes with live reload. Known routes missing their trailing slash redirect to the slash form; other unknown GET and HEAD requests return the generated `404.html` document with HTTP 404.

## When changing deployment

Manually check Home and at least one feature by direct URL and refresh, relative assets, navigation/back-forward, the repository base path, `404.html`, metadata image URLs, and the manual Pages workflow configuration. Prefer the automatic Verify Build status for routine compile verification; run additional build/deployment checks only when explicitly requested.

## Bundle boundaries and caching

The landing page has its own tiny native JavaScript entry and runtime. Its complete HTML and inline CSS are emitted at build time; opening the landing page from the workspace uses document navigation after save and sync safety checks. The workspace loads the shell, Vue, data services and synchronous feature models; app views and their styles load from named asynchronous chunks. Shared vendor and capability chunks are content-hashed and reused across releases when bytes are unchanged. Discovery catalogs contain only metadata; preset content loads on preview/add. The deployed site keeps required social artwork, but not desktop icons or unused source artwork.

Run `npm run build:report` for the production entrypoint and chunk sizes (raw, gzip and Brotli quality 5), SHA-256 hashes and the full Webpack module/reason graph in `.cache/webpack-report.json`. Save a baseline report outside `dist`, then run `npm run build:report -- --compare <baseline.json>` to see unchanged URLs/bytes and changed/added/removed JS/CSS assets. `npm run build:cache-probe` temporarily changes a Calculator label and patch version, compiles in a separate output directory, checks expected unchanged chunks, and restores both source files. Verify Build runs this diagnostic for next and on manual request. The probe is a build diagnostic, not a deployment.

GitHub Pages controls HTTP cache lifetimes. Content hashes keep unchanged asset URLs eligible for reuse; an old tab requesting a chunk removed by a deployment can fail. Async views retry once and offer a user-initiated Save and reload action. The shell respects leave guards, drains and checks local writes, and blocks reload during account or sync operations or storage recovery. It never automatically reloads a live workspace. Preserve the base path and verify direct links, route transitions, KeepAlive state, storage and sync before release.

The workspace documents (never `/landing/` or redirect-only pages) include a small inline startup overlay. It preloads the existing app icon on the first workspace entry per tab session, uses a white backdrop and a 300 ms minimum measured from the first animation frame, and releases after the first route has rendered or a recoverable error is visible. The session marker is set only after successful reveal; refreshes and in-app navigation do not repeat the animation. Explicit Explore links from the landing page always replay it, even in an existing session. Reduced-motion preferences disable scaling.
