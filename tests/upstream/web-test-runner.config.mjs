// Runs @material/web 2.5.0's own test files (vendored unmodified under material-web-2.5.0/, hash-pinned by
// material-web-2.5.0.lock.json) with Jasmine (web-test-runner-jasmine, upstream's own framework), TypeScript through
// esbuild, in Chromium, Firefox and/or WebKit. Test files are never edited, skipped, retried or engine-conditioned.
//
// One switch, UPSTREAM_TARGET, selects the library under test:
//   material   @material/web 2.5.0 from node_modules, unmodified (the upstream baseline)
//   substance  Substance's built output, packages/substance/dist
//
// How the tests see the library (no test file changes): every module is served under the vendored suite's URL,
// /tests/upstream/material-web-2.5.0/, laid out like upstream's repository. A request for a vendored file (a test or a
// testing/ helper, asked for by its `.js` name) is served from the vendored `.ts`; any other path is served from the
// target's file at the same path (node_modules/@material/web/<path> or packages/substance/dist/<path>). Relative imports
// stay relative, so the tests and the library share one module graph, exactly as in upstream's own run: one copy of each
// component and helper. A bare `@material/web/<path>` import is mapped into the same namespace. Other bare imports (lit)
// resolve from the target's own dependencies, so a test's `lit` is the copy the library uses.
//
// Other settings: UPSTREAM_ENGINES (comma list, default chromium), UPSTREAM_FILES (comma list of vendored test paths,
// default every test in the lock), UPSTREAM_JSON (write the per-spec outcomes there), SUBSTANCE_PRODUCT_PORT.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { esbuildPlugin } from '@web/dev-server-esbuild';
import { playwrightLauncher } from '@web/test-runner-playwright';
import { jasmineTestRunnerConfig } from 'web-test-runner-jasmine';

const root = fileURLToPath(new URL('../../', import.meta.url));
const lock = JSON.parse(readFileSync(new URL('./material-web-2.5.0.lock.json', import.meta.url), 'utf8'));
const SUITE = `/${lock.suite}/`;
const vendored = new Set(Object.keys(lock.files));

export const TARGETS = Object.freeze({ material: 'node_modules/@material/web', substance: 'packages/substance/dist' });
const target = process.env.UPSTREAM_TARGET;
if (!Object.hasOwn(TARGETS, target)) throw new Error('UPSTREAM_TARGET must be material or substance');
const base = TARGETS[target];
// Where the target's own bare dependencies live (pnpm: the directory holding the package's dependency links).
const libraryRoot = target === 'material' ? path.dirname(path.dirname(realpathSync(path.join(root, base)))) : path.join(root, 'packages/substance/node_modules');

const jasmineRoot = path.dirname(realpathSync(path.join(root, 'node_modules/web-test-runner-jasmine')));

const ENGINES = ['chromium', 'firefox', 'webkit'];
const engines = (process.env.UPSTREAM_ENGINES || 'chromium').split(',');
if (!engines.length || engines.some(e => !ENGINES.includes(e))) throw new Error('UPSTREAM_ENGINES: chromium, firefox, webkit');
const files = process.env.UPSTREAM_FILES === undefined ? lock.tests : process.env.UPSTREAM_FILES.split(',').filter(Boolean);
if (files.some(f => !lock.tests.includes(f))) throw new Error('UPSTREAM_FILES: not a vendored test file');

// Serves the suite namespace: vendored files from the suite, everything else from the target, at the same path.
function overlay(ctx, next) {
  if (ctx.path.startsWith(SUITE)) {
    const rel = ctx.path.slice(SUITE.length);
    const query = ctx.querystring ? `?${ctx.querystring}` : '';
    if (!vendored.has(rel)) {
      const ts = rel.replace(/\.js$/, '.ts');
      ctx.url = rel.endsWith('.js') && vendored.has(ts) ? `${SUITE}${ts}${query}` : `/${base}/${rel}${query}`;
    }
  }
  return next();
}

const namespace = {
  name: 'upstream-namespace',
  resolveImport({ source, context }) {
    const inSuite = context.path.startsWith(SUITE) || context.path.startsWith(`/${base}/`);
    if (!inSuite) return undefined;
    // Relative imports stay relative: the browser resolves them against the module's URL in the suite namespace.
    if (source.startsWith('./') || source.startsWith('../')) return source;
    const own = /^@material\/web\/(.+)$/.exec(source);
    if (own) return `${SUITE}${own[1]}`;
    return undefined;
  },
  // A bare import (lit, tslib) resolves to a path relative to the file actually served, which for the target's files is
  // not the module's URL in the suite namespace: anything resolved outside the suite and the target becomes absolute.
  transformImport({ source, context }) {
    if (!source.startsWith('../') && !source.startsWith('./')) return undefined;
    const served = context.path.startsWith(`/${base}/`) ? `/${base}/` : context.path.startsWith(SUITE) ? SUITE : null;
    if (!served) return undefined;
    const url = new URL(source, `http://x${context.path}`);
    return url.pathname.startsWith(served) ? undefined : `${url.pathname}${url.search}`;
  },
};

// Every spec outcome, as { file, engine, suites, title, status, reason }, plus session-level errors.
function jsonReporter(file) {
  return {
    onTestRunFinished({ sessions }) {
      const results = [];
      const plain = s => String(s ?? '').replace(/\x1b\[[0-9;]*m/g, '');
      const first = e => plain(e?.message ?? e).split('\n').map(l => l.trim()).find(Boolean) ?? '';
      for (const session of sessions) {
        const rel = path.relative(path.join(root, lock.suite), session.testFile).split(path.sep).join('/');
        const engine = String(session.browser?.name ?? '').toLowerCase();
        const walk = (suite, trail) => {
          for (const t of suite.tests ?? []) {
            const status = t.skipped ? 'skipped' : t.passed ? 'passed' : 'failed';
            results.push({ file: rel, engine, title: [...trail, t.name].join(' > '), status, ...(status === 'failed' ? { reason: first(t.error) } : {}) });
          }
          for (const s of suite.suites ?? []) walk(s, [...trail, s.name]);
        };
        if (session.testResults) walk(session.testResults, []);
        for (const e of session.errors ?? []) results.push({ file: rel, engine, title: '(session error)', status: 'error', reason: first(e) });
        if (session.status !== 'FINISHED') results.push({ file: rel, engine, title: '(session did not finish)', status: 'error', reason: String(session.status) });
      }
      writeFileSync(file, JSON.stringify(results));
    },
  };
}

const jasmine = jasmineTestRunnerConfig();
export default {
  ...jasmine,
  rootDir: root,
  port: Number(process.env.SUBSTANCE_PRODUCT_PORT || 4732),
  files: files.map(f => path.join(root, lock.suite, f)),
  reporters: [...jasmine.reporters, ...(process.env.UPSTREAM_JSON ? [jsonReporter(process.env.UPSTREAM_JSON)] : [])],
  // Upstream's own `nodeResolve: true` (its default export conditions), plus two dependency directories that a strict
  // (pnpm) install does not hoist to the root: the target's, so the vendored files' bare imports resolve to the copies the
  // library uses, and the Jasmine plugin's, whose runner page imports @web/test-runner-core's browser session module.
  nodeResolve: { modulePaths: [libraryRoot, jasmineRoot] },
  middleware: [overlay],
  // TypeScript compiled with upstream's emit semantics (its tsconfig.base.json): legacy decorators, and class fields
  // assigned rather than defined, as its ES2021 output does (tsconfig.upstream.json holds only those two options). The
  // output target is ES2022 because the same transform also covers the runner page's inline scripts, and the Jasmine
  // plugin's script uses top-level await.
  plugins: [namespace, esbuildPlugin({ ts: true, target: 'es2022', tsconfig: fileURLToPath(new URL('./tsconfig.upstream.json', import.meta.url)) })],
  browsers: engines.map(product => playwrightLauncher({ product })),
  // Harness normalisation (disclosed): upstream ran Jasmine 4, which allows two specs or suites with the same name in one
  // suite; the plugin bundles Jasmine 6, whose default refuses them and so fails two vendored files before any spec runs
  // (internal/events/dispatch-hooks_test.ts, tabs/tabs_test.ts). Allowing duplicate names restores upstream's behaviour;
  // every other Jasmine setting is the plugin's default, as in upstream's own config.
  testFramework: { config: { forbidDuplicateNames: false } },
  concurrentBrowsers: 1,
  concurrency: Number(process.env.UPSTREAM_CONCURRENCY || 2),
};
