// The docs-contract gate (spec D7): for each tag with a Material docs page, Substance's custom-elements.json documents every
// event (name and type text), slot, CSS part and CSS property that inventory/docs-contract.json records from the page, with
// a shrink-only pending list (tests/api/pending.json `docs`). The JSDoc forms are proven on an analyzer run with the
// package's own config; where Material's docs Properties and Methods tables disagree with its manifest, that is reported
// as data (notes), not failed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  candidateTags, diffDocs, docsGate, docsTableNotes, flattenMaterial, gateKeys, pendingProblems, prepareMaterial,
} from './gates.mjs';
import {
  analyzeFixture, committedLists, denyPlugins, inventory as inv, materialManifest, substanceData,
} from './support.mjs';

const { pending, ledger } = committedLists();
const material = prepareMaterial(materialManifest(), await denyPlugins());
const substance = substanceData();
const contract = inv.docsContract;
const none = { description: 'none', 'import-surface': {}, manifest: [], tokens: [], docs: [] };
const noLedger = { description: 'none', entries: [] };
const gate = (manifest, p = pending, l = ledger) => docsGate({ inv, pending: p, ledger: l, manifest, material });

/**
 * A finished candidate: Material's own declarations (one flattened class per tag, which already list the documented
 * events), plus the slots, parts and CSS properties the contract records. `edit(tag, decl)` changes one.
 */
function finished(edit = () => {}) {
  const modules = inv.tags.tags.map(t => {
    const want = contract.tags[t.tag];
    const decl = { kind: 'class', customElement: true, tagName: t.tag, ...structuredClone(flattenMaterial(material, t.tag)) };
    if (want) {
      decl.slots = want.slots.map(name => ({ name }));
      decl.cssParts = want.cssParts.map(name => ({ name }));
      decl.cssProperties = want.cssProperties.map(name => ({ name }));
    }
    edit(t.tag, decl);
    return { kind: 'javascript-module', path: `src/${t.module.replace(/\.js$/, '.ts')}`, declarations: [decl] };
  });
  return { schemaVersion: '1.0.0', modules };
}

test('the pending list is well formed: docs names only tags with a docs page, sorted', () => {
  assert.deepEqual(pendingProblems(pending, inv), []);
  assert.equal(gateKeys(inv).docs.length, 41);
  assert.deepEqual(pendingProblems({ ...pending, docs: [...pending.docs, 'md-filled-field'].sort() }, inv),
    ['pending: docs md-filled-field is not in the inventory']);
  // A fixed two-tag list reversed (not the committed one, which may be empty, and an empty list reversed is still sorted).
  assert.deepEqual(pendingProblems({ ...pending, docs: ['md-divider', 'md-switch'].reverse() }, inv),
    ['pending: docs must be a sorted list of unique names']);
  const { docs, ...without } = pending;
  assert.ok(docs);
  assert.deepEqual(pendingProblems(without, inv), ['pending: docs must be a sorted list of unique names']);
  assert.deepEqual(pendingProblems({ ...pending, extra: [] }, inv), ['pending: unknown gate extra']);
});

test('the built Substance package passes: every tag not pending documents what its docs page lists', () => {
  const r = gate(substance.manifest);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.ledgered, []);
  console.log(`# docs: ${pending.docs.length} of 41 tags pending`);
  console.log(`# docs: ${r.notes.length} disagreements between Material's docs tables and its manifest (data, not failures)`);
  for (const line of r.notes) console.log(`# docs: ${line}`);
});

test('a finished candidate passes with nothing pending, and fails on every committed pending tag', () => {
  assert.deepEqual(gate(finished(), none, noLedger).problems, []);
  const all = gate(finished(), pending, noLedger);
  assert.equal(all.problems.length, pending.docs.length);
  assert.ok(all.problems.every(p => /^docs md-[a-z-]+: pending but already matches; remove it/.test(p)));
});

/** Asserts that removing any one pending tag fails the gate for `manifest`; returns how many were checked (0 when none). */
function everyPendingTagIsNeeded(manifest, p) {
  for (const tag of p.docs) {
    const r = gate(manifest, { ...p, docs: p.docs.filter(t => t !== tag) }, noLedger);
    assert.ok(r.problems.some(x => x.startsWith(`docs ${tag}: `)), tag);
  }
  return p.docs.length;
}

test('permanent negative: removing any one pending tag from the committed list fails the gate', () => {
  console.log(`# docs: ${everyPendingTagIsNeeded(substance.manifest, pending)} pending tags each shown to be needed`);
});

test('permanent negative on a fixed fixture: a candidate missing a divider CSS property and a dialog slot needs both pending', () => {
  const manifest = finished((tag, d) => {
    if (tag === 'md-divider') d.cssProperties = d.cssProperties.filter(p => p.name !== '--md-divider-thickness');
    if (tag === 'md-dialog') d.slots = d.slots.filter(s => s.name !== 'actions');
  });
  assert.deepEqual(gate(manifest, none, noLedger).problems, [
    'docs md-dialog: slot actions missing',
    'docs md-divider: css-property --md-divider-thickness missing',
  ]);
  const fixture = { ...none, docs: ['md-dialog', 'md-divider'] };
  assert.deepEqual(gate(manifest, fixture, noLedger).problems, []);
  assert.equal(everyPendingTagIsNeeded(manifest, fixture), 2);
});

test('the finished state passes: nothing pending, the committed ledger', () => {
  assert.deepEqual(gate(finished(), none, ledger).problems, []);
  assert.equal(everyPendingTagIsNeeded(finished(), none), 0);
});

test('negative: a missing or retyped event, a missing default or named slot, part or CSS property, a missing or repeated declaration', () => {
  const run = edit => gate(finished(edit), none, noLedger).problems;
  const on = (tag, fn) => (t, d) => { if (t === tag) fn(d); };
  assert.deepEqual(run(on('md-focus-ring', d => { d.events = []; })), ['docs md-focus-ring: event visibility-changed missing']);
  assert.deepEqual(run(on('md-menu-item', d => { d.events[0].type = { text: 'CustomEvent' }; })), [
    'docs md-menu-item: event close-menu type ("CustomEvent" != "CustomEvent<{initiator: SelectOption, reason: Reason, itemPath: SelectOption[]}>")']);
  assert.deepEqual(run(on('md-icon', d => { d.slots = []; })), ['docs md-icon: slot (default) missing']);
  assert.deepEqual(run(on('md-sub-menu', d => { d.slots = [{ name: 'item' }]; })), ['docs md-sub-menu: slot menu missing']);
  assert.deepEqual(run(on('md-filled-select', d => { d.cssParts = []; })), ['docs md-filled-select: css-part menu missing']);
  assert.deepEqual(run(on('md-ripple', d => { d.cssProperties.pop(); })), ['docs md-ripple: css-property --md-ripple-pressed-color missing']);
  const manifest = finished();
  manifest.modules = manifest.modules.filter(m => m.declarations[0].tagName !== 'md-tabs');
  assert.deepEqual(gate(manifest, none, noLedger).problems, ['docs md-tabs: declaration missing']);
  manifest.modules.push(...finished().modules.filter(m => m.declarations[0].tagName === 'md-switch'));
  assert.deepEqual(gate(manifest, none, noLedger).problems, ['docs md-switch: declared more than once', 'docs md-tabs: declaration missing']);
  // A ledger entry excuses exactly its difference.
  const l = { description: 'x', entries: [{ gate: 'docs', key: 'md-tabs', item: 'declaration missing', reason: 'fixture' }] };
  const noTabs = finished();
  noTabs.modules = noTabs.modules.filter(m => m.declarations[0].tagName !== 'md-tabs');
  const excused = gate(noTabs, none, l);
  assert.deepEqual(excused.problems, []);
  assert.deepEqual(excused.ledgered, ['docs md-tabs: declaration missing']);
  assert.deepEqual(gate(finished(), none, l).problems, ['docs md-tabs: ledger entry no longer matches a difference; remove it: declaration missing']);
});

test('rule: documentedUnread names are not required, and more than the page documents is allowed', () => {
  const item = contract.tags['md-list-item'];
  assert.equal(item.documentedUnread.length, 11);
  const decl = finished().modules.find(m => m.declarations[0].tagName === 'md-list-item').declarations[0];
  assert.deepEqual(diffDocs(item, decl), []);
  decl.slots.push({ name: 'overline' });
  decl.cssProperties.push({ name: '--md-list-item-one-line-container-height' });
  assert.deepEqual(diffDocs(item, decl), []);
});

test('rule, proven on an analyzer run: @fires/@event {Type} name, @slot (default and named), @csspart and @cssprop', () => {
  const manifest = analyzeFixture({
    'src/thing/internal/thing.ts': [
      "import { LitElement } from 'lit';",
      '/**',
      ' * @fires {Event} visibility-changed - Fired whenever `visible` changes.',
      ' * @event {CustomEvent<{initiator: SelectOption, reason: Reason, itemPath: SelectOption[]}>} close-menu - Closes.',
      ' * @fires opened {Event} Material\'s source form: the analyzer records no type.',
      ' * @slot - The default slot.',
      ' * @slot icon - An icon.',
      ' * @csspart menu - The menu.',
      ' * @cssprop --md-thing-color - The color.',
      ' */',
      'export class Thing extends LitElement {}',
      '',
    ].join('\n'),
    'src/thing/thing.ts': [
      "import { Thing } from './internal/thing.js';",
      '/**',
      ' * @tag md-thing',
      ' * @cssprop --md-thing-size - The size.',
      ' */',
      'export class MdThing extends Thing {}',
      "customElements.define('md-thing', MdThing);",
      '',
    ].join('\n'),
  });
  const decl = candidateTags(manifest).get('md-thing')[0];
  const want = {
    events: [{ name: 'visibility-changed', type: 'Event' },
      { name: 'close-menu', type: 'CustomEvent<{initiator: SelectOption, reason: Reason, itemPath: SelectOption[]}>' }],
    slots: ['', 'icon'], cssParts: ['menu'], cssProperties: ['--md-thing-color', '--md-thing-size'],
  };
  assert.deepEqual(diffDocs(want, decl), []);
  assert.deepEqual(diffDocs({ ...want, slots: ['', 'icon', 'label'], events: [{ name: 'visibility-changed', type: 'CustomEvent' }] }, decl), [
    { item: 'event visibility-changed type', detail: '"Event" != "CustomEvent"' }, { item: 'slot label missing' }]);
  // Material's own JSDoc form (`@fires <name> {<type>} ...`) is not the analyzer's: it records the event without a type.
  assert.deepEqual(diffDocs({ ...want, events: [{ name: 'opened', type: 'Event' }] }, decl), [
    { item: 'event opened type', detail: 'null != "Event"' }]);
});

test('notes: where Material\'s docs tables and its manifest disagree is reported as data, never failed', () => {
  const r = gate(finished(), none, noLedger);
  assert.deepEqual(r.problems, []);
  assert.ok(r.notes.every(n => typeof n === 'string' && /^md-[a-z-]+ (property|method) /.test(n)));
  // The rule on an edited table: each compared field.
  const flat = flattenMaterial(material, 'md-divider');
  const want = structuredClone(contract.tags['md-divider']);
  assert.deepEqual(docsTableNotes('md-divider', want, flat), []);
  want.properties[0].type = 'string';
  want.properties.push({ name: 'gone', attribute: null, type: 'string', default: '' });
  want.methods.push({ name: 'inset', parameters: [], returns: 'void' });
  assert.deepEqual(docsTableNotes('md-divider', want, flat), [
    'md-divider property inset type: docs "string", manifest "boolean"',
    'md-divider property gone: in the docs table, not in Material\'s manifest',
    'md-divider method inset: in the docs table, not a method in Material\'s manifest',
  ]);
});

test('fail closed: a contract without the 41 tags stops the gate', () => {
  const broken = { ...inv, docsContract: { ...contract, tags: { ...contract.tags, 'md-filled-field': contract.tags['md-divider'] } } };
  assert.deepEqual(docsGate({ inv: broken, pending: none, ledger: noLedger, manifest: finished(), material }).problems,
    ['docs: the contract does not hold the 41 tags with a docs page']);
});
