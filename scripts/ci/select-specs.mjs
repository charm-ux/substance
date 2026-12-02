// Which product specs a pull request's full CI run needs. The changed paths are mapped, through the component map
// (tests/product/components.json) and the import graph, to the specs that can observe them; anything not claimed by
// exactly one component, and any path this file does not know, selects every spec. Only a full pull request run uses a
// selection: the merge queue, which tests exactly the commit that lands on main, always runs every spec, and so does
// every run when this script is missing or fails. The build, the upstream gates, verify, security and site jobs always
// run in full; only the browser shards narrow.
//
//   node scripts/ci/select-specs.mjs --base <sha> --head <sha> --out <file>
//
// runs in the head checkout (the current directory) from the base commit's copy of this file (product.yml), so a pull
// request cannot change the rules that select its own specs. It prints one bounded line per changed path with its
// effect and reason, then the selection, and writes { all, specs } to <file>. Any failure writes { all: true }.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const SRC = 'packages/substance/src/';
const PRODUCT = 'tests/product/';
const NAME = /^[a-z][a-z0-9-]*$/;

// The component map: component (spec prefix and docs name) -> the Substance sources its spec and diff files load,
// directly or through the docs examples they render: a source directory (every module in it), or one module path
// without `.js`. It is data in the head commit, so a pull request adding a component adds its entry; it is closed
// (every product spec belongs to exactly one component or to ALWAYS) and exact (the entries are what the component's
// spec files load), which tests/ci/select-specs.test.mjs checks and this script checks again before it narrows anything.
export const MAP_FILE = `${PRODUCT}components.json`;

// Run in every selection: the built docs site (every component's page and the registration files are in it), the icon
// font every harness page uses, and the token differential's per-test budget. They also keep each shard above
// verify:product's minimum test count, so a selection with no component still runs one shard per engine.
export const ALWAYS = Object.freeze(['docs-site.spec.mjs', 'icon-font.spec.mjs', 'token-budget.spec.mjs']);

// Read by no product spec, by nothing a component spec loads, and by no source (tests/ci/select-specs.test.mjs proves it
// for every file under tests/product/, packages/substance/src/ and the docs package). Their own checks run in the verify,
// security and upstream jobs, which every run has in full. `.changeset/config.json` is not here: it is unknown, so ALL.
export const NEUTRAL = Object.freeze([
  /^\.changeset\/[^/]+\.md$/,
  /^tests\/api\//,
  /^tests\/upstream\//,
  /^tests\/product\/events\.json$/,
  /^provenance\.json$/,
]);

// Registration files. Product specs load each component module by its own path, unbundled (/lib/substance/<dir>/
// <module>.js, tests/product/support/serve.mjs), never these, so no component spec can observe them; only the built
// docs site can, and docs-site.spec.mjs is in every selection.
export const REGISTRATION = Object.freeze([
  'packages/substance/src/all.ts',
  'packages/substance/src/common.ts',
  'packages/docs/pages/index.ts',
]);

// The Custom Elements Manifest configuration is a registration file only while it writes nothing but
// custom-elements.json (at the package root, outside the dist tree the specs load), which no product spec reads: its
// imports must be exactly these plugins, used without output options, and it may not write files or start processes.
// tests/ci/select-specs.test.mjs runs the analyzer with it and requires custom-elements.json to be its only output.
// Anything else (a React-wrapper plugin writing dist/react, an output directory, a file write) makes it ALL.
export const CEM_CONFIG = 'packages/substance/custom-elements-manifest.config.mjs';
export const CEM_IMPORTS = Object.freeze(['@wc-toolkit/cem-sorter', '@wc-toolkit/type-parser', 'custom-elements-manifest-inheritance', 'node:module']);
const CEM_OUTPUT_KEYS = new Set(['outdir', 'outDir', 'outFile', 'fileName', 'outputPath', 'usedByPlugin']);
const CEM_FORBIDDEN = new Set(['writeFile', 'writeFileSync', 'appendFile', 'appendFileSync', 'mkdir', 'mkdirSync', 'mkdtemp',
  'mkdtempSync', 'createWriteStream', 'copyFile', 'copyFileSync', 'cp', 'cpSync', 'rename', 'renameSync', 'symlink',
  'symlinkSync', 'link', 'linkSync', 'spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork',
  'process', 'eval', 'Function', 'globalThis', 'Deno', 'Bun']);

// Shared by every component: always every spec, except an added source file (see select).
export const SHARED = Object.freeze([
  /^packages\/substance\/src\/(internal|labs|testing)\//,
  /^inventory\//,
  /^tests\/product\/support\//,
  /^tests\/product\/playwright\.config\.mjs$/,
]);

const specFiles = root => readdirSync(path.join(root, PRODUCT)).filter(f => f.endsWith('.spec.mjs')).sort();

// The map, validated: component names, and entries that are a source directory or a module path under it.
export function parseMap(text) {
  const map = JSON.parse(text);
  if (map === null || typeof map !== 'object' || Array.isArray(map)) throw new Error('map');
  for (const [name, entries] of Object.entries(map)) {
    if (!NAME.test(name) || !Array.isArray(entries) || entries.length === 0) throw new Error('map');
    if (!entries.every(e => typeof e === 'string' && /^[a-z][a-z0-9-]*(?:\/[a-z][a-z0-9-]*)*$/.test(e))) throw new Error('map');
    if (new Set(entries).size !== entries.length) throw new Error('map');
  }
  return Object.freeze(map);
}

// The component a product file name belongs to (`<component>.<kind>.spec.mjs` or `<component>.diff.mjs`), or null.
export function componentOf(file, map) {
  const m = /^([a-z][a-z0-9-]*)\.(?:[a-z]+\.spec|diff)\.mjs$/.exec(file);
  return m && Object.hasOwn(map, m[1]) ? m[1] : null;
}

const productFilesOf = (root, map, component) => readdirSync(path.join(root, PRODUCT)).filter(f => componentOf(f, map) === component);

// Relative imports of a source or spec file, resolved to repository paths (`.js` specifiers name the `.ts` source).
function importsOf(root, file) {
  const { importedFiles } = ts.preProcessFile(readFileSync(path.join(root, file), 'utf8'), true, true);
  const out = [];
  for (const { fileName } of importedFiles) {
    if (!fileName.startsWith('.')) continue;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), fileName));
    const source = target.replace(/\.js$/, '.ts');
    out.push(existsSync(path.join(root, source)) ? source : target);
  }
  return out;
}

const walk = (root, dir) => readdirSync(path.join(root, dir)).flatMap(name => {
  const rel = `${dir}/${name}`;
  return statSync(path.join(root, rel)).isDirectory() ? walk(root, rel) : [rel];
});

// Every file a component's specs can load: its spec and diff files, what they import (the docs examples, the support
// files), and the Substance sources of its map entries with everything they import.
export function closureOf(root, map, component) {
  const seen = new Set();
  const queue = productFilesOf(root, map, component).map(f => PRODUCT + f);
  for (const entry of map[component]) {
    if (entry.includes('/')) queue.push(`${SRC}${entry}.ts`);
    else if (existsSync(path.join(root, SRC + entry))) queue.push(...walk(root, SRC + entry).filter(f => f.endsWith('.ts')));
  }
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file) || !existsSync(path.join(root, file))) continue;
    seen.add(file);
    if (/\.(m?js|ts)$/.test(file)) queue.push(...importsOf(root, file));
  }
  return seen;
}

// The Substance sources a component's spec and diff files load: `${SUBSTANCE}chips/...`, '/lib/substance/chips/...' or
// a template with another base (`${lib}list/list.js`, which may be either library), but not `${MATERIAL}...`. A literal
// module path gives that module (`list/list`); a path that goes on with a template (`${SUBSTANCE}chips/${m}.js`) gives its
// directory (`chips`).
export function loadedSources(root, map, component) {
  const dirs = new Set(readdirSync(path.join(root, SRC)).filter(d => statSync(path.join(root, SRC + d)).isDirectory()));
  const found = new Set();
  for (const f of productFilesOf(root, map, component)) {
    const text = readFileSync(path.join(root, PRODUCT + f), 'utf8');
    for (const m of text.matchAll(/(?:\$\{([A-Za-z_][\w.]*)\}|\/lib\/substance\/)([a-z][a-z0-9-]*)\/([^'"`\s]*)/g)) {
      if (m[1] === 'MATERIAL' || !dirs.has(m[2])) continue;
      found.add(/^[a-z0-9/-]+\.js$/.test(m[3]) ? `${m[2]}/${m[3].slice(0, -3)}` : m[2]);
    }
  }
  return found;
}

// Whether a map entry covers a loaded source (the directory itself, a module in it, or the module).
export const covers = (entry, source) => entry === source || source.startsWith(`${entry}/`);

// Problems that make the map unusable for this tree: a product spec of no component, a component whose specs load a
// source its entries do not cover. Empty when the map is closed and covers every load.
export function mapProblems(root, map) {
  const problems = [];
  for (const f of specFiles(root)) if (!ALWAYS.includes(f) && !componentOf(f, map)) problems.push(`${f}: no component`);
  for (const c of Object.keys(map)) {
    for (const s of loadedSources(root, map, c)) if (!map[c].some(e => covers(e, s))) problems.push(`${c}: loads ${s}, not in its entries`);
  }
  return problems;
}

// Whether the Custom Elements Manifest configuration writes nothing but custom-elements.json (see CEM_CONFIG).
export function cemWritesOnlyManifest(text) {
  let ok = true;
  let sf;
  try { sf = ts.createSourceFile('config.mjs', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS); } catch { return false; }
  if (sf.parseDiagnostics?.length) return false;
  const imports = new Set();
  const visit = node => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      if (!ts.isStringLiteral(node.moduleSpecifier)) ok = false;
      else imports.add(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) ok = false;
      // A require may only read a manifest (the core package's, which the inheritance plugin resolves from).
      if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
        const arg = node.arguments[0];
        const tail = arg && (ts.isStringLiteralLike(arg) ? arg.text : ts.isTemplateExpression(arg) ? arg.templateSpans.at(-1)?.literal.text : null);
        if (node.arguments.length !== 1 || typeof tail !== 'string' || !tail.endsWith('/custom-elements.json')) ok = false;
      }
    }
    if (ts.isImportEqualsDeclaration(node)) ok = false;
    // `createRequire` only makes the `require` above, and `require` is only declared or called (never passed on).
    if (ts.isIdentifier(node) && node.text === 'createRequire' && !ts.isImportSpecifier(node.parent)) {
      const call = node.parent;
      const declared = ts.isCallExpression(call) && call.expression === node && ts.isVariableDeclaration(call.parent)
        && ts.isIdentifier(call.parent.name) && call.parent.name.text === 'require';
      if (!declared) ok = false;
    }
    if (ts.isIdentifier(node) && node.text === 'require') {
      const parent = node.parent;
      if (!(ts.isVariableDeclaration(parent) && parent.name === node) && !(ts.isCallExpression(parent) && parent.expression === node)) ok = false;
    }
    if ((ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) && CEM_FORBIDDEN.has(node.text)) ok = false;
    if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && node.name
      && (ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name)) && CEM_OUTPUT_KEYS.has(node.name.text)) ok = false;
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return ok && [...imports].every(i => CEM_IMPORTS.includes(i));
}

// The changed paths' effect. `changed` lists { path, status } (git's A, M or D; a rename is a deletion and an addition);
// `root` is the head checkout; `readBase(path)` returns a file's base content or throws; `readHead(path)` its head
// content (by default from `root`).
export function select({ root, changed, readBase, readHead = p => readFileSync(path.join(root, p), 'utf8') }) {
  const reasons = [];
  const everything = reason => ({ all: true, specs: specFiles(root), reasons: [...reasons, { path: '(selection)', effect: 'all', reason }] });
  if (changed.length === 0) return everything('no changed paths could be listed');
  let map;
  try { map = parseMap(readHead(MAP_FILE)); } catch { return everything(`${MAP_FILE} is missing or invalid`); }
  const problems = mapProblems(root, map);
  if (problems.length) return everything(`the component map does not match the specs (${problems.slice(0, 3).join('; ')})`);
  // The head's map may only add entries to the base's: a changed, reordered or removed base entry selects every spec.
  let added;
  try { added = mapAdditions(map, readBase(MAP_FILE)); } catch { added = null; }
  if (!added) return everything(`${MAP_FILE} changes, reorders or removes an entry of the base's, or the base has none`);
  const isNew = new Set(added);
  const components = Object.keys(map);
  const closures = new Map(components.map(c => [c, closureOf(root, map, c)]));
  const claimed = new Set();
  let all = false;
  const none = (p, why) => reasons.push({ path: p, effect: 'none', reason: why });
  const every = (p, why) => { all = true; reasons.push({ path: p, effect: 'all', reason: why }); };
  // `fresh`: the claimed content is new in this change (an added file, or an entry whose key the base does not have). A
  // component new to the map may claim only fresh content; anything else it claims is in the base and selects every spec.
  const one = (p, list, why, fresh) => {
    const unique = [...new Set(list)];
    if (unique.length !== 1) every(p, `${why}: claimed by ${unique.length ? unique.join(', ') : 'no component'}`);
    else if (isNew.has(unique[0]) && !fresh) every(p, `${why}: claimed by ${unique[0]}, new to the map, but in the base`);
    else { claimed.add(unique[0]); reasons.push({ path: p, effect: unique[0], reason: why }); }
  };
  const reaching = p => components.filter(c => closures.get(c).has(p));
  // The components whose spec or diff files name the fixture file (`/fixtures/<name>`).
  const fixtureUsers = name => {
    const named = new RegExp(`(?<![A-Za-z0-9_.-])${name.replaceAll('.', '\\.')}(?![A-Za-z0-9_.-])`);
    return components.filter(c => productFilesOf(root, map, c).some(f => named.test(readFileSync(path.join(root, PRODUCT + f), 'utf8'))));
  };
  for (const { path: p, status } of changed) {
    const inProduct = p.startsWith(PRODUCT) && !p.slice(PRODUCT.length).includes('/') ? p.slice(PRODUCT.length) : null;
    const addedSource = status === 'A' && p.startsWith(SRC) && p.endsWith('.ts');
    let m;
    if (NEUTRAL.some(r => r.test(p))) none(p, 'read by no product spec');
    else if (REGISTRATION.includes(p)) none(p, 'registration: specs load modules by path; docs-site runs');
    else if (p === CEM_CONFIG) {
      if (status !== 'D' && cemWritesOnlyManifest(readHead(p))) none(p, 'registration: writes only custom-elements.json, which no product spec reads');
      else every(p, 'the manifest configuration may write more than custom-elements.json');
    } else if (p === MAP_FILE) one(p, added, 'new map entries of these components', true);
    else if (SHARED.some(r => r.test(p)) && !addedSource) every(p, 'shared by every component');
    else if (status === 'D') every(p, 'deleted');
    else if (inProduct && ALWAYS.includes(inProduct)) none(p, 'an always-run spec');
    else if (inProduct && componentOf(inProduct, map)) one(p, [componentOf(inProduct, map)], 'the component\'s spec file', status === 'A');
    else if ((m = /^tests\/product\/fixtures\/([a-z0-9-]+\.js)$/.exec(p))) one(p, fixtureUsers(m[1]), 'a fixture named by spec files', status === 'A');
    else if ((m = /^packages\/docs\/(?:pages\/components|src\/examples)\/([a-z][a-z0-9-]*)\.ts$/.exec(p))) {
      one(p, [...(Object.hasOwn(map, m[1]) ? [m[1]] : []), ...reaching(p)], 'the component\'s docs page or examples', status === 'A');
    } else if (p === `${PRODUCT}visual-diff.config.json`) {
      const { pages, fresh } = visualConfigPages(map, readHead(p), readBase, status);
      one(p, pages, 'visual tolerances of these pages', fresh);
    // An added source file (also under a shared directory) can change only the modules that import it.
    } else if (p.startsWith(SRC) && p.endsWith('.ts')) one(p, reaching(p), `${addedSource ? 'added; ' : ''}reached from these components' specs`, addedSource);
    else every(p, 'not known to the selector');
  }
  const specs = all ? specFiles(root) : specFiles(root).filter(f => ALWAYS.includes(f) || claimed.has(componentOf(f, map)));
  return { all, specs, reasons };
}

// The keys the head's map adds to the base's (`baseText`), or null unless every base entry is in the head unchanged: the
// same key, the same entries in the same order, and the base's keys in the same order among the head's.
export function mapAdditions(map, baseText) {
  let base;
  try { base = parseMap(baseText); } catch { return null; }
  const baseKeys = Object.keys(base);
  const kept = Object.keys(map).filter(k => Object.hasOwn(base, k));
  if (kept.length !== baseKeys.length || kept.some((k, i) => k !== baseKeys[i])) return null;
  if (baseKeys.some(k => JSON.stringify(map[k]) !== JSON.stringify(base[k]))) return null;
  return Object.keys(map).filter(k => !Object.hasOwn(base, k));
}

// The pages whose entry differs between the base and head tolerance files, and whether each is new (the base has no entry
// for it); anything else that differs, or an unreadable base for a file that is not added, selects every spec.
function visualConfigPages(map, headText, readBase, status) {
  const none = { pages: [], fresh: false };
  try {
    const head = JSON.parse(headText);
    let base;
    try { base = JSON.parse(readBase(`${PRODUCT}visual-diff.config.json`)); } catch {
      if (status !== 'A') return none;
      base = { pages: {} };
    }
    const keys = o => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).sort().join(',') : '');
    if (keys(head) !== 'pages' || keys(base) !== 'pages') return none;
    const pages = new Set([...Object.keys(head.pages), ...Object.keys(base.pages)]);
    const changed = [...pages].filter(k => JSON.stringify(head.pages[k]) !== JSON.stringify(base.pages[k]));
    if (!changed.every(k => Object.hasOwn(map, k))) return none;
    return { pages: changed, fresh: changed.every(k => !Object.hasOwn(base.pages, k)) };
  } catch { return none; }
}

const git = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });

// The paths changed between the merge base of `base` and `head`, and `head`.
export function changedPaths(root, base, head) {
  const mergeBase = git(root, ['merge-base', base, head]).trim();
  const fields = git(root, ['diff', '--no-renames', '--name-status', '-z', mergeBase, head]).split('\0').filter(Boolean);
  const changed = [];
  for (let i = 0; i < fields.length; i += 2) changed.push({ status: fields[i] === 'D' ? 'D' : fields[i] === 'A' ? 'A' : 'M', path: fields[i + 1] });
  return { mergeBase, changed };
}

const MAX_LINES = 200;
const line = s => `${s.replace(/[^\x20-\x7e]/g, '?').slice(0, 300)}\n`;

function main(argv) {
  const root = process.cwd();
  let out;
  let result;
  try {
    // The result always goes to --out when one is named, also when the other arguments are wrong.
    const at = argv.indexOf('--out');
    if (at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--')) out = argv[at + 1];
    const [b, base, h, head, o] = argv;
    if (argv.length !== 6 || o !== '--out' || b !== '--base' || h !== '--head' || !out || !/^[0-9a-f]{40}$/.test(base) || !/^[0-9a-f]{40}$/.test(head)) throw new Error('usage');
    if (git(root, ['rev-parse', 'HEAD']).trim() !== head) throw new Error('head');
    const { mergeBase, changed } = changedPaths(root, base, head);
    result = select({ root, changed, readBase: p => git(root, ['show', `${mergeBase}:${p}`]) });
  } catch {
    result = { all: true, specs: [], reasons: [{ path: '(selection)', effect: 'all', reason: 'the changed paths could not be read' }] };
  }
  const shown = result.reasons.slice(0, MAX_LINES);
  for (const r of shown) process.stdout.write(line(`select: ${r.path}: ${r.effect} (${r.reason})`));
  if (result.reasons.length > shown.length) process.stdout.write(`select: ... ${result.reasons.length - shown.length} more paths\n`);
  process.stdout.write(line(`select: ${result.all ? 'every spec' : `${result.specs.length} specs: ${result.specs.join(' ')}`}`));
  if (out) writeFileSync(out, `${JSON.stringify(result.all ? { all: true } : { all: false, specs: result.specs })}\n`);
}

if (import.meta.main) main(process.argv.slice(2));
