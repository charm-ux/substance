// The built documentation site (packages/docs/dist/static-prefixed, the bytes the site checks and preparation use) makes
// no third-party font or stylesheet request: every page, with every example frame loaded, fetches fonts and stylesheets
// from the site itself only. The icon font md-icon uses is the site's own copy (scripts/site/pinned-asset.mjs), found
// through the relative URL in _litro/substance.css under the /substance/ base. Build the prefixed docs first
// (`pnpm --filter @substance/docs run build:prefixed`, or `pnpm verify:product`).
//
// The site is served from its files through a route on a reserved origin, under /substance/ as it is published; every
// other request is recorded and refused, so nothing reaches the network.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from './support/fixtures.mjs';
import { ROOT } from './support/serve.mjs';
import { PINNED_FONT } from '../../scripts/site/pinned-asset.mjs';

const SITE = path.join(ROOT, 'packages/docs/dist/static-prefixed');
const DOCS = 'https://substance-docs.test';
const BASE = '/substance/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

// Every page of the site: the directory of each index.html, as a URL path under the base.
function pages() {
  const out = [];
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full, `${rel}${name}/`);
      else if (name === 'index.html' && !rel.startsWith('_litro/')) out.push(`${BASE}${rel}`);
    }
  };
  walk(SITE, '');
  return out;
}

// The site file for a request path under the base, or null.
function fileFor(pathname) {
  if (!pathname.startsWith(BASE)) return null;
  let rel = decodeURIComponent(pathname.slice(BASE.length));
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const full = path.join(SITE, rel);
  if (!full.startsWith(SITE + path.sep)) return null;
  try {
    if (statSync(full).isDirectory()) return path.join(full, 'index.html');
    return full;
  } catch { return null; }
}

async function serveSite(context) {
  const outside = [];
  await context.route(url => new URL(url).origin !== DOCS && !String(url).startsWith('data:'), route => {
    const request = route.request();
    outside.push({ url: request.url(), type: request.resourceType() });
    return route.abort();
  });
  await context.route(`${DOCS}/**`, route => {
    const file = fileFor(new URL(route.request().url()).pathname);
    if (!file) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found\n' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', body: readFileSync(file),
      headers: { 'cache-control': 'no-store' } });
  });
  return outside;
}

// In the page: the example frames, inside the page element's shadow root.
function exampleFrames() {
  const frames = [];
  const walk = root => {
    for (const el of root.querySelectorAll('*')) {
      if (el.localName === 'iframe') frames.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  return frames;
}

// In the page: whether the client router has rendered the page and every example frame of that render has loaded its
// document. The prerendered page's frames load first and are then replaced by the router's render, so the router's
// settled marker is required as well (alone it is not enough: it is set before the new frames have loaded).
function frameState(find) {
  const frames = new Function(`return (${find})();`)();
  const routed = document.querySelector('litro-outlet')?.hasAttribute('data-litro-settled') === true;
  return { routed, count: frames.length,
    loaded: frames.every(f => f.contentDocument?.readyState === 'complete' && f.contentDocument.URL === 'about:srcdoc') };
}

// In the page: waits for the fonts of every example frame (same-origin srcdoc documents).
async function framesFontsReady(find) {
  const frames = new Function(`return (${find})();`)();
  await Promise.all(frames.map(f => f.contentDocument.fonts.ready));
  return frames.length;
}

// Opens a page of the site with every example frame loaded: the frames are lazy, so the viewport is tall enough to hold
// them all; the page is ready when every frame in it has loaded its document and its fonts. Returns how many frames.
async function openSitePage(page, url) {
  await page.setViewportSize({ width: 800, height: 40000 });
  await page.goto(`${DOCS}${url}`, { waitUntil: 'load' });
  await expect.poll(() => page.evaluate(frameState, exampleFrames.toString()), { timeout: 30000 })
    .toEqual({ routed: true, count: expect.any(Number), loaded: true });
  return page.evaluate(framesFontsReady, exampleFrames.toString());
}

test('the built docs pages and their example frames make no third-party font or stylesheet request', async ({ context }) => {
  test.setTimeout(120000);
  const outside = await serveSite(context);
  const fonts = [];
  context.on('request', request => {
    if (['font', 'stylesheet'].includes(request.resourceType())) fonts.push(`${request.resourceType()} ${request.url()}`);
  });
  const list = pages();
  expect(list.length).toBeGreaterThan(1);
  const page = await context.newPage();
  let frames = 0;
  for (const url of list) frames += await openSitePage(page, url);
  expect(frames, 'example frames loaded').toBeGreaterThan(10);
  expect(fonts.some(r => r.startsWith('stylesheet ')), 'the example frames load the site stylesheet').toBe(true);
  expect(outside.filter(r => ['font', 'stylesheet'].includes(r.type))).toEqual([]);
  // Every font or stylesheet request was for the site's own files.
  expect(fonts.filter(r => !r.split(' ')[1].startsWith(`${DOCS}${BASE}`))).toEqual([]);
});

test('the site serves the pinned icon font under its base, and its stylesheet declares it with a relative URL', async ({ context }) => {
  await serveSite(context);
  const fontRequests = [];
  context.on('request', request => { if (request.resourceType() === 'font') fontRequests.push(new URL(request.url()).pathname); });
  // An example frame: the examples load the site stylesheet with the Substance runtime, as apps would.
  const page = await context.newPage();
  expect(await openSitePage(page, `${BASE}components/list/`), 'example frames').toBeGreaterThan(0);
  const css = readFileSync(path.join(SITE, '_litro/substance.css'), 'utf8');
  expect(css).toMatch(/@font-face\s*\{[^}]*font-family:\s*["']?Material Symbols Outlined["']?[^}]*src:\s*url\(["']?\.\.\/fonts\/material-symbols-outlined\.woff2["']?\)/);
  expect(css).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com|@import/);
  // In an example frame's document.
  const frame = page.frames().find(f => f !== page.mainFrame() && !f.isDetached());
  const ready = await frame.evaluate(async () => {
    await document.fonts.load('24px "Material Symbols Outlined"');
    const faces = [...document.fonts].filter(f => f.family.replace(/^["']|["']$/g, '') === 'Material Symbols Outlined');
    return document.fonts.check('24px "Material Symbols Outlined"') && faces.some(f => f.status === 'loaded');
  });
  expect(ready).toBe(true);
  expect([...new Set(fontRequests)]).toEqual([`${BASE}${PINNED_FONT.rel}`]);
  const served = readFileSync(path.join(SITE, PINNED_FONT.rel));
  expect(served.length).toBe(PINNED_FONT.size);
});
