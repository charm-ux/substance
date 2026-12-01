// Shared by the API gates (tests/api/*.test.mjs): the built Substance package they check, the probe that loads built modules
// in Node, and the pending list and ledger every gate reads.
//
// The build. The gates check Substance's *built* output: the library compiled by the package's own TypeScript config and its
// custom elements manifest written by the package's own analyzer config (packages/substance/package.json `build`). So that a
// test never rewrites the checkout's ignored build output (which a running `verify:product` may be testing), the library is
// built into ignored scratch, `.airig/api/<hash>/`, keyed by a hash of every build input (the package's config files, all of
// `src/` except the generated barrel, the barrel renderer, the lockfile and this file). The first test file to need a hash
// builds it under a lock and every other file reuses it, so `node --test "tests/api/*.test.mjs"` builds once per source state.
// `BUILD_SCRIPT` pins the package's build script: if it changes, the steps here must be reviewed with it.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packageDir } from '../../scripts/inventory/material-web.mjs';
import { BARREL, renderBarrel } from '../../scripts/sync.mjs';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const PACKAGE = 'packages/substance';
export const BUILD_SCRIPT = 'node ../../scripts/sync.mjs barrel && tsc -p tsconfig.json && pnpm run analyze '
  + '&& node ../../scripts/sync.mjs notices packages/substance/THIRD_PARTY_NOTICES.md';
export const PENDING = 'tests/api/pending.json';
export const LEDGER = 'tests/api/ledger.json';
export const GATES = Object.freeze(['import-surface', 'manifest', 'tokens']);
const PACKAGE_FILES = ['package.json', 'tsconfig.json', 'custom-elements-manifest.config.mjs'];
const SCRATCH = '.airig/api';

export const readJson = (rel, base = root) => JSON.parse(readFileSync(path.join(base, rel), 'utf8'));
export const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const inventory = Object.freeze({
  tags: readJson('inventory/tags.json'),
  importSurface: readJson('inventory/import-surface.json'),
  tokens: readJson('inventory/tokens.json'),
});

/** The installed @material/web 2.5.0 (checked by the inventory script). */
export const materialDir = () => packageDir(root);

/** Every regular file under `dir`, as sorted posix paths relative to it. */
export function walk(dir, rel = '') {
  const out = [];
  for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    const stat = lstatSync(path.join(dir, child));
    if (stat.isDirectory()) out.push(...walk(dir, child));
    else if (stat.isFile()) out.push(child);
    else throw new Error(`api: unexpected file type ${child}`);
  }
  return out.sort(byCodePoint);
}

/** The build inputs, as [relative path, bytes]: the package's config files and src/ without the generated barrel. */
function buildInputs() {
  const pkg = path.join(root, PACKAGE);
  const barrel = path.relative(PACKAGE, BARREL).split(path.sep).join('/');
  const files = [...PACKAGE_FILES, ...walk(pkg, 'src').filter(rel => rel !== barrel)];
  return files.map(rel => [rel, readFileSync(path.join(pkg, rel))]);
}

function inputsHash(inputs) {
  const h = createHash('sha256');
  const add = (label, bytes) => h.update(`${label}\0${bytes.length}\0`).update(bytes);
  for (const [rel, bytes] of inputs) add(`package/${rel}`, bytes);
  add('barrel', Buffer.from(renderBarrel()));
  add('lockfile', readFileSync(path.join(root, 'pnpm-lock.yaml')));
  add('support', readFileSync(fileURLToPath(import.meta.url)));
  return h.digest('hex');
}

/** Whether a process exists (a signal-0 probe: nothing is sent). */
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function run(label, file, args, cwd) {
  const r = spawnSync(file, args, { cwd, encoding: 'utf8', timeout: 600000, maxBuffer: 64 * 1024 * 1024 });
  if (r.error || r.signal || r.status !== 0) {
    throw new Error(`api: substance build failed at ${label}\n${`${r.stdout ?? ''}${r.stderr ?? ''}`.slice(-4000)}`);
  }
}

/** Builds the library into `out` with the package's own TypeScript and analyzer configs. */
function buildInto(out, inputs) {
  const pkg = path.join(root, PACKAGE);
  for (const [rel, bytes] of inputs) {
    mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
    writeFileSync(path.join(out, rel), bytes);
  }
  mkdirSync(path.join(out, 'src'), { recursive: true });
  writeFileSync(path.join(out, path.relative(PACKAGE, BARREL)), renderBarrel());
  // The package's own dependencies (core, the analyzer and its plugins), resolved exactly as for the package build.
  symlinkSync(path.join(pkg, 'node_modules'), path.join(out, 'node_modules'), 'dir');
  const tsc = createRequire(path.join(root, 'package.json')).resolve('typescript/bin/tsc');
  const cem = createRequire(path.join(pkg, 'package.json')).resolve('@custom-elements-manifest/analyzer/cem.js');
  run('tsc', process.execPath, [tsc, '-p', 'tsconfig.json'], out);
  run('analyze', process.execPath, [cem, 'analyze'], out);
  if (!existsSync(path.join(out, 'custom-elements.json'))) throw new Error('api: the build wrote no custom-elements.json');
}

/**
 * The directory of the built Substance package for the current sources (`dist/`, `custom-elements.json`), building it into
 * ignored scratch when no build of these exact inputs exists yet.
 */
export function buildSubstance() {
  const pkgJson = readJson(`${PACKAGE}/package.json`);
  if (pkgJson.scripts?.build !== BUILD_SCRIPT) throw new Error('api: the package build script changed; review tests/api/support.mjs');
  const ignored = spawnSync('git', ['-C', root, 'check-ignore', '-q', '--', `${SCRATCH}/probe`]);
  if (ignored.status !== 0) throw new Error('api: scratch is not ignored');
  const scratch = path.join(root, SCRATCH);
  mkdirSync(scratch, { recursive: true, mode: 0o700 });
  const inputs = buildInputs();
  const hash = inputsHash(inputs);
  const done = path.join(scratch, hash);
  const lock = path.join(scratch, `${hash}.lock`);
  const deadline = Date.now() + 15 * 60 * 1000;
  while (!existsSync(path.join(done, 'custom-elements.json'))) {
    if (Date.now() > deadline) throw new Error('api: timed out waiting for the substance build');
    try {
      mkdirSync(lock);
      writeFileSync(path.join(lock, 'pid'), String(process.pid));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      // Another test file is building these inputs. A lock whose process is gone (an interrupted run) is taken over at
      // once; one without a readable pid after 15 minutes.
      try {
        const pid = Number(readFileSync(path.join(lock, 'pid'), 'utf8'));
        if (Number.isInteger(pid) && pid > 0 && !alive(pid)) rmSync(lock, { recursive: true, force: true });
      } catch {
        try { if (Date.now() - statSync(lock).mtimeMs > 15 * 60 * 1000) rmSync(lock, { recursive: true, force: true }); } catch {}
      }
      sleep(250);
      continue;
    }
    try {
      if (existsSync(path.join(done, 'custom-elements.json'))) break;
      const tmp = path.join(scratch, `${hash}.tmp-${process.pid}`);
      rmSync(tmp, { recursive: true, force: true });
      buildInto(tmp, inputs);
      rmSync(done, { recursive: true, force: true });
      renameSync(tmp, done);
      // Older builds are dead weight: keep only this one, and drop half-written builds of runs that are gone.
      for (const name of readdirSync(scratch)) {
        const tmpOf = /^[0-9a-f]{64}\.tmp-(\d+)$/.exec(name);
        if ((/^[0-9a-f]{64}$/.test(name) && name !== hash) || (tmpOf && !alive(Number(tmpOf[1])))) {
          rmSync(path.join(scratch, name), { recursive: true, force: true });
        }
      }
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
  }
  return done;
}

/**
 * Loads built modules in a fresh Node process (tests/api/probe.mjs) and reports, for `modules`, each one's runtime export
 * names; for `tags` ([{tag, module, class}]), whether importing the module defines the tag as the exported class, the
 * cssText of the element's finalized styles and its observed attributes; for `styleModules`, the cssText of every
 * CSSResult the module exports.
 * `base` is the package directory (`<base>/<rel>` is imported).
 */
export function probe(base, { modules = [], tags = [], styleModules = [] }) {
  const script = fileURLToPath(new URL('./probe.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ base, modules, tags, styleModules }), encoding: 'utf8', timeout: 300000, maxBuffer: 256 * 1024 * 1024,
  });
  if (r.error || r.signal || r.status !== 0) throw new Error(`api: probe failed\n${(r.stderr ?? '').slice(-4000)}`);
  return JSON.parse(r.stdout);
}

/** The export names each `.d.ts` declares (TypeScript's checker), or null when the file is missing: rel (.js) -> names. */
export function declaredExports(base, rels) {
  const ts = createRequire(path.join(root, 'package.json'))('typescript');
  const files = rels.map(rel => path.join(base, rel.replace(/\.js$/, '.d.ts'))).filter(f => existsSync(f));
  const program = ts.createProgram(files, { noEmit: true, skipLibCheck: true, module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const checker = program.getTypeChecker();
  const out = {};
  for (const rel of rels) {
    const sf = program.getSourceFile(path.join(base, rel.replace(/\.js$/, '.d.ts')));
    if (!sf) { out[rel] = null; continue; }
    const symbol = checker.getSymbolAtLocation(sf);
    out[rel] = symbol ? checker.getExportsOfModule(symbol).map(s => s.name).sort(byCodePoint) : [];
  }
  return out;
}

/**
 * The analyzer's deny-list plugins, from the installed analyzer the package build uses: Lit's (member and method) and the
 * core method deny-list every run applies.
 */
export async function denyPlugins() {
  const analyzer = path.dirname(createRequire(path.join(root, PACKAGE, 'package.json')).resolve('@custom-elements-manifest/analyzer/cem.js'));
  const lit = path.join(analyzer, 'src/features/framework-plugins/lit');
  const { memberDenyListPlugin } = await import(pathToFileURL(path.join(lit, 'member-denylist.js')).href);
  const { methodDenyListPlugin } = await import(pathToFileURL(path.join(lit, 'method-denylist.js')).href);
  const core = await import(pathToFileURL(path.join(analyzer, 'src/features/link-phase/method-denylist.js')).href);
  return [memberDenyListPlugin(), methodDenyListPlugin(), core.methodDenyListPlugin()];
}

/**
 * The type annotation each tag class's `.d.ts` declares for its members (TypeScript's checker, strict): tag -> member key
 * (`name` or `static name`) -> the annotation text exactly as written, for the property and accessor members declared in
 * `base`'s own files with an annotation (a getter's return type, else a property's type, else a setter's parameter type).
 */
export function declaredMemberTypes(base, tags) {
  const ts = createRequire(path.join(root, 'package.json'))('typescript');
  const dts = rel => path.join(base, rel.replace(/\.js$/, '.d.ts'));
  const program = ts.createProgram([...new Set(tags.map(t => dts(t.module)))].filter(f => existsSync(f)), {
    noEmit: true, skipLibCheck: true, strict: true, module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const checker = program.getTypeChecker();
  const own = d => !path.relative(base, d.getSourceFile().fileName).startsWith('..');
  const text = symbol => {
    const decls = (symbol.declarations ?? []).filter(own);
    const typed = decls.find(d => (ts.isGetAccessorDeclaration(d) || ts.isPropertyDeclaration(d)) && d.type);
    if (typed) return typed.type.getText();
    const setter = decls.find(d => ts.isSetAccessorDeclaration(d) && d.parameters[0]?.type);
    return setter ? setter.parameters[0].type.getText() : undefined;
  };
  const out = {};
  for (const t of tags) {
    const sf = program.getSourceFile(dts(t.module));
    const exported = sf && checker.getExportsOfModule(checker.getSymbolAtLocation(sf)).find(s => s.name === t.class);
    if (!exported) continue;
    const cls = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const types = {};
    for (const [prefix, type] of [['', checker.getDeclaredTypeOfSymbol(cls)], ['static ', checker.getTypeOfSymbol(cls)]]) {
      for (const symbol of type.getProperties()) {
        const found = text(symbol);
        if (found !== undefined) types[`${prefix}${symbol.name}`] = found;
      }
    }
    out[t.tag] = types;
  }
  return out;
}

/**
 * Everything the gates read from one package: `moduleDir` holds its module tree (Substance: `<build>/dist`; Material: the
 * package itself), `manifest` its custom elements manifest. Returns { files, runtime, declared, registration, styles,
 * manifest }.
 */
export function candidateData(moduleDir, manifest) {
  const files = walk(moduleDir).filter(rel => rel.endsWith('.js'));
  const present = new Set(files);
  const surface = Object.keys(inventory.importSurface.modules).filter(rel => present.has(rel));
  const styleModules = Object.keys(inventory.tokens.styleModules).filter(rel => present.has(rel));
  const tags = inventory.tags.tags.filter(t => present.has(t.module)).map(({ tag, module, class: c }) => ({ tag, module, class: c }));
  const probed = probe(moduleDir, { modules: surface, tags, styleModules });
  const styles = { ...probed.styleModules };
  for (const [tag, r] of Object.entries(probed.tags)) styles[tag] = r.error ? { error: r.error } : { styles: r.styles };
  return {
    files, runtime: probed.modules, declared: declaredExports(moduleDir, surface), registration: probed.tags, styles, manifest,
  };
}

/** The built Substance package's data for the gates (built into scratch when needed). */
export function substanceData() {
  const dir = buildSubstance();
  return candidateData(path.join(dir, 'dist'), JSON.parse(readFileSync(path.join(dir, 'custom-elements.json'), 'utf8')));
}

/** A fresh directory in ignored scratch (`.airig/api/<prefix>XXXXXX`); the caller removes it. */
export function scratchDir(prefix) {
  const scratch = path.join(root, SCRATCH);
  mkdirSync(scratch, { recursive: true, mode: 0o700 });
  return mkdtempSync(path.join(scratch, prefix));
}

/**
 * Runs the package's own analyzer and config (`cem analyze`, as the package build does) over TypeScript fixture sources
 * (`{ 'src/<path>.ts': text }`) in ignored scratch, and returns the manifest it writes.
 */
export function analyzeFixture(sources) {
  const dir = scratchDir('fixture-');
  try {
    const pkg = path.join(root, PACKAGE);
    for (const rel of PACKAGE_FILES) cpSync(path.join(pkg, rel), path.join(dir, rel));
    symlinkSync(path.join(pkg, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    for (const [rel, text] of Object.entries(sources)) {
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      writeFileSync(path.join(dir, rel), text);
    }
    const cem = createRequire(path.join(pkg, 'package.json')).resolve('@custom-elements-manifest/analyzer/cem.js');
    run('analyze', process.execPath, [cem, 'analyze'], dir);
    return JSON.parse(readFileSync(path.join(dir, 'custom-elements.json'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** @material/web 2.5.0's own data for the gates (its manifest is left to the caller). */
export const materialData = () => candidateData(materialDir(), null);

/** @material/web 2.5.0's custom elements manifest, as published. */
/** What Material's `.d.ts` declares for each tag's members (declaredMemberTypes). */
export const materialMemberTypes = () => declaredMemberTypes(materialDir(), inventory.tags.tags);
export const materialManifest = () => JSON.parse(readFileSync(path.join(materialDir(), 'custom-elements.json'), 'utf8'));

/** The committed pending list and ledger. */
export const committedLists = () => ({ pending: readJson(PENDING), ledger: readJson(LEDGER) });
