// The API gates as pure functions over already-read data, so each test file can run a gate against the built Substance
// package, against @material/web itself (every pending entry must then count as satisfied) and against edited copies.
//
// Every gate returns { problems, extensions, notes, ledgered }. `problems` must be empty for the gate to pass. A gate compares
// every inventory entry: one listed in tests/api/pending.json must still differ (a pending entry that already matches is a
// problem, so the list only shrinks); one not listed must match, apart from differences an entry of tests/api/ledger.json
// names (a ledger entry that no longer matches a difference is a problem too). The pending list and the ledger may only name
// what the inventory holds.
import { createRequire } from 'node:module';
import { varReads } from '../../scripts/inventory/material-web.mjs';
import { EXTRA, GATES, byCodePoint } from './support.mjs';

const sorted = list => [...list].sort(byCodePoint);
const isSortedUnique = list => list.every((v, i) => i === 0 || byCodePoint(list[i - 1], v) < 0);
const result = () => ({ problems: [], extensions: [], notes: [], ledgered: [] });

// ---------------------------------------------------------------------------------------------------------------------
// Pending list and ledger.

/**
 * The inventory keys of each gate: import-surface -> {module: [names]}, manifest -> [tags], tokens -> [tags + style modules],
 * docs -> [the tags inventory/docs-contract.json documents].
 */
export function gateKeys(inv) {
  const surface = {};
  for (const [rel, entry] of Object.entries(inv.importSurface.modules)) {
    surface[rel] = sorted(new Set([...entry.exports, ...(entry.declarationExports ?? [])]));
  }
  return {
    'import-surface': surface,
    manifest: inv.tags.tags.map(t => t.tag),
    tokens: [...Object.values(inv.tokens.components).map(c => c.tag), ...Object.keys(inv.tokens.styleModules)],
    docs: Object.keys(inv.docsContract?.tags ?? {}),
  };
}

/** Shape problems of tests/api/pending.json: unknown gates, names outside the inventory, unsorted or repeated entries. */
export function pendingProblems(pending, inv) {
  const problems = [];
  const keys = gateKeys(inv);
  if (!pending || typeof pending !== 'object' || Array.isArray(pending)) return ['pending: not an object'];
  for (const k of Object.keys(pending)) if (k !== 'description' && !GATES.includes(k)) problems.push(`pending: unknown gate ${k}`);
  if (typeof pending.description !== 'string' || !pending.description) problems.push('pending: description missing');
  const surface = pending['import-surface'];
  if (!surface || typeof surface !== 'object' || Array.isArray(surface)) {
    problems.push('pending: import-surface must be an object of module -> export names');
  } else {
    if (!isSortedUnique(Object.keys(surface))) problems.push('pending: import-surface modules not sorted');
    for (const [rel, names] of Object.entries(surface)) {
      if (!Object.hasOwn(keys['import-surface'], rel)) { problems.push(`pending: import-surface ${rel} is not in the inventory`); continue; }
      if (!Array.isArray(names) || !names.length || !names.every(n => typeof n === 'string') || !isSortedUnique(names)) {
        problems.push(`pending: import-surface ${rel} needs a sorted, non-empty list of export names`);
        continue;
      }
      for (const n of names) {
        if (!keys['import-surface'][rel].includes(n)) problems.push(`pending: import-surface ${rel} ${n} is not in the inventory`);
      }
    }
  }
  for (const gate of ['manifest', 'tokens', 'docs']) {
    const list = pending[gate];
    if (!Array.isArray(list) || !list.every(n => typeof n === 'string') || !isSortedUnique(list)) {
      problems.push(`pending: ${gate} must be a sorted list of unique names`);
      continue;
    }
    for (const n of list) if (!keys[gate].includes(n)) problems.push(`pending: ${gate} ${n} is not in the inventory`);
  }
  return problems;
}

/** Shape problems of tests/api/ledger.json. An entry names a gate, an inventory key, one difference (`item`) and a reason. */
export function ledgerProblems(ledger, inv) {
  const problems = [];
  const keys = gateKeys(inv);
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)) return ['ledger: not an object'];
  if (JSON.stringify(Object.keys(ledger).sort()) !== '["description","entries"]') problems.push('ledger: expected description and entries');
  if (!Array.isArray(ledger.entries)) return [...problems, 'ledger: entries must be a list'];
  const seen = new Set();
  for (const e of ledger.entries) {
    const id = JSON.stringify([e?.gate, e?.key, e?.item]);
    if (!e || typeof e !== 'object' || Array.isArray(e) || JSON.stringify(Object.keys(e).sort()) !== '["gate","item","key","reason"]'
      || !GATES.includes(e.gate) || typeof e.item !== 'string' || !e.item || typeof e.reason !== 'string' || !e.reason.trim()) {
      problems.push(`ledger: malformed entry ${id}`);
      continue;
    }
    const known = e.gate === 'import-surface' ? Object.hasOwn(keys[e.gate], e.key) : keys[e.gate].includes(e.key);
    if (!known) problems.push(`ledger: ${e.gate} ${e.key} is not in the inventory`);
    if (seen.has(id)) problems.push(`ledger: duplicate entry ${id}`);
    seen.add(id);
  }
  return problems;
}

/**
 * Settles one gate's differences: `diffs` maps every inventory key of the gate to its differences ([{item, detail}]);
 * `isPending(key)` says whether the pending list holds the whole key. A pending key must still differ; a key that is not
 * pending must not, apart from ledgered differences; a ledger entry must match a difference of a key that is not pending.
 */
function settle(gate, diffs, isPending, ledger, out) {
  const entries = (ledger?.entries ?? []).filter(e => e.gate === gate);
  const used = new Set();
  for (const [key, list] of diffs) {
    if (isPending(key)) {
      if (!list.length) out.problems.push(`${gate} ${key}: pending but already matches; remove it from tests/api/pending.json`);
      continue;
    }
    for (const d of list) {
      const entry = entries.find(e => e.key === key && e.item === d.item);
      if (entry) { used.add(entry); out.ledgered.push(`${gate} ${key}: ${d.item}`); continue; }
      out.problems.push(`${gate} ${key}: ${d.item}${d.detail ? ` (${d.detail})` : ''}`);
    }
  }
  for (const e of entries) {
    if (used.has(e)) continue;
    out.problems.push(isPending(e.key)
      ? `${gate} ${e.key}: ledger entry for a pending key: ${e.item}`
      : `${gate} ${e.key}: ledger entry no longer matches a difference; remove it: ${e.item}`);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Import surface (spec section 3.1).

// The inventory's rule for a published public module: a .js file outside these top-level directories and outside any
// `internal/` directory, or a top-level `testing/` module.
const PRIVATE_TOP = new Set(['labs', 'testing', 'tokens', 'sass', 'migrations']);
export const isPublicModule = rel => {
  const parts = rel.split('/');
  return rel.endsWith('.js') && ((!PRIVATE_TOP.has(parts[0]) && !parts.includes('internal'))
    || (parts[0] === 'testing' && parts.length === 2));
};

// Substance extensions to the surface: allowed, listed, never required.
export const EXTENSIONS = Object.freeze([
  { kind: 'root barrel (generated; @material/web has no root entry)', test: rel => rel === 'index.js' },
  { kind: 'class-only entry (the class without registration)', test: rel => rel === 'class.js' || rel.endsWith('/class.js') },
]);

// Modules at a path the inventory's rule keeps private, listed rather than passed silently: the form mixins Material's
// components import from `labs/behaviors/`, kept at Material's path so Material's `.d.ts` imports resolve alike.
export const SUPPORT_MODULES = Object.freeze([
  { kind: 'support modules at Material\'s path; no labs tags; not a documented API', test: rel => rel.startsWith('labs/behaviors/') },
]);

// The one labs element Substance ships, named rather than allowed by path: md-item, the layout element @material/web's
// list-item, menu-item and select-option render, at Material's path. It has no tag in the manifest, no docs page and is
// not one of the 43 tags. Any other labs module (Material's labs are out of scope, spec D1) fails the gate.
export const LABS_ELEMENTS = Object.freeze([
  { kind: 'md-item: labs element rendered by list-item/menu-item/select-option',
    test: rel => rel === 'labs/item/item.js' || /^labs\/item\/internal\/[^/]+\.js$/.test(rel) },
]);

/**
 * Pending is per module and export name, so aggregate modules (all.js, common.js) shrink one component at a time. A pending
 * name may be missing (it must be: one exported everywhere the inventory expects it is a problem); any other difference
 * (a missing name that is not pending, an extra name, a module that does not load) needs fixing or a ledger entry.
 * `files`: every .js file of the candidate's module tree (dist/); `runtime`: rel -> {exports} | {error} for the inventory's
 * modules that exist; `declared`: rel -> names | null (no .d.ts).
 */
export function importSurfaceGate({ inv, pending, ledger, files, runtime, declared }) {
  const out = result();
  const modules = inv.importSurface.modules;
  if (Object.keys(modules).length !== 65) out.problems.push('import-surface: the inventory does not hold the 65 modules');
  const present = new Set(files);
  const pendingNames = pending['import-surface'] ?? {};
  const diffs = new Map();
  for (const [rel, entry] of Object.entries(modules)) {
    const list = [];
    diffs.set(rel, list);
    const want = { runtime: entry.exports, declared: entry.declarationExports ?? entry.exports };
    if (!want.runtime.length) out.problems.push(`import-surface ${rel}: the inventory lists no exports`);
    const waiting = new Set(pendingNames[rel] ?? []);
    const all = sorted(new Set([...want.runtime, ...want.declared]));
    const got = { runtime: null, declared: null };
    if (present.has(rel)) {
      const r = runtime[rel];
      if (r?.exports) got.runtime = r.exports;
      else list.push({ item: 'module does not load', detail: r?.error ?? 'not probed' });
      got.declared = declared[rel] ?? null;
      if (got.declared === null) list.push({ item: 'declarations missing', detail: rel.replace(/\.js$/, '.d.ts') });
    } else if (!all.every(n => waiting.has(n))) {
      list.push({ item: 'module missing' });
    }
    for (const name of all) {
      const at = ['runtime', 'declared'].filter(k => want[k].includes(name));
      if (waiting.has(name)) {
        if (at.every(k => got[k]?.includes(name))) {
          out.problems.push(`import-surface ${rel}: ${name} is pending but already exported; remove it from tests/api/pending.json`);
        }
      } else {
        for (const k of at) if (got[k] && !got[k].includes(name)) list.push({ item: `${k} export ${name} missing` });
      }
    }
    for (const k of ['runtime', 'declared']) {
      for (const name of got[k] ?? []) if (!want[k].includes(name)) list.push({ item: `${k} export ${name} extra` });
    }
  }
  settle('import-surface', diffs, () => false, ledger, out);
  for (const rel of files) {
    const support = SUPPORT_MODULES.find(e => e.test(rel));
    if (support) out.extensions.push(`${rel}: ${support.kind}`);
    const labs = LABS_ELEMENTS.find(e => e.test(rel));
    if (labs) out.extensions.push(`${rel}: ${labs.kind}`);
    else if (rel.startsWith('labs/') && !support) out.problems.push(`import-surface ${rel}: a labs module that is neither a listed support module nor the named md-item exception`);
    if (!isPublicModule(rel) || Object.hasOwn(modules, rel)) continue;
    const ext = EXTENSIONS.find(e => e.test(rel));
    if (ext) out.extensions.push(`${rel}: ${ext.kind}`);
    else out.problems.push(`import-surface ${rel}: a public module @material/web 2.5.0 does not publish and no listed Substance extension (move it under internal/ or list the extension)`);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Custom elements manifest (spec section 6.3).
//
// Material's 2.5.0 manifest (written by @lit-labs/gen-manifest) is per declaration: a class lists only its own members, and
// names its superclass and mixins. Substance's (the analyzer with custom-elements-manifest-inheritance) lists each class with
// every inherited member, attribute and event, each marked `inheritedFrom`. So Material's side is flattened here along its
// declarations: own items first, then each mixin in the listed order, then the superclass, an earlier one hiding a later
// one of the same key; the chain stops at a class of another package (lit's LitElement). Then both sides are normalised by
// the rules below (each has a test in manifest-diff.test.mjs) and compared item by item.
//
// Scope: public and protected members are the API (protected is what a subclass sees, e.g. MdFilledButton extends
// FilledButton). Private members are not compared, on either side, and their number per tag is reported; a member that is
// private on one side only is a `privacy` difference. Slots, CSS parts and CSS properties are compared where Material's
// manifest records them (2.5.0 records none for the 43 tags); ones Substance documents beyond that are listed, not failed
// (their behaviour is gated by the product and visual tests; which ones must be documented is the docs gate's, below).
// Events are compared where Material's manifest records them (name and type text); an event Substance documents beyond
// that is listed too. Every event Substance's manifest lists for a tag, compared or listed, must be backed by a product
// test that proves the element dispatches it: an entry of tests/product/events.json (tag -> event -> {spec, test}) naming
// a spec under tests/product/ and the literal title of a test the spec registers (`specTitles`, read from its syntax;
// a spec that aliases or shadows `test`, or names a skip, fixme, fail or only, backs nothing: `specRefusals`;
// `eventTestProblems`). The events of every declaration of the tag are checked, however many there are. An
// event without a backing entry, an entry whose spec or test does not exist, and an entry for an event the manifest does
// not list are problems, whatever is pending.
//
// Normalisation, all of it representation:
// - Module paths and order: Substance's manifest names `src/<path>.ts` and the sorter plugin orders members by name; items
//   are compared by key, never by position, and module paths are not compared (the import-surface gate checks the modules).
// - Defaults the schema leaves implicit: a member without `privacy` is public (the analyzer writes privacy only for an
//   explicit modifier); without `static` or `reflects`, false.
// - The analyzer's Lit deny-lists: with `litelement: true` Substance's analyzer drops the members named `properties` and
//   `styles` and Lit's lifecycle methods (render, update, updated, ...) from every class, so they can never appear on
//   Substance's side. The same plugins, imported from the installed analyzer, are run over Material's manifest first.
// - The analyzer's core method deny-list: whatever the config, it drops the custom element callbacks (`CORE_DENIED`:
//   connectedCallback, ...) from every class. That plugin, imported from the installed analyzer, is run over Material's
//   manifest too. Unlike the Lit names, these stay required at run time: the presence rule below still checks them, and
//   their signatures are compared on the `.d.ts` (below). @charm-ux/core's CharmElement defines connectedCallback, so
//   presence alone cannot catch a port that drops Material's override; its behaviour is for the behaviour tests.
// - Member types are compared on the `.d.ts`, not on the manifest's type text (Material's generator writes some types
//   other than its own `.d.ts` declares them, `string` for a getter declared `string | null`, and type text differs in
//   quotes, union order and inferred forms). TypeScript consumers compile against the `.d.ts`, so for every member
//   Material's tag class has with a type, an annotation or a literal initializer (its own, inherited ones, mixin members,
//   the custom element and Lit callbacks the deny-lists drop from the manifests, and the members it inherits from outside
//   Material's package, lit's LitElement's and HTMLElement's, such as firstUpdated and dir; private members have no type
//   there),
//   `declarationChecks` (tests/api/support.mjs) reads Substance's built `.d.ts` and Material's in one TypeScript program
//   (strict, strictNullChecks, strictFunctionTypes). A member missing from Substance's `.d.ts`, or a `.d.ts` comparison
//   missing for a tag, is a difference. The declaration properties compared (the member rule):
//   - key: the same name on the same side (instance or static), resolved: a unique symbol key is that symbol (each
//     package's own at the same module path, or the same lib symbol); a string key is not a symbol key of the same text
//     and is quoted when it could read as one; a constant of a literal type is its value; a key two members share fails;
//   - kind: method or property; field or accessor (getter, setter or both);
//   - modifiers: optional, readonly (a getter alone is readonly), public, protected or private (an accessor's getter and
//     setter each), abstract;
//   - types: a property's type and any setter's type; a method's overloads in order, each with abstract, its type
//     parameters (paired by position: modifiers const, in and out, constraint, default), its this parameter, every
//     parameter (type, optional, rest), its type predicate (kind, parameter, type) and its return type, separately
//     (method parameters are bivariant even under strictFunctionTypes);
//   - polymorphic this: TypeScript reads a member with this replaced by the class, so a member declared with `this` is
//     compared again as declared, where this only matches this;
//   - the class itself (key `new`): abstract; its constructors, each with its accessibility (an implicit one has its
//     base class's) and the signature parts above; call signatures merged into it; the index signatures of its instances
//     and of its static side;
//   - the tag map (key `tag map`): the package's `.d.ts` files hold exactly one HTMLElementTagNameMap entry for the tag
//     (in a `declare global` block or a global declaration file), in the tag module, not optional, not readonly, typed
//     as the class's instance type (not `typeof` the class), as Material's do.
//   Types are compared form by form, an explicit list; mutual assignability is used only between primitives and
//   literals (it lets any match everything and compares method parameters bivariantly), and every position of both
//   types is walked: any, unknown and never are counted at every occurrence and must occur alike (there is no escape),
//   and a form not on the list is a difference that names it (fail closed). The handled forms:
//   - any, unknown, never: only themselves;
//   - primitives (string, number, bigint, symbol, void, undefined, null, object) and literals (string, number, bigint,
//     boolean, enum): mutually assignable;
//   - unique symbol: each package's own at the same module path;
//   - union, intersection: each member matches one on the other side;
//   - polymorphic this: only this;
//   - type parameter: the same one, or the other signature's at the same position; indexed access, template literal:
//     only the same type;
//   - alias instantiation: the same alias with equivalent arguments, else compared as the type it stands for;
//   - generic reference (Array, Promise, lit's PropertyValueMap) and tuple: the same declaration (for a tuple: arity,
//     optional and rest elements, readonly), each type argument or element equivalent;
//   - class: each package's class of one tag, or a class each package declares at the same module path. The class of a
//     tag that is not pending in this gate is taken as itself (it is gated in its own right); any other (a controller,
//     an internal base such as the FocusRing in `PropertyValues<FocusRing>`, a pending tag's class) must match on every
//     member Material's has with a type (inherited from outside Material's package included), by the member rule;
//   - interface: one from outside both packages (HTMLElement) only itself; one each package declares at the same module
//     path, by structure;
//   - object type (type literal, function type, object literal) and mapped type (Record, Partial): by structure.
//   By structure: the same properties (by key, each by the member rule); the same call and construct signatures (as
//   above, abstract included); the same index signatures (key type, readonly, type). A pair of types already being
//   compared further up is taken as equivalent (the comparison in progress inspects all of it); past the depth bound,
//   types are not equivalent.
//   For these members the manifest's type, parameter and return text is not compared; members Material's `.d.ts` does
//   not declare keep the manifest text comparison. Not compared: parameter and type parameter names, documentation;
//   global augmentations other than the tag map; the types of exports no tag class member reaches (the import surface
//   gate compares their names); the variance annotations of a generic interface's own type parameters. These fail: a
//   generic tag class, a member inherited through a generic base and declared with `this`, a class or unique symbol
//   declared at another module path than Material's.
//   The other direction: every public or protected member of Substance's tag class in its `.d.ts` (its own, inherited
//   ones wherever declared, statics included) must be one Material's class has with a type, compared as above. Any other,
//   also one Material has only as private, is a difference (`EXTRA`), except the members SubstanceElement keeps from
//   @charm-ux/core (`DTS_EXTENSIONS`, an explicit list), which are listed as Substance extensions. Private members, ES
//   private names and a class's static `prototype` are not members here.
// - `readonly` is compared only where Material's manifest records it (its generator writes no `readonly` at 2.5.0).
// - An attribute's `default` is the analyzer's copy of its field's default (compared on the member); it is checked to equal
//   that field's default instead of being compared with Material, which records none on attributes.
// - Attribute names are compared lower-cased. For a property without an explicit `attribute`, Lit observes the lower-cased
//   property name and Material's manifest records that; the analyzer records the property name as written. HTML attribute
//   names are case-insensitive, and what the element really observes is compared exactly, at run time (below).
// - A declaration whose `tagName` is not a valid custom element name (no hyphen, e.g. `tag` for a
//   `customElements.define(tag, ...)` with a variable) is the analyzer reading a variable, not a tag.
// Not compared: descriptions, summaries, deprecation notes, `inheritedFrom` (other than to label core extensions),
// superclasses and type references (the type text is compared).
//
// Material's manifest has a gap: its generator records no members of a mixin (a `kind: "mixin"` declaration has none), so
// the API Material's elements get from their mixins (disabled, form, name, value, checkValidity, ... from labs/behaviors)
// is missing from it. Substance's analyzer does record such members. Material's class itself is the record of that API:
// - Presence is required: every name on Material's run-time chain (its prototype chain and static side below LitElement)
//   must be on Substance's chain or in Substance's manifest, except names Material's manifest records as private and
//   Lit's own names (`_$*`, `__*`, the static `elementProperties`, `elementStyles` and `finalized`, and the analyzer's
//   deny-list names, `DENIED` below). A missing one is a `run-time member <name> missing` difference.
// - A Substance member or attribute that Material's manifest lacks is not failed when Material's class has it at run time
//   (a chain name; an attribute it observes); it is listed.
// - Not compared for such members in the manifest (no record exists): the kind, type text, default and method signature;
//   their types and signatures are compared on the `.d.ts` (above). A class field (not on the prototype) that Material
//   sets only in a mixin's constructor is not on the chain and so is not required.
//
// Material's generator also records an attribute its class does not have: for a property declared
// `@property({attribute: false})` it writes the lower-cased property name as the member's `attribute` and as an attribute
// (md-dialog's `returnValue`, `returnvalue`). An attribute Material's manifest records is not compared, as an attribute and
// as a member's `attribute` field, only when Substance's manifest has no such attribute and Material's class, at run time,
// neither observes it (`observedAttributes`) nor maps it (the reactive property it names has no attribute, Lit's
// `attribute: false`). Each one excused is listed in the tag's note. What the elements observe is still compared exactly,
// on both sides (below), so Substance observing such an attribute fails.
//
// Beyond the manifest, each tag is checked at run time against Material's: importing its module defines the tag as the
// exported class; the class observes exactly the attributes Material's does (Lit's `observedAttributes`); and its reactive
// properties (Lit's `elementProperties`, without `@state()` internals) have the same names, attributes, reflection,
// declared types and the same use of custom options (`converter`, `hasChanged`, `noAccessor`: whether set, not what
// they do), apart from ones inherited from @charm-ux/core (by Substance's manifest).
//
// Other extras on Substance's side (a member, attribute or event Material's manifest lacks) are differences, except items
// inherited from @charm-ux/core (`inheritedFrom.package`), which are labelled Substance extensions and listed.

const CORE = '@charm-ux/core';
// The names the analyzer's Lit deny-list plugins drop (checked against the installed analyzer's plugins by a test).
export const DENIED = Object.freeze(['properties', 'styles', 'requestUpdate', 'createRenderRoot', 'scheduleUpdate',
  'performUpdate', 'shouldUpdate', 'update', 'render', 'firstUpdated', 'updated', 'willUpdate']);
// The members of Substance's tag classes, in its built .d.ts, that Material's classes lack and the manifest gate allows:
// those SubstanceElement keeps from @charm-ux/core's CharmElement (an owner decision; any other needs the owner's OK).
export const DTS_EXTENSIONS = Object.freeze(['customTag', 'emit', 'findRootNode', 'scope', 'static baseName', 'static dependencies']);
// The names the analyzer's core method deny-list drops from the manifest (checked against the installed analyzer's plugin by
// a test). Not excluded from the run-time presence rule.
export const CORE_DENIED = Object.freeze(['connectedCallback', 'disconnectedCallback', 'attributeChangedCallback',
  'adoptedCallback']);
const LIT_STATICS = new Set(['elementProperties', 'elementStyles', 'finalized']);

/** The run-time chain names Material's class must share with Substance's (see the rules above). */
export function requiredChainNames(chain, flatMaterial) {
  const priv = new Set(flatMaterial.members.filter(m => m.privacy === 'private').map(m => `${m.static ? 'static ' : ''}${m.name}`));
  return chain.filter(key => {
    const isStatic = key.startsWith('static ');
    const name = isStatic ? key.slice(7) : key;
    return !/^(_\$|__)/.test(name) && !(isStatic && LIT_STATICS.has(name)) && !DENIED.includes(name) && !priv.has(key);
  });
}
// The manifest's type text fields of a member, not compared for members whose types are compared on the `.d.ts`.
const TYPE_TEXT = ['type', 'parameters', 'return'];
const CATEGORIES = ['member', 'attribute', 'event', 'slot', 'css-part', 'css-property'];
// Listed when Substance documents them beyond Material's manifest. An event is backed by a product test (see above).
const DOCUMENTED = new Set(['event', 'slot', 'css-part', 'css-property']);
const FIELDS = {
  member: ['kind', 'type', 'default', 'static', 'privacy', 'readonly', 'attribute', 'reflects', 'parameters', 'return'],
  attribute: ['fieldName', 'type', 'default'],
  event: ['type'],
  slot: [],
  'css-part': [],
  'css-property': ['default'],
};
export const isTagName = name => typeof name === 'string' && /^[a-z][a-z0-9._-]*-[a-z0-9._-]*$/.test(name);

const param = p => `${p.rest ? '...' : ''}${p.name}${p.optional ? '?' : ''}: ${p.type?.text ?? ''}${p.default !== undefined ? ` = ${p.default}` : ''}`;

/** One declaration's items, normalised: category -> Map(key -> {fields, core}). */
export function itemsOf(decl) {
  const items = Object.fromEntries(CATEGORIES.map(c => [c, new Map()]));
  const core = x => x.inheritedFrom?.package === CORE;
  for (const m of decl.members ?? []) {
    const fields = {
      kind: m.kind, type: m.type?.text ?? null, default: m.default ?? null, static: m.static === true,
      privacy: m.privacy ?? 'public', attribute: m.attribute?.toLowerCase() ?? null, reflects: m.reflects === true,
      parameters: (m.parameters ?? []).map(param), return: m.return?.type?.text ?? null,
    };
    if (Object.hasOwn(m, 'readonly')) fields.readonly = m.readonly === true;
    items.member.set(`${fields.static ? 'static ' : ''}${m.name}`, { fields, core: core(m) });
  }
  for (const a of decl.attributes ?? []) {
    const fields = { fieldName: a.fieldName ?? null, type: a.type?.text ?? null };
    if (Object.hasOwn(a, 'default')) fields.default = a.default;
    items.attribute.set(a.name.toLowerCase(), { fields, core: core(a) });
  }
  for (const e of decl.events ?? []) items.event.set(e.name, { fields: { type: e.type?.text ?? null }, core: core(e) });
  for (const s of decl.slots ?? []) items.slot.set(s.name, { fields: {}, core: core(s) });
  for (const p of decl.cssParts ?? []) items['css-part'].set(p.name, { fields: {}, core: core(p) });
  for (const p of decl.cssProperties ?? []) items['css-property'].set(p.name, { fields: { default: p.default ?? null }, core: core(p) });
  return items;
}

/** Material's manifest, indexed and with the analyzer's deny-lists applied (a deep copy; the input is not changed). */
export function prepareMaterial(manifest, denyPlugins) {
  const indexed = m => {
    const index = new Map();
    for (const mod of m.modules) for (const d of mod.declarations ?? []) index.set(`${mod.path}#${d.name}`, d);
    return { manifest: m, index };
  };
  const copy = structuredClone(manifest);
  for (const moduleDoc of copy.modules) for (const plugin of denyPlugins) plugin.moduleLinkPhase({ moduleDoc });
  return { ...indexed(copy), raw: indexed(structuredClone(manifest)) };
}

/** Material's declaration for `tag`, flattened along its superclass and mixins. Throws on an unresolvable reference. */
export function flattenMaterial({ manifest, index }, tag) {
  const found = manifest.modules.filter(m => !m.path.startsWith('labs/'))
    .flatMap(m => (m.declarations ?? []).filter(d => d.tagName === tag));
  if (found.length !== 1) throw new Error(`api: material declares ${tag} ${found.length} times`);
  const flat = { name: found[0].name, members: [], attributes: [], events: [], slots: [], cssParts: [], cssProperties: [] };
  const seen = Object.fromEntries(Object.keys(flat).filter(k => k !== 'name').map(k => [k, new Set()]));
  const visit = (decl, depth) => {
    if (depth > 50) throw new Error(`api: material inheritance too deep at ${tag}`);
    for (const k of Object.keys(seen)) {
      for (const item of decl[k] ?? []) {
        const id = k === 'members' ? `${item.static ? 'static ' : ''}${item.name}` : item.name;
        if (seen[k].has(id)) continue;
        seen[k].add(id);
        flat[k].push(item);
      }
    }
    for (const ref of [...(decl.mixins ?? []), ...(decl.superclass ? [decl.superclass] : [])]) {
      if (ref.package && ref.package !== '@material/web') continue; // lit's LitElement: outside the manifest
      const next = index.get(`${ref.module}#${ref.name}`);
      if (!next) throw new Error(`api: material reference ${ref.module}#${ref.name} does not resolve`);
      visit(next, depth + 1);
    }
  };
  visit(found[0], 0);
  return flat;
}

/** Substance's declarations by tag (valid custom element names only): tag -> [declaration]. */
export function candidateTags(manifest) {
  const out = new Map();
  for (const mod of manifest?.modules ?? []) {
    for (const d of mod.declarations ?? []) {
      if (!d.customElement || !isTagName(d.tagName)) continue;
      if (!out.has(d.tagName)) out.set(d.tagName, []);
      out.get(d.tagName).push(d);
    }
  }
  return out;
}

/**
 * The differences between Material's flattened declaration and Substance's for one tag: {diffs: [{item, detail}],
 * extensions: [text], privateExcluded: {material, substance}}. `runtime` is what Material's class has at run time
 * ({chain, observed} from the probe), the evidence for members and attributes its manifest does not record. `onDts`: the
 * member keys whose types are compared on the `.d.ts` instead (see the rule above).
 */
export function diffDeclarations(material, candidate, runtime = { chain: [], observed: [] }, onDts = new Set()) {
  const diffs = [];
  const extensions = [];
  // Material manifest attributes its class neither observes nor maps at run time (see the rule above); `unmapped`: the
  // ones not compared because of it.
  const notAttribute = name => {
    const attr = material.attributes?.find(x => x.name.toLowerCase() === name);
    const field = attr?.fieldName ?? material.members?.find(m => m.attribute?.toLowerCase() === name)?.name;
    const prop = field === undefined ? undefined : runtime.properties?.[field];
    return Array.isArray(runtime.observed) && !runtime.observed.includes(name) && prop !== undefined && prop.attribute === null;
  };
  const unmapped = new Set();
  if (material.name !== candidate.name) diffs.push({ item: 'class name', detail: `${candidate.name} != ${material.name}` });
  const a = itemsOf(material);
  const b = itemsOf(candidate);
  const isPrivate = x => x?.fields.privacy === 'private';
  const privateExcluded = {
    material: [...a.member.values()].filter(isPrivate).length,
    substance: [...b.member.values()].filter(isPrivate).length,
  };
  for (const cat of CATEGORIES) {
    for (const [key, want] of a[cat]) {
      const got = b[cat].get(key);
      if (cat === 'member' && isPrivate(want) && (!got || isPrivate(got))) continue;
      if (cat === 'attribute' && !got && notAttribute(key)) { unmapped.add(key); continue; }
      if (!got) { diffs.push({ item: `${cat} ${key} missing` }); continue; }
      for (const f of FIELDS[cat]) {
        if (cat === 'member' && f === 'attribute' && want.fields.attribute !== null && got.fields.attribute === null
          && !b.attribute.has(want.fields.attribute) && notAttribute(want.fields.attribute)) {
          unmapped.add(want.fields.attribute);
          continue;
        }
        if (cat === 'member' && f === 'readonly' && !Object.hasOwn(want.fields, 'readonly')) continue;
        if (cat === 'attribute' && f === 'default' && !Object.hasOwn(want.fields, 'default')) continue;
        if (cat === 'member' && TYPE_TEXT.includes(f) && onDts.has(key)) continue;
        const x = JSON.stringify(want.fields[f] ?? null);
        const y = JSON.stringify(got.fields[f] ?? null);
        if (x !== y) diffs.push({ item: `${cat} ${key} ${f}`, detail: `${y} != ${x}` });
      }
    }
    for (const [key, got] of b[cat]) {
      if (a[cat].has(key) || (cat === 'member' && isPrivate(got))) continue;
      if (got.core) extensions.push(`${cat} ${key} (inherited from ${CORE})`);
      else if ((cat === 'member' && runtime.chain.includes(key)) || (cat === 'attribute' && runtime.observed.includes(key))) {
        extensions.push(`${cat} ${key} (not in Material's manifest, which records no mixin members; on Material's class at run time)`);
      } else if (DOCUMENTED.has(cat)) extensions.push(`${cat} ${key} (documented by Substance; not in Material's manifest)`);
      else diffs.push({ item: `${cat} ${key} extra` });
    }
  }
  // An attribute default the analyzer copied from its field must equal that field's default (see the rules above).
  for (const [name, attr] of b.attribute) {
    if (!Object.hasOwn(attr.fields, 'default') || a.attribute.get(name)?.fields.default !== undefined) continue;
    const field = attr.fields.fieldName ? b.member.get(attr.fields.fieldName) : null;
    if (!field || JSON.stringify(field.fields.default) !== JSON.stringify(attr.fields.default)) {
      diffs.push({ item: `attribute ${name} default`, detail: 'not a copy of its field default' });
    }
  }
  return { diffs, extensions, privateExcluded, unmapped: [...unmapped].sort(byCodePoint) };
}

/** Whether a probe result holds a readable run-time shape: observed attributes, reactive properties and the chain. */
const runtimeShaped = r => Array.isArray(r?.observed) && Array.isArray(r.chain)
  && r.properties !== null && typeof r.properties === 'object' && !Array.isArray(r.properties);

/**
 * `material`: prepareMaterial(...); `manifest`: Substance's custom-elements.json (or null); `registration` and
 * `materialRegistration`: tag -> probe result ({exported, defined, same, observed, properties, chain} | {error}) for
 * Substance and Material; `declarations`: Substance's `.d.ts` comparison, tag -> member key -> null or the difference
 * (declarationChecks in tests/api/support.mjs).
 */
export function manifestGate({ inv, pending, ledger, material, manifest, registration, materialRegistration, declarations, eventTests }) {
  if (declarations === null || typeof declarations !== 'object') throw new Error('api: no .d.ts comparison for the manifest gate');
  const out = result();
  const backed = eventTestProblems(eventTests, inv);
  out.problems.push(...backed.problems);
  const unused = new Set(backed.entries.keys());
  const tags = inv.tags.tags;
  if (tags.length !== 43) out.problems.push('manifest: the inventory does not hold the 43 tags');
  const waiting = new Set(pending.manifest ?? []);
  const byTag = candidateTags(manifest);
  const diffs = new Map();
  for (const t of tags) {
    const list = [];
    diffs.set(t.tag, list);
    const flat = flattenMaterial(material, t.tag);
    // Before the deny-lists: the privacy Material's manifest records for every member.
    const rawFlat = material.raw ? flattenMaterial(material.raw, t.tag) : flat;
    if (flat.name !== t.class) out.problems.push(`manifest ${t.tag}: material's class ${flat.name} is not the inventory's ${t.class}`);
    // Fail closed: Material's run-time shape is the reference, so a Material class that could not be loaded or read stops
    // the gate (whatever is pending); a Substance class that could not be is a difference (allowed only while pending).
    const runtime = materialRegistration?.[t.tag];
    if (!runtimeShaped(runtime) || !runtime.exported || !runtime.defined || !runtime.same) {
      throw new Error(`api: material's run-time shape of ${t.tag} was not probed${runtime?.error ? ` (${runtime.error})` : ''}`);
    }
    const reg = registration[t.tag];
    if (!reg?.exported || !reg.defined || !reg.same) {
      list.push({ item: 'registration', detail: reg?.error ?? `importing ${t.module} must define ${t.tag} as its exported ${t.class}` });
    } else if (!runtimeShaped(reg)) {
      list.push({ item: 'run-time shape unreadable', detail: 'observed attributes, reactive properties or prototype chain' });
    }
    const found = byTag.get(t.tag) ?? [];
    const checks = declarations[t.tag];
    if (checks === null || typeof checks !== 'object') list.push({ item: '.d.ts comparison missing' });
    const dtsExtensions = [];
    for (const [key, diff] of Object.entries(checks ?? {})) {
      if (diff === EXTRA && DTS_EXTENSIONS.includes(key)) dtsExtensions.push(key);
      else if (diff !== null) list.push({ item: `member ${key} .d.ts`, detail: diff });
    }
    if (runtimeShaped(reg) && JSON.stringify(reg.observed) !== JSON.stringify(runtime.observed)) {
      list.push({ item: 'observed attributes', detail: `${reg.observed.join(' ')} != ${runtime.observed.join(' ')}` });
    }
    if (runtimeShaped(reg)) {
      const inManifest = found.length === 1 ? itemsOf(found[0]).member : new Map();
      const have = new Set(reg.chain);
      for (const key of requiredChainNames(runtime.chain, rawFlat)) {
        if (!have.has(key) && !inManifest.has(key)) list.push({ item: `run-time member ${key} missing` });
      }
      const core = new Set((found[0]?.members ?? []).filter(m => m.inheritedFrom?.package === CORE).map(m => m.name));
      for (const [name, want] of Object.entries(runtime.properties)) {
        const got = reg.properties[name];
        if (!got) list.push({ item: `reactive property ${name} missing` });
        else if (JSON.stringify(got) !== JSON.stringify(want)) {
          list.push({ item: `reactive property ${name}`, detail: `${JSON.stringify(got)} != ${JSON.stringify(want)}` });
        }
      }
      for (const name of Object.keys(reg.properties)) {
        if (Object.hasOwn(runtime.properties, name)) continue;
        if (!core.has(name)) list.push({ item: `reactive property ${name} extra` });
        else if (!waiting.has(t.tag)) out.extensions.push(`${t.tag} reactive property ${name} (inherited from ${CORE})`);
      }
    }
    // Every event of every declaration of the tag needs backing, before (and whatever) the declaration count.
    for (const name of new Set(found.flatMap(decl => [...itemsOf(decl).event.keys()]))) {
      const id = JSON.stringify([t.tag, name]);
      if (!backed.entries.has(id)) out.problems.push(`manifest ${t.tag}: event ${name} has no backing product test in ${EVENT_TESTS}`);
      unused.delete(id);
    }
    if (found.length !== 1) { list.push({ item: found.length ? 'declared more than once' : 'declaration missing' }); continue; }
    const { diffs: d, extensions, privateExcluded, unmapped } = diffDeclarations(flat, found[0], runtime, new Set(Object.keys(checks ?? {})));
    list.push(...d);
    if (!waiting.has(t.tag)) {
      out.extensions.push(...extensions.map(e => `${t.tag} ${e}`));
      out.extensions.push(...dtsExtensions.map(k => `${t.tag} .d.ts member ${k} (kept from ${CORE}'s CharmElement)`));
      out.notes.push(`${t.tag}: private members not compared: ${privateExcluded.material} in material, ${privateExcluded.substance} in substance;`
        + ` ${Object.keys(checks ?? {}).length - dtsExtensions.length} members compared on the .d.ts`
        + (unmapped.length ? `; Material's manifest attributes not compared, its class neither observes nor maps them: ${unmapped.join(' ')}` : ''));
    }
  }
  for (const tag of byTag.keys()) {
    if (!tags.some(t => t.tag === tag)) out.problems.push(`manifest ${tag}: a tag @material/web 2.5.0 does not define`);
  }
  for (const id of unused) {
    const [tag, name] = JSON.parse(id);
    out.problems.push(`${EVENT_TESTS} ${tag} ${name}: Substance's manifest lists no such event; remove the entry`);
  }
  return settle('manifest', diffs, k => waiting.has(k), ledger, out);
}

// ---------------------------------------------------------------------------------------------------------------------
// Product tests backing documented events (the manifest gate, above).

export const EVENT_TESTS = 'tests/product/events.json';
export const SPEC_PATH = /^tests\/product\/[a-z0-9][a-z0-9.-]*\.spec\.mjs$/;

const ts = createRequire(import.meta.url)('typescript');

/** Where a spec that backs an event may import `test` from: the product fixtures, or Playwright itself. */
export const TEST_SOURCES = ['./support/fixtures.mjs', '@playwright/test'];
const DISABLING = new Set(['skip', 'fixme', 'fail', 'only']);

/**
 * Why a Playwright spec cannot back an event, from its syntax (TypeScript's parser); [] when it can. A deliberately
 * narrow rule, so nothing has to be evaluated:
 * - the spec imports `test` under that name, exactly once, from one of TEST_SOURCES (`import { test } from ...`);
 * - no other binding is named `test` anywhere (a local function, variable, parameter, class or other import), and `test`
 *   is used only as a callee (`test(...)`) or as the object of a member access (`test.describe(...)`), so it has no alias
 *   (`const t = test`, `run(test)`, `test['describe']`);
 * - nothing anywhere names `skip`, `fixme`, `fail` or `only` as a member of any expression (`x.skip`, `x['skip']`): the
 *   product rules forbid skips, and a spec that backs an event may not contain one, conditional, in a hook or aliased.
 */
export function specRefusals(source) {
  const file = ts.createSourceFile('spec.mjs', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const refusals = new Set();
  let imports = 0;
  const visit = node => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && TEST_SOURCES.includes(node.moduleSpecifier.text)) {
      for (const el of node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)
        ? node.importClause.namedBindings.elements : []) {
        if (el.name.text === 'test' && !el.propertyName && !el.isTypeOnly) imports += 1;
      }
    }
    if ((ts.isPropertyAccessExpression(node) && DISABLING.has(node.name.text))
      || (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)
        && DISABLING.has(node.argumentExpression.text))) {
      refusals.add(`uses .${node.name?.text ?? node.argumentExpression.text}`);
    }
    if (ts.isIdentifier(node) && node.text === 'test') {
      const parent = node.parent;
      const trusted = ts.isImportSpecifier(parent) && !parent.propertyName && ts.isStringLiteral(parent.parent.parent.parent.moduleSpecifier)
        && TEST_SOURCES.includes(parent.parent.parent.parent.moduleSpecifier.text);
      const memberName = (ts.isPropertyAccessExpression(parent) && parent.name === node)
        || ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) && parent.name === node);
      const used = (ts.isCallExpression(parent) && parent.expression === node)
        || (ts.isPropertyAccessExpression(parent) && parent.expression === node);
      if (!trusted && !memberName && !used) refusals.add('binds or aliases test other than by importing it');
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (imports !== 1) refusals.add(`does not import test exactly once from ${TEST_SOURCES.join(' or ')}`);
  return [...refusals].sort(byCodePoint);
}

/**
 * The titles of the tests a Playwright spec registers, read from its syntax, never from its text, so comments and
 * strings name nothing; none when the spec has a specRefusals reason. A title is the first argument, a string literal or
 * a template without substitutions (a title built at run time is never found), of a `test(<title>, [options,]
 * <function>)` statement at the top level of the module or directly in the function body of a `test.describe(<title>,
 * <function>)` (or `.serial` / `.parallel`) statement that is itself read. Every other statement is not read: tests
 * inside `if`, loops, blocks, other functions or hooks are not found.
 */
export function specTitles(source) {
  const titles = new Set();
  if (specRefusals(source).length) return titles;
  const file = ts.createSourceFile('spec.mjs', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const isTestRef = (node, ...names) => {
    let n = node;
    for (const name of [...names].reverse()) {
      if (!ts.isPropertyAccessExpression(n) || n.name.text !== name) return false;
      n = n.expression;
    }
    return ts.isIdentifier(n) && n.text === 'test';
  };
  const literal = node => (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : null);
  const isFunction = node => node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));
  const readScope = statements => {
    for (const st of statements) {
      if (!ts.isExpressionStatement(st) || !ts.isCallExpression(st.expression)) continue;
      const call = st.expression;
      const args = call.arguments;
      const title = literal(args[0]);
      const fn = args[args.length - 1];
      if (title === null || !isFunction(fn)) continue;
      if (isTestRef(call.expression) && args.length >= 2 && args.length <= 3) titles.add(title);
      else if (args.length === 2 && ts.isBlock(fn.body) && (isTestRef(call.expression, 'describe')
        || isTestRef(call.expression, 'describe', 'serial') || isTestRef(call.expression, 'describe', 'parallel'))) {
        readScope(fn.body.statements);
      }
    }
  };
  readScope(file.statements);
  return titles;
}

/**
 * Checks tests/product/events.json (`events`: { description, events: { tag: { event: { spec, test } } } }, tags and events
 * sorted) against the inventory and the specs: `titles` maps a spec path to its specTitles, or to null when the file does
 * not exist; `refusals` (optional) maps a spec path to its specRefusals, and a spec with one backs nothing. Returns { problems, entries: Map(JSON [tag, event] -> {spec, test}) } (only well-formed, existing entries).
 */
export function eventTestProblems(eventTests, inv) {
  const problems = [];
  const entries = new Map();
  const { events, titles, refusals } = eventTests ?? {};
  if (!events || typeof events !== 'object' || Array.isArray(events)
    || JSON.stringify(Object.keys(events).sort()) !== '["description","events"]' || typeof events.description !== 'string'
    || !events.description.trim() || !events.events || typeof events.events !== 'object' || Array.isArray(events.events)) {
    return { problems: [`${EVENT_TESTS}: expected a description and an events object`], entries };
  }
  const tags = new Set(inv.tags.tags.map(t => t.tag));
  if (!isSortedUnique(Object.keys(events.events))) problems.push(`${EVENT_TESTS}: tags not sorted`);
  for (const [tag, byEvent] of Object.entries(events.events)) {
    if (!tags.has(tag)) { problems.push(`${EVENT_TESTS} ${tag}: not a tag of the inventory`); continue; }
    if (!byEvent || typeof byEvent !== 'object' || Array.isArray(byEvent) || !Object.keys(byEvent).length) {
      problems.push(`${EVENT_TESTS} ${tag}: expected a non-empty object of event -> {spec, test}`);
      continue;
    }
    if (!isSortedUnique(Object.keys(byEvent))) problems.push(`${EVENT_TESTS} ${tag}: events not sorted`);
    for (const [name, entry] of Object.entries(byEvent)) {
      const where = `${EVENT_TESTS} ${tag} ${name}`;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) || JSON.stringify(Object.keys(entry).sort()) !== '["spec","test"]'
        || typeof entry.spec !== 'string' || typeof entry.test !== 'string' || !entry.test.trim()) {
        problems.push(`${where}: expected {spec, test}`);
        continue;
      }
      if (!SPEC_PATH.test(entry.spec)) { problems.push(`${where}: ${entry.spec} is not a spec under tests/product/`); continue; }
      const found = titles?.get(entry.spec);
      if (!found) { problems.push(`${where}: ${entry.spec} does not exist`); continue; }
      const refused = refusals?.get(entry.spec) ?? [];
      if (refused.length) { problems.push(...refused.map(r => `${where}: ${entry.spec} cannot back an event: it ${r}`)); continue; }
      if (!found.has(entry.test)) { problems.push(`${where}: ${entry.spec} has no test titled ${JSON.stringify(entry.test)}`); continue; }
      entries.set(JSON.stringify([tag, name]), entry);
    }
  }
  return { problems, entries };
}

// ---------------------------------------------------------------------------------------------------------------------
// Docs contract (spec D7).
//
// For each tag inventory/docs-contract.json documents (the 41 tags with a Material docs page) Substance's manifest must
// list every event the page documents, by name with the same type text (JSDoc `@fires`/`@event <name> {<type>}`), every
// slot (`@slot`, the default slot as the empty name), every CSS part (`@csspart`) and every CSS property (`@cssprop`).
// More is allowed (the manifest gate lists it). A tag's `documentedUnread` names are not required (see the inventory).
// The pages' Properties and Methods tables are not gated here: the manifest gate compares those members with Material's
// manifest; where Material's docs tables and its manifest disagree, the disagreement is reported as a note (data).

const slotLabel = name => (name === '' ? '(default)' : name);

/** Where the docs tables (properties, methods) disagree with Material's flattened manifest declaration: [text]. */
export function docsTableNotes(tag, want, flat) {
  const notes = [];
  const members = new Map(flat.members.filter(m => !m.static).map(m => [m.name, m]));
  for (const p of want.properties) {
    const m = members.get(p.name);
    if (!m) { notes.push(`${tag} property ${p.name}: in the docs table, not in Material's manifest`); continue; }
    const pairs = [['kind', 'field', m.kind], ['attribute', p.attribute, m.attribute ?? null], ['type', p.type, m.type?.text ?? null],
      ['default', p.default, m.default ?? null]];
    for (const [field, docs, manifest] of pairs) {
      if (docs !== manifest) notes.push(`${tag} property ${p.name} ${field}: docs ${JSON.stringify(docs)}, manifest ${JSON.stringify(manifest)}`);
    }
  }
  for (const f of want.methods) {
    const m = members.get(f.name);
    if (!m || m.kind !== 'method') { notes.push(`${tag} method ${f.name}: in the docs table, not a method in Material's manifest`); continue; }
    const params = (m.parameters ?? []).map(x => x.name);
    if (JSON.stringify(params) !== JSON.stringify(f.parameters)) {
      notes.push(`${tag} method ${f.name} parameters: docs ${JSON.stringify(f.parameters)}, manifest ${JSON.stringify(params)}`);
    }
    const ret = m.return?.type?.text ?? null;
    if (ret !== f.returns) notes.push(`${tag} method ${f.name} return: docs ${JSON.stringify(f.returns)}, manifest ${JSON.stringify(ret)}`);
  }
  return notes;
}

/** The differences between the docs contract for one tag and Substance's declaration: [{item, detail}]. */
export function diffDocs(want, decl) {
  const diffs = [];
  const have = itemsOf(decl);
  for (const e of want.events) {
    const got = have.event.get(e.name);
    if (!got) diffs.push({ item: `event ${e.name} missing` });
    else if (got.fields.type !== e.type) diffs.push({ item: `event ${e.name} type`, detail: `${JSON.stringify(got.fields.type)} != ${JSON.stringify(e.type)}` });
  }
  for (const s of want.slots) if (!have.slot.has(s)) diffs.push({ item: `slot ${slotLabel(s)} missing` });
  for (const p of want.cssParts) if (!have['css-part'].has(p)) diffs.push({ item: `css-part ${p} missing` });
  for (const p of want.cssProperties) if (!have['css-property'].has(p)) diffs.push({ item: `css-property ${p} missing` });
  return diffs;
}

/** `manifest`: Substance's custom-elements.json (or null); `material`: prepareMaterial(...), for the table notes. */
export function docsGate({ inv, pending, ledger, manifest, material }) {
  const out = result();
  const contract = inv.docsContract;
  const pages = inv.tags.tags.filter(t => t.page).map(t => t.tag).sort(byCodePoint);
  if (JSON.stringify(Object.keys(contract?.tags ?? {}).sort(byCodePoint)) !== JSON.stringify(pages) || contract.count !== 41) {
    out.problems.push('docs: the contract does not hold the 41 tags with a docs page');
    return out;
  }
  const waiting = new Set(pending.docs ?? []);
  const byTag = candidateTags(manifest);
  const diffs = new Map();
  for (const [tag, want] of Object.entries(contract.tags)) {
    if (material) out.notes.push(...docsTableNotes(tag, want, flattenMaterial(material, tag)));
    const found = byTag.get(tag) ?? [];
    diffs.set(tag, found.length === 1 ? diffDocs(want, found[0])
      : [{ item: found.length ? 'declared more than once' : 'declaration missing' }]);
  }
  return settle('docs', diffs, k => waiting.has(k), ledger, out);
}

// ---------------------------------------------------------------------------------------------------------------------
// Static tokens (spec section 6.2, static).

/**
 * The public tokens a list of CSS texts reads, by the inventory's rule (scripts/inventory/material-web.mjs): name ->
 * fallback, or the sorted array of distinct fallbacks (null first) when it is read with more than one.
 */
export function tokensFromTexts(texts) {
  const tokens = new Map();
  for (const css of texts) {
    for (const [name, fallback] of varReads(css)) {
      if (!name.startsWith('--md-')) continue;
      if (!tokens.has(name)) tokens.set(name, new Set());
      tokens.get(name).add(fallback);
    }
  }
  const order = (a, b) => (a === null ? -1 : b === null ? 1 : byCodePoint(a, b));
  return Object.fromEntries([...tokens].sort(([a], [b]) => byCodePoint(a, b))
    .map(([name, set]) => [name, set.size === 1 ? [...set][0] : [...set].sort(order)]));
}

/** The differences between two token maps: [{item, detail}]. */
export function diffTokens(want, got) {
  const diffs = [];
  for (const [name, fallback] of Object.entries(want)) {
    if (!Object.hasOwn(got, name)) diffs.push({ item: `token ${name} missing` });
    else if (JSON.stringify(got[name]) !== JSON.stringify(fallback)) {
      diffs.push({ item: `token ${name} fallback`, detail: `${JSON.stringify(got[name])} != ${JSON.stringify(fallback)}` });
    }
  }
  for (const name of Object.keys(got)) if (!Object.hasOwn(want, name)) diffs.push({ item: `token ${name} extra` });
  return diffs;
}

/** `styles`: tag or style module -> probe result ({styles: [cssText]} | {error} | missing). */
export function tokensGate({ inv, pending, ledger, styles }) {
  const out = result();
  const groups = [
    ...Object.values(inv.tokens.components).map(c => [c.tag, c.tokens]),
    ...Object.entries(inv.tokens.styleModules).map(([rel, m]) => [rel, m.tokens]),
  ];
  if (groups.length !== 44) out.problems.push('tokens: the inventory does not hold 43 components and 1 style module');
  if (new Set(groups.flatMap(([, t]) => Object.keys(t))).size !== 1658) out.problems.push('tokens: the inventory does not hold the 1,658 token names');
  // A few components read no public token at all (md-chip-set, md-sub-menu, md-tabs): theirs is still compared, as the
  // built element's readable styles reading none.
  const waiting = new Set(pending.tokens ?? []);
  const diffs = new Map();
  for (const [key, want] of groups) {
    const list = [];
    diffs.set(key, list);
    const got = styles[key];
    if (!Array.isArray(got?.styles)) { list.push({ item: 'styles unreadable', detail: got?.error ?? 'not built' }); continue; }
    list.push(...diffTokens(want, tokensFromTexts(got.styles)));
  }
  return settle('tokens', diffs, k => waiting.has(k), ledger, out);
}
