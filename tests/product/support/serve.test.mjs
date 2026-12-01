// The harness request handler (support/serve.mjs): package resolution, import rewriting, the served trees and responses.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  createHarnessHandler, exportsTarget, fileFor, googleFontsCss, ICON_FONT_FACE, ICON_FONT_URL, ORIGIN, packageTarget, pageHtml, resolveBare, ResolveError, rewriteImports, ROOT, splitBare,
} from './serve.mjs';

test('splitBare splits package names and subpaths and rejects non-bare specifiers', () => {
  assert.deepEqual(splitBare('lit'), { name: 'lit', subpath: '.' });
  assert.deepEqual(splitBare('lit/decorators.js'), { name: 'lit', subpath: './decorators.js' });
  assert.deepEqual(splitBare('@lit/context'), { name: '@lit/context', subpath: '.' });
  assert.deepEqual(splitBare('@charm-ux/core/dist/x.js'), { name: '@charm-ux/core', subpath: './dist/x.js' });
  for (const s of ['./x.js', '../x.js', '/x.js', 'https://example.com/y.js', 'data:text/javascript,', '.', '..', '@scope', '@/x']) assert.equal(splitBare(s), null, s);
});

test('exportsTarget and packageTarget follow exports conditions, patterns and the main fallback', () => {
  assert.equal(exportsTarget({ node: './n.js', import: { types: './t.d.ts', default: './i.js' }, default: './d.js' }), './i.js');
  assert.equal(exportsTarget([{ require: './r.js' }, './d.js']), './d.js');
  assert.equal(exportsTarget({ require: './r.js' }), null);
  const pkg = { exports: { '.': './index.js', './decorators/*.js': './dev/decorators/*.js', './*': './*', './private/*': null } };
  assert.equal(packageTarget(pkg, '.'), './index.js');
  assert.equal(packageTarget(pkg, './decorators/property.js'), './dev/decorators/property.js');
  assert.equal(packageTarget(pkg, './other.js'), './other.js');
  assert.equal(packageTarget({ exports: { '.': './i.js' } }, './x.js'), null);
  assert.equal(packageTarget({ exports: './only.js' }, '.'), './only.js');
  assert.equal(packageTarget({ module: './m.js', main: './c.js' }, '.'), './m.js');
  assert.equal(packageTarget({ main: './c.js' }, './dist/x.js'), './dist/x.js');
});

test('resolveBare resolves lit to the one installed copy from both libraries', () => {
  const fromMaterial = resolveBare('lit', path.join(ROOT, 'node_modules/@material/web/divider/divider.js'));
  // An existing file of the package (the built output may not exist when the Node tests run): the lookup starts there.
  const fromSubstance = resolveBare('lit', path.join(ROOT, 'packages/substance/package.json'));
  assert.equal(fromMaterial, fromSubstance);
  assert.match(fromMaterial, /lit@3\.3\.3/);
  assert.throws(() => resolveBare('no-such-package-here', path.join(ROOT, 'packages/substance/dist/x.js')), ResolveError);
});

test('rewriteImports rewrites bare static, re-export and dynamic imports only', () => {
  const source = [
    "import { a } from 'lit';",
    'import "./side.js";',
    "export * from '@lit/context';",
    "const m = import('tslib');",
    "// import 'in-a-comment';",
    "const s = \"import 'in-a-string'\";",
  ].join('\n');
  const out = rewriteImports(source, spec => `/fs/${spec}`);
  assert.equal(out, [
    "import { a } from '/fs/lit';",
    'import "./side.js";',
    "export * from '/fs/@lit/context';",
    "const m = import('/fs/tslib');",
    "// import 'in-a-comment';",
    "const s = \"import 'in-a-string'\";",
  ].join('\n'));
});

test('fileFor serves only .js/.mjs files inside the three trees and the dependency store', () => {
  assert.ok(fileFor('/lib/material/divider/divider.js'));
  assert.ok(fileFor('/fixtures/empty.js'));
  for (const bad of ['/lib/material/../package.json', '/lib/material/%2e%2e/%2e%2e/package.json', '/lib/material/package.json',
    '/lib/material/divider/internal/divider-styles.css', '/lib/other/x.js', '/fs/other/x.js', '/fs/node_modules/.pnpm/../../package.json',
    '/lib/material/divider/missing.js', '/lib/material/divider/', '/lib/material/%00.js', '/lib/material/%zz.js']) {
    assert.equal(fileFor(bad), null, bad);
  }
});

test('fileFor refuses a symlink that leaves its tree', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'substance-serve-'));
  try {
    mkdirSync(path.join(root, 'tests/product/fixtures'), { recursive: true });
    writeFileSync(path.join(root, 'outside.js'), 'export {};\n');
    writeFileSync(path.join(root, 'tests/product/fixtures/inside.js'), 'export {};\n');
    symlinkSync(path.join(root, 'outside.js'), path.join(root, 'tests/product/fixtures/escape.js'));
    assert.ok(fileFor('/fixtures/inside.js', root));
    assert.equal(fileFor('/fixtures/escape.js', root), null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('pageHtml imports only library and fixture entries', () => {
  assert.match(pageHtml(['/lib/material/divider/divider.js']), /import\("\/lib\/material\/divider\/divider\.js"\)/);
  for (const bad of [[], ['/fs/node_modules/.pnpm/x.js'], ['https://example.com/x.js'], ['/lib/material/x.js")'], ['/lib/material/<x>.js']]) {
    assert.equal(pageHtml(bad), null, JSON.stringify(bad));
  }
});

test('the handler serves a library module with its bare imports rewritten to the dependency store, and nothing else', () => {
  const handle = createHarnessHandler();
  const get = (p, method) => handle(new URL(p, ORIGIN), method);
  const res = get('/lib/material/divider/internal/divider.js');
  assert.equal(res.status, 200);
  assert.match(res.contentType, /^text\/javascript/);
  assert.match(res.body, /from "\/fs\/node_modules\/\.pnpm\/tslib@[^"]+\/tslib\.es6\.mjs"/);
  assert.match(res.body, /from '\/fs\/node_modules\/\.pnpm\/lit@3\.3\.3\/node_modules\/lit\/index\.js'/);
  assert.doesNotMatch(res.body, /from ['"](?:lit|tslib)['"]/);
  const dep = res.body.match(/'(\/fs\/[^']+lit\/index\.js)'/)[1];
  assert.equal(get(dep).status, 200);
  assert.equal(get('/page.html?entry=%2Flib%2Fmaterial%2Fdivider%2Fdivider.js').status, 200);
  assert.equal(get('/page.html?entry=%2Fother%2Fx.js').status, 400);
  assert.equal(get('/lib/material/../../package.json').status, 404);
  assert.equal(get('/lib/material/divider/divider.js', 'POST').status, 405);
  assert.equal(handle(new URL('https://example.com/lib/material/divider/divider.js')).status, 404);
});

test('the handler serves the pinned icon font, and every harness page declares it', async () => {
  const { PINNED_FONT } = await import('../../../scripts/site/pinned-asset.mjs');
  const handle = createHarnessHandler();
  const res = handle(new URL(ICON_FONT_URL, ORIGIN));
  assert.equal(ICON_FONT_URL, '/fonts/material-symbols-outlined.woff2');
  assert.equal(res.status, 200);
  assert.equal(res.contentType, 'font/woff2');
  assert.equal(res.body.length, PINNED_FONT.size);
  assert.equal(createHash('sha256').update(res.body).digest('hex'), PINNED_FONT.sha256);
  assert.equal(handle(new URL(ICON_FONT_URL, ORIGIN), 'POST').status, 405);
  // Nothing else under /fonts/, and no other file of the font package.
  for (const p of ['/fonts/material-symbols-rounded.woff2', '/fonts/', '/fonts/material-symbols-outlined.woff2/x']) assert.equal(handle(new URL(p, ORIGIN)).status, 404, p);
  assert.equal(ICON_FONT_FACE, "@font-face{font-family:'Material Symbols Outlined';font-style:normal;font-weight:100 700;"
    + `font-display:block;src:url(${ORIGIN}/fonts/material-symbols-outlined.woff2) format('woff2')}`);
  assert.ok(pageHtml(['/lib/material/divider/divider.js']).includes(`<style>${ICON_FONT_FACE}</style>`));
});

test('Google Fonts stylesheet requests get the pinned face for Material Symbols Outlined and nothing for any other family', () => {
  const css = family => googleFontsCss(`https://fonts.googleapis.com/css2?family=${family}`);
  assert.equal(css('Material+Symbols+Outlined:opsz,wght,FILL@20..48,100..700,0..1'), `${ICON_FONT_FACE}\n`);
  assert.equal(googleFontsCss('https://fonts.googleapis.com/icon?family=Material+Symbols+Outlined'), `${ICON_FONT_FACE}\n`);
  for (const other of ['Material+Symbols+Rounded:opsz,wght,FILL@20..48,100..700,0..1', 'Material+Symbols+Sharp', 'Roboto:wght@400', 'Material+Icons']) {
    assert.equal(css(other), '', other);
  }
});
