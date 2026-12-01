// The built documentation site (packages/docs/dist/static-prefixed, the bytes the site checks and preparation use) makes
// no third-party font or stylesheet request: every page, with every example frame loaded, fetches fonts and stylesheets
// from the site itself only. The icon font md-icon uses is the site's own copy (scripts/site/pinned-asset.mjs), found
// through the relative URL in _litro/substance.css under the /substance/ base. Build the prefixed docs first
// (`pnpm --filter @substance/docs run build:prefixed`, or `pnpm verify:product`).
//
// The site is served from its files through a route on a reserved origin, under /substance/ as it is published; every
// other request is recorded and refused, so nothing reaches the network. One gate (gateSite) opens the pages and judges
// their requests; the negative controls run deliberate regressions (a page, and the example frames, given a third-party
// stylesheet or font) through that same gate and require it to reject them.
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

// Serves the site. `tamper`, if given, may change the bytes of a response: (rel, bytes, request) => bytes.
async function serveSite(context, tamper) {
  const outside = [];
  await context.route(url => new URL(url).origin !== DOCS && !String(url).startsWith('data:'), route => {
    const request = route.request();
    outside.push({ url: request.url(), type: request.resourceType() });
    return route.abort();
  });
  await context.route(`${DOCS}/**`, route => {
    const file = fileFor(new URL(route.request().url()).pathname);
    if (!file) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found\n' });
    const bytes = readFileSync(file);
    const body = tamper ? tamper(path.relative(SITE, file).split(path.sep).join('/'), bytes, route.request()) : bytes;
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', body,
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

const FONT_OR_STYLE = ['font', 'stylesheet'];

// The gate: opens each page of `urls` with every example frame loaded, and fails if any font or stylesheet request was
// for anything but the site's own files, from the page or from a frame. Returns what it saw when nothing failed.
async function gateSite(context, urls, tamper) {
  const outside = await serveSite(context, tamper);
  const page = await context.newPage();
  const requests = [];
  context.on('request', request => {
    if (!FONT_OR_STYLE.includes(request.resourceType())) return;
    let from = 'frame';
    try { if (request.frame() === page.mainFrame()) from = 'page'; } catch { from = 'worker'; }
    requests.push({ type: request.resourceType(), from, url: request.url() });
  });
  let frames = 0;
  for (const url of urls) frames += await openSitePage(page, url);
  const offending = [
    ...requests.filter(r => !r.url.startsWith(`${DOCS}${BASE}`)).map(r => `${r.type} from ${r.from}: ${r.url}`),
    ...outside.filter(r => FONT_OR_STYLE.includes(r.type) && !requests.some(q => q.url === r.url)).map(r => `${r.type}: ${r.url}`),
  ];
  if (offending.length) throw new Error(`third-party font or stylesheet requests:\n${[...new Set(offending)].join('\n')}`);
  return { frames, requests };
}

test('the built docs pages and their example frames make no third-party font or stylesheet request', async ({ context }) => {
  test.setTimeout(120000);
  const list = pages();
  expect(list.length).toBeGreaterThan(1);
  const { frames, requests } = await gateSite(context, list);
  expect(frames, 'example frames loaded').toBeGreaterThan(10);
  expect(requests.some(r => r.type === 'stylesheet' && r.from === 'frame'), 'the example frames load the site stylesheet').toBe(true);
});

// Negative controls: deliberate regressions in a real page and in its real example frames, through the same gate.
const LIST = `${BASE}components/list/`;
const GOOGLE_CSS = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined';
const IMPORTED_CSS = 'https://fonts.googleapis.com/css2?family=Roboto';
const GSTATIC_FONT = 'https://fonts.gstatic.com/s/injected/v1/injected.woff2';

test('negative control: the gate rejects a page that links a Google Fonts stylesheet', async ({ context }) => {
  // The list page's document as served, with a stylesheet link in its head.
  const tamper = (rel, bytes, request) => (rel === 'components/list/index.html' && request.isNavigationRequest()
    ? Buffer.from(bytes.toString('utf8').replace('</head>', `<link rel="stylesheet" href="${GOOGLE_CSS}"></head>`)) : bytes);
  const gate = gateSite(context, [LIST], tamper);
  await expect(gate).rejects.toThrow(`stylesheet from page: ${GOOGLE_CSS}`);
});

test('negative control: the gate rejects example frames whose stylesheet imports a third-party stylesheet and font', async ({ context }) => {
  // The site stylesheet as the example frames (only) receive it: an @import of a Google Fonts stylesheet, and a face from
  // fonts.gstatic.com that the frame's text uses, so the frame requests the font.
  const injected = `@import url('${IMPORTED_CSS}');\n@font-face { font-family: 'Injected'; src: url('${GSTATIC_FONT}') format('woff2'); }\n`
    + "body { font-family: 'Injected', sans-serif; }\n";
  let tampered = 0;
  const tamper = (rel, bytes, request) => {
    if (rel !== '_litro/substance.css' || request.frame().parentFrame() === null) return bytes;
    tampered++;
    return Buffer.concat([Buffer.from(injected), bytes]);
  };
  const gate = gateSite(context, [LIST], tamper);
  await expect(gate).rejects.toThrow(`stylesheet from frame: ${IMPORTED_CSS}`);
  await expect(gate).rejects.toThrow(`font from frame: ${GSTATIC_FONT}`);
  expect(tampered, 'the example frames received the regression').toBeGreaterThan(0);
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
