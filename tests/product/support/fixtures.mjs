// Playwright fixtures for the differential product specs: one request handler per worker (support/serve.mjs), routed for
// its origin in each test's browser context, and a pair of pages in that context, one per library. A worker fixture
// rather than a beforeAll hook, so each spec's tests stay independently schedulable across CI shards.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test as base } from '@playwright/test';
import { createHarnessHandler, googleFontsCss, ORIGIN } from './serve.mjs';

export const MATERIAL = '/lib/material/';
const SUBSTANCE = '/lib/substance/';

// The one way a product spec or diff module names a Substance module: `substanceUrl('divider/divider')` is
// '/lib/substance/divider/divider.js', and `substanceUrl(['list/list', 'list/list-item'])` the list of both. The argument is
// a string literal or a literal array of them, written in the call: scripts/ci/select-specs.mjs reads these calls to
// know what each component's specs load, and any other mention of the library path in tests/product makes it run every
// spec (fixtures, plain browser modules, import a Substance module only by a literal import).
export function substanceUrl(modules) {
  const one = m => {
    if (typeof m !== 'string' || !/^[a-z][a-z0-9-]*(?:\/[a-z0-9][a-z0-9.-]*)+$/.test(m)) throw new Error(`substanceUrl: not a module path: ${m}`);
    return `${SUBSTANCE}${m}.js`;
  };
  return Array.isArray(modules) ? modules.map(one) : one(modules);
}

// The Substance modules each test requests from the harness origin, recorded for scripts/ci/runtime-loads.mjs when
// SUBSTANCE_PRODUCT_LOADS names a directory (verify:product sets it): one file per test, its spec file and the module paths
// under /lib/substance/. verify:product fails the run when a spec requests a module its components.json entry does not
// reach. A worker runs one test at a time, so the worker's handler records into the current test's set.
const LOADS = process.env.SUBSTANCE_PRODUCT_LOADS;
let requested = null;

// Google Fonts, as the docs examples link it, is answered by support/serve.mjs's googleFontsCss (the pinned font for
// Material Symbols Outlined, an empty stylesheet for anything else), and its font files are never fetched. The same answers
// in both pages, and nothing reaches the network.
const GOOGLE_FONTS_CSS = 'https://fonts.googleapis.com/**';
const GOOGLE_FONTS_FILES = 'https://fonts.gstatic.com/**';

// Opens a harness page that imports `entries` (server paths such as '/lib/material/divider/divider.js') and waits until
// they have loaded. A module that fails to load fails here.
export async function openLibrary(context, entries) {
  const page = await context.newPage();
  const query = entries.map(e => `entry=${encodeURIComponent(e)}`).join('&');
  await page.goto(`${ORIGIN}/page.html?${query}`);
  await page.evaluate(() => window.harnessReady);
  return page;
}

export const test = base.extend({
  harness: [async ({}, use) => {
    const handle = createHarnessHandler();
    await use((url, method) => {
      if (requested && url.pathname.startsWith(SUBSTANCE)) requested.add(url.pathname.slice(SUBSTANCE.length));
      return handle(url, method);
    });
  }, { scope: 'worker' }],
  // Set up before, and torn down after, every other fixture of the test, so every request of its pages is in the set.
  recordLoads: [async ({}, use, testInfo) => {
    requested = new Set();
    try {
      await use();
    } finally {
      const modules = [...requested].sort();
      requested = null;
      if (LOADS) {
        mkdirSync(LOADS, { recursive: true });
        writeFileSync(path.join(LOADS, `${testInfo.testId}-${testInfo.retry}.json`), JSON.stringify({ spec: path.basename(testInfo.file), modules }));
      }
    }
  }, { auto: true }],
  // Every request for the harness origin is answered by the handler; nothing reaches the network.
  context: async ({ context, harness }, use) => {
    await context.route(`${ORIGIN}/**`, route => {
      const request = route.request();
      const { status, contentType, body } = harness(new URL(request.url()), request.method());
      return route.fulfill({ status, contentType, body, headers: { 'cache-control': 'no-store' } });
    });
    await context.route(GOOGLE_FONTS_CSS, route => route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8',
      body: googleFontsCss(route.request().url()), headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } }));
    await context.route(GOOGLE_FONTS_FILES, route => route.abort());
    await use(context);
  },
  // Two pages in the same context, so the same engine, viewport and run: the reference (@material/web) and the
  // candidate (Substance, or a negative-control fixture), each on its own entries.
  openPair: async ({ context }, use) => {
    await use(async ({ reference, candidate }) => ({
      reference: await openLibrary(context, reference),
      candidate: await openLibrary(context, candidate),
    }));
  },
});

export { expect } from '@playwright/test';
