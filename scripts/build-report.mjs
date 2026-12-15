import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import webpack from 'webpack';
import webpackConfig from '../webpack.config.mts';

const { values } = parseArgs({ options: {
  out: { type: 'string', default: '.cache/webpack-report.json' },
  compare: { type: 'string' },
  probe: { type: 'boolean', default: false },
} });
const reportPath = resolve(values.out);
const kib = bytes => (bytes / 1024).toFixed(1) + ' KiB';
const logicalName = name => name.replace(/\.[0-9a-f]{8}(?=\.[^.]+$)/i, '');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sum = (assets, field) => assets.reduce((total, asset) => total + (asset[field] ?? 0), 0);

async function build(outputPath) {
  const { devServer: _devServer, ...config } = webpackConfig({}, { mode: 'production' });
  const compiler = webpack({
    ...config, mode: 'production',
    ...(outputPath ? { output: { ...config.output, path: outputPath } } : {}),
  });
  let stats;
  try {
    stats = await new Promise((ok, reject) => compiler.run((error, result) => error ? reject(error) : ok(result)));
    if (!stats || stats.hasErrors()) throw new Error(stats?.toString({ colors: false, all: false, errors: true, errorDetails: true }) ?? 'No build statistics');
    const { compilation } = stats;
    const assets = await Promise.all(compilation.getAssets().map(async ({ name }) => {
      const bytes = await readFile(resolve(compilation.outputOptions.path, name));
      const compress = /\.(js|css|html|json|md)$/i.test(name);
      return { name, logicalName: logicalName(name), sha256: sha256(bytes), bytes: bytes.length,
        ...(compress ? { gzip: gzipSync(bytes).length,
          brotli: brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length } : {}) };
    }));
    assets.sort((a, b) => a.name.localeCompare(b.name));
    const byName = new Map(assets.map(asset => [asset.name, asset]));
    const entrypoints = Object.fromEntries([...compilation.entrypoints].map(([name, entry]) => {
      const files = entry.getFiles().filter(file => /\.(js|css)$/i.test(file));
      const included = files.map(file => byName.get(file));
      return [name, { files, bytes: sum(included, 'bytes'), gzip: sum(included, 'gzip'), brotli: sum(included, 'brotli') }];
    }));
    const chunks = [...compilation.chunks].map(chunk => ({
      id: chunk.id, name: chunk.name ?? String(chunk.id), initial: chunk.canBeInitial(),
      files: [...chunk.files],
    })).sort((a, b) => a.name.localeCompare(b.name));
    // The public landing document must be useful even with scripts disabled.
    const landingHtml = await readFile(resolve(compilation.outputOptions.path, 'landing/index.html'), 'utf8');
    // HtmlWebpackPlugin can omit quotes around safe HTML attribute values.
    const violations = [];
    if (!/<h1\b[^>]*\bid=(?:"landing-heading"|'landing-heading'|landing-heading)(?=[\s>])/i.test(landingHtml)) violations.push('missing heading');
    if (!/\bdata-landing-motif=(?:"book"|'book'|book)(?=[\s>])/i.test(landingHtml)) violations.push('missing static illustrations');
    if (!landingHtml.includes('.landing-hero')) violations.push('missing inline landing CSS');
    if (/<div\b[^>]*\bid=(?:"app"|'app'|app)(?=[\s>])/i.test(landingHtml)) violations.push('Vue mount point present');
    if (/<link\b[^>]*\brel=(?:"stylesheet"|'stylesheet'|stylesheet)(?=[\s>])/i.test(landingHtml)) violations.push('external stylesheet present');
    if (/(?:vendor-vue|runtime-app|workspace-data|feature-models)\.[0-9a-f]{8}\.js/i.test(landingHtml)) violations.push('workspace dependencies present');
    if (landingHtml.includes('data-app-starting') || landingHtml.includes('app-splash-logo')) violations.push('app startup splash present');
    if (violations.length) throw new Error('Invalid native landing document: ' + violations.join('; '));
    const hubHtml = await readFile(resolve(compilation.outputOptions.path, 'index.html'), 'utf8');
    if (!hubHtml.includes('app-splash-logo') || !hubHtml.includes('dl-splash-scale') ||
        !hubHtml.includes('dynamic-learner:startup-ready')) throw new Error('Workspace startup splash is missing.');
    const graph = stats.toJson({ all: false, ids: true, chunks: true, chunkModules: true,
      nestedModules: true, modules: true, reasons: true, entrypoints: true,
      assets: true, assetsSpace: Infinity, modulesSpace: Infinity, chunkModulesSpace: Infinity,
      warnings: true, errors: true });
    console.log(stats.toString({ colors: false, all: false, warnings: true, errors: true, timings: true }));
    return { assets, entrypoints, chunks, graph };
  } finally {
    await new Promise((ok, reject) => compiler.close(error => error ? reject(error) : ok()));
  }
}

function summarize(report) {
  console.log('Published assets: ' + kib(sum(report.assets, 'bytes')) + ' (' + report.assets.length + ' files)');
  for (const [name, entry] of Object.entries(report.entrypoints)) {
    console.log('Entrypoint ' + name + ': ' + kib(entry.bytes) + ' raw; ' + kib(entry.gzip) + ' gzip; ' + kib(entry.brotli) + ' Brotli (q5)');
    for (const file of entry.files) console.log('  ' + file);
  }
  const landingDocument = report.assets.find(asset => asset.name === 'landing/index.html');
  if (landingDocument) console.log('Landing HTML (including CSS): ' + kib(landingDocument.bytes) + ' raw; ' + kib(landingDocument.gzip) + ' gzip; ' + kib(landingDocument.brotli) + ' Brotli');
  console.log('Asynchronous chunks:');
  for (const chunk of report.chunks.filter(chunk => !chunk.initial)) {
    const assets = report.assets.filter(asset => chunk.files.includes(asset.name));
    console.log('  ' + chunk.name + ': ' + kib(sum(assets, 'bytes')) + ' raw; ' + kib(sum(assets, 'gzip')) + ' gzip; ' + kib(sum(assets, 'brotli')) + ' Brotli');
  }
}

function compare(before, after) {
  const byLogicalName = report => new Map(report.assets.filter(asset => /\.(js|css)$/.test(asset.name)).map(asset => [asset.logicalName, asset]));
  const old = byLogicalName(before), next = byLogicalName(after);
  const reused = [], changed = [], added = [], removed = [];
  for (const [key, asset] of next) {
    const previous = old.get(key);
    if (!previous) added.push(key);
    else if (previous.name === asset.name && previous.sha256 === asset.sha256) reused.push(key);
    else changed.push(key);
  }
  for (const key of old.keys()) if (!next.has(key)) removed.push(key);
  console.log('Cache comparison: ' + reused.length + ' reused; ' + changed.length + ' changed; ' + added.length + ' added; ' + removed.length + ' removed.');
  for (const [label, keys] of Object.entries({ reused, changed, added, removed })) console.log(label + ': ' + keys.join(', '));
  return { reused, changed, added, removed };
}

function assertInitialBoundaries(report) {
  const initial = report.entrypoints.app.files.map(logicalName);
  const landing = report.entrypoints.landing.files.map(logicalName);
  if (landing.some(name => !['assets/landing.js', 'assets/runtime-landing.js'].includes(name))) {
    throw new Error('Unexpected dependency in native landing entrypoint: ' + landing.join(', '));
  }
  const unexpected = initial.filter(name => /\/(?:vendor-katex|vendor-markdown|preset-|page-|feature-(?!models))/.test(name));
  if (unexpected.length) throw new Error('Feature or optional dependency in workspace entrypoint: ' + unexpected.join(', '));
}

async function cacheProbe(before) {
  // This is an opt-in diagnostic. Only the isolated probe output is modified;
  // the two original source files are restored even if compilation fails.
  const calculator = resolve('src/features/tools/calculator/calculator.ts');
  const definitions = resolve('src/features/feature-definitions.ts');
  const originalCalculator = await readFile(calculator, 'utf8');
  const originalDefinitions = await readFile(definitions, 'utf8');
  const updatedCalculator = originalCalculator.replace('Empty calculator entry', 'Empty calculator entry (cache probe)');
  const updatedDefinitions = originalDefinitions.replace(/(id: 'calculator'[\s\S]*?version: ')(\d+)\.(\d+)\.(\d+)(')/,
    (_, prefix, major, minor, patch, suffix) => prefix + major + '.' + minor + '.' + (Number(patch) + 1) + suffix);
  if (updatedCalculator === originalCalculator || updatedDefinitions === originalDefinitions) throw new Error('Cache probe source anchors changed.');
  const probeDir = resolve('.cache/webpack-probe-dist');
  try {
    await writeFile(calculator, updatedCalculator);
    await writeFile(definitions, updatedDefinitions);
    const after = await build(probeDir);
    assertInitialBoundaries(after);
    const result = compare(before, after);
    const required = ['vendor-vue', 'vendor-markdown', 'vendor-katex', 'feature-notebook', 'feature-guide',
      'feature-review', 'feature-finite-automata', 'workspace-data', 'feature-models', 'runtime-landing', 'landing'];
    for (const name of required) {
      const assets = before.assets.filter(asset => asset.logicalName === 'assets/' + name + '.js' || asset.logicalName === 'assets/' + name + '.css');
      if (!assets.length || assets.some(asset => !result.reused.includes(asset.logicalName))) {
        throw new Error('Unrelated cache boundary changed: ' + name);
      }
    }
    if (!result.changed.includes('assets/feature-calculator.js')) throw new Error('Calculator cache probe did not change its feature chunk.');
    console.log('Cache isolation probe passed.');
  } finally {
    await writeFile(calculator, originalCalculator);
    await writeFile(definitions, originalDefinitions);
    await rm(probeDir, { recursive: true, force: true });
  }
}

const report = await build();
summarize(report);
assertInitialBoundaries(report);
await mkdir(dirname(reportPath), { recursive: true });
if (values.compare) compare(JSON.parse(await readFile(resolve(values.compare), 'utf8')), report);
await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log('Webpack report: ' + reportPath);
if (values.probe) await cacheProbe(report);
