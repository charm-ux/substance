// Generates the contract inventories of @material/web 2.5.0 from the published package installed in
// node_modules/@material/web (the npm tarball's contents, never the upstream source repository):
//
//   inventory/tags.json            every custom element the non-labs modules define: tag, class, module, docs page
//   inventory/import-surface.json  every public module path the package publishes for import, with its export names
//   inventory/tokens.json          every public `var(--md-*, <fallback>)` the non-labs styles read, per component
//
//   node scripts/inventory/material-web.mjs check   (default) the committed files equal a fresh generation, byte for byte
//   node scripts/inventory/material-web.mjs write   regenerate the committed files
//
// The installed package must be exactly @material/web 2.5.0; anything unexpected in it (an unparsed export form, an
// interpolated or escaped stylesheet, a stylesheet no component uses, a tag the manifest disagrees with) fails closed.
// Output is deterministic: keys and arrays sorted (code-point order), two-space JSON with a trailing newline, no
// timestamps and no paths outside the package. The one ordered array is a component's `stylesheets`, kept in the
// cascade order of the element's `styles` array, because that order is part of the behaviour.
//
// The inventories are derived data from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC).
import { lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE = '@material/web';
export const VERSION = '2.5.0';
export const SOURCE = `${PACKAGE} ${VERSION}`;
export const LICENSE = 'Apache-2.0';
export const FILES = Object.freeze({
  tags: 'inventory/tags.json',
  importSurface: 'inventory/import-surface.json',
  tokens: 'inventory/tokens.json',
});
export const FALLBACK_RULE = 'The fallback is the text between the comma after the custom property name and the var() '
  + 'call\'s closing parenthesis, normalised only by whitespace: leading and trailing whitespace is removed and each run '
  + 'of whitespace outside a quoted string becomes one space. A var() without a fallback records null. A name that a '
  + 'component\'s stylesheets read with more than one fallback records the sorted array of its distinct fallbacks.';

// Spec section 3: the Material docs page (docs/components/<page>.md) each module directory belongs to. The field tags
// have no page of their own (select and text-field use them).
export const PAGES = Object.freeze({
  button: 'button', checkbox: 'checkbox', chips: 'chip', dialog: 'dialog', divider: 'divider', elevation: 'elevation',
  fab: 'fab', field: null, focus: 'focus-ring', icon: 'icon', iconbutton: 'icon-button', list: 'list', menu: 'menu',
  progress: 'progress', radio: 'radio', ripple: 'ripple', select: 'select', slider: 'slider', switch: 'switch',
  tabs: 'tabs', textfield: 'text-field',
});

// Spec section 3.1: public modules are the published .js files outside these directories (`internal/` at any depth),
// plus the published top-level `testing/` modules.
const PRIVATE_TOP = new Set(['labs', 'testing', 'tokens', 'sass', 'migrations']);
const NOT_STYLES_TOP = new Set(['labs', 'tokens', 'sass']); // test-only and unpublished-surface stylesheets

const root = fileURLToPath(new URL('../../', import.meta.url));

const fail = message => { throw new Error(`inventory: ${message}`); };
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The installed package directory, after checking it is exactly @material/web 2.5.0. */
export function packageDir(repoRoot = root) {
  const dir = path.join(repoRoot, 'node_modules', ...PACKAGE.split('/'));
  let pkg;
  try { pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch { fail('package-missing'); }
  if (pkg.name !== PACKAGE || pkg.version !== VERSION) fail('package-version');
  return realpathSync(dir);
}

/** Every regular file in the package, as sorted posix paths relative to it. Symlinks and special files fail. */
export function listFiles(dir) {
  const out = [];
  const walk = rel => {
    for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (child === 'node_modules') continue;
      const stat = lstatSync(path.join(dir, child));
      if (stat.isDirectory()) walk(child);
      else if (stat.isFile()) out.push(child);
      else fail(`unexpected-file-type ${child}`);
    }
  };
  walk('');
  return out.sort(byCodePoint);
}

// ---------------------------------------------------------------------------------------------------------------------
// Export names. tsc emits one top-level statement per line, starting at column 0, so a line beginning with `export` is
// an export statement. Every form is recognised explicitly; anything else fails.

const IDENT = '[A-Za-z_$][A-Za-z0-9_$]*';
const DECLARATION = new RegExp(`^export\\s+(?:declare\\s+)?(?:abstract\\s+)?(?:async\\s+)?`
  + `(?:const|let|var|class|function\\s*\\*?|interface|type|enum|namespace)\\s+(${IDENT})`);

/** The export statements of a module's source, each as one string from `export` to its end. */
function exportStatements(source, file) {
  const lines = source.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^export\b/.test(lines[i])) continue;
    let text = lines[i];
    if (/^export\s*(?:type\s*)?\{/.test(text)) {
      while (!text.includes('}')) {
        if (++i >= lines.length) fail(`unterminated-export ${file}`);
        text += `\n${lines[i]}`;
      }
    }
    out.push(text);
  }
  return out;
}

/**
 * The export names of one module, following re-exports into relative modules. `declarations` reads the module's .d.ts
 * (type exports included) instead of its .js.
 */
export function exportNames(dir, rel, { declarations = false } = {}) {
  return [...exportBindings(dir, rel, declarations, [])].map(([name]) => name).sort(byCodePoint);
}

/**
 * A module's exports as name -> origin (`<file>#<local name>` of the binding it finally resolves to), so that two star
 * re-exports of one binding through different paths are not ambiguous. A name two star exports bind differently fails.
 */
function exportBindings(dir, rel, declarations, stack) {
  const file = declarations ? rel.replace(/\.js$/, '.d.ts') : rel;
  if (stack.includes(file)) fail(`export-cycle ${file}`);
  stack = [...stack, file];
  let source;
  try { source = readFileSync(path.join(dir, file), 'utf8'); } catch { fail(`module-missing ${file}`); }
  const own = new Map();
  const star = new Map();
  const target = spec => {
    if (!/^\.\.?\//.test(spec) || !spec.endsWith('.js')) fail(`non-relative-export ${file} ${spec}`);
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
    if (resolved.startsWith('../')) fail(`export-outside-package ${file}`);
    return resolved;
  };
  const add = (name, origin) => {
    // Overloads and merged declarations repeat one binding; two different bindings under one name fail.
    if (own.has(name) && own.get(name) !== origin) fail(`duplicate-export ${file} ${name}`);
    own.set(name, origin);
  };
  for (const statement of exportStatements(source, file)) {
    let m;
    if ((m = statement.match(/^export\s*(?:type\s*)?\{([^}]*)\}\s*(?:from\s*(['"])([^'"]+)\2)?\s*;\s*(?:\/\/.*)?$/))) {
      const from = m[3] ? exportBindings(dir, target(m[3]), declarations, stack) : null;
      for (const raw of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
        const n = raw.replace(/^type\s+/, '').match(new RegExp(`^(${IDENT}|default)(?:\\s+as\\s+(${IDENT}|default))?$`));
        if (!n) fail(`unparsed-export ${file}`);
        const origin = from ? from.get(n[1]) ?? fail(`unresolved-export ${file} ${n[1]}`) : `${file}#${n[1]}`;
        add(n[2] ?? n[1], origin);
      }
    } else if ((m = statement.match(new RegExp(`^export\\s*\\*\\s*as\\s+(${IDENT})\\s+from\\s*(['"])([^'"]+)\\2\\s*;$`)))) {
      add(m[1], `${target(m[3])}#*`);
    } else if ((m = statement.match(/^export\s*\*\s*from\s*(['"])([^'"]+)\1\s*;$/))) {
      for (const [name, origin] of exportBindings(dir, target(m[2]), declarations, stack)) {
        if (name === 'default') continue;
        if (star.has(name) && star.get(name) !== origin) fail(`ambiguous-star-export ${file} ${name}`);
        star.set(name, origin);
      }
    } else if (/^export\s+default\b/.test(statement)) {
      add('default', `${file}#default`);
    } else if ((m = statement.match(DECLARATION))) {
      add(m[1], `${file}#${m[1]}`);
    } else {
      fail(`unparsed-export ${file}`);
    }
  }
  for (const [name, origin] of star) if (!own.has(name)) own.set(name, origin);
  return own;
}

// ---------------------------------------------------------------------------------------------------------------------
// Stylesheets and tokens.

/** The CSS text a compiled `*.cssresult.js` module exports, checked against its `.css` sibling. */
export function stylesheetText(dir, rel) {
  const js = readFileSync(path.join(dir, rel), 'utf8');
  const m = js.match(/\nexport const styles = css `([^`]*)`;\nexport default styles\.styleSheet;\n/);
  if (!m) fail(`unparsed-stylesheet ${rel}`);
  const text = m[1];
  if (text.includes('${') || text.includes('\\')) fail(`interpolated-stylesheet ${rel}`);
  const cssRel = rel.replace(/\.cssresult\.js$/, '.css');
  let css;
  try { css = readFileSync(path.join(dir, cssRel), 'utf8'); } catch { fail(`stylesheet-css-missing ${cssRel}`); }
  const mapComment = `/*# sourceMappingURL=${path.posix.basename(cssRel)}.map */\n`;
  if (!css.endsWith(mapComment) || `${css.slice(0, -mapComment.length)}\n` !== text) fail(`stylesheet-mismatch ${rel}`);
  return text;
}

/** Whitespace-only normalisation of a fallback (see FALLBACK_RULE). */
export function normaliseFallback(text) {
  let out = '';
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      out += c;
      if (c === quote) quote = null;
    } else if (c === '"' || c === '\'') {
      quote = c;
      out += c;
    } else if (/\s/.test(c)) {
      if (!out.endsWith(' ')) out += ' ';
    } else {
      out += c;
    }
  }
  if (quote) fail('unterminated-string');
  return out.trim();
}

/** Every `var(--name[, fallback])` in a CSS text, nested ones included, in source order: [name, fallback|null]. */
export function varReads(css) {
  const reads = [];
  const re = /\bvar\(/g; // a var() call (word boundary: not the tail of another identifier)
  let m;
  while ((m = re.exec(css))) {
    let i = m.index + 4;
    while (/\s/.test(css[i] ?? '')) i++;
    const name = css.slice(i).match(/^--[A-Za-z0-9_-]+/);
    if (!name) fail('unparsed-var');
    i += name[0].length;
    while (/\s/.test(css[i] ?? '')) i++;
    if (css[i] === ')') { reads.push([name[0], null]); continue; }
    if (css[i] !== ',') fail('unparsed-var');
    const start = ++i;
    let depth = 0;
    let quote = null;
    for (; i < css.length; i++) {
      const c = css[i];
      if (quote) { if (c === quote) quote = null; continue; }
      if (c === '"' || c === '\'') quote = c;
      else if (c === '(') depth++;
      else if (c === ')') { if (depth === 0) break; depth--; }
    }
    if (i >= css.length) fail('unterminated-var');
    reads.push([name[0], normaliseFallback(css.slice(start, i))]);
  }
  return reads;
}

/**
 * The public `--md-*` tokens a list of stylesheets reads: name -> fallback, or a sorted array of the distinct fallbacks
 * when the stylesheets read one name with more than one (null, for a read without a fallback, sorts first).
 */
function tokensOf(dir, stylesheets) {
  const tokens = new Map();
  for (const rel of stylesheets) {
    for (const [name, fallback] of varReads(stylesheetText(dir, rel))) {
      if (!name.startsWith('--md-')) continue; // private --_* properties and anything else are not tokens
      if (!tokens.has(name)) tokens.set(name, new Set());
      tokens.get(name).add(fallback);
    }
  }
  const order = (a, b) => (a === null ? -1 : b === null ? 1 : byCodePoint(a, b));
  return Object.fromEntries([...tokens].sort(([a], [b]) => byCodePoint(a, b))
    .map(([name, set]) => [name, set.size === 1 ? [...set][0] : [...set].sort(order)]));
}

/** The stylesheet modules a component module assigns to its element's `styles`, in cascade order. */
function componentStylesheets(dir, rel, className, source) {
  const imports = new Map();
  const importRe = /^import \{ styles(?: as (\w+))? \} from '([^']+\.cssresult\.js)';$/gm;
  let m;
  while ((m = importRe.exec(source))) {
    imports.set(m[1] ?? 'styles', path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[2])));
  }
  const assigned = [...source.matchAll(new RegExp(`^${className}\\.styles = (\\[[^\\]]*\\]);$`, 'gm'))];
  if (assigned.length !== 1) fail(`unparsed-styles ${rel}`);
  const names = assigned[0][1].slice(1, -1).split(',').map(s => s.trim()).filter(Boolean);
  return names.map(n => imports.get(n) ?? fail(`unresolved-styles ${rel} ${n}`));
}

// ---------------------------------------------------------------------------------------------------------------------

/** The tags the custom elements manifest declares in non-labs modules: tag -> [class, module]. */
function manifestTags(dir) {
  const manifest = JSON.parse(readFileSync(path.join(dir, 'custom-elements.json'), 'utf8'));
  const out = new Map();
  for (const mod of manifest.modules) {
    if (mod.path.startsWith('labs/')) continue;
    for (const e of mod.exports ?? []) {
      if (e.kind !== 'custom-element-definition') continue;
      if (out.has(e.name)) fail(`manifest-duplicate-tag ${e.name}`);
      out.set(e.name, [e.declaration?.name, mod.path]);
    }
  }
  return out;
}

/** Builds the three inventories from the installed package. */
export function buildInventories(repoRoot = root) {
  const dir = packageDir(repoRoot);
  const files = listFiles(dir);
  const header = { source: SOURCE, license: LICENSE };

  // Tags: every customElement()/customElements.define() in a non-labs module.
  const tags = [];
  const tagStyles = new Map();
  for (const rel of files) {
    if (!rel.endsWith('.js') || rel.startsWith('labs/')) continue;
    const source = readFileSync(path.join(dir, rel), 'utf8');
    if (!/customElement\(|customElements\.define\(/.test(source)) continue;
    const defs = [...source.matchAll(/^(\w+) = __decorate\(\[\n\s+customElement\('([a-z][a-z0-9-]*)'\)\n\], \1\);$/gm)];
    if (defs.length !== 1 || source.match(/customElement\(/g)?.length !== 1 || /customElements\.define\(/.test(source)) {
      fail(`unparsed-definition ${rel}`); // exactly one @customElement decorator, no other definition
    }
    const [, className, tag] = defs[0];
    if (!new RegExp(`^let ${className} = class ${className} extends \\w+ \\{$`, 'm').test(source)) fail(`unparsed-class ${rel}`);
    if (!exportNames(dir, rel).includes(className)) fail(`class-not-exported ${rel}`);
    const top = rel.split('/')[0];
    if (!Object.hasOwn(PAGES, top)) fail(`unknown-page ${rel}`);
    tags.push({ tag, class: className, module: rel, page: PAGES[top] });
    tagStyles.set(tag, componentStylesheets(dir, rel, className, source));
  }
  tags.sort((a, b) => byCodePoint(a.tag, b.tag));
  if (new Set(tags.map(t => t.tag)).size !== tags.length) fail('duplicate-tag');
  const manifest = manifestTags(dir);
  if (manifest.size !== tags.length
    || tags.some(t => JSON.stringify(manifest.get(t.tag)) !== JSON.stringify([t.class, t.module]))) {
    fail('manifest-disagrees');
  }

  // Import surface: public modules and the published top-level testing/ modules, with runtime and declared exports.
  const modules = {};
  for (const rel of files) {
    if (!rel.endsWith('.js')) continue;
    const parts = rel.split('/');
    const isPublic = !PRIVATE_TOP.has(parts[0]) && !parts.includes('internal');
    const isTesting = parts[0] === 'testing' && parts.length === 2;
    if (!isPublic && !isTesting) continue;
    const runtime = exportNames(dir, rel);
    const declared = exportNames(dir, rel, { declarations: true });
    const entry = { exports: runtime };
    if (JSON.stringify(runtime) !== JSON.stringify(declared)) {
      entry.declarationExports = declared;
      entry.declarationsDiffer = true;
    }
    modules[rel] = entry;
  }

  // Tokens: per component, from the stylesheets its element uses, keyed by the tag without its `md-` prefix (a stable
  // key: `divider`, `filled-button`); plus the typography style module, which belongs to no element. Every non-labs
  // stylesheet must be used by one of them.
  const components = {};
  const used = new Set();
  for (const t of tags) {
    const stylesheets = tagStyles.get(t.tag);
    stylesheets.forEach(s => used.add(s));
    if (!t.tag.startsWith('md-')) fail(`unprefixed-tag ${t.tag}`);
    components[t.tag.slice(3)] = { tag: t.tag, module: t.module, stylesheets, tokens: tokensOf(dir, stylesheets) };
  }
  const styleModules = {};
  for (const rel of Object.keys(modules)) {
    if (tags.some(t => t.module === rel) || rel.endsWith('.cssresult.js')) continue;
    const source = readFileSync(path.join(dir, rel), 'utf8');
    const stylesheets = [...source.matchAll(/^export \* from '(\.\/[^']+\.cssresult\.js)';$/gm)]
      .map(m => path.posix.join(path.posix.dirname(rel), m[1]));
    if (!stylesheets.length) continue;
    stylesheets.forEach(s => used.add(s));
    styleModules[rel] = { stylesheets, tokens: tokensOf(dir, stylesheets) };
  }
  for (const rel of files) {
    if (rel.endsWith('.cssresult.js') && !NOT_STYLES_TOP.has(rel.split('/')[0]) && !used.has(rel)) {
      fail(`unused-stylesheet ${rel}`);
    }
  }
  const names = new Set([...Object.values(components), ...Object.values(styleModules)]
    .flatMap(g => Object.keys(g.tokens)));

  return {
    tags: { ...header, count: tags.length, tags },
    importSurface: { ...header, count: Object.keys(modules).length, modules },
    tokens: { ...header, fallbackRule: FALLBACK_RULE, distinctNames: names.size, components, styleModules },
  };
}

/** Canonical JSON: object keys sorted by code point (arrays keep their order), two-space indent, trailing newline. */
export function serialize(value) {
  const sort = v => (Array.isArray(v) ? v.map(sort)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort(byCodePoint).map(k => [k, sort(v[k])]))
      : v);
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/** The three files' expected contents: [relative path, text]. */
export function generate(repoRoot = root) {
  const inv = buildInventories(repoRoot);
  return Object.entries(FILES).map(([key, rel]) => [rel, serialize(inv[key])]);
}

/** Paths of committed inventories that differ from a fresh generation (missing counts as different). */
export function stale(repoRoot = root) {
  return generate(repoRoot).filter(([rel, text]) => {
    try { return readFileSync(path.join(repoRoot, rel), 'utf8') !== text; } catch { return true; }
  }).map(([rel]) => rel);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const mode = process.argv[2] ?? 'check';
    if (process.argv.length > 3 || !['check', 'write'].includes(mode)) fail('usage: material-web.mjs [check|write]');
    if (mode === 'write') {
      for (const [rel, text] of generate()) writeFileSync(path.join(root, rel), text);
      process.stdout.write(`inventory: wrote ${Object.values(FILES).join(', ')} from ${SOURCE}\n`);
    } else {
      const bad = stale();
      if (bad.length) {
        process.stderr.write(`inventory: stale ${bad.join(', ')}; run node scripts/inventory/material-web.mjs write\n`);
        process.exitCode = 1;
      } else {
        process.stdout.write(`inventory: ${Object.values(FILES).length} files match ${SOURCE}\n`);
      }
    }
  } catch (error) {
    process.stderr.write(`${error.message.startsWith('inventory:') ? error.message : 'inventory: failure'}\n`);
    process.exitCode = 2;
  }
}
