// The import-surface gate (spec section 3.1): every one of the 65 modules in inventory/import-surface.json exists in the built
// Substance package (`dist/<same path>`) with the same runtime export names and, where the inventory records them, the same
// declared (.d.ts) names, apart from what tests/api/pending.json still lists. The /class entries and the generated root
// barrel are Substance extensions: allowed, listed, never required. Any other public module Material does not publish fails.
// The support modules at Material's `labs/behaviors/` path are listed too (a path the inventory's rule keeps private).
//
// The gate is first run on @material/web itself, which must pass with nothing pending and must fail on every pending
// entry; then on the built package; then on edited copies of the data (negative controls, generated at run time).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gateKeys, importSurfaceGate, isPublicModule, LABS_ELEMENTS, ledgerProblems, pendingProblems } from './gates.mjs';
import { committedLists, inventory as inv, materialData, readJson, substanceData } from './support.mjs';

const { pending, ledger } = committedLists();
// @material/web's own tree, without its labs modules other than the support modules and md-item (out of scope, spec D1;
// the gate fails any other labs module).
const materialAll = materialData();
const inScopeLabs = f => !f.startsWith('labs/') || f.startsWith('labs/behaviors/') || LABS_ELEMENTS.some(e => e.test(f));
const material = { ...materialAll, files: materialAll.files.filter(inScopeLabs) };
const MD_ITEM = 'md-item: labs element rendered by list-item/menu-item/select-option';
const substance = substanceData();
const none = { description: 'none', 'import-surface': {}, manifest: [], tokens: [], docs: [] };
const noLedger = { description: 'none', entries: [] };
const gate = (data, p = pending, l = ledger) => importSurfaceGate({ inv, pending: p, ledger: l, ...data });
const without = (p, rel, name) => {
  const next = structuredClone(p);
  next['import-surface'][rel] = next['import-surface'][rel].filter(n => n !== name);
  if (!next['import-surface'][rel].length) delete next['import-surface'][rel];
  return next;
};

test('the pending list and the ledger are well formed and name only what the inventory holds', () => {
  assert.deepEqual(pendingProblems(pending, inv), []);
  assert.deepEqual(ledgerProblems(ledger, inv), []);
  assert.deepEqual(readJson('tests/api/ledger.json').entries, [], 'ledger entries need the owner\'s approval');
});

test('@material/web 2.5.0 itself passes with nothing pending (the comparison is real, never two empty maps)', () => {
  assert.equal(Object.keys(inv.importSurface.modules).length, 65);
  for (const rel of Object.keys(inv.importSurface.modules)) {
    assert.ok(material.files.includes(rel), rel);
    assert.ok(material.runtime[rel].exports.length > 0 || rel === 'all.js', rel);
    assert.ok(material.declared[rel]?.length > 0, rel);
  }
  assert.ok(material.runtime['all.js'].exports.length > 0 || material.declared['all.js'].length > 0);
  const support = material.files.filter(f => f.startsWith('labs/behaviors/') || f.startsWith('labs/item/'))
    .map(f => f.startsWith('labs/item/') ? `${f}: ${MD_ITEM}` : `${f}: support modules at Material's path; no labs tags; not a documented API`);
  assert.ok(support.length > 0);
  assert.deepEqual(support.filter(e => e.endsWith(MD_ITEM)).map(e => e.split(':')[0]).sort(),
    ['labs/item/internal/item-styles.cssresult.js', 'labs/item/internal/item.js', 'labs/item/item.js']);
  assert.deepEqual(gate(material, none, noLedger), { problems: [], extensions: support, notes: [], ledgered: [] });
});

test('against @material/web itself, every committed pending name is reported as already exported', () => {
  const r = gate(material, pending, noLedger);
  const names = Object.values(pending['import-surface']).flat().length;
  assert.equal(r.problems.length, names);
  assert.ok(r.problems.every(p => /is pending but already exported; remove it/.test(p)));
});

test('the built Substance package passes: everything not pending matches, extensions are listed', () => {
  const r = gate(substance);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.ledgered, []);
  for (const e of r.extensions) assert.match(e, /: (root barrel|class-only entry|support modules at Material's path|md-item: labs element)/);
  assert.deepEqual(r.extensions.filter(e => e.endsWith(MD_ITEM)).map(e => e.split(':')[0]).sort(),
    ['labs/item/internal/item-styles.cssresult.js', 'labs/item/internal/item.js', 'labs/item/item.js']);
  assert.ok(r.extensions.includes('labs/behaviors/mixin.js: support modules at Material\'s path; no labs tags; not a documented API'));
  assert.ok(r.extensions.includes('index.js: root barrel (generated; @material/web has no root entry)'));
  // Every module the package builds that the inventory lists is compared, and the comparison loaded each one.
  for (const rel of substance.files.filter(f => Object.hasOwn(inv.importSurface.modules, f))) {
    assert.ok(substance.runtime[rel]?.exports, rel);
  }
  console.log(`# import-surface: ${Object.keys(pending['import-surface']).length} of 65 modules hold pending names; `
    + `extensions: ${r.extensions.join('; ') || 'none'}`);
});

/** Asserts that removing any one pending name fails the gate for `data`; returns how many were checked (0 when none). */
function everyPendingNameIsNeeded(data, p) {
  let checked = 0;
  for (const [rel, names] of Object.entries(p['import-surface'])) {
    for (const name of names) {
      const r = gate(data, without(p, rel, name), noLedger);
      assert.ok(r.problems.some(x => x.startsWith(`import-surface ${rel}: `)), `${rel} ${name}`);
      checked++;
    }
  }
  return checked;
}

test('permanent negative: removing any one pending name from the committed list fails the gate', () => {
  // Over whatever is pending; nothing need remain (the empty, finished list is tested below).
  console.log(`# import-surface: ${everyPendingNameIsNeeded(substance, pending)} pending names each shown to be needed`);
});

test('permanent negative on a fixed fixture: a candidate without menu/menu.js needs every one of its pending names', () => {
  // Material with one module unbuilt: it passes only with all that module's names pending, whatever the committed list holds.
  const unbuilt = { ...material, files: material.files.filter(f => f !== 'menu/menu.js') };
  const names = gateKeys(inv)['import-surface']['menu/menu.js'];
  const fixture = { ...none, 'import-surface': { 'menu/menu.js': [...names] } };
  assert.deepEqual(gate(unbuilt, fixture, noLedger).problems, []);
  assert.equal(everyPendingNameIsNeeded(unbuilt, fixture), names.length);
  assert.ok(names.length > 1);
});

test('the finished state passes: nothing pending, the committed ledger, a candidate that satisfies everything', () => {
  assert.deepEqual(gate(material, none, ledger).problems, []);
  assert.equal(everyPendingNameIsNeeded(material, none), 0);
  assert.deepEqual(pendingProblems(none, inv), []);
});

test('negative: a missing module, a missing or extra export and an unloadable module fail when not pending', () => {
  const keys = gateKeys(inv)['import-surface'];
  const run = data => gate(data, none, noLedger).problems;
  const files = material.files.filter(f => f !== 'divider/divider.js');
  assert.deepEqual(run({ ...material, files }), ['import-surface divider/divider.js: module missing']);
  // Pending every name of a module allows it to be absent; pending only some does not.
  const some = { ...none, 'import-surface': { 'divider/divider.js': ['MdDivider'] } };
  assert.deepEqual(keys['divider/divider.js'], ['MdDivider']);
  assert.deepEqual(gate({ ...material, files }, some, noLedger).problems, []);
  const twoNames = keys['menu/menu.js'];
  assert.ok(twoNames.length > 1);
  const partial = { ...none, 'import-surface': { 'menu/menu.js': [twoNames[0]] } };
  const noMenu = { ...material, files: material.files.filter(f => f !== 'menu/menu.js') };
  assert.deepEqual(gate(noMenu, partial, noLedger).problems, ['import-surface menu/menu.js: module missing']);

  const runtime = structuredClone(material.runtime);
  runtime['all.js'].exports = runtime['all.js'].exports.filter(n => n !== 'MdDivider').concat('MdExtra').sort();
  assert.deepEqual(run({ ...material, runtime }),
    ['import-surface all.js: runtime export MdDivider missing', 'import-surface all.js: runtime export MdExtra extra']);
  const declared = { ...material.declared, 'chips/chip-set.js': material.declared['chips/chip-set.js'].filter(n => n !== 'MdChipSet') };
  assert.deepEqual(run({ ...material, declared }), ['import-surface chips/chip-set.js: declared export MdChipSet missing']);
  assert.deepEqual(run({ ...material, declared: { ...material.declared, 'chips/chip-set.js': null } }),
    ['import-surface chips/chip-set.js: declarations missing (chips/chip-set.d.ts)']);
  assert.deepEqual(run({ ...material, runtime: { ...material.runtime, 'icon/icon.js': { error: 'TypeError: x' } } }),
    ['import-surface icon/icon.js: module does not load (TypeError: x)']);
  // A pending name may only be missing: an extra export is a difference even in a module with pending names.
  const extra = structuredClone(runtime);
  extra['all.js'].exports = material.runtime['all.js'].exports.concat('MdExtra').sort();
  const allPending = { ...none, 'import-surface': { 'all.js': ['MdDivider'] } };
  const noDivider = structuredClone(extra);
  noDivider['all.js'].exports = noDivider['all.js'].exports.filter(n => n !== 'MdDivider');
  const declaredNoDivider = { ...material.declared, 'all.js': material.declared['all.js'].filter(n => n !== 'MdDivider') };
  assert.deepEqual(gate({ ...material, runtime: noDivider, declared: declaredNoDivider }, allPending, noLedger).problems,
    ['import-surface all.js: runtime export MdExtra extra']);
});

test('negative: an unlisted public module fails; class-only entries, the root barrel, labs/behaviors and internal modules do not', () => {
  const run = files => gate({ ...material, files: [...material.files, ...files] }, none, noLedger);
  assert.deepEqual(run(['divider/extra.js']).problems, ['import-surface divider/extra.js: a public module @material/web 2.5.0 '
    + 'does not publish and no listed Substance extension (move it under internal/ or list the extension)']);
  const r = run(['index.js', 'divider/class.js', 'divider/internal/helper.js', 'internal/registration.js', 'labs/behaviors/x.js']);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.extensions.filter(e => !material.files.includes(e.split(':')[0])), ['index.js: root barrel (generated; @material/web has no root entry)',
    'divider/class.js: class-only entry (the class without registration)',
    'labs/behaviors/x.js: support modules at Material\'s path; no labs tags; not a documented API']);
  assert.ok(isPublicModule('testing/harness.js') && !isPublicModule('testing/internal/x.js') && !isPublicModule('labs/x.js'));
});

test('negative: md-item is the one named labs exception; any other labs module fails, Material\'s own included', () => {
  const run = files => gate({ ...material, files: [...material.files, ...files] }, none, noLedger);
  const problem = rel => `import-surface ${rel}: a labs module that is neither a listed support module nor the named md-item exception`;
  assert.deepEqual(run(['labs/card/card.js', 'labs/item/harness.js', 'labs/item/internal/deep/x.js', 'labs/x.js']).problems,
    ['labs/card/card.js', 'labs/item/harness.js', 'labs/item/internal/deep/x.js', 'labs/x.js'].map(problem));
  const unfiltered = gate(materialAll, none, noLedger).problems;
  assert.ok(unfiltered.length > 0 && unfiltered.every(p => /^import-surface labs\/.+: a labs module that is neither/.test(p)));
  assert.ok(unfiltered.includes(problem('labs/card/elevated-card.js')));
});

test('negative: pending names outside the inventory, unsorted lists and a malformed ledger are rejected', () => {
  // A fixed, well-formed list (not the committed one, which may be empty), then broken.
  const p = { ...structuredClone(none), 'import-surface': { 'menu/menu.js': [] }, manifest: ['md-divider'], tokens: ['md-divider', 'md-switch'] };
  p['import-surface']['menu/menu.js'] = [...gateKeys(inv)['import-surface']['menu/menu.js']];
  assert.deepEqual(pendingProblems(p, inv), []);
  p['import-surface']['divider/divider.js'] = ['MdDivider', 'MdNope'];
  p['import-surface']['nope.js'] = ['X'];
  p.manifest = [...p.manifest, 'md-zzz'];
  p.tokens = [...p.tokens].reverse();
  p.extra = [];
  assert.deepEqual(pendingProblems(p, inv), [
    'pending: unknown gate extra',
    'pending: import-surface modules not sorted',
    'pending: import-surface divider/divider.js MdNope is not in the inventory',
    'pending: import-surface nope.js is not in the inventory',
    'pending: manifest md-zzz is not in the inventory',
    'pending: tokens must be a sorted list of unique names',
  ]);
  const l = { description: 'x', entries: [{ gate: 'import-surface', key: 'all.js', item: 'runtime export X extra' },
    { gate: 'tokens', key: 'md-nope', item: 'x', reason: 'r' }] };
  assert.deepEqual(ledgerProblems(l, inv), [
    'ledger: malformed entry ["import-surface","all.js","runtime export X extra"]', 'ledger: tokens md-nope is not in the inventory',
  ]);
});

test('a ledger entry excuses exactly its difference, and fails once that difference is gone', () => {
  const runtime = structuredClone(material.runtime);
  runtime['icon/icon.js'].exports = [...runtime['icon/icon.js'].exports, 'Extra'].sort();
  const entry = { gate: 'import-surface', key: 'icon/icon.js', item: 'runtime export Extra extra', reason: 'test' };
  const l = { description: 'x', entries: [entry] };
  const r = gate({ ...material, runtime }, none, l);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.ledgered, ['import-surface icon/icon.js: runtime export Extra extra']);
  assert.deepEqual(gate(material, none, l).problems,
    ['import-surface icon/icon.js: ledger entry no longer matches a difference; remove it: runtime export Extra extra']);
});
