// The request handler for the differential product specs (token-diff.mjs, visual-diff.mjs). Playwright routes every request
// for ORIGIN to it (support/fixtures.mjs), so no server listens and no port is used. It serves the two libraries under
// test side by side, unbundled, as a browser loads ES modules:
//
//   /lib/material/<path>    node_modules/@material/web/<path>    (@material/web 2.5.0, the test-only devDependency)
//   /lib/substance/<path>   packages/substance/dist/<path>       (Substance's built output)
//   /fixtures/<path>        tests/product/fixtures/<path>        (negative-control fixtures; plain browser modules)
//   /fs/<path>              a dependency file under node_modules/.pnpm (what a bare import resolved to)
//   /page.html?entry=<url>  an empty page that imports each entry module (only /lib/ and /fixtures/ entries)
//   /fonts/material-symbols-outlined.woff2
//                           the pinned Material Symbols Outlined font (scripts/site/pinned-asset.mjs), the one font the
//                           docs site serves too: every harness page declares it, and fonts.googleapis.com requests for it
//                           are answered with it (support/fixtures.mjs), so both libraries draw the same real glyphs
//
// Relative imports stay relative. A bare import (lit, tslib, @charm-ux/core, ...) is rewritten to the /fs/ URL of the file
// that Node's package resolution finds from the importing file's real path, with the browser conditions (browser, import,
// module, default), so each library loads the dependency copies it is installed with. Nothing else is served: every
// request is resolved to a real path inside its tree, and a path that leaves it, is not a regular file or has another type
// is a 404.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { PINNED_FONT } from '../../../scripts/site/pinned-asset.mjs';
import { readPinnedFont } from '../../../scripts/sync.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
// A name under the reserved .test top-level domain (RFC 6761): it never resolves, so only the route can answer it.
export const ORIGIN = 'https://substance-harness.test';
export const CONDITIONS = Object.freeze(['browser', 'import', 'module', 'default']);
export const TREES = Object.freeze({
  '/lib/material/': 'node_modules/@material/web',
  '/lib/substance/': 'packages/substance/dist',
  '/fixtures/': 'tests/product/fixtures',
});
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript' };
// The icon font: its URL on ORIGIN, its family, and the @font-face rule that declares it (in every harness page, and in
// the stylesheet that stands in for Google Fonts' Material Symbols Outlined one).
export const ICON_FONT_URL = `/${PINNED_FONT.rel}`;
export const ICON_FONT_FAMILY = 'Material Symbols Outlined';
export const ICON_FONT_FACE = `@font-face{font-family:'${ICON_FONT_FAMILY}';font-style:normal;font-weight:100 700;font-display:block;`
  + `src:url(${ORIGIN}${ICON_FONT_URL}) format('woff2')}`;

// The stylesheet that answers a Google Fonts CSS request (support/fixtures.mjs routes fonts.googleapis.com here): the icon
// font's @font-face when Material Symbols Outlined is among the requested families, an empty stylesheet otherwise (no other
// font is served).
export function googleFontsCss(url) {
  const families = new URL(url).searchParams.getAll('family').map(f => f.split(':')[0].replaceAll('+', ' '));
  return families.includes(ICON_FONT_FAMILY) ? `${ICON_FONT_FACE}\n` : '';
}

export class ResolveError extends Error {}

// The target of a package `exports` entry under the given conditions (first matching key in object order), or null.
export function exportsTarget(target, conditions = CONDITIONS) {
  if (typeof target === 'string') return target;
  if (Array.isArray(target)) {
    for (const t of target) {
      const r = exportsTarget(t, conditions);
      if (r !== null) return r;
    }
    return null;
  }
  if (target && typeof target === 'object') {
    for (const [key, value] of Object.entries(target)) {
      if (!conditions.includes(key)) continue;
      const r = exportsTarget(value, conditions);
      if (r !== null) return r;
    }
  }
  return null;
}

// The package-relative file for `subpath` ('.' or './x') under the package's `exports` (exact keys, then the longest
// matching `*` pattern), or under `module`/`main` and the plain path when it has none. null when the package does not
// export it.
export function packageTarget(pkg, subpath, conditions = CONDITIONS) {
  const { exports } = pkg;
  if (exports === undefined || exports === null) {
    if (subpath === '.') return pkg.module ?? pkg.main ?? './index.js';
    return subpath;
  }
  const sugar = typeof exports === 'string' || Array.isArray(exports) || !Object.keys(exports).some(k => k.startsWith('.'));
  const map = sugar ? { '.': exports } : exports;
  if (Object.hasOwn(map, subpath)) return exportsTarget(map[subpath], conditions);
  let best = null;
  for (const key of Object.keys(map)) {
    const star = key.indexOf('*');
    if (star < 0 || key.indexOf('*', star + 1) >= 0) continue;
    const prefix = key.slice(0, star);
    const suffix = key.slice(star + 1);
    if (subpath.length >= key.length && subpath.startsWith(prefix) && subpath.endsWith(suffix)
      && (!best || prefix.length > best.prefix.length)) best = { key, prefix, suffix };
  }
  if (!best) return null;
  const target = exportsTarget(map[best.key], conditions);
  if (target === null) return null;
  return target.replaceAll('*', subpath.slice(best.prefix.length, subpath.length - best.suffix.length));
}

// Splits a bare specifier into its package name and subpath ('.' or './x'); null for anything that is not bare.
export function splitBare(specifier) {
  if (/^(?:\.{0,2}\/|[a-z][a-z0-9+.-]*:)/i.test(specifier) || specifier === '.' || specifier === '..') return null;
  const parts = specifier.split('/');
  const n = specifier.startsWith('@') ? 2 : 1;
  if (parts.length < n || parts.slice(0, n).some(p => !p) || (n === 2 && parts[0] === '@')) return null;
  const rest = parts.slice(n).join('/');
  return { name: parts.slice(0, n).join('/'), subpath: rest ? `./${rest}` : '.' };
}

// The real path of the file a bare `specifier` imported by `fromFile` resolves to (node_modules lookup upwards from the
// importing file's real directory, as Node does, then the package's exports). Throws ResolveError when it cannot be
// resolved to a file.
export function resolveBare(specifier, fromFile, conditions = CONDITIONS) {
  const bare = splitBare(specifier);
  if (!bare) throw new ResolveError(`not a bare specifier: ${specifier}`);
  let dir;
  try { dir = path.dirname(realpathSync(fromFile)); } catch { throw new ResolveError(`importer not found: ${specifier}`); }
  for (;;) {
    const pkgDir = path.join(dir, 'node_modules', bare.name);
    const manifest = path.join(pkgDir, 'package.json');
    if (existsSync(manifest)) {
      const target = packageTarget(JSON.parse(readFileSync(manifest, 'utf8')), bare.subpath, conditions);
      if (target === null || !target.startsWith('./')) throw new ResolveError(`not exported: ${specifier}`);
      const real = realpathSync(pkgDir);
      const file = realpathSync(path.join(real, target));
      if (!file.startsWith(real + path.sep) || !statSync(file).isFile()) throw new ResolveError(`outside its package: ${specifier}`);
      return file;
    }
    const up = path.dirname(dir);
    if (up === dir) throw new ResolveError(`not found: ${specifier}`);
    dir = up;
  }
}

// Rewrites every bare import specifier in `source` (static, re-export and dynamic imports, found by TypeScript's import
// scanner, so strings and comments are never touched) with `map(specifier)`. Other specifiers are left alone.
export function rewriteImports(source, map) {
  const { importedFiles } = ts.preProcessFile(source, true, true);
  const edits = [];
  for (const { fileName, pos } of importedFiles) {
    if (!splitBare(fileName)) continue;
    // The scanner reports the position of the opening quote.
    const quote = source[pos];
    if ((quote !== '"' && quote !== "'") || source.slice(pos + 1, pos + 1 + fileName.length) !== fileName
      || source[pos + 1 + fileName.length] !== quote) throw new ResolveError(`unexpected import position: ${fileName}`);
    edits.push({ start: pos + 1, end: pos + 1 + fileName.length, text: map(fileName) });
  }
  let out = source;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

// The real file for a request path, or null. Only regular .js/.mjs files strictly inside the request's tree are served.
export function fileFor(urlPath, root = ROOT) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  if (decoded.includes('\0') || decoded.split('/').some(s => s === '..' || s === '.')) return null;
  let base = null;
  let rel = null;
  for (const [prefix, tree] of Object.entries(TREES)) {
    if (decoded.startsWith(prefix)) { base = path.join(root, tree); rel = decoded.slice(prefix.length); }
  }
  if (decoded.startsWith('/fs/')) { base = path.join(root, 'node_modules', '.pnpm'); rel = decoded.slice('/fs/node_modules/.pnpm/'.length); }
  if (decoded.startsWith('/fs/') && !decoded.startsWith('/fs/node_modules/.pnpm/')) return null;
  if (base === null || !rel || !TYPES[path.extname(rel)]) return null;
  try {
    const realBase = realpathSync(base);
    const file = realpathSync(path.join(base, rel));
    if (!file.startsWith(realBase + path.sep) || !statSync(file).isFile()) return null;
    return file;
  } catch { return null; }
}

// The /fs/ URL of a real dependency file (inside the checkout's node_modules/.pnpm).
export function fsUrl(file, root = ROOT) {
  const store = realpathSync(path.join(root, 'node_modules', '.pnpm'));
  if (!file.startsWith(store + path.sep)) throw new ResolveError('dependency outside node_modules/.pnpm');
  return `/fs/node_modules/.pnpm/${path.relative(store, file).split(path.sep).join('/')}`;
}

// An empty standards-mode page that imports each entry and exposes the result as `window.harnessReady`.
export function pageHtml(entries) {
  if (!entries.length || entries.some(e => !Object.keys(TREES).some(p => e.startsWith(p)) || !/^[\w./@-]+$/.test(e))) return null;
  const imports = entries.map(e => `import(${JSON.stringify(e)})`).join(', ');
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>harness</title>'
    + `<style>${ICON_FONT_FACE}</style>`
    + `<script type="module">window.harnessReady = Promise.all([${imports}]).then(() => true);</script>`
    + '</head><body></body></html>\n';
}

// A handler for one worker: (url) -> { status, contentType, body }, for a URL on ORIGIN. Module text is cached per file.
export function createHarnessHandler({ root = ROOT } = {}) {
  const cache = new Map();
  let font;
  return (url, method = 'GET') => {
    const reply = (status, contentType, body) => ({ status, contentType, body });
    if (url.origin !== ORIGIN) return reply(404, 'text/plain', 'not found\n');
    if (method !== 'GET' && method !== 'HEAD') return reply(405, 'text/plain', 'method not allowed\n');
    if (url.pathname === '/page.html') {
      const html = pageHtml(url.searchParams.getAll('entry'));
      return html ? reply(200, 'text/html; charset=utf-8', html) : reply(400, 'text/plain', 'bad entry\n');
    }
    if (url.pathname === ICON_FONT_URL) {
      // Read once per worker; readPinnedFont throws unless the installed bytes are exactly the pinned font.
      font ??= readPinnedFont(root, 'root');
      return reply(200, 'font/woff2', font);
    }
    const file = fileFor(url.pathname, root);
    if (!file) return reply(404, 'text/plain', 'not found\n');
    try {
      let body = cache.get(file);
      if (body === undefined) {
        body = rewriteImports(readFileSync(file, 'utf8'), spec => fsUrl(resolveBare(spec, file), root));
        cache.set(file, body);
      }
      return reply(200, `${TYPES[path.extname(file)]}; charset=utf-8`, body);
    } catch {
      return reply(500, 'text/plain', 'unresolvable module\n');
    }
  };
}
