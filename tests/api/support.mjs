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
import { EVENT_TESTS, SPEC_PATH, specRefusals, specTitles } from './gates.mjs';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const PACKAGE = 'packages/substance';
export const BUILD_SCRIPT = 'node ../../scripts/sync.mjs barrel && tsc -p tsconfig.json && pnpm run analyze '
  + '&& node ../../scripts/sync.mjs notices packages/substance/THIRD_PARTY_NOTICES.md';
export const PENDING = 'tests/api/pending.json';
export const LEDGER = 'tests/api/ledger.json';
export const GATES = Object.freeze(['import-surface', 'manifest', 'tokens', 'docs']);
const PACKAGE_FILES = ['package.json', 'tsconfig.json', 'custom-elements-manifest.config.mjs'];
const SCRATCH = '.airig/api';

export const readJson = (rel, base = root) => JSON.parse(readFileSync(path.join(base, rel), 'utf8'));
export const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const inventory = Object.freeze({
  tags: readJson('inventory/tags.json'),
  importSurface: readJson('inventory/import-surface.json'),
  tokens: readJson('inventory/tokens.json'),
  docsContract: readJson('inventory/docs-contract.json'),
});

/** The installed @material/web 2.5.0 (checked by the inventory script). */
export const materialDir = () => packageDir(root);

/** Every regular file under `dir`, as sorted posix paths relative to it. */
export function walk(dir, rel = '', skip = () => false) {
  const out = [];
  for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    if (skip(child)) continue;
    const stat = lstatSync(path.join(dir, child));
    if (stat.isDirectory()) out.push(...walk(dir, child, skip));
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
/** The .d.ts comparison's difference for a public or protected member of the candidate's tag class Material's lacks. */
export const EXTRA = 'not a public or protected member of Material\'s class';

export const DECLARATION_OPTIONS = Object.freeze({ strict: true, strictNullChecks: true, strictFunctionTypes: true,
  noEmit: true, skipLibCheck: true });

/**
 * The `.d.ts` comparison (spec section 6.3; the rule is in tests/api/gates.mjs): reads each tag class from Material's `.d.ts`
 * (`materialBase`) and from the candidate's (`candidateBase`, the same module paths) in one TypeScript program, and compares
 * every member Material's class has with a type declared in Material's `.d.ts` or outside both packages, inherited ones
 * included (from Material's own classes, and from lit's LitElement and HTMLElement), the custom element and Lit
 * callbacks included, and the class itself and its tag map entry. Returns tag -> key (`name`, `static name`, `[symbol]`,
 * `new`: the class itself, `tag map`: its HTMLElementTagNameMap entry) -> null when the candidate's matches, else the
 * difference as text. `gated`: the tags not pending in the manifest gate, whose classes a type may name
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
  // A property's key, resolved: a symbol key (TypeScript names it `__@...`) is `[<the computed name's text>]`, and which
  // symbol it is (`keySymbol`) is compared by `member`; a string or number key is its name, quoted when it starts like a
  // symbol key or a quoted one (`"[MARK]"` is not `[MARK]`). A symbol key with no computed name to resolve it by keeps
  // TypeScript's own name, which is the symbol's identity.
  const computedName = symbol => (symbol.declarations ?? []).map(d => d.name).find(n => n && ts.isComputedPropertyName(n));
  const symbolKey = symbol => String(symbol.escapedName).startsWith('__@');
  const keyOf = symbol => {
    if (!symbolKey(symbol)) return /^["[]/.test(symbol.name) ? JSON.stringify(symbol.name) : symbol.name;
    const name = computedName(symbol);
    return name ? name.getText() : String(symbol.escapedName);
  };
  const keySymbol = symbol => {
    const name = symbolKey(symbol) && computedName(symbol);
    const type = name && checker.getTypeAtLocation(name.expression);
    return type && type.flags & ts.TypeFlags.UniqueESSymbol ? type.symbol : null;
  };
  // Properties by key; a key two properties share cannot be compared (`ambiguous`).
  const byKey = list => {
    const out = new Map();
    for (const p of list) out.set(keyOf(p), out.has(keyOf(p)) ? AMBIGUOUS : p);
    return out;
  };
  const AMBIGUOUS = Symbol('ambiguous key');
  // The tag's class as the package's tag module exports it, or null.
  const classIn = (base, t) => {
    const sf = program.getSourceFile(dts(base, t.module));
    const exported = sf && checker.getExportsOfModule(checker.getSymbolAtLocation(sf)).find(s => s.name === t.class);
    if (!exported) return null;
    return exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
  };
  // The class's members by key, instance and static side: key -> symbol; `new`: the class itself.
  const membersOf = (base, t) => {
    const cls = classIn(base, t);
    if (!cls) return null;
    const out = new Map([['new', cls]]);
    for (const [prefix, type] of [['', checker.getDeclaredTypeOfSymbol(cls)], ['static ', checker.getTypeOfSymbol(cls)]]) {
      for (const [key, symbol] of byKey(type.getProperties())) out.set(`${prefix}${key}`, symbol);
    }
    return out;
  };
  // A declaration inside `declare global { ... }` augments a global (HTMLElement's popover, say), not the tag class.
  const global = d => {
    for (let n = d.parent; n; n = n.parent) if (ts.isModuleDeclaration(n) && n.flags & ts.NodeFlags.GlobalAugmentation) return true;
    return false;
  };
  // A member's declarations; it "declares a type" when one is a method, or a property or accessor with a type annotation,
  // or a readonly property with a literal initializer (`readonly isTab = true;`); a private member's .d.ts declaration
  // has neither.
  const typed = d => ts.isMethodDeclaration(d) || ts.isMethodSignature(d)
    || ((ts.isPropertyDeclaration(d) || ts.isPropertySignature(d) || ts.isGetAccessorDeclaration(d)) && d.type)
    || (ts.isPropertyDeclaration(d) && d.initializer)
    || (ts.isSetAccessorDeclaration(d) && d.parameters[0]?.type);
  // A private member: an ES private name (`#private` in a .d.ts), or one whose every declaration is `private`. Also not a
  // member: a class's static `prototype` (TypeScript's, the instance type, compared as `new`).
  const hidden = symbol => String(symbol.escapedName).startsWith('__#') || symbol.name.startsWith('#')
    || !!(symbol.flags & ts.SymbolFlags.Prototype)
    || ((symbol.declarations ?? []).length > 0
      && symbol.declarations.every(d => ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Private));
  const str = type => checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);
  const F = ts.TypeFlags;
  const O = ts.ObjectFlags;
  const S = ts.SymbolFlags;
  const M = ts.ModifierFlags;
  const ESCAPE = F.Any | F.Unknown | F.Never;
  const PRIMITIVE = F.String | F.Number | F.BigInt | F.ESSymbol | F.Void | F.Undefined | F.Null | F.NonPrimitive;
  const LITERAL = F.StringLiteral | F.NumberLiteral | F.BigIntLiteral | F.BooleanLiteral | F.EnumLiteral | F.Enum;
  // Forms compared only as the same type: one type parameter (a generic signature's are each package's own, so a
  // generic method fails), one indexed access, one template literal type (TypeScript interns them).
  const IDENTICAL = F.TypeParameter | F.IndexedAccess | F.TemplateLiteral;
  // The type parameters of the signatures being compared, each paired with the other side's at the same position.
  const paired = new Map();
  if (typeof ts.getCheckFlags !== 'function') throw new Error('api: typescript has no getCheckFlags');
  const target = t => (t.objectFlags & O.Reference ? t.target : t);
  // A reference's type arguments; a class or interface's own declared type (its target) has none but its `this` type.
  const argsOf = t => (t.flags & F.Object && t.objectFlags & O.Reference && t.target !== t ? checker.getTypeArguments(t) : []);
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
  // An object type with no name of its own: a type literal, a function type, an object literal, a mapped type
  // (Record<string, T>, Partial<T>), or an instantiation of one (lit's TemplateResult<1>).
  const anonymous = t => !!(t.objectFlags & (O.Anonymous | O.Mapped | O.ObjectLiteral)) && !(target(t).symbol?.flags & S.Class);
  // An interface either package declares (not a class an interface merges into: a class is compared by its own rule).
  const pkgInterface = t => !!(target(t).symbol?.flags & S.Interface) && !(target(t).symbol.flags & S.Class)
    && placeOf(target(t).symbol) !== null;
  // The type forms the comparison handles, each by its own rule in `equivalent` (the list is in tests/api/gates.mjs); any
  // other form is a difference that names it (fail closed).
  const formOf = t => {
    if (t.flags & ESCAPE) return t.flags & F.Any ? 'any' : t.flags & F.Unknown ? 'unknown' : 'never';
    if (t.flags & PRIMITIVE) return 'primitive';
    if (t.flags & F.Union) return 'union';
    if (t.flags & LITERAL) return 'literal';
    if (t.flags & F.UniqueESSymbol) return 'unique symbol';
    if (t.flags & F.Intersection) return 'intersection';
    if (t.flags & F.TypeParameter) return t.isThisType ? 'this' : 'type parameter';
    if (t.flags & F.IndexedAccess) return 'indexed access';
    if (t.flags & F.TemplateLiteral) return 'template literal';
    if (!(t.flags & F.Object)) return null;
    const tg = target(t);
    if (tg.objectFlags & O.Tuple) return 'tuple';
    if (anonymous(t)) return t.objectFlags & O.Mapped ? 'mapped type' : 'object type';
    if (tg.symbol?.flags & S.Class && tg.objectFlags & O.Class) return t === tg ? 'class' : 'generic class reference';
    if (tg.symbol?.flags & S.Interface && tg.objectFlags & O.Interface) return t === tg ? 'interface' : 'generic interface reference';
    return null;
  };
  const flagNames = (e, v) => Object.entries(e).filter(([, x]) => typeof x === 'number' && x > 0 && (x & (x - 1)) === 0 && v & x)
    .map(([k]) => k).join('|');
  const unhandledName = t => `${flagNames(F, t.flags)}${t.flags & F.Object ? ` (${flagNames(O, t.objectFlags)})` : ''}`;
  // A walk over every position of a type: union and intersection members, type and alias arguments, tuple elements; for
  // a type compared by structure (an anonymous object type, an interface either package declares), its properties (an
  // interface's: those either package declares; the rest are the same lib declarations on both sides), index signatures
  // and signatures (this parameter, parameters, type predicate, return). It counts every occurrence (not once per
  // distinct type: any is one type) of any, unknown and never, and collects the forms `formOf` does not handle. A walk
  // that does not finish within its bounds fails (`overflow`).
  const inspect = type => {
    const found = { any: 0, unknown: 0, never: 0, overflow: 0, unhandled: [] };
    let steps = 0;
    const walk = (t, onPath, depth) => {
      if (onPath.has(t)) return;
      if (depth > 16 || ++steps > 50000) { found.overflow = 1; return; }
      const form = formOf(t);
      if (form === null) {
        if (!found.unhandled.includes(unhandledName(t))) found.unhandled.push(unhandledName(t));
        return;
      }
      if (form in found) found[form]++;
      const next = [...(t.aliasTypeArguments ?? [])];
      if (t.isUnionOrIntersection()) next.push(...t.types);
      if (t.flags & F.Object) {
        next.push(...argsOf(t));
        if (anonymous(t) || pkgInterface(t)) {
          for (const p of t.getProperties()) if (anonymous(t) || placeOf(p) !== null) next.push(checker.getTypeOfSymbol(p));
          for (const info of checker.getIndexInfosOfType(t)) next.push(info.keyType, info.type);
          for (const kind of [ts.SignatureKind.Call, ts.SignatureKind.Construct]) {
            for (const sig of checker.getSignaturesOfType(t, kind)) {
              if (sig.thisParameter) next.push(checker.getTypeOfSymbol(sig.thisParameter));
              for (const p of sig.getParameters()) next.push(checker.getTypeOfSymbol(p));
              const q = checker.getTypePredicateOfSignature(sig);
              if (q?.type) next.push(q.type);
              next.push(sig.getReturnType());
            }
          }
        }
      }
      const path = new Set(onPath).add(t);
      for (const x of next) walk(x, path, depth + 1);
    };
    walk(type, new Set(), 0);
    return found;
  };
  // Each tag's class, as each package's tag module exports it (Substance declares it in `<path>/class.d.ts`): class
  // symbol -> tag.
  const tagOf = new Map();
  for (const t of tags) for (const base of [materialBase, candidateBase]) { const cls = classIn(base, t); if (cls) tagOf.set(cls, t.tag); }
  // A member of a Material class with a type declared in Material's .d.ts or outside both packages: what the class inherits
  // from lit's LitElement and from HTMLElement is compared too (not a global augmentation; nor a declaration in the
  // candidate's package, unless the candidate is Material itself).
  const declares = symbol => {
    const decls = (symbol.declarations ?? []).filter(d => (within(materialBase, d) || !within(candidateBase, d)) && !global(d));
    return decls.length > 0 && decls.some(typed);
  };
  // Pairs of types whose structure is being compared further up: a revisited pair is assumed equivalent, which is sound
  // because the comparison in progress inspects every member of that pair and fails if any differs (a type that names
  // itself, as a controller's method naming its class). Past the depth bound the types are not equivalent (fail closed).
  const assumed = new Map();
  const pairwise = (xs, ys, depth) => xs.length === ys.length && xs.every((x, i) => equivalent(x, ys[i], depth + 1));
  const matched = (xs, ys, depth) => xs.length === ys.length && xs.every(x => ys.some(y => equivalent(x, y, depth + 1)))
    && ys.every(y => xs.some(x => equivalent(x, y, depth + 1)));
  // Equivalent types, form by form (`formOf`); mutual assignability is used only between primitives and literals, since
  // it lets any match everything and compares method parameters bivariantly:
  // - any, unknown and never only match themselves; a package's unique symbol matches the other's at the same path;
  // - polymorphic this only matches this (each is the type of the object the member is read from);
  // - a type parameter matches the same one or the other signature's at the same position (`signatureList`); an
  //   indexed access or a template literal type only matches the same type;
  // - unions and intersections: each member matches one on the other side;
  // - one generic declaration (Array, Promise, a tuple, lit's PropertyValueMap) with each type argument equivalent;
  //   one type alias with equivalent arguments; else an alias is compared by what it stands for;
  // - two classes: each package's class of one tag, or corresponding ones; the class of a tag in `gated` is taken as
  //   itself (it is gated in its own right), any other matches on every member Material's side has (`declares`: its
  //   own and inherited ones, lit's and HTMLElement's included), by the member rule;
  // - a tuple: the same arity, optional and rest elements and readonly-ness, each element equivalent;
  // - a corresponding interface, or two anonymous object types (type literal, function type, object literal, mapped
  //   type): by structure (`structure`);
  // - a lib interface or class (HTMLElement, CSSResult): only itself; any other form: never (`inspect` names it).
  function equivalent(a, b, depth = 0) {
    if (a === b) return true;
    if (depth > 24) return false;
    if (a.flags & ESCAPE || b.flags & ESCAPE) {
      return (a.flags & ESCAPE) === (b.flags & ESCAPE) && a.intrinsicName === b.intrinsicName;
    }
    if (a.flags & F.UniqueESSymbol || b.flags & F.UniqueESSymbol) {
      return !!(a.flags & b.flags & F.UniqueESSymbol) && corresponds(a.symbol, b.symbol);
    }
    if (a.isUnion() || b.isUnion()) return a.isUnion() && b.isUnion() && matched(a.types, b.types, depth);
    if (a.isIntersection() || b.isIntersection()) return a.isIntersection() && b.isIntersection() && matched(a.types, b.types, depth);
    if (a.isThisType || b.isThisType) return !!a.isThisType && !!b.isThisType;
    if (a.flags & F.TypeParameter && paired.get(a) === b) return true;
    const [fa, fb] = [formOf(a), formOf(b)];
    if (fa === null || fb === null || a.flags & IDENTICAL || b.flags & IDENTICAL) return false;
    if ((fa === 'primitive' || fa === 'literal') && (fb === 'primitive' || fb === 'literal')) {
      return checker.isTypeAssignableTo(a, b) && checker.isTypeAssignableTo(b, a);
    }
    if (!(a.flags & F.Object && b.flags & F.Object)) return false;
    if (a.aliasSymbol && a.aliasSymbol === b.aliasSymbol && pairwise(a.aliasTypeArguments ?? [], b.aliasTypeArguments ?? [], depth)) return true;
    const [ta, tb] = [target(a), target(b)];
    if (ta === tb) return ta !== a && tb !== b && pairwise(argsOf(a), argsOf(b), depth);
    if (ta.objectFlags & O.Tuple || tb.objectFlags & O.Tuple) return false;
    const [sa, sb] = [ta.symbol, tb.symbol];
    if (!anonymous(a) && !anonymous(b) && sa?.flags & S.Class && sb?.flags & S.Class) {
      const tag = tagOf.get(sa);
      if (tag !== tagOf.get(sb) || (tag === undefined && !corresponds(sa, sb)) || !pairwise(argsOf(a), argsOf(b), depth)) return false;
      if (tag !== undefined && gated.has(tag)) return true;
      return assuming(a, b, () => {
        const [want, got] = (sa.declarations ?? []).some(d => within(materialBase, d)) ? [a, b] : [b, a];
        const theirs = byKey(got.getProperties());
        const ours = byKey(want.getProperties());
        return [...ours.values()].every(x => x !== AMBIGUOUS && (!declares(x) || compare(x, theirs.get(keyOf(x))) === null));
      });
    }
    const interfaces = !anonymous(a) && !anonymous(b) && sa?.flags & S.Interface && sb?.flags & S.Interface && corresponds(sa, sb);
    if (!interfaces && !(anonymous(a) && anonymous(b))) return false;
    if (!pairwise(argsOf(a), argsOf(b), depth)) return false;
    return assuming(a, b, () => structure(a, b, depth));
  }
  function assuming(a, b, compareThem) {
    if (assumed.get(a)?.has(b)) return true;
    if (!assumed.has(a)) assumed.set(a, new Set());
    assumed.get(a).add(b);
    try {
      return compareThem();
    } finally {
      assumed.get(a).delete(b);
    }
  }
  // Two object types by structure: the same properties (by key, each by the member rule); the same call and construct
  // signatures (`signatureList`); the same index signatures (key type, readonly, type).
  function structure(a, b, depth) {
    const [pa, pb] = [byKey(a.getProperties()), byKey(b.getProperties())];
    if (pa.size !== pb.size) return false;
    for (const [key, x] of pa) {
      const y = pb.get(key);
      if (!y || x === AMBIGUOUS || y === AMBIGUOUS) return false;
      if (x !== y && member(x, y, depth + 1) !== null) return false;
    }
    for (const kind of [ts.SignatureKind.Call, ts.SignatureKind.Construct]) {
      if (signatureList(checker.getSignaturesOfType(a, kind), checker.getSignaturesOfType(b, kind), depth + 1) !== null) return false;
    }
    const [ia, ib] = [checker.getIndexInfosOfType(a), checker.getIndexInfosOfType(b)];
    return indexDiff(ia, ib, depth + 1) === null;
  }
  // Index signatures: the same number, each matching one by key type, readonly and type.
  function indexDiff(ia, ib, depth) {
    const text = list => list.map(x => `${x.isReadonly ? 'readonly ' : ''}[${str(x.keyType)}]: ${str(x.type)}`).join(', ') || 'none';
    const ok = ia.length === ib.length && ia.every(x => ib.some(y => x.isReadonly === y.isReadonly
      && equivalent(x.keyType, y.keyType, depth) && same(x.keyType, y.keyType, depth) && same(x.type, y.type, depth)));
    return ok ? null : `index signatures ${text(ib)} != ${text(ia)}`;
  }
  // Equivalent, with the same escapes at every position and every form handled on both sides.
  const sameOrWhy = (a, b, depth = 0) => {
    const [ia, ib] = [inspect(a), inspect(b)];
    const unhandled = [...new Set([...ia.unhandled, ...ib.unhandled])];
    if (unhandled.length) return `unhandled type form ${unhandled.join(', ')}`;
    if (ia.overflow || ib.overflow) return 'type too deep to compare';
    if (!equivalent(a, b, depth) || JSON.stringify(ia) !== JSON.stringify(ib)) return `${str(b)} != ${str(a)}`;
    return null;
  };
  const same = (a, b, depth = 0) => sameOrWhy(a, b, depth) === null;
  const typeDiff = (what, want, got, depth = 0) => {
    const why = sameOrWhy(want, got, depth);
    return why === null ? null : `${what} ${why}`;
  };
  const readonly = symbol => {
    const decls = symbol.declarations ?? [];
    if (ts.getCheckFlags(symbol) & ts.CheckFlags.Readonly) return true;
    if (decls.some(d => ts.getCombinedModifierFlags(d) & M.Readonly)) return true;
    return decls.some(ts.isGetAccessorDeclaration) && !decls.some(ts.isSetAccessorDeclaration);
  };
  const optional = symbol => (symbol.flags & S.Optional) !== 0;
  const isMethod = symbol => (symbol.flags & S.Method) !== 0;
  // A field, or an accessor with a getter, a setter or both: overriding one with another is an error for a subclass
  // (TS2610, TS2611), and a getter alone is read-only.
  const accessor = symbol => {
    const decls = symbol.declarations ?? [];
    const parts = [decls.some(ts.isGetAccessorDeclaration) && 'get', decls.some(ts.isSetAccessorDeclaration) && 'set'].filter(Boolean);
    return parts.length ? `accessor (${parts.join(' ')})` : 'field';
  };
  const accessOf = flags => `${flags & M.Private ? 'private' : flags & M.Protected ? 'protected' : 'public'}${flags & M.Abstract ? ' abstract' : ''}`;
  // Public, protected or private, and abstract: of the member, and of a getter and a setter each.
  const access = symbol => {
    const decls = (symbol.declarations ?? []).filter(d => ts.isGetAccessorDeclaration(d) || ts.isSetAccessorDeclaration(d));
    if (!decls.length) return accessOf(ts.getDeclarationModifierFlagsFromSymbol(symbol));
    return [...new Set(decls.map(d => `${ts.isGetAccessorDeclaration(d) ? 'get' : 'set'} ${accessOf(ts.getCombinedModifierFlags(d))}`))].sort().join(', ');
  };
  // Polymorphic this: TypeScript reads a class's or interface's members with this replaced by that type, so a member
  // declared with `this` (anywhere in its declaration) is also compared as declared, where this stays this.
  const hasThis = symbol => (symbol.declarations ?? []).some(function find(n) {
    return n.kind === ts.SyntaxKind.ThisType || !!ts.forEachChild(n, find);
  });
  const declared = symbol => {
    let s = symbol;
    while (s.links?.target) s = s.links.target;
    return s;
  };
  const setterType = symbol => {
    const set = (symbol.declarations ?? []).find(d => ts.isSetAccessorDeclaration(d) && d.parameters[0]?.type);
    return set ? checker.getTypeFromTypeNode(set.parameters[0].type) : null;
  };
  const paramOptional = p => {
    const d = p.valueDeclaration;
    return !!d && ts.isParameter(d) && checker.isOptionalParameter(d);
  };
  const paramRest = p => { const d = p.valueDeclaration; return !!d && ts.isParameter(d) && !!d.dotDotDotToken; };
  const predicate = p => (p ? checker.typePredicateToString(p) : 'none');
  // Signatures: every overload in order, each with abstract (a construct signature), a constructor's accessibility, its
  // type parameters, this parameter, each parameter's type, optionality and rest-ness separately, any type predicate, and
  // the return type (parameters are bivariant for methods even under strictFunctionTypes, so whole-signature
  // assignability would be too weak).
  function signatureList(a, b, depth = 0) {
    if (a.length !== b.length) return `signatures ${b.length} != ${a.length}`;
    for (let i = 0; i < a.length; i++) {
      const at = i ? ` (overload ${i + 1})` : '';
      if (a[i].getParameters().length !== b[i].getParameters().length) return `parameters${at} ${b[i].getParameters().length} != ${a[i].getParameters().length}`;
      const [abstractA, abstractB] = [!!(a[i].flags & ts.SignatureFlags.Abstract), !!(b[i].flags & ts.SignatureFlags.Abstract)];
      if (abstractA !== abstractB) return `abstract${at} ${abstractB} != ${abstractA}`;
      if (signatureAccess(a[i]) !== signatureAccess(b[i])) return `access${at} ${signatureAccess(b[i])} != ${signatureAccess(a[i])}`;
      const [tpa, tpb] = [a[i].getTypeParameters() ?? [], b[i].getTypeParameters() ?? []];
      if (tpa.length !== tpb.length) return `type parameters${at} ${tpb.length} != ${tpa.length}`;
      tpa.forEach((x, j) => paired.set(x, tpb[j]));
      try {
        const d = typeParameterDiff(tpa, tpb, at, depth) ?? signatureBody(a[i], b[i], at, depth);
        if (d) return d;
      } finally {
        tpa.forEach(x => paired.delete(x));
      }
    }
    return null;
  }
  // A constructor's accessibility; an implicit one has its base class constructor's (TypeScript reads it from there).
  function signatureAccess(sig) {
    const d = sig.declaration;
    return d && ts.isConstructorDeclaration(d) ? accessOf(ts.getCombinedModifierFlags(d)) : 'public';
  }
  // Type parameters at the same positions: each one's modifiers (const, in, out), constraint and default, with the pairs
  // in `paired`.
  const typeParameterModifiers = tp => (tp.symbol?.declarations ?? []).flatMap(d => (d.modifiers ?? []).map(m => ts.tokenToString(m.kind)))
    .sort().join(' ') || 'none';
  function typeParameterDiff(tpa, tpb, at, depth) {
    for (let j = 0; j < tpa.length; j++) {
      const [ma, mb] = [typeParameterModifiers(tpa[j]), typeParameterModifiers(tpb[j])];
      if (ma !== mb) return `type parameter ${j + 1}${at} modifiers ${mb} != ${ma}`;
      for (const [what, get] of [['constraint', t => t.getConstraint()], ['default', t => t.getDefault()]]) {
        const [x, y] = [get(tpa[j]), get(tpb[j])];
        if (!x !== !y) return `type parameter ${j + 1}${at} ${what} ${y ? 'declared' : 'missing'}`;
        const d = x ? typeDiff(`type parameter ${j + 1}${at} ${what}`, x, y, depth) : null;
        if (d) return d;
      }
    }
    return null;
  }
  // One signature's this parameter, parameters (optional, rest, type), type predicate and return type.
  function signatureBody(sa, sb, at, depth) {
    const [pa, pb] = [sa.getParameters(), sb.getParameters()];
    const [ta, tb] = [sa.thisParameter, sb.thisParameter];
    if (!!ta !== !!tb) return `this parameter${at} ${tb ? 'declared' : 'missing'}`;
    if (ta) {
      const d = typeDiff(`this parameter${at}`, checker.getTypeOfSymbol(ta), checker.getTypeOfSymbol(tb), depth);
      if (d) return d;
    }
    for (let j = 0; j < pa.length; j++) {
      const name = `parameter ${j + 1}${at}`;
      if (paramOptional(pa[j]) !== paramOptional(pb[j])) return `${name} optional ${paramOptional(pb[j])} != ${paramOptional(pa[j])}`;
      if (paramRest(pa[j]) !== paramRest(pb[j])) return `${name} rest ${paramRest(pb[j])} != ${paramRest(pa[j])}`;
      const d = typeDiff(name, checker.getTypeOfSymbol(pa[j]), checker.getTypeOfSymbol(pb[j]), depth);
      if (d) return d;
    }
    const [qa, qb] = [checker.getTypePredicateOfSignature(sa), checker.getTypePredicateOfSignature(sb)];
    if (!!qa !== !!qb || (qa && (qa.kind !== qb.kind || qa.parameterIndex !== qb.parameterIndex || !qa.type !== !qb.type))) {
      return `type predicate${at} ${predicate(qb)} != ${predicate(qa)}`;
    }
    if (qa?.type) {
      const d = typeDiff(`type predicate${at}`, qa.type, qb.type, depth);
      if (d) return d;
    }
    return typeDiff(`return${at}`, sa.getReturnType(), sb.getReturnType(), depth);
  }
  const callSignatures = symbol => checker.getSignaturesOfType(checker.getTypeOfSymbol(symbol), ts.SignatureKind.Call);
  // The member rule: the key (a symbol key's symbol), kind (method; accessor with getter, setter or both; field),
  // optional, readonly, public, protected or private (an accessor's getter and setter each) and abstract, and the types:
  // a method's signatures, a property's type and any setter's type; a member declared with `this`, again as declared.
  function member(want, got, depth = 0) {
    const [ka, kb] = [keySymbol(want), keySymbol(got)];
    const keyText = k => (k ? `symbol ${k.name}${placeOf(k) ? ` in ${placeOf(k)}` : ''}` : 'not a unique symbol');
    if (!!ka !== !!kb || (ka && !corresponds(ka, kb))) return `key ${keyText(kb)} != ${keyText(ka)}`;
    const d = memberAsRead(want, got, depth);
    if (d || !(hasThis(want) || hasThis(got))) return d;
    const [dw, dg] = [declared(want), declared(got)];
    if (dw === want && dg === got) return null;
    const asDeclared = memberAsRead(dw, dg, depth);
    return asDeclared && `as declared (polymorphic this): ${asDeclared}`;
  }
  function memberAsRead(want, got, depth) {
    if (isMethod(want) !== isMethod(got)) return `kind ${isMethod(got) ? 'method' : 'property'} != ${isMethod(want) ? 'method' : 'property'}`;
    if (accessor(want) !== accessor(got)) return `kind ${accessor(got)} != ${accessor(want)}`;
    if (optional(want) !== optional(got)) return `optional ${optional(got)} != ${optional(want)}`;
    if (readonly(want) !== readonly(got)) return `readonly ${readonly(got)} != ${readonly(want)}`;
    if (access(want) !== access(got)) return `${access(got)} != ${access(want)}`;
    if (isMethod(want)) return signatureList(callSignatures(want), callSignatures(got), depth);
    const read = typeDiff('type', checker.getTypeOfSymbol(want), checker.getTypeOfSymbol(got), depth);
    if (read) return read;
    const [ws, gs] = [setterType(want), setterType(got)];
    if (ws && gs) return typeDiff('setter type', ws, gs, depth);
    return ws || gs ? `setter ${gs ? 'declared' : 'missing'}` : null;
  }
  const compare = (want, got) => {
    if (!got || !(got.declarations ?? []).some(typed)) return 'missing from the .d.ts';
    return member(want, got);
  };
  // The class itself: abstract or not; its constructors (accessibility, each parameter and the return separately); call
  // signatures merged into its instance or static side; the index signatures of its instances and its static side.
  const construction = (want, got) => {
    const abstract = cls => !!(cls.declarations ?? []).some(d => ts.getCombinedModifierFlags(d) & M.Abstract);
    if (abstract(want) !== abstract(got)) return `abstract ${abstract(got)} != ${abstract(want)}`;
    const [sw, sg] = [checker.getTypeOfSymbol(want), checker.getTypeOfSymbol(got)];
    const [iw, ig] = [checker.getDeclaredTypeOfSymbol(want), checker.getDeclaredTypeOfSymbol(got)];
    const C = ts.SignatureKind;
    return signatureList(checker.getSignaturesOfType(sw, C.Construct), checker.getSignaturesOfType(sg, C.Construct))
      ?? prefixed('call', signatureList(checker.getSignaturesOfType(iw, C.Call), checker.getSignaturesOfType(ig, C.Call)))
      ?? prefixed('static call', signatureList(checker.getSignaturesOfType(sw, C.Call), checker.getSignaturesOfType(sg, C.Call)))
      ?? indexDiff(checker.getIndexInfosOfType(iw), checker.getIndexInfosOfType(ig), 0)
      ?? prefixed('static', indexDiff(checker.getIndexInfosOfType(sw), checker.getIndexInfosOfType(sg), 0));
  };
  const prefixed = (what, d) => (d === null ? null : `${what} ${d}`);
  // The `HTMLElementTagNameMap` entries (what `document.createElement(tag)` returns) in every `.d.ts` of a package, read
  // syntactically: tag -> [{ rel, node }], from `declare global` blocks and from global (non-module) declaration files.
  const tagMaps = new Map();
  const tagMapsOf = base => {
    if (tagMaps.has(base)) return tagMaps.get(base);
    const entries = new Map();
    for (const rel of walk(base, '', r => path.posix.basename(r) === 'node_modules').filter(r => r.endsWith('.d.ts'))) {
      const sf = ts.createSourceFile(rel, readFileSync(path.join(base, rel), 'utf8'), ts.ScriptTarget.Latest, true);
      const visit = n => {
        if (ts.isPropertySignature(n) && ts.isInterfaceDeclaration(n.parent) && n.parent.name.text === 'HTMLElementTagNameMap'
          && (global(n.parent) || (n.parent.parent === sf && !ts.isExternalModule(sf))) && n.name) {
          const key = ts.isStringLiteral(n.name) || ts.isIdentifier(n.name) || ts.isNoSubstitutionTemplateLiteral(n.name) ? n.name.text : null;
          if (key !== null) entries.set(key, [...(entries.get(key) ?? []), { rel, node: n }]);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    tagMaps.set(base, entries);
    return entries;
  };
  // The tag's entry: exactly one in the whole package, in the tag module, neither optional nor readonly, whose type is the
  // instance type of the class the tag module declares for the tag (not its static side, `typeof MdX`, nor any other
  // type). Returns null when it is, else the difference.
  const tagMapDiff = (base, t) => {
    const module = t.module.replace(/\.js$/, '.d.ts');
    const found = tagMapsOf(base).get(t.tag) ?? [];
    const where = `HTMLElementTagNameMap['${t.tag}']`;
    if (!found.length) return `${where} missing`;
    if (found.length > 1) return `${where} declared ${found.length} times (${found.map(f => f.rel).join(', ')})`;
    const [{ rel, node }] = found;
    if (rel !== module) return `${where} in ${rel}, not in ${module}`;
    if (node.questionToken || node.modifiers?.length || !node.type) return `${where} in ${module} is not its class`;
    const sf = program.getSourceFile(dts(base, t.module));
    const inProgram = sf && (function find(n) {
      if (ts.isPropertySignature(n) && n.pos === node.pos && n.end === node.end) return n;
      return ts.forEachChild(n, find);
    })(sf);
    const type = inProgram?.type && checker.getTypeFromTypeNode(inProgram.type);
    const cls = type?.symbol;
    const instance = !!cls && cls.flags & ts.SymbolFlags.Class && checker.getDeclaredTypeOfSymbol(cls) === type;
    return instance && tagOf.get(cls) === t.tag ? null : `${where} in ${module} is not its class`;
  };
  const out = {};
  for (const t of tags) {
    const want = membersOf(materialBase, t);
    if (!want) throw new Error(`api: material's .d.ts does not export ${t.class} from ${t.module}`);
    const got = membersOf(candidateBase, t);
    const checks = {};
    const missing = `${t.module.replace(/\.js$/, '.d.ts')} does not export ${t.class}`;
    for (const [key, symbol] of want) {
      if (symbol === AMBIGUOUS || got?.get(key) === AMBIGUOUS) { checks[key] = 'ambiguous key'; continue; }
      if (key !== 'new' && !declares(symbol)) continue;
      checks[key] = !got ? missing : key === 'new' ? construction(symbol, got.get('new')) : compare(symbol, got.get(key));
    }
    const mapWant = tagMapDiff(materialBase, t);
    if (mapWant) throw new Error(`api: material's .d.ts: ${mapWant}`);
    checks['tag map'] = !got ? missing : tagMapDiff(candidateBase, t);
    // The other direction: every public or protected member of the candidate's class (its own, inherited ones wherever
    // declared, statics included) is one Material's class has with a type, compared above; any other is a difference,
    // `EXTRA`, also when Material's member of that name is private (the manifest gate lists the Substance extensions it
    // allows instead). A private member of the candidate's is not compared.
    for (const [key, symbol] of got ?? []) {
      if (key === 'new' || Object.hasOwn(checks, key)) continue;
      if (symbol === AMBIGUOUS) { checks[key] = 'ambiguous key'; continue; }
      if (hidden(symbol)) continue;
      checks[key] = EXTRA;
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

/**
 * tests/product/events.json and the literal test titles of every spec it names (null for a spec that does not exist), for
 * the manifest gate's event backing.
 */
export function eventTests(base = root) {
  const events = readJson(EVENT_TESTS, base);
  const titles = new Map();
  const refusals = new Map();
  for (const byEvent of Object.values(events?.events ?? {})) {
    for (const entry of Object.values(byEvent ?? {})) {
      const spec = entry?.spec;
      if (typeof spec !== 'string' || !SPEC_PATH.test(spec) || titles.has(spec)) continue;
      let source = null;
      try { if (lstatSync(path.join(base, spec)).isFile()) source = readFileSync(path.join(base, spec), 'utf8'); } catch { /* missing */ }
      titles.set(spec, source === null ? null : specTitles(source));
      if (source !== null) refusals.set(spec, specRefusals(source));
    }
  }
  return { events, titles, refusals };
}

/** The committed pending list and ledger. */
export const committedLists = () => ({ pending: readJson(PENDING), ledger: readJson(LEDGER) });
