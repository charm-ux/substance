// The built documentation site (packages/docs/dist/static-prefixed, the bytes the site checks and preparation use) makes
// no third-party font or stylesheet request: every page, with every example frame loaded, fetches fonts and stylesheets
// from the site itself only. The icon font md-icon uses and Roboto, the site's text font, are the site's own copies
// (scripts/site/pinned-asset.mjs), found through the relative URLs in _litro/substance.css under the /substance/ base.
// Roboto's licence (SIL OFL 1.1) is published with it: the site's notices carry its text, and the home page links them. Build the prefixed docs first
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
import { createRequire } from 'node:module';
import { PINNED_FONT, PINNED_ROBOTO } from '../../scripts/site/pinned-asset.mjs';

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

// The pages the site builds, as URL paths under the base, from the page files Litro routes (packages/docs/pages), by the
// rules of the pinned Litro (0.17.4), which does not export them. Its scanner takes every .ts or .tsx file but dot files and
// files under dot directories (fast-glob's default), declarations, .ts tests and specs, and dash-prefixed disabled pages.
// Its route drops every `index` segment, not only the last (guide/index/topic.ts is /guide/topic), and it refuses any
// bracket it cannot route. Read from the sources, not the build, so the per-page tests below exist before the site is
// built (the CI matrix lists them). A dynamic page ([param]) names no page by itself, so it fails the spec here rather
// than drop out of the gate; a test checks that these are exactly the pages the build wrote.
const PAGES_DIR = path.join(ROOT, 'packages/docs/pages');
// A page file, as a path relative to the pages directory with / separators.
function isPageFile(file) {
  const parts = file.split('/');
  return /\.tsx?$/.test(file) && !parts.some(p => p.startsWith('.')) && !/\.(?:d|test|spec)\.ts$/.test(file)
    && !parts.at(-1).startsWith('-');
}
function routeOf(file) {
  if (/[[\]]/.test(file)) throw new Error(`docs-site.spec.mjs: ${file} is a dynamic page; list its pages for the gate`);
  const segments = file.replace(/\.tsx?$/, '').split('/').filter(s => s !== 'index');
  return `${BASE}${segments.map(s => `${s}/`).join('')}`;
}
function sourcePages() {
  return readdirSync(PAGES_DIR, { recursive: true }).map(f => String(f).split(path.sep).join('/'))
    .filter(isPageFile).map(routeOf).sort();
}
const SOURCE_PAGES = sourcePages();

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

// The gate, one test per page, each in the default time budget: the page with every example frame loaded makes no
// font or stylesheet request but for the site's own files, and a page with example frames shows them loading the site
// stylesheet (the gate saw the frames' requests).
for (const url of SOURCE_PAGES) {
  test(`the built docs page ${url} and its example frames make no third-party font or stylesheet request`, async ({ context }) => {
    const { frames, requests } = await gateSite(context, [url]);
    if (url.startsWith(`${BASE}components/`)) expect(frames, 'example frames loaded').toBeGreaterThan(0);
    if (frames > 0) {
      expect(requests.some(r => r.type === 'stylesheet' && r.from === 'frame'), 'the example frames load the site stylesheet').toBe(true);
    }
  });
}

// The page list follows Litro's rules, on page files this site does not have yet.
test('the per-page gate lists pages by the pinned Litro scanner and router rules', () => {
  const files = ['index.ts', 'about.tsx', 'blog/index.ts', 'guide/index/topic.ts', 'a/index/index.ts', 'x.test.tsx',
    '.helper.ts', '.drafts/page.ts', 'blog/.hidden/page.ts', 'types.d.ts', 'x.test.ts', 'x.spec.ts', '-off.ts',
    'blog/-off.tsx', 'notes.md'];
  expect(files.filter(isPageFile).map(routeOf)).toEqual([`${BASE}`, `${BASE}about/`, `${BASE}blog/`, `${BASE}guide/topic/`,
    `${BASE}a/`, `${BASE}x.test/`]);
  for (const dynamic of ['blog/[slug].ts', '[...all].ts', '[[lang]]/index.ts', 'users/[id]/posts.ts']) {
    expect(() => routeOf(dynamic), dynamic).toThrow(/is a dynamic page/);
  }
});

// No page drops out of the gate: the pages above are the pages the build wrote, each once.
test('the per-page third-party request gate covers every built docs page exactly once', () => {
  const built = pages();
  expect(built.length).toBeGreaterThan(1);
  expect(new Set(SOURCE_PAGES).size, 'no page is gated twice').toBe(SOURCE_PAGES.length);
  expect(SOURCE_PAGES).toEqual([...built].sort());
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

test('the site serves the pinned fonts under its base, and its stylesheet declares them with relative URLs', async ({ context }) => {
  await serveSite(context);
  const fontRequests = [];
  context.on('request', request => { if (request.resourceType() === 'font') fontRequests.push(new URL(request.url()).pathname); });
  // An example frame: the examples load the site stylesheet with the Substance runtime, as apps would.
  const page = await context.newPage();
  expect(await openSitePage(page, `${BASE}components/list/`), 'example frames').toBeGreaterThan(0);
  const css = readFileSync(path.join(SITE, '_litro/substance.css'), 'utf8');
  expect(css).toMatch(/@font-face\s*\{[^}]*font-family:\s*["']?Material Symbols Outlined["']?[^}]*src:\s*url\(["']?\.\.\/fonts\/material-symbols-outlined\.woff2["']?\)/);
  expect(css).toMatch(/@font-face\s*\{[^}]*font-family:\s*["']?Roboto["']?;[^}]*src:\s*url\(["']?\.\.\/fonts\/roboto-latin-wght-normal\.woff2["']?\)/);
  expect(css).toMatch(/:root\s*\{[^}]*font-family:\s*Roboto,/);
  expect(css).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com|@import/);
  // In the page's document and in an example frame's: both faces loaded, and text computed in Roboto.
  const ready = async family => {
    await document.fonts.load(`24px "${family}"`);
    const faces = [...document.fonts].filter(f => f.family.replace(/^["']|["']$/g, '') === family);
    return { ready: document.fonts.check(`24px "${family}"`) && faces.some(f => f.status === 'loaded'),
      body: getComputedStyle(document.body).fontFamily };
  };
  const frame = page.frames().find(f => f !== page.mainFrame() && !f.isDetached());
  for (const doc of [page, frame]) {
    expect((await doc.evaluate(ready, 'Material Symbols Outlined')).ready).toBe(true);
    const roboto = await doc.evaluate(ready, 'Roboto');
    expect(roboto.ready).toBe(true);
    expect(roboto.body).toMatch(/^Roboto,/);
  }
  expect([...new Set(fontRequests)].sort()).toEqual([`${BASE}${PINNED_FONT.rel}`, `${BASE}${PINNED_ROBOTO.rel}`]);
  for (const spec of [PINNED_FONT, PINNED_ROBOTO]) expect(readFileSync(path.join(SITE, spec.rel)).length).toBe(spec.size);
});

test('the site publishes Roboto\'s licence: its notices carry the OFL text, and the home page\'s font note links them', async ({ context }) => {
  // The licence text as the package ships it, and the site's notices file.
  const license = readFileSync(createRequire(path.join(ROOT, 'packages/docs/package.json')).resolve('@fontsource-variable/roboto/LICENSE'), 'utf8');
  const notices = readFileSync(path.join(SITE, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  expect(notices.includes(license), 'the OFL text, verbatim').toBe(true);
  expect(notices).toContain('Copyright 2011 The Roboto Project Authors');
  // The home page discloses the font swap and links the notices, and the link resolves to that file under the base.
  await serveSite(context);
  const page = await context.newPage();
  await openSitePage(page, BASE);
  const note = page.locator('page-home #fonts');
  await expect(note).toContainText('Google Sans');
  await expect(note).toContainText('Roboto');
  await expect(note).toContainText('SIL Open Font License 1.1');
  await expect(note).toContainText('monospace');
  const href = await note.locator('a').getAttribute('href');
  expect(href).toBe(`${BASE}THIRD_PARTY_NOTICES.md`);
  const served = await page.evaluate(async url => { const r = await fetch(url); return r.ok ? r.text() : null; }, href);
  expect(served?.includes(license)).toBe(true);
});
