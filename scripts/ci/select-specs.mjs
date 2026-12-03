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

// The component map: component (spec prefix and docs name) -> the Substance sources its specs load in the page (from its
// spec and diff files, the product modules they import and the fixtures they name): a source directory, or one module
// path without `.js`. It is data in the head commit, so a pull request adding a component adds its entry; it is closed
// (every product spec belongs to exactly one component or to ALWAYS) and exact (the entries cover exactly the modules
// the component's specs load), which tests/ci/select-specs.test.mjs checks and this script checks again before it
// narrows anything. Ownership itself comes from what is loaded and imported (walkFrom), never from a directory; the map
// makes each component's loads visible and reviewable, and lets a new entry's sources be checked against the base.
export const MAP_FILE = `${PRODUCT}components.json`;

// Run in every selection: the built docs site and its shell (every component's page and the registration files are in
// it), the icon font every harness page uses, and the token differential's per-test budget. They also keep each shard
// above verify:product's minimum test count, so a selection with no component still runs one shard per engine.
export const ALWAYS = Object.freeze(['docs-shell.spec.mjs', 'docs-site.spec.mjs', 'icon-font.spec.mjs', 'token-budget.spec.mjs']);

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
// imports must be exactly these plugins, used without output options; its default export is an object literal of the
// options in CEM_OPTIONS; no key anywhere is computed or spread; and it may not write files or start processes.
// tests/ci/select-specs.test.mjs runs the analyzer with it and requires custom-elements.json to be its only output.
// Anything else (a React-wrapper plugin writing dist/react, an output directory, a file write) makes it ALL.
export const CEM_CONFIG = 'packages/substance/custom-elements-manifest.config.mjs';
export const CEM_IMPORTS = Object.freeze(['@wc-toolkit/cem-sorter', '@wc-toolkit/type-parser', 'custom-elements-manifest-inheritance', 'node:module']);
const CEM_OUTPUT_KEYS = new Set(['outdir', 'outDir', 'outFile', 'fileName', 'outputPath', 'usedByPlugin']);
const CEM_FORBIDDEN = new Set(['writeFile', 'writeFileSync', 'appendFile', 'appendFileSync', 'mkdir', 'mkdirSync', 'mkdtemp',
  'mkdtempSync', 'createWriteStream', 'copyFile', 'copyFileSync', 'cp', 'cpSync', 'rename', 'renameSync', 'symlink',
  'symlinkSync', 'link', 'linkSync', 'spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork',
  'process', 'eval', 'Function', 'globalThis', 'Deno', 'Bun', 'assign', 'defineProperty', 'defineProperties', 'Reflect',
  'setPrototypeOf', '__proto__', 'Proxy', 'exports']);
// The configuration's own options: the default export is an object literal with exactly these keys.
export const CEM_OPTIONS = Object.freeze(['globs', 'exclude', 'litelement', 'packagejson', 'plugins']);

// The shard plan: the durations and the assignment decide which tests every browser shard runs, so a change to either
// runs every spec, in every shard (tests/ci/select-specs.test.mjs).
export const SHARD_PLAN = Object.freeze(['tests/product/durations.json', 'scripts/ci/shard-plan.mjs']);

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
const FIXTURES = `${PRODUCT}fixtures/`;
const fixtureNames = root => (existsSync(path.join(root, FIXTURES)) ? readdirSync(path.join(root, FIXTURES)).filter(f => f.endsWith('.js')) : []);
const srcDirs = root => new Set(readdirSync(path.join(root, SRC)).filter(d => statSync(path.join(root, SRC + d)).isDirectory()));

// Relative imports of a source or product module, resolved to repository paths (`.js` specifiers name the `.ts` source).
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

// What a product module (a spec, diff, helper or fixture module under tests/product/, not support/) loads in the page:
// the Substance modules it names and the fixtures it names (`'<name>.js'` or `'/fixtures/<name>.js'`). A spec or diff
// module names a Substance module only through support/fixtures.mjs's `substanceUrl`, imported by that name, called with
// one string literal or a literal array of them written in the call (`substanceUrl('divider/divider')`,
// `substanceUrl(['list/list', 'list/list-item'])`). A fixture, a plain browser module, names one only by a literal import
// (`import '/lib/substance/radio/class.js'`, or `import('...')` with a literal). Any other mention of the library path
// (in code, a string, a template or a comment), of `substanceUrl` or of `SUBSTANCE`, a namespace or renamed import of the
// fixtures module, a call with any other argument, and a module path with no source, is a problem, which makes the map
// unusable (every spec runs). What a spec requests at run time is checked against the same map by
// scripts/ci/runtime-loads.mjs.
export const HELPER = 'substanceUrl';
const BASE = '/lib/substance/';
const MODULE_PATH = /^[a-z][a-z0-9-]*(?:\/[a-z0-9][a-z0-9.-]*)+$/;
function scanProduct(root, file) {
  const dirs = srcDirs(root);
  const fixtures = new Set(fixtureNames(root));
  const text = readFileSync(path.join(root, file), 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const isFixture = file.startsWith(FIXTURES);
  const loads = new Set();
  const named = new Set();
  const problems = [];
  const line = node => sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const problem = (node, what) => problems.push(`${file}: ${what} (line ${line(node)})`);
  const load = (module, node) => {
    if (MODULE_PATH.test(module) && dirs.has(module.split('/')[0]) && existsSync(path.join(root, `${SRC}${module}.ts`))) loads.add(module);
    else problem(node, `loads ${module.slice(0, 80)}, which is no Substance module`);
  };
  // Literal-valued nodes allowed to hold the library path, and identifier nodes allowed to be the helper.
  const allowedBase = new Set();
  const allowedHelper = new Set();
  const fixturesModule = spec => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)) === `${PRODUCT}support/fixtures.mjs`;
  const visit = node => {
    if (ts.isStringLiteralLike(node)) {
      const f = node.text.startsWith('/fixtures/') ? node.text.slice('/fixtures/'.length) : node.text;
      if (fixtures.has(f)) named.add(f);
    }
    if (isFixture) {
      const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) ? node.moduleSpecifier
        : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length === 1 ? node.arguments[0] : null;
      if (spec && ts.isStringLiteral(spec) && spec.text.startsWith(BASE) && spec.text.endsWith('.js')) {
        allowedBase.add(spec);
        load(spec.text.slice(BASE.length, -'.js'.length), spec);
      }
    } else if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && fixturesModule(node.moduleSpecifier.text)) {
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) problem(node, 'imports the fixtures module as a namespace');
      for (const e of bindings && ts.isNamedImports(bindings) ? bindings.elements : []) {
        if (e.name.text === HELPER && !e.propertyName) allowedHelper.add(e.name);
      }
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === HELPER) {
      const [arg, ...rest] = node.arguments;
      const literals = !arg || rest.length ? null : ts.isStringLiteral(arg) ? [arg]
        : ts.isArrayLiteralExpression(arg) && arg.elements.length && arg.elements.every(e => ts.isStringLiteral(e)) ? arg.elements : null;
      if (literals) {
        allowedHelper.add(node.expression);
        for (const l of literals) load(l.text, l);
      } else problem(node, `calls ${HELPER} with other than a string literal or a literal array of them`);
    }
    // Every other mention: a literal or template part holding the library path, or the helper's or SUBSTANCE's name.
    const value = ts.isStringLiteralLike(node) ? node.text : ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) ? node.text : null;
    if (value !== null && /lib\/substance/i.test(value) && !allowedBase.has(node)) problem(node, 'names the Substance library path');
    if ((ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) && node.text === HELPER && !allowedHelper.has(node)) problem(node, `uses ${HELPER} other than by a literal call`);
    if (ts.isIdentifier(node) && node.text === 'SUBSTANCE') problem(node, 'uses SUBSTANCE');
    ts.forEachChild(node, visit);
  };
  visit(sf);
  // Comments, and anything the syntax walk does not reach as a literal or a name, by their text.
  const count = re => (text.match(re) ?? []).length;
  if (count(/lib\/substance/gi) !== allowedBase.size) problems.push(`${file}: names the Substance library path outside a literal load`);
  if (count(new RegExp(HELPER, 'gi')) !== allowedHelper.size) problems.push(`${file}: names ${HELPER} outside an import or a literal call`);
  if (count(/\bSUBSTANCE\b/g)) problems.push(`${file}: names SUBSTANCE`);
  return { loads, named, problems };
}

// Everything the specs `seeds` (product file names) can load, following what is actually loaded, never a directory:
// the product modules they import (also another component's), the fixtures those name, the docs examples and other
// files they import, the Substance modules all of these load by URL, and every module those import.
function walkFrom(root, seeds) {
  const files = new Set();
  const loads = new Set();
  const problems = [];
  const queue = seeds.map(f => PRODUCT + f);
  while (queue.length) {
    const file = queue.pop();
    if (files.has(file) || !existsSync(path.join(root, file))) continue;
    files.add(file);
    if (!/\.(m?js|ts)$/.test(file)) continue;
    queue.push(...importsOf(root, file));
    if (file.startsWith(PRODUCT) && !file.startsWith(`${PRODUCT}support/`)) {
      const scan = scanProduct(root, file);
      problems.push(...scan.problems);
      for (const m of scan.loads) { loads.add(m); queue.push(`${SRC}${m}.ts`); }
      for (const f of scan.named) queue.push(FIXTURES + f);
    }
  }
  return { files, loads, problems };
}

const statSafe = (root, p) => { try { return statSync(path.join(root, p)); } catch { return null; } };
const walkDir = (root, dir) => readdirSync(path.join(root, dir)).flatMap(name => {
  const rel = `${dir}/${name}`;
  return statSync(path.join(root, rel)).isDirectory() ? walkDir(root, rel) : [rel];
});

const walks = new WeakMap();
const walkOf = (root, map, component) => {
  if (!walks.has(map)) walks.set(map, new Map());
  const cache = walks.get(map);
  const key = `${root}\0${component}`;
  if (!cache.has(key)) cache.set(key, walkFrom(root, productFilesOf(root, map, component)));
  return cache.get(key);
};

// Every file a component's specs can load (see walkFrom).
export const closureOf = (root, map, component) => walkOf(root, map, component).files;

// The Substance modules (`<dir>/<module>`, without `.js`) a component's specs load by URL, from its own product files,
// the product modules they import and the fixtures they name.
export const loadedSources = (root, map, component) => walkOf(root, map, component).loads;

// Whether a map entry covers a loaded source (the directory itself, a module in it, or the module).
export const covers = (entry, source) => entry === source || source.startsWith(`${entry}/`);

// Problems that make the map unusable for this tree: a product spec of no component, a load that cannot be resolved, a
// component whose specs load a module its entries do not cover or whose entry covers nothing they load, and a fixture
// named by no spec (its loads would be seen by no component). Empty when the map is closed and exact.
export function mapProblems(root, map) {
  const problems = [];
  const specs = specFiles(root);
  for (const f of specs) if (!ALWAYS.includes(f) && !componentOf(f, map)) problems.push(`${f}: no component`);
  const reached = new Set(walkFrom(root, ALWAYS.filter(f => specs.includes(f))).files);
  for (const c of Object.keys(map)) {
    const walk = walkOf(root, map, c);
    problems.push(...walk.problems.map(p => `${c}: ${p}`));
    for (const f of walk.files) reached.add(f);
    for (const s of walk.loads) if (!map[c].some(e => covers(e, s))) problems.push(`${c}: loads ${s}, not in its entries`);
    for (const e of map[c]) if (![...walk.loads].some(s => covers(e, s))) problems.push(`${c}: entry ${e} covers nothing its specs load`);
  }
  for (const f of fixtureNames(root)) if (!reached.has(FIXTURES + f)) problems.push(`fixtures/${f}: named by no spec`);
  return [...new Set(problems)];
}

// Whether the Custom Elements Manifest configuration writes nothing but custom-elements.json (see CEM_CONFIG).
export function cemWritesOnlyManifest(text) {
  let ok = true;
  let sf;
  try { sf = ts.createSourceFile('config.mjs', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS); } catch { return false; }
  if (sf.parseDiagnostics?.length) return false;
  const imports = new Set();
  let exported = 0;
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
    // An output option by any name: a property, method, accessor, shorthand or variable name, a property access, or a
    // string that could name one indirectly (`const k = 'outdir'; options[k] = ...`).
    if ((ts.isIdentifier(node) || ts.isPrivateIdentifier(node) || ts.isStringLiteralLike(node)) && CEM_OUTPUT_KEYS.has(node.text)) ok = false;
    // Keys that are computed (`['outdir']: ...`) or spread in (`...options`) are not known statically.
    if (ts.isComputedPropertyName(node) || ts.isSpreadAssignment(node)) ok = false;
    if (ts.isExportAssignment(node)) {
      const options = node.expression;
      const keys = options && ts.isObjectLiteralExpression(options) ? options.properties.map(p => (ts.isPropertyAssignment(p)
        && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : null)) : [null];
      if (node.isExportEquals || keys.some(k => k === null || !CEM_OPTIONS.includes(k)) || new Set(keys).size !== keys.length) ok = false;
      exported++;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return ok && exported === 1 && [...imports].every(i => CEM_IMPORTS.includes(i));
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
  // A new entry may load sources the base has only while this change leaves them alone: every source its specs reach
  // (the modules they load and those modules' imports) and every file under a directory entry is either added by this
  // change or unchanged. A new entry reaching a base source this change modifies selects every spec (a deleted one is
  // a load that cannot be resolved, or a file under no entry, and selects every spec as a deletion).
  const status = new Map(changed.map(c => [c.path, c.status]));
  for (const k of added) {
    const changedBase = [...closureOf(root, map, k)].filter(f => f.startsWith(SRC))
      .concat(map[k].filter(e => statSafe(root, SRC + e)?.isDirectory()).flatMap(e => walkDir(root, SRC + e)))
      .filter(f => status.has(f) && status.get(f) !== 'A');
    if (changedBase.length) return everything(`${MAP_FILE}: the new entry ${k} reaches ${changedBase[0]}, which the base has and this change modifies`);
  }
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
    if (unique.length !== 1) every(p, `${why}: claimed by ${unique.length ? [...unique].sort().join(', ') : 'no component'}`);
    else if (isNew.has(unique[0]) && !fresh) every(p, `${why}: claimed by ${unique[0]}, new to the map, but in the base`);
    else { claimed.add(unique[0]); reasons.push({ path: p, effect: unique[0], reason: why }); }
  };
  const reaching = p => components.filter(c => closures.get(c).has(p));
  const harnesses = [];
  for (const { path: p, status } of changed) {
    const inProduct = p.startsWith(PRODUCT) && !p.slice(PRODUCT.length).includes('/') ? p.slice(PRODUCT.length) : null;
    const addedSource = status === 'A' && p.startsWith(SRC) && p.endsWith('.ts');
    let m;
    if (SHARD_PLAN.includes(p)) every(p, 'the shard plan: it decides every shard\'s tests');
    else if (NEUTRAL.some(r => r.test(p))) none(p, 'read by no product spec');
    else if (REGISTRATION.includes(p)) none(p, 'registration: specs load modules by path; docs-site runs');
    else if (p === CEM_CONFIG) {
      if (status !== 'D' && cemWritesOnlyManifest(readHead(p))) none(p, 'registration: writes only custom-elements.json, which no product spec reads');
      else every(p, 'the manifest configuration may write more than custom-elements.json');
    } else if (p === MAP_FILE) one(p, added, 'new map entries of these components', true);
    else if (SHARED.some(r => r.test(p)) && !addedSource) every(p, 'shared by every component');
    else if (status === 'D') every(p, 'deleted');
    else if (inProduct && ALWAYS.includes(inProduct)) none(p, 'an always-run spec');
    // A product module is claimed by its component and by every component whose specs import it; a fixture by every
    // component whose specs (or the product modules they import) name it.
    else if (inProduct && /\.m?js$/.test(inProduct)) {
      one(p, [componentOf(inProduct, map), ...reaching(p)].filter(Boolean), 'a product module of these components\' specs', status === 'A');
    } else if (/^tests\/product\/fixtures\/[a-z0-9-]+\.js$/.test(p)) one(p, reaching(p), 'a fixture these components\' specs name', status === 'A');
    else if ((m = /^packages\/docs\/(?:pages\/components|src\/examples)\/([a-z][a-z0-9-]*)\.ts$/.exec(p))) {
      one(p, [...(Object.hasOwn(map, m[1]) ? [m[1]] : []), ...reaching(p)], 'the component\'s docs page or examples', status === 'A');
    } else if (p === `${PRODUCT}visual-diff.config.json`) {
      const { pages, fresh } = visualConfigPages(map, readHead(p), readBase, status);
      one(p, pages, 'visual tolerances of these pages', fresh);
    // An added harness no spec reaches is decided below, once the other paths have named the change's components.
    } else if (addedSource && p.endsWith('/harness.ts') && reaching(p).length === 0) harnesses.push(p);
    // An added source file (also under a shared directory) can change only the modules that import it.
    else if (p.startsWith(SRC) && p.endsWith('.ts')) one(p, reaching(p), `${addedSource ? 'added; ' : ''}reached from these components' specs`, addedSource);
    else every(p, 'not known to the selector');
  }
  // An added harness.ts (an upstream test's helper) that no product spec loads is claimed by its component only if it is
  // outside the shared roots (whatever the map says), in the own directory of exactly one component that this change claims otherwise (or adds), no source module but
  // another harness imports it, directly or through harnesses, and no docs or product file names it: its only consumers
  // are the upstream tests, which run in full. Anything else selects every spec; so do a changed or deleted harness.
  const named = new Set(claimed);
  for (const h of harnesses) {
    const owners = components.filter(c => map[c].some(e => !e.includes('/') && statSafe(root, SRC + e)?.isDirectory() && h.startsWith(`${SRC}${e}/`)));
    const stem = h.slice(SRC.length, -'.ts'.length);
    let why = null;
    if (SHARED[0].test(h)) why = 'under a shared root (internal, labs, testing)';
    else if (owners.length !== 1) why = 'in the own directory of no single component';
    else if (!named.has(owners[0]) && !isNew.has(owners[0])) why = `in ${owners[0]}'s directory, which this change does not otherwise claim`;
    else {
      const importer = importersOf(root, h).find(f => !f.endsWith('/harness.ts'));
      if (importer) why = `imported by ${importer}`;
      else if (HARNESS_READERS.flatMap(d => (statSafe(root, d) ? walkDir(root, d) : [])).some(f => readFileSync(path.join(root, f), 'utf8').includes(stem))) {
        why = 'named by a docs or product file';
      }
    }
    if (why) every(h, `an added harness ${why}`);
    // Its owner is claimed already (by another path, or by its new map entry).
    else reasons.push({ path: h, effect: owners[0], reason: 'an added harness only the upstream tests use' });
  }
  const specs = all ? specFiles(root) : specFiles(root).filter(f => ALWAYS.includes(f) || claimed.has(componentOf(f, map)));
  return { all, specs, reasons };
}

// Where a harness may not be named for its exemption: the docs and the product tests.
const HARNESS_READERS = ['packages/docs/src', 'packages/docs/pages', 'tests/product'];

// The source modules that import `file`, directly or through modules that import it, among packages/substance/src.
function importersOf(root, file) {
  const sources = walkDir(root, SRC.slice(0, -1)).filter(f => f.endsWith('.ts'));
  const graph = new Map(sources.map(f => [f, importsOf(root, f)]));
  const found = new Set();
  const queue = [file];
  while (queue.length) {
    const target = queue.shift();
    for (const [f, imports] of graph) if (imports.includes(target) && !found.has(f)) { found.add(f); queue.push(f); }
  }
  return [...found];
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
