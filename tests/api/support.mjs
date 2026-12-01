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

/** The TypeScript compiler options the `.d.ts` comparison reads both packages with. */
export const DECLARATION_OPTIONS = Object.freeze({ strict: true, strictNullChecks: true, strictFunctionTypes: true,
  noEmit: true, skipLibCheck: true });

/**
 * The `.d.ts` comparison (spec section 6.3; the rule is in tests/api/gates.mjs): reads each tag class from Material's `.d.ts`
 * (`materialBase`) and from the candidate's (`candidateBase`, the same module paths) in one TypeScript program, and compares
 * every member Material's `.d.ts` declares with a type on that class, inherited ones included, the custom element and Lit
 * callbacks included. Returns tag -> member key (`name`, `static name`, `[symbol]`) -> null when the candidate's member
 * matches, else the difference as text. `gated`: the tags not pending in the manifest gate, whose classes a type may name
 * without their members being compared there again.
 */
export function declarationChecks(materialBase, candidateBase, tags, gated) {
  if (!(gated instanceof Set)) throw new Error('api: declarationChecks needs the set of gated tags');
  const ts = createRequire(path.join(root, 'package.json'))('typescript');
  const dts = (base, rel) => path.join(base, rel.replace(/\.js$/, '.d.ts'));
  const files = [...new Set(tags.flatMap(t => [dts(materialBase, t.module), dts(candidateBase, t.module)]))].filter(f => existsSync(f));
  const program = ts.createProgram(files, { ...DECLARATION_OPTIONS, module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const checker = program.getTypeChecker();
  for (const [k, v] of Object.entries(DECLARATION_OPTIONS)) if (program.getCompilerOptions()[k] !== v) throw new Error(`api: ${k}`);
  const within = (base, d) => !path.relative(base, d.getSourceFile().fileName).startsWith('..');
  const keyOf = symbol => {
    const name = symbol.declarations?.[0]?.name;
    return name && ts.isComputedPropertyName(name) ? name.getText() : symbol.name;
  };
  // The class's members by key, instance and static side: key -> symbol.
  const membersOf = (base, t) => {
    const sf = program.getSourceFile(dts(base, t.module));
    const exported = sf && checker.getExportsOfModule(checker.getSymbolAtLocation(sf)).find(s => s.name === t.class);
    if (!exported) return null;
    const cls = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const out = new Map();
    for (const [prefix, type] of [['', checker.getDeclaredTypeOfSymbol(cls)], ['static ', checker.getTypeOfSymbol(cls)]]) {
      for (const symbol of type.getProperties()) out.set(`${prefix}${keyOf(symbol)}`, symbol);
    }
    return out;
  };
  // A declaration inside `declare global { ... }` augments a global (HTMLElement's popover, say), not the tag class.
  const global = d => {
    for (let n = d.parent; n; n = n.parent) if (ts.isModuleDeclaration(n) && n.flags & ts.NodeFlags.GlobalAugmentation) return true;
    return false;
  };
  // A member's declarations; it "declares a type" when one is a method, or a property or accessor with a type annotation
  // (a private member's .d.ts declaration has none).
  const typed = d => ts.isMethodDeclaration(d) || ts.isMethodSignature(d)
    || ((ts.isPropertyDeclaration(d) || ts.isPropertySignature(d) || ts.isGetAccessorDeclaration(d)) && d.type)
    || (ts.isSetAccessorDeclaration(d) && d.parameters[0]?.type);
  const str = type => checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);
  // No escape: any, unknown and never are counted wherever they occur in a union, intersection, type argument or function
  // type, and the counts must be equal on both sides (assignability alone lets any match everything).
  const escapes = type => {
    const count = { any: 0, unknown: 0, never: 0 };
    const seen = new Set();
    const walk = (t, depth) => {
      if (depth > 8 || seen.has(t)) return;
      seen.add(t);
      if (t.flags & ts.TypeFlags.Any) count.any++;
      if (t.flags & ts.TypeFlags.Unknown) count.unknown++;
      if (t.flags & ts.TypeFlags.Never) count.never++;
      if (t.isUnionOrIntersection()) for (const x of t.types) walk(x, depth + 1);
      if (t.flags & ts.TypeFlags.Object && t.objectFlags & ts.ObjectFlags.Reference) {
        for (const x of checker.getTypeArguments(t)) walk(x, depth + 1);
      }
      if (t.flags & ts.TypeFlags.Object && !(t.objectFlags & ts.ObjectFlags.Class) && !(t.objectFlags & ts.ObjectFlags.Interface)) {
        for (const sig of checker.getSignaturesOfType(t, ts.SignatureKind.Call)) {
          for (const p of sig.getParameters()) walk(checker.getTypeOfSymbol(p), depth + 1);
          walk(sig.getReturnType(), depth + 1);
        }
      }
    };
    walk(type, 0);
    return count;
  };
  // Where each package declares a symbol: its path inside its own package, or null outside both.
  const placeOf = symbol => {
    const file = symbol?.declarations?.[0]?.getSourceFile().fileName;
    if (!file) return null;
    for (const base of [materialBase, candidateBase]) {
      const rel = path.relative(base, file);
      if (!rel.startsWith('..') && !path.isAbsolute(rel)) return rel;
    }
    return null;
  };
  // Two symbols correspond when they are one symbol, or each package declares one of that name at the same module path
  // (Substance's FocusRing for Material's FocusRing; a module's own unique symbol).
  const corresponds = (x, y) => x === y || (!!x && !!y && x.name === y.name && placeOf(x) !== null && placeOf(x) === placeOf(y));
  // The tag classes gated in their own right (not pending): `<module>.d.ts#<Class>`, by the path inside either package.
  const gatedClasses = new Set(tags.filter(t => gated.has(t.tag)).map(t => `${t.module.replace(/\.js$/, '.d.ts')}#${t.class}`));
  // A member Material's .d.ts declares with a type (not a global augmentation).
  const declares = symbol => {
    const decls = (symbol.declarations ?? []).filter(d => within(materialBase, d) && !global(d));
    return decls.length > 0 && decls.some(typed);
  };
  const gatedClass = symbol => gatedClasses.has(`${placeOf(symbol)}#${symbol.name}`);
  // Pairs of types under comparison: a revisited pair is assumed equivalent (a class whose members refer to itself).
  const assumed = new Map();
  const pairwise = (xs, ys, depth) => xs.length === ys.length && xs.every((x, i) => equivalent(x, ys[i], depth + 1));
  const matched = (xs, ys, depth) => xs.length === ys.length && xs.every(x => ys.some(y => equivalent(x, y, depth + 1)))
    && ys.every(y => xs.some(x => equivalent(x, y, depth + 1)));
  // Equivalent types: mutually assignable; or, where a type names a declaration of its own package (which the other
  // package necessarily declares again: the class itself in PropertyValues<FocusRing>, a module's private unique symbol),
  // the same structure with corresponding declarations: one generic declaration with equivalent type arguments; the
  // corresponding class of a tag in `gated` (taken as itself: that tag's class is gated in its own right); any other
  // corresponding class with every member Material's .d.ts declares on it matching by the member rule; or a
  // corresponding interface with the same members, each equivalent.
  const classOf = t => (t.flags & ts.TypeFlags.Object ? (t.objectFlags & ts.ObjectFlags.Reference ? t.target : t).symbol : undefined);
  // Two classes, each package's own (not one class): compared by the member rule even when mutually assignable, since
  // assignability compares their methods' parameters bivariantly.
  const twoClasses = (a, b) => {
    const [x, y] = [classOf(a), classOf(b)];
    return !!x && !!y && x !== y && !!(x.flags & ts.SymbolFlags.Class) && !!(y.flags & ts.SymbolFlags.Class);
  };
  function equivalent(a, b, depth = 0) {
    if (a === b) return true;
    if (depth > 12) return false;
    if (!twoClasses(a, b) && checker.isTypeAssignableTo(a, b) && checker.isTypeAssignableTo(b, a)) return true;
    if (a.aliasSymbol && b.aliasSymbol && corresponds(a.aliasSymbol, b.aliasSymbol)
      && pairwise(a.aliasTypeArguments ?? [], b.aliasTypeArguments ?? [], depth)) return true;
    if (a.flags & ts.TypeFlags.UniqueESSymbol && b.flags & ts.TypeFlags.UniqueESSymbol) return corresponds(a.symbol, b.symbol);
    if (a.isUnion() && b.isUnion()) return matched(a.types, b.types, depth);
    if (a.isIntersection() && b.isIntersection()) return matched(a.types, b.types, depth);
    if (!(a.flags & ts.TypeFlags.Object && b.flags & ts.TypeFlags.Object)) return false;
    const [sa, sb] = [classOf(a), classOf(b)];
    if (!sa || !sb || !corresponds(sa, sb)) return false;
    const args = t => (t.objectFlags & ts.ObjectFlags.Reference ? checker.getTypeArguments(t) : []);
    if (!pairwise(args(a), args(b), depth)) return false;
    // One generic declaration (lit's PropertyValueMap) with equivalent type arguments, or the corresponding class of a
    // tag that is gated in its own right (not pending).
    if (sa === sb || (sa.flags & ts.SymbolFlags.Class && sb.flags & ts.SymbolFlags.Class && gatedClass(sa) && gatedClass(sb))) return true;
    if (checker.getSignaturesOfType(a, ts.SignatureKind.Call).length || checker.getSignaturesOfType(b, ts.SignatureKind.Call).length
      || checker.getSignaturesOfType(a, ts.SignatureKind.Construct).length || checker.getSignaturesOfType(b, ts.SignatureKind.Construct).length) return false;
    // Any other corresponding class (a controller, an internal base, a pending tag's class) is compared as a tag class is:
    // every member Material's .d.ts declares on it with a type, by the member rule (`compare`); an interface or type
    // literal member by member. A pair already under comparison is assumed equivalent (a class whose members name it).
    if (assumed.get(a)?.has(b)) return true;
    if (!assumed.has(a)) assumed.set(a, new Set());
    assumed.get(a).add(b);
    try {
      if (sa.flags & ts.SymbolFlags.Class || sb.flags & ts.SymbolFlags.Class) {
        if (!(sa.flags & ts.SymbolFlags.Class && sb.flags & ts.SymbolFlags.Class)) return false;
        const [want, got] = (sa.declarations ?? []).some(d => within(materialBase, d)) ? [a, b] : [b, a];
        const theirs = new Map(got.getProperties().map(p => [keyOf(p), p]));
        return want.getProperties().filter(declares).every(x => compare(x, theirs.get(keyOf(x))) === null);
      }
      const props = t => new Map(t.getProperties().map(p => [keyOf(p), p]));
      const [pa, pb] = [props(a), props(b)];
      if (pa.size !== pb.size) return false;
      for (const [key, x] of pa) {
        const y = pb.get(key);
        if (!y || optional(x) !== optional(y) || readonly(x) !== readonly(y)) return false;
        if (!equivalent(checker.getTypeOfSymbol(x), checker.getTypeOfSymbol(y), depth + 1)) return false;
      }
      return true;
    } finally {
      assumed.get(a).delete(b);
    }
  }
  const same = (a, b) => equivalent(a, b) && JSON.stringify(escapes(a)) === JSON.stringify(escapes(b));
  const typeDiff = (what, want, got) => (same(want, got) ? null : `${what} ${str(got)} != ${str(want)}`);
  const readonly = symbol => {
    const decls = symbol.declarations ?? [];
    if (decls.some(d => ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Readonly)) return true;
    return decls.some(ts.isGetAccessorDeclaration) && !decls.some(ts.isSetAccessorDeclaration);
  };
  const optional = symbol => (symbol.flags & ts.SymbolFlags.Optional) !== 0;
  const isMethod = symbol => (symbol.flags & ts.SymbolFlags.Method) !== 0;
  const setterType = symbol => {
    const set = (symbol.declarations ?? []).find(d => ts.isSetAccessorDeclaration(d) && d.parameters[0]?.type);
    return set ? checker.getTypeFromTypeNode(set.parameters[0].type) : null;
  };
  const paramOptional = p => {
    const d = p.valueDeclaration;
    return !!d && ts.isParameter(d) && checker.isOptionalParameter(d);
  };
  const paramRest = p => { const d = p.valueDeclaration; return !!d && ts.isParameter(d) && !!d.dotDotDotToken; };
  // Methods: every overload, each parameter's type, optionality and rest-ness separately, and the return type (a method's
  // parameters are bivariant even under strictFunctionTypes, so whole-signature assignability would be too weak).
  const signatures = (want, got) => {
    const a = checker.getSignaturesOfType(checker.getTypeOfSymbol(want), ts.SignatureKind.Call);
    const b = checker.getSignaturesOfType(checker.getTypeOfSymbol(got), ts.SignatureKind.Call);
    if (a.length !== b.length) return `signatures ${b.length} != ${a.length}`;
    for (let i = 0; i < a.length; i++) {
      const at = i ? ` (overload ${i + 1})` : '';
      const pa = a[i].getParameters();
      const pb = b[i].getParameters();
      if (pa.length !== pb.length) return `parameters${at} ${pb.length} != ${pa.length}`;
      if ((a[i].getTypeParameters()?.length ?? 0) !== (b[i].getTypeParameters()?.length ?? 0)) return `type parameters${at}`;
      for (let j = 0; j < pa.length; j++) {
        const name = `parameter ${j + 1}${at}`;
        if (paramOptional(pa[j]) !== paramOptional(pb[j])) return `${name} optional ${paramOptional(pb[j])} != ${paramOptional(pa[j])}`;
        if (paramRest(pa[j]) !== paramRest(pb[j])) return `${name} rest ${paramRest(pb[j])} != ${paramRest(pa[j])}`;
        const d = typeDiff(name, checker.getTypeOfSymbol(pa[j]), checker.getTypeOfSymbol(pb[j]));
        if (d) return d;
      }
      const d = typeDiff(`return${at}`, a[i].getReturnType(), b[i].getReturnType());
      if (d) return d;
    }
    return null;
  };
  const compare = (want, got) => {
    if (!got || !(got.declarations ?? []).some(typed)) return 'missing from the .d.ts';
    if (isMethod(want) !== isMethod(got)) return `kind ${isMethod(got) ? 'method' : 'property'} != ${isMethod(want) ? 'method' : 'property'}`;
    if (optional(want) !== optional(got)) return `optional ${optional(got)} != ${optional(want)}`;
    if (readonly(want) !== readonly(got)) return `readonly ${readonly(got)} != ${readonly(want)}`;
    if (isMethod(want)) return signatures(want, got);
    const read = typeDiff('type', checker.getTypeOfSymbol(want), checker.getTypeOfSymbol(got));
    if (read) return read;
    const [ws, gs] = [setterType(want), setterType(got)];
    if (ws && gs) return typeDiff('setter type', ws, gs);
    return ws || gs ? `setter ${gs ? 'declared' : 'missing'}` : null;
  };
  const out = {};
  for (const t of tags) {
    const want = membersOf(materialBase, t);
    if (!want) throw new Error(`api: material's .d.ts does not export ${t.class} from ${t.module}`);
    const got = membersOf(candidateBase, t);
    const checks = {};
    for (const [key, symbol] of want) {
      if (!declares(symbol)) continue;
      checks[key] = got ? compare(symbol, got.get(key)) : `${t.module.replace(/\.js$/, '.d.ts')} does not export ${t.class}`;
    }
    out[t.tag] = checks;
  }
  return out;
}

/**
 * Everything the gates read from one package: `moduleDir` holds its module tree (Substance: `<build>/dist`; Material: the
 * package itself), `manifest` its custom elements manifest. Returns { files, runtime, declared, registration, styles,
 * manifest, declarations } (`declarations`: declarationChecks against Material's `.d.ts`).
 */
export function candidateData(moduleDir, manifest, gated) {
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
    declarations: declarationChecks(materialDir(), moduleDir, inventory.tags.tags, gated),
  };
}

/** The built Substance package's data for the gates (built into scratch when needed). */
export function substanceData() {
  const dir = buildSubstance();
  const pending = new Set(readJson(PENDING).manifest);
  return candidateData(path.join(dir, 'dist'), JSON.parse(readFileSync(path.join(dir, 'custom-elements.json'), 'utf8')),
    new Set(inventory.tags.tags.map(t => t.tag).filter(t => !pending.has(t))));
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
export const materialData = () => candidateData(materialDir(), null, new Set(inventory.tags.tags.map(t => t.tag)));

/** @material/web 2.5.0's custom elements manifest, as published. */
export const materialManifest = () => JSON.parse(readFileSync(path.join(materialDir(), 'custom-elements.json'), 'utf8'));

/** The committed pending list and ledger. */
export const committedLists = () => ({ pending: readJson(PENDING), ledger: readJson(LEDGER) });
