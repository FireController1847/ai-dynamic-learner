import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import webpack from 'webpack';
import type { Configuration } from 'webpack';
import type { Configuration as DevServerConfiguration } from 'webpack-dev-server';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import CopyPlugin from 'copy-webpack-plugin';
import MiniCssExtractPlugin from 'mini-css-extract-plugin';
import CssMinimizerPlugin from 'css-minimizer-webpack-plugin';
import { siteConfig } from './build/site-config.mts';
import { notFoundPage, pageTemplateData, redirectPage, sitemapXml } from './build/page-metadata.mts';
import { canonicalFeatureRoute, featureDefinitions } from './src/features/feature-definitions.ts';
import { appConfig } from './src/app/app-config.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const foundationStyleFiles = [
  'src/styles/foundation/tokens.css',
  'src/styles/foundation/themes.css',
  'src/styles/foundation/base.css',
].map(path => fileURLToPath(new URL(path, import.meta.url)));
const landingStyleFiles = [
  ...foundationStyleFiles,
  ...['src/styles/landing/landing.css', 'src/styles/landing/landing-backdrop.css']
    .map(path => fileURLToPath(new URL(path, import.meta.url))),
];
const notFoundStyleFiles = [
  ...foundationStyleFiles,
  fileURLToPath(new URL('src/styles/not-found/not-found.css', import.meta.url)),
];
const inlinePageStyles = [
  { outputName: 'landing/index.html', files: landingStyleFiles },
  { outputName: '404.html', files: notFoundStyleFiles },
];

export default (_env: unknown, argv: { mode?: Configuration['mode'] }): Configuration & { devServer: DevServerConfiguration } => {
  const production = argv.mode === 'production';
  const site = siteConfig();
  // Production always uses its fixed, trusted API origin. During local development,
  // use a local Worker rather than weakening credentialed CORS on the live API.
  const devAuthApiOrigin = process.env.DL_AUTH_API_ORIGIN?.trim() || 'http://127.0.0.1:8787';
  const authApiUrl = new URL(production ? 'https://api.dynlearn.org' : devAuthApiOrigin);
  if (!production && (authApiUrl.protocol !== 'http:' ||
    authApiUrl.hostname !== '127.0.0.1' ||
    authApiUrl.username || authApiUrl.password || authApiUrl.pathname !== '/' ||
    authApiUrl.search || authApiUrl.hash)) {
    throw new Error('DL_AUTH_API_ORIGIN must use http://127.0.0.1 (example: http://127.0.0.1:8787).');
  }
  const authApiOrigin = authApiUrl.origin;
  const publicRoutes = new Set(site.routes.map((route) => `${site.basePath}${route.slice(1)}`));
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535.');
  }

  return {
    context: root,
    entry: {
      app: './src/app/app.ts',
      landing: './src/app/landing/landing-bootstrap.ts',
    },
    target: ['web', 'es2022'],
    output: {
      path: fileURLToPath(new URL('dist/', import.meta.url)),
      filename: 'assets/[name].[contenthash:8].js',
      chunkFilename: 'assets/[name].[contenthash:8].js',
      assetModuleFilename: 'assets/[name].[contenthash:8][ext]',
      publicPath: site.basePath,
      clean: true,
    },
    devtool: production ? false : 'source-map',
    resolve: { extensionAlias: { '.js': ['.ts', '.js'] } },
    module: {
      rules: [
        {
          test: /\.ts$/i,
          exclude: /node_modules/,
          use: {
            loader: 'ts-loader',
            options: {
              configFile: 'tsconfig.app.json',
              compilerOptions: { noEmit: false, rewriteRelativeImportExtensions: true },
            },
          },
        },
        { test: /\.css$/i, oneOf: [
          // Publication frames need self-contained CSS strings with bundled font URLs.
          { resourceQuery: /publication/, use: [{ loader: 'css-loader', options: { exportType: 'string' } }] },
          { use: [MiniCssExtractPlugin.loader, 'css-loader'] },
        ] },
        { test: /\.(png|jpe?g|gif|svg|webp|ico|woff2?)$/i, type: 'asset/resource' },
      ],
    },
    plugins: [
      new webpack.DefinePlugin({
        __VUE_OPTIONS_API__: true,
        __VUE_PROD_DEVTOOLS__: false,
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
        __DYNLEARN_AUTH_API_ORIGIN__: JSON.stringify(authApiOrigin),
        // Local builds show unavailable OAuth actions for visual verification;
        // production only displays providers configured on the Worker.
        __DYNLEARN_AUTH_DEV_PREVIEW__: !production,
      }),
      new MiniCssExtractPlugin({ filename: 'assets/[name].[contenthash:8].css', chunkFilename: 'assets/[name].[contenthash:8].css' }),
      ...site.routes.map((route) => {
        const canonical = canonicalFeatureRoute(route);
        const filename = `${route.slice(1)}index.html`;
        return new HtmlWebpackPlugin(canonical !== route ? {
          filename,
          templateContent: redirectPage(canonical, site),
          inject: false,
          chunks: [],
        } : {
          filename,
          template: './src/html/index.html',
          page: pageTemplateData(route, site),
          chunks: [route === appConfig.landing.path ? 'landing' : 'app'],
          scriptLoading: 'defer',
        });
      }),
      new HtmlWebpackPlugin({
        filename: '404.html',
        templateContent: notFoundPage(site.basePath),
        inject: false,
      }),
      // Public standalone documents include their entire small stylesheet in
      // the head. No external CSS, Vue mount or network-loaded script gates
      // first paint.
      {
        apply(compiler) {
          compiler.hooks.thisCompilation.tap('NativeInlinePageStyles', compilation => {
            for (const { files } of inlinePageStyles) {
              for (const file of files) compilation.fileDependencies.add(file);
            }
            HtmlWebpackPlugin.getHooks(compilation).beforeEmit.tap('NativeInlinePageStyles', data => {
              const page = inlinePageStyles.find(candidate => candidate.outputName === data.outputName);
              if (!page) return data;
              const styles = page.files.map(file => readFileSync(file, 'utf8')).join('\n');
              if (/<\/style/i.test(styles) || /@import\b|url\s*\(/i.test(styles)) {
                throw new Error(`${page.outputName} inline styles must be self-contained.`);
              }
              data.html = data.html.replace('</head>', () => '<style>' + styles + '</style></head>');
              return data;
            });
          });
        },
      },
      // Publish canonical discoverable routes, including the public landing
      // page, but never the workspace hub, profile, hidden apps or aliases.
      {
        apply(compiler) {
          compiler.hooks.thisCompilation.tap('PublicSitemap', compilation => {
            compilation.hooks.processAssets.tap({
              name: 'PublicSitemap', stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
            }, () => {
              const sitemap = sitemapXml(site);
              if (!sitemap || !site.baseUrl) return;
              compilation.emitAsset('sitemap.xml', new webpack.sources.RawSource(sitemap));
              // A robots.txt is only authoritative at an origin's root.
              if (site.basePath === '/') compilation.emitAsset('robots.txt', new webpack.sources.RawSource(
                `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml', site.baseUrl).href}\n`,
              ));
            });
          });
        },
      },
      new CopyPlugin({ patterns: [
        // Keep source artwork in Git, not the deployed site. Preserve original
        // social image URLs and dimensions explicitly; the UI uses 256px variants.
        { from: 'src/assets', to: 'assets', globOptions: { ignore: ['**/app-icons/*.png', '**/*.icns'] } },
        ...[...new Set(featureDefinitions.map(feature => feature.metadata?.socialImage?.path)
          .filter((path): path is string => Boolean(path?.startsWith('assets/app-icons/') && path.endsWith('.png') && path.split('/').length === 3))) ]
          .map(path => ({ from: 'src/' + path, to: path, toType: 'file' as const })),
        { from: 'public/changelogs', to: 'changelogs' },
        { from: 'LICENSE', to: 'LICENSE', toType: 'file' },
        { from: 'public/.nojekyll', to: '.nojekyll', toType: 'file' },
        { from: 'node_modules/vue/LICENSE', to: 'licenses/vue.txt' },
        { from: '@vue/*/LICENSE', to: 'licenses/[path][name]', context: 'node_modules' },
        { from: 'node_modules/marked/LICENSE', to: 'licenses/marked.txt' },
        { from: 'node_modules/dompurify/LICENSE', to: 'licenses/dompurify.txt' },
        { from: 'node_modules/katex/LICENSE', to: 'licenses/katex.txt' },
        { from: 'node_modules/pagedjs/LICENSE.md', to: 'licenses/pagedjs.txt' },
      ] }),
    ],
    optimization: {
      minimizer: ['...', new CssMinimizerPlugin()],
      // Keep stable vendor code separate without forcing asynchronous libraries
      // into entrypoints that do not use them. Separate runtimes isolate landing.
      moduleIds: production ? 'deterministic' : 'named',
      chunkIds: production ? 'deterministic' : 'named',
      realContentHash: production,
      runtimeChunk: { name: entry => 'runtime-' + entry.name },
      splitChunks: {
        chunks: 'all',
        cacheGroups: {
          defaultVendors: false,
          vue: {
            test: /[\\/]node_modules[\\/](vue|@vue)[\\/]/,
            name: 'vendor-vue', priority: 40, enforce: true, reuseExistingChunk: true,
          },
          katex: {
            test: /[\\/]node_modules[\\/]katex[\\/]/,
            name: 'vendor-katex', priority: 30, enforce: true, reuseExistingChunk: true,
          },
          markdown: {
            test: /[\\/]node_modules[\\/](marked|dompurify)[\\/]/,
            name: 'vendor-markdown', priority: 30, enforce: true, reuseExistingChunk: true,
          },
          workspaceData: {
            test: /[\\/]src[\\/](app[\\/](data|sync|workspace)|core[\\/]data)[\\/]/,
            name: 'workspace-data', chunks: 'initial', priority: 25, enforce: true, reuseExistingChunk: true,
          },
          featureModels: {
            test: /[\\/]src[\\/]features[\\/](tools|work|study|master)[\\/]/,
            name: 'feature-models', chunks: 'initial', priority: 24, enforce: true, reuseExistingChunk: true,
          },
          sharedLibrary: {
            test: /[\\/]src[\\/](components[\\/]library|core[\\/]library)[\\/]/,
            name: 'shared-library', chunks: 'async', priority: 15, minChunks: 2, minSize: 12000, reuseExistingChunk: true,
          },
          sharedGraph: {
            test: /[\\/]src[\\/](features[\\/]tools[\\/]formal-languages[\\/]shared|components[\\/]graph-paper)[\\/]/,
            name: 'shared-graphs', chunks: 'async', priority: 15, minChunks: 2, minSize: 12000, reuseExistingChunk: true,
          },
          sharedAi: {
            test: /[\\/]src[\\/](core[\\/]ai|components[\\/]ai)[\\/]/,
            name: 'shared-ai', chunks: 'async', priority: 15, minChunks: 2, minSize: 12000, reuseExistingChunk: true,
          },
        },
      },
    },
    devServer: {
      host: process.env.HOST ?? '127.0.0.1',
      port,
      static: false,
      historyApiFallback: false,
      hot: false,
      liveReload: true,
      client: { overlay: { errors: true, warnings: false } },
      setupMiddlewares(middlewares, devServer) {
        middlewares.unshift({
          name: 'canonical-page-paths',
          middleware(request: IncomingMessage, response: ServerResponse, next: () => void) {
            const url = new URL(request.url ?? '/', 'http://127.0.0.1');
            if (['GET', 'HEAD'].includes(request.method ?? '') && url.pathname.startsWith(site.basePath)) {
              const local = '/' + url.pathname.slice(site.basePath.length);
              const canonical = canonicalFeatureRoute(local);
              if (canonical !== local) {
                response.writeHead(308, { Location: site.basePath + canonical.slice(1) + url.search });
                response.end();
                return;
              }
            }
            if (['GET', 'HEAD'].includes(request.method ?? '') && !url.pathname.endsWith('/') &&
                publicRoutes.has(`${url.pathname}/`)) {
              response.writeHead(308, { Location: `${url.pathname}/${url.search}` });
              response.end();
              return;
            }
            next();
          },
        });
        middlewares.push({
          name: 'not-found-page',
          middleware(request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) {
            if (!['GET', 'HEAD'].includes(request.method ?? '')) {
              next();
              return;
            }
            const devMiddleware = devServer.middleware;
            if (!devMiddleware) {
              next();
              return;
            }
            devMiddleware.waitUntilValid(() => {
              const filename = devMiddleware.getFilenameFromUrl(`${site.basePath}404.html`);
              if (!filename) {
                next();
                return;
              }
              try {
                const body = devMiddleware.context.outputFileSystem.readFileSync(filename);
                response.writeHead(404, {
                  'Content-Type': 'text/html; charset=utf-8',
                  'Content-Length': Buffer.byteLength(body),
                  'Cache-Control': 'no-store',
                });
                response.end(request.method === 'HEAD' ? undefined : body);
              } catch (error) {
                next(error);
              }
            });
          },
        });
        return middlewares;
      },
    },
  };
};
