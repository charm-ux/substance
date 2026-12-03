import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const outputDir = process.env.SUBSTANCE_PRODUCT_OUT
  ? process.env.SUBSTANCE_PRODUCT_OUT + '/artifacts'
  : fileURLToPath(new URL('../../.airig/product/test-results', import.meta.url));

// Build the library first (`pnpm --filter @charm-ux/substance run build`), or run `pnpm verify:product`, which builds
// everything. The differential specs serve @material/web and Substance's built output themselves: Playwright routes a
// reserved origin to support/serve.mjs, so no server listens and no port is used. The docs-site spec (docs-site.spec.mjs)
// serves the built prefixed site the same way, from its files on another reserved origin.
function specs() {
  const list = process.env.SUBSTANCE_PRODUCT_SPECS;
  // The runtime load check's canary alone (verify:product, scripts/ci/runtime-loads.mjs), never with the specs.
  if (process.env.SUBSTANCE_PRODUCT_CANARY === '1') {
    if (list) throw new Error('SUBSTANCE_PRODUCT_CANARY runs the canary alone');
    return /[\\/]support[\\/]switch\.canary\.mjs$/;
  }
  if (!list) return '*.spec.mjs';
  const names = list.split(',');
  if (!names.every(n => /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*\.spec\.mjs$/.test(n))) throw new Error('SUBSTANCE_PRODUCT_SPECS: spec file names only');
  return names;
}

export default defineConfig({
  testDir: fileURLToPath(new URL('.', import.meta.url)),
  // Every spec, or a pull request's selection of spec files (scripts/ci/select-specs.mjs), which verify:product --specs
  // passes as a comma-separated list of exact file names.
  testMatch: specs(),
  outputDir,
  forbidOnly: true,
  // Tests, not files, are the unit of scheduling: each CI shard (one engine; see .github/workflows/product.yml) runs a
  // `--test-list` of single tests balanced by their measured durations (scripts/ci/shard-plan.mjs), and scripts/
  // verify-product.mjs requires at least eight tests in every shard. A shard's time is its tests' summed duration over the
  // workers, so no test may be long next to a shard: each token test covers one chunk of states (support/token-diff.mjs,
  // stateChunks), not every state of a component. Every test must be nameable in a test list: no title holds '›' or
  // leading or trailing spaces, and no title path is a prefix of another. No spec uses beforeAll/afterAll hooks (support/
  // fixtures.mjs uses a worker fixture instead), and no spec depends on the order of its tests or on another test's state.
  fullyParallel: true,
  // Hangs fail fast: a stuck test fails after 45 s and the whole run stops at 28 min, before scripts/verify-product.mjs
  // kills the browser step at 30 min, so Playwright still writes its JSON report.
  // Three workers per CI shard. Four gave the shortest slowest shard and the fewest job-minutes when measured against two
  // and three on the same commit and shards, but at four, three CI runs (one pull-request run, two merge-queue runs) had
  // four load-dependent failures (run 46819609886: fab in WebKit; 46830475529: chip in Chromium; 46841385956: select and
  // dialog in WebKit). Three was measured green once, at 269 browser job-minutes.
  workers: process.env.CI ? 3 : undefined,
  timeout: 45000,
  globalTimeout: 28 * 60 * 1000,
  reporter: 'list',
  use: { trace: 'off', viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
