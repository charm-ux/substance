// Playwright fixtures for the differential product specs: one request handler per worker (support/serve.mjs), routed for
// its origin in each test's browser context, and a pair of pages in that context, one per library. A worker fixture
// rather than a beforeAll hook, so each spec's tests stay independently schedulable across CI shards.
import { test as base } from '@playwright/test';
import { createHarnessHandler, ORIGIN } from './serve.mjs';

export const MATERIAL = '/lib/material/';
export const SUBSTANCE = '/lib/substance/';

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
  harness: [async ({}, use) => { await use(createHarnessHandler()); }, { scope: 'worker' }],
  // Every request for the harness origin is answered by the handler; nothing reaches the network.
  context: async ({ context, harness }, use) => {
    await context.route(`${ORIGIN}/**`, route => {
      const request = route.request();
      const { status, contentType, body } = harness(new URL(request.url()), request.method());
      return route.fulfill({ status, contentType, body, headers: { 'cache-control': 'no-store' } });
    });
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
