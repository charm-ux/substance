// The custom elements manifest gate (spec section 6.3): for each of the 43 tags, Substance's custom-elements.json (as the
// package build writes it, inheritance-aware) declares the same class with the same public and protected members (kind,
// type text, default, static, privacy, readonly where recorded, attribute, reflection, parameters, return type),
// attributes, events, and the slots, parts and CSS properties Material's manifest records, as @material/web 2.5.0's
// custom-elements.json flattened along its inheritance; and importing the tag's module defines it, observing the same
// attributes. Every normalisation rule in tests/api/gates.mjs has a test here; the analyzer fixtures are generated and
// analysed at run time by the installed analyzer with the package's own config.
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  DENIED, EVENT_TESTS, candidateTags, diffDeclarations, eventTestProblems, flattenMaterial, itemsOf, isTagName, ledgerProblems,
  manifestGate, pendingProblems, prepareMaterial, requiredChainNames, specTitles,
} from './gates.mjs';
import {
  analyzeFixture, committedLists, denyPlugins, eventTests, inventory as inv, materialData, materialManifest, probe, scratchDir,
  substanceData,
} from './support.mjs';

const { pending, ledger } = committedLists();
const rawMaterial = materialManifest();
const material = prepareMaterial(rawMaterial, await denyPlugins());
const materialRun = materialData();
const substance = { ...substanceData(), eventTests: eventTests() };
const none = { description: 'none', 'import-surface': {}, manifest: [], tokens: [], docs: [] };
const noLedger = { description: 'none', entries: [] };
const FIXTURE_SPEC = 'tests/product/fixture.spec.mjs';
/** Product-test backing for every event a candidate manifest lists (a fixture: one title per event in one spec). */
function backing(manifest, skip = () => false) {
  const events = {};
  const titles = new Set();
  for (const [tag, decls] of [...candidateTags(manifest)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    for (const name of [...new Set(decls.flatMap(d => (d.events ?? []).map(e => e.name)))].sort()) {
      if (skip(tag, name)) continue;
      const test = `${tag} dispatches ${name}`;
      (events[tag] ??= {})[name] = { spec: FIXTURE_SPEC, test };
      titles.add(test);
    }
  }
  return { events: { description: 'fixture', events }, titles: new Map([[FIXTURE_SPEC, titles]]) };
}
const gate = (data, p = pending, l = ledger) => manifestGate({
  inv, pending: p, ledger: l, material, materialRegistration: materialRun.registration,
  eventTests: data.eventTests ?? backing(data.manifest), ...data,
});
const flat = tag => flattenMaterial(material, tag);
// The form API Material's form controls get from labs/behaviors mixins (absent from Material's manifest).
const FORM_API = ['checkValidity', 'form', 'labels', 'reportValidity', 'setCustomValidity', 'static formAssociated',
  'validationMessage', 'validity', 'willValidate'];

/** Material's own declarations in the shape Substance's analyzer writes: one flattened class per tag. */
function materialAsCandidate(edit = () => {}) {
  const modules = inv.tags.tags.map(t => {
    const decl = { kind: 'class', customElement: true, tagName: t.tag, ...structuredClone(flat(t.tag)) };
    edit(t.tag, decl);
    return { kind: 'javascript-module', path: `src/${t.module.replace(/\.js$/, '.ts')}`, declarations: [decl] };
  });
  return { schemaVersion: '1.0.0', modules };
}
const asMaterial = (edit, registration = materialRun.registration) => ({ manifest: materialAsCandidate(edit), registration });

// An element with md-divider's API, written for this test (not Material's source), plus what the rules normalise: a
// protected render and updated (Lit lifecycle, deny-listed), static styles (deny-listed), private members (not compared)
// and a subclass that inherits everything (inheritance-aware output, members sorted by name, module paths under src/).
const DIVIDER_LIKE = {
  'src/rule/internal/rule.ts': [
    "import { LitElement, html } from 'lit';",
    "import { property } from 'lit/decorators.js';",
    'export class Rule extends LitElement {',
    '  @property({ type: Boolean, reflect: true, attribute: \'inset-end\' }) insetEnd = false;',
    '  @property({ type: Boolean, reflect: true, attribute: \'inset-start\' }) insetStart = false;',
    '  @property({ type: Boolean, reflect: true }) inset = false;',
    '  #count = 0;',
    '  private onSlotChange(): void {}',
    '  protected override render() { return html``; }',
    '  protected override updated(): void {}',
    '}',
    '',
  ].join('\n'),
  'src/rule/rule.ts': [
    "import { css, type CSSResultOrNative } from 'lit';",
    "import { Rule } from './internal/rule.js';",
    '/** @tag md-divider */',
    'export class MdDivider extends Rule {',
    '  static override styles: CSSResultOrNative[] = [css``];',
    '}',
    "customElements.define('md-divider', MdDivider);",
    '',
  ].join('\n'),
};
const fixture = analyzeFixture(DIVIDER_LIKE);
const fixtureDivider = candidateTags(fixture).get('md-divider')[0];

test('the pending list and the ledger are well formed and name only what the inventory holds', () => {
  assert.deepEqual(pendingProblems(pending, inv), []);
  assert.deepEqual(ledgerProblems(ledger, inv), []);
});

test('the built Substance package passes: every tag not pending matches, extensions and exclusions are listed', () => {
  const r = gate(substance);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.ledgered, []);
  const built = inv.tags.tags.filter(t => !pending.manifest.includes(t.tag)).map(t => t.tag);
  assert.equal(r.notes.length, built.length);
  for (const line of [...r.notes, ...r.extensions]) console.log(`# manifest: ${line}`);
  console.log(`# manifest: ${pending.manifest.length} of 43 tags pending`);
});

test('@material/web 2.5.0 itself passes with nothing pending, and fails on every committed pending tag', () => {
  const r = gate(asMaterial(), none, noLedger);
  assert.deepEqual(r.problems, []);
  assert.equal(r.notes.length, 43);
  const all = gate(asMaterial(), pending, noLedger);
  assert.equal(all.problems.length, pending.manifest.length);
  assert.ok(all.problems.every(p => /: pending but already matches; remove it/.test(p)));
  // Every tag was registered by its module, as the exported class, in the probe.
  for (const t of inv.tags.tags) {
    const reg = materialRun.registration[t.tag];
    assert.ok(reg.exported && reg.defined && reg.same && Array.isArray(reg.observed), t.tag);
  }
});

/** Asserts that removing any one pending tag fails the gate for `data`; returns how many were checked (0 when none). */
function everyPendingTagIsNeeded(data, p) {
  for (const tag of p.manifest) {
    const r = gate(data, { ...p, manifest: p.manifest.filter(t => t !== tag) }, noLedger);
    assert.ok(r.problems.some(x => x.startsWith(`manifest ${tag}: `)), tag);
  }
  return p.manifest.length;
}

test('permanent negative: removing any one pending tag from the committed list fails the gate', () => {
  // Over whatever is pending; nothing need remain (the empty, finished list is tested below).
  console.log(`# manifest: ${everyPendingTagIsNeeded(substance, pending)} pending tags each shown to be needed`);
});

test('permanent negative on a fixed fixture: a candidate without md-divider or md-switch needs both pending', () => {
  // Material with two tags unbuilt (no declaration, no registration), whatever the committed list holds.
  const unbuilt = ['md-divider', 'md-switch'];
  const manifest = materialAsCandidate();
  manifest.modules = manifest.modules.filter(m => !unbuilt.includes(m.declarations[0].tagName));
  const registration = structuredClone(materialRun.registration);
  for (const tag of unbuilt) delete registration[tag];
  const fixture = { ...none, manifest: [...unbuilt] };
  assert.deepEqual(gate({ manifest, registration }, fixture, noLedger).problems, []);
  assert.equal(everyPendingTagIsNeeded({ manifest, registration }, fixture), 2);
});

test('the finished state passes: nothing pending, the committed ledger, a candidate that satisfies everything', () => {
  assert.deepEqual(gate(asMaterial(), none, ledger).problems, []);
  assert.equal(everyPendingTagIsNeeded(asMaterial(), none), 0);
});

test('flattening: Material\'s classes list own members only; the chain adds mixins, then the superclass', () => {
  const own = rawMaterial.modules.find(m => m.path === 'button/filled-button.js').declarations.find(d => d.name === 'MdFilledButton');
  assert.deepEqual(own.members.map(m => m.name), ['styles']);
  const names = flat('md-filled-button').members.map(m => m.name);
  for (const n of ['softDisabled', 'href', 'trailingIcon', 'renderElevationOrOutline', 'shadowRootOptions']) assert.ok(names.includes(n), n);
  assert.equal(new Set(names).size, names.length);
  // The gap: Material's generator records no members of a mixin, so the API md-filled-button gets from labs/behaviors is not
  // in its manifest, though its class has it at run time.
  const mixins = rawMaterial.modules.flatMap(m => m.declarations ?? []).filter(d => d.kind === 'mixin');
  assert.ok(mixins.length > 0 && mixins.every(d => !d.members));
  for (const n of ['disabled', 'form', 'labels', 'name', 'type', 'value']) {
    assert.ok(!names.includes(n) && materialRun.registration['md-filled-button'].chain.includes(n), n);
  }
  assert.deepEqual(materialRun.registration['md-filled-button'].properties.disabled,
    { attribute: 'disabled', reflect: false, type: 'Boolean', converter: false, hasChanged: false, noAccessor: true });
  // The chain stops at lit's LitElement, whose members are not in Material's manifest.
  assert.ok(!names.includes('requestUpdate'));
  const broken = structuredClone(rawMaterial);
  broken.modules.find(m => m.path === 'divider/divider.js').declarations[0].superclass.module = 'divider/internal/nope.js';
  assert.throws(() => flattenMaterial(prepareMaterial(broken, []), 'md-divider'), /does not resolve/);
});

test('rules, proven on an analyzer run: an element with md-divider\'s API matches Material\'s md-divider exactly', () => {
  // Without the normalisation: Substance's manifest names src/*.ts, orders members by name, omits privacy for public
  // members and omits static/reflects when false; the deny-lists drop render, updated and styles on Substance's side.
  const mod = fixture.modules.find(m => m.path === 'src/rule/rule.ts');
  assert.ok(mod);
  const members = Object.fromEntries(fixtureDivider.members.map(m => [m.name, m]));
  assert.deepEqual(fixtureDivider.members.map(m => m.name), ['#count', 'inset', 'insetEnd', 'insetStart', 'onSlotChange']);
  assert.ok(!Object.hasOwn(members.inset, 'privacy') && !Object.hasOwn(members.inset, 'static'));
  const reader = rawMaterial.modules.find(m => m.path === 'divider/internal/divider.js').declarations[0].members;
  assert.deepEqual(reader.map(m => m.name), ['inset', 'insetStart', 'insetEnd']);
  assert.ok(reader.every(m => m.privacy === 'public'));
  assert.ok(rawMaterial.modules.find(m => m.path === 'divider/divider.js').declarations[0].members.some(m => m.name === 'styles'));
  // With it: no difference at all, and the two private members are excluded and counted.
  const r = diffDeclarations(flat('md-divider'), fixtureDivider);
  assert.deepEqual(r, { diffs: [], extensions: [], privateExcluded: { material: 0, substance: 2 } });
  // The deny-lists are the analyzer's own: without them Material's static styles would be a missing member.
  const unfiltered = flattenMaterial(prepareMaterial(rawMaterial, []), 'md-divider');
  assert.deepEqual(diffDeclarations(unfiltered, fixtureDivider).diffs, [{ item: 'member static styles missing' }]);
  // And the analyzer's attribute defaults are copies of their fields' defaults.
  assert.ok(fixtureDivider.attributes.every(a => a.default === 'false'));
});

test('rule: attribute names compare lower-cased; Lit observes the lower-cased name, the analyzer writes it as written', () => {
  const m = analyzeFixture({
    'src/a.ts': [
      "import { LitElement } from 'lit';",
      "import { property } from 'lit/decorators.js';",
      '/** @tag md-a */',
      'export class A extends LitElement {',
      "  @property() inputMode = '';",
      '}',
      "customElements.define('md-a', A);",
      '',
    ].join('\n'),
  });
  const decl = candidateTags(m).get('md-a')[0];
  assert.equal(decl.attributes[0].name, 'inputMode');
  // Material records the name Lit observes, and Lit observes exactly that on md-outlined-text-field.
  assert.equal(flat('md-outlined-text-field').members.find(x => x.name === 'inputMode').attribute, 'inputmode');
  assert.ok(materialRun.registration['md-outlined-text-field'].observed.includes('inputmode'));
  const want = { name: 'A', members: [{ kind: 'field', name: 'inputMode', privacy: 'public', type: { text: 'string' }, default: "''", attribute: 'inputmode' }],
    attributes: [{ name: 'inputmode', fieldName: 'inputMode', type: { text: 'string' } }] };
  assert.deepEqual(diffDeclarations(want, decl).diffs, []);
  assert.deepEqual(itemsOf(decl).attribute.get('inputmode').fields.fieldName, 'inputMode');
});

test('rule: readonly is compared only where Material records it, and Material 2.5.0 records it nowhere', () => {
  const members = rawMaterial.modules.flatMap(m => m.declarations ?? []).flatMap(d => d.members ?? []);
  assert.ok(members.length > 1000);
  assert.ok(!members.some(m => Object.hasOwn(m, 'readonly')));
  const m = analyzeFixture({
    'src/b.ts': [
      "import { LitElement } from 'lit';",
      '/** @tag md-b */',
      'export class B extends LitElement {',
      '  get kind(): string { return "b"; }',
      '}',
      "customElements.define('md-b', B);",
      '',
    ].join('\n'),
  });
  const decl = candidateTags(m).get('md-b')[0];
  assert.equal(decl.members[0].readonly, true);
  const want = readonly => ({ name: 'B', members: [{ kind: 'field', name: 'kind', privacy: 'public', type: { text: 'string' },
    ...(readonly === undefined ? {} : { readonly }) }] });
  assert.deepEqual(diffDeclarations(want(undefined), decl).diffs, []);
  assert.deepEqual(diffDeclarations(want(true), decl).diffs, []);
  assert.deepEqual(diffDeclarations(want(false), decl).diffs, [{ item: 'member kind readonly', detail: 'true != false' }]);
});

test('rule: a tagName that is not a custom element name is the analyzer reading a variable, not a tag', () => {
  const m = analyzeFixture({
    'src/c.ts': [
      "import { LitElement } from 'lit';",
      'export class C extends LitElement {}',
      'export function define(tag: string) { customElements.define(tag, C); }',
      '',
    ].join('\n'),
  });
  const decl = m.modules[0].declarations.find(d => d.name === 'C');
  assert.equal(decl.tagName, 'tag');
  assert.equal(candidateTags(m).size, 0);
  assert.ok(isTagName('md-divider') && !isTagName('tag') && !isTagName('Md-x'));
});

test('negative: each compared field of a member, attribute or event differs; extras fail unless inherited from core', () => {
  const run = edit => gate(asMaterial(edit), none, noLedger).problems;
  const onDivider = fn => (tag, decl) => { if (tag === 'md-divider') fn(decl); };
  const inset = d => d.members.find(m => m.name === 'inset');
  assert.deepEqual(run(onDivider(d => { inset(d).type = { text: 'string' }; })), ['manifest md-divider: member inset type ("string" != "boolean")']);
  assert.deepEqual(run(onDivider(d => { inset(d).default = 'true'; })), ['manifest md-divider: member inset default ("true" != "false")']);
  assert.deepEqual(run(onDivider(d => { inset(d).static = true; })), ['manifest md-divider: member inset missing', 'manifest md-divider: member static inset extra']);
  assert.deepEqual(run(onDivider(d => { inset(d).privacy = 'protected'; })), ['manifest md-divider: member inset privacy ("protected" != "public")']);
  assert.deepEqual(run(onDivider(d => { inset(d).privacy = 'private'; })), ['manifest md-divider: member inset privacy ("private" != "public")']);
  assert.deepEqual(run(onDivider(d => { delete inset(d).reflects; })), ['manifest md-divider: member inset reflects (false != true)']);
  assert.deepEqual(run(onDivider(d => { inset(d).attribute = 'in-set'; })), ['manifest md-divider: member inset attribute ("in-set" != "inset")']);
  assert.deepEqual(run(onDivider(d => { d.attributes = d.attributes.filter(a => a.name !== 'inset'); })), ['manifest md-divider: attribute inset missing']);
  assert.deepEqual(run(onDivider(d => { d.name = 'MdRule'; })), ['manifest md-divider: class name (MdRule != MdDivider)']);
  assert.deepEqual(run(onDivider(d => { d.members.push({ kind: 'method', name: 'open', privacy: 'public' }); })), ['manifest md-divider: member open extra']);
  assert.deepEqual(run(onDivider(d => { d.members.push({ kind: 'method', name: 'tidy', privacy: 'private' }); })), []);
  const check = (tag, decl) => {
    if (tag !== 'md-checkbox') return;
    decl.events.find(e => e.name === 'change').type = { text: 'CustomEvent' };
    decl.members.find(m => m.name === '[getFormValue]').return = { type: { text: 'void' } };
    decl.members.find(m => m.name === 'formStateRestoreCallback').parameters = [];
  };
  assert.deepEqual(run(check), [
    'manifest md-checkbox: member [getFormValue] return ("void" != "string")',
    'manifest md-checkbox: member formStateRestoreCallback parameters ([] != ["state: string"])',
    'manifest md-checkbox: event change type ("CustomEvent" != "Event")',
  ]);
  // An extra inherited from @charm-ux/core is a listed Substance extension; so is a documented event (backed by a product
  // test), slot, part or CSS property.
  const ext = gate(asMaterial(onDivider(d => {
    d.members.push({ kind: 'field', name: 'scope', privacy: 'public', inheritedFrom: { name: 'CharmElement', package: '@charm-ux/core' } });
    d.events.push({ name: 'close', type: { text: 'Event' } });
    d.slots.push({ name: '' });
    d.cssParts.push({ name: 'line' });
    d.cssProperties.push({ name: '--md-divider-color' });
  })), none, noLedger);
  assert.deepEqual(ext.problems, []);
  assert.deepEqual(ext.extensions, ['md-divider member scope (inherited from @charm-ux/core)',
    'md-divider event close (documented by Substance; not in Material\'s manifest)',
    'md-divider slot  (documented by Substance; not in Material\'s manifest)',
    'md-divider css-part line (documented by Substance; not in Material\'s manifest)',
    'md-divider css-property --md-divider-color (documented by Substance; not in Material\'s manifest)']);
  // A slot Material does record must be there.
  const withSlot = { ...flat('md-divider'), slots: [{ name: 'icon' }] };
  assert.deepEqual(diffDeclarations(withSlot, fixtureDivider).diffs, [{ item: 'slot icon missing' }]);
  // An attribute default that is not its field's default is reported.
  assert.deepEqual(run(onDivider(d => { d.attributes.find(a => a.name === 'inset').default = 'true'; })),
    ['manifest md-divider: attribute inset default (not a copy of its field default)']);
});

test('rule: a member or attribute Material\'s manifest lacks is listed when Material\'s class has it at run time', () => {
  const edit = (tag, d) => {
    if (tag !== 'md-filled-button') return;
    d.members.push({ kind: 'field', name: 'disabled', type: { text: 'boolean' }, default: 'false', attribute: 'disabled' });
    d.members.push({ kind: 'method', name: 'formDisabledCallback', privacy: 'protected' });
    d.attributes.push({ name: 'disabled', fieldName: 'disabled', type: { text: 'boolean' }, default: 'false' });
  };
  const r = gate(asMaterial(edit), none, noLedger);
  assert.deepEqual(r.problems, []);
  const prefix = 'md-filled-button ';
  const note = '(not in Material\'s manifest, which records no mixin members; on Material\'s class at run time)';
  assert.deepEqual(r.extensions, [`${prefix}member disabled ${note}`, `${prefix}member formDisabledCallback ${note}`,
    `${prefix}attribute disabled ${note}`]);
  // A name Material's class does not have is still an extra.
  const bogus = gate(asMaterial((tag, d) => { if (tag === 'md-filled-button') d.members.push({ kind: 'field', name: 'bogus' }); }), none, noLedger);
  assert.deepEqual(bogus.problems, ['manifest md-filled-button: member bogus extra']);
});

test('run-time presence: the names Material\'s class has that Substance must have, and what is excluded', async () => {
  // DENIED is exactly what the installed analyzer's deny-list plugins drop.
  const names = [...DENIED, 'connectedCallback', 'keep'];
  const moduleDoc = { declarations: [{ kind: 'class', name: 'X', members: names.map(name => ({ kind: 'method', name })) }] };
  for (const plugin of await denyPlugins()) plugin.moduleLinkPhase({ moduleDoc });
  assert.deepEqual(moduleDoc.declarations[0].members.map(m => m.name), ['connectedCallback', 'keep']);
  const required = requiredChainNames(materialRun.registration['md-checkbox'].chain, flattenMaterial(material.raw, 'md-checkbox'));
  for (const n of FORM_API) assert.ok(required.includes(n), n);
  // Lit's own names and the ones Material's manifest records as private are not required.
  for (const n of ['static _$Eh', 'static __localName', 'static elementProperties', 'static elementStyles', 'static finalized',
    'static styles', 'render', 'update', 'requestUpdate', 'firstUpdated', 'handleChange', 'handleInput', 'input']) {
    assert.ok(materialRun.registration['md-checkbox'].chain.includes(n) && !required.includes(n), n);
  }
});

test('negative: a name Material\'s class has at run time that Substance\'s chain and manifest both lack fails', () => {
  const dropChain = (tag, drop) => {
    const registration = structuredClone(materialRun.registration);
    registration[tag].chain = registration[tag].chain.filter(n => !drop.includes(n));
    return registration;
  };
  // The form API md-checkbox gets from its mixins, which Material's manifest does not record.
  for (const n of FORM_API) assert.ok(!flattenMaterial(material.raw, 'md-checkbox').members.some(m => m.name === n.replace('static ', '')), n);
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration: dropChain('md-checkbox', FORM_API) }, none, noLedger).problems,
    FORM_API.map(n => `manifest md-checkbox: run-time member ${n} missing`));
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration: dropChain('md-filled-button', ['static formAssociated']) },
    none, noLedger).problems, ['manifest md-filled-button: run-time member static formAssociated missing']);
  // A name Material's manifest records (public) is required on the chain too, unless Substance's manifest has it.
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration: dropChain('md-filled-button', ['renderElevationOrOutline']) },
    none, noLedger).problems, []);
  // The other direction: a name off Substance's chain is satisfied by Substance's manifest (a class field, for example).
  const viaManifest = materialAsCandidate((tag, d) => {
    if (tag === 'md-checkbox') d.members.push({ kind: 'method', name: 'checkValidity' }, { kind: 'field', name: 'formAssociated', static: true });
  });
  assert.deepEqual(gate({ manifest: viaManifest, registration: dropChain('md-checkbox', ['checkValidity', 'static formAssociated']) },
    none, noLedger).problems, []);
  // Excluded names (Lit's, Material-private) may be missing; a pending tag may miss anything; a ledger entry excuses one.
  const internals = ['static _$Eh', 'static elementProperties', 'render', 'handleChange', 'input'];
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration: dropChain('md-checkbox', internals) }, none, noLedger).problems, []);
  const missing = { manifest: materialAsCandidate(), registration: dropChain('md-checkbox', ['checkValidity']) };
  assert.deepEqual(gate(missing, { ...none, manifest: ['md-checkbox'] }, noLedger).problems, []);
  const entry = { gate: 'manifest', key: 'md-checkbox', item: 'run-time member checkValidity missing', reason: 'test' };
  assert.deepEqual(gate(missing, none, { description: 'x', entries: [entry] }).problems, []);
});

test('negative: reactive properties differ at run time in attribute, reflection, type, presence or extras', () => {
  const registration = structuredClone(materialRun.registration);
  const props = registration['md-filled-button'].properties;
  const want = structuredClone(props);
  const changed = { disabled: { reflect: true }, href: { attribute: 'link' }, name: { type: 'String' },
    target: { converter: !props.target.converter }, download: { hasChanged: !props.download.hasChanged },
    trailingIcon: { noAccessor: !props.trailingIcon.noAccessor } };
  for (const [name, change] of Object.entries(changed)) props[name] = { ...props[name], ...change };
  delete props.value;
  props.extra = { ...want.href, attribute: 'extra' };
  const line = name => `manifest md-filled-button: reactive property ${name} (${JSON.stringify(props[name])} != ${JSON.stringify(want[name])})`;
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration }, none, noLedger).problems, [
    line('disabled'), line('download'), line('href'), line('name'), line('target'), line('trailingIcon'),
    'manifest md-filled-button: reactive property value missing',
    'manifest md-filled-button: reactive property extra extra',
  ]);
  // Material does use custom options: a converter on the text field's placeholder, noAccessor in the aria delegation.
  assert.equal(materialRun.registration['md-outlined-text-field'].properties.placeholder.converter, true);
  assert.ok(Object.values(materialRun.registration).some(r => Object.values(r.properties).some(p => p.noAccessor)));
  // One inherited from @charm-ux/core (by Substance's manifest) is a listed extension.
  const core = gate({ registration, manifest: materialAsCandidate((tag, d) => {
    if (tag === 'md-filled-button') d.members.push({ kind: 'field', name: 'extra', inheritedFrom: { name: 'CharmElement', package: '@charm-ux/core' } });
  }) }, none, noLedger);
  assert.ok(!core.problems.some(p => p.includes('extra extra')));
  assert.ok(core.extensions.includes('md-filled-button reactive property extra (inherited from @charm-ux/core)'));
});

test('negative: a missing, repeated or unknown declaration, a wrong registration and other observed attributes fail', () => {
  const drop = gate(asMaterial((tag, d) => { if (tag === 'md-divider') d.tagName = undefined; }), none, noLedger);
  assert.deepEqual(drop.problems, ['manifest md-divider: declaration missing']);
  const twice = materialAsCandidate();
  twice.modules.push(structuredClone(twice.modules.find(m => m.declarations[0].tagName === 'md-divider')));
  assert.deepEqual(gate({ manifest: twice, registration: materialRun.registration }, none, noLedger).problems,
    ['manifest md-divider: declared more than once']);
  const extra = materialAsCandidate();
  extra.modules.push({ kind: 'javascript-module', path: 'src/x.ts', declarations: [{ kind: 'class', name: 'MdX', customElement: true, tagName: 'md-x' }] });
  assert.deepEqual(gate({ manifest: extra, registration: materialRun.registration }, none, noLedger).problems,
    ['manifest md-x: a tag @material/web 2.5.0 does not define']);
  const registration = structuredClone(materialRun.registration);
  registration['md-icon'].same = false;
  registration['md-divider'].observed = ['inset'];
  registration['md-radio'] = { error: 'TypeError: x' };
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration }, none, noLedger).problems, [
    'manifest md-divider: observed attributes (inset != inset inset-end inset-start)',
    'manifest md-icon: registration (importing icon/icon.js must define md-icon as its exported MdIcon)',
    'manifest md-radio: registration (TypeError: x)',
  ]);
});

test('fail closed: a Material class that cannot be loaded or read stops the gate, pending or not', () => {
  const broken = edit => {
    const materialRegistration = structuredClone(materialRun.registration);
    edit(materialRegistration);
    return p => manifestGate({ inv, pending: p, ledger: noLedger, material, materialRegistration, ...asMaterial() });
  };
  const cases = [
    [r => { r['md-divider'] = { error: 'TypeError: x' }; }, /run-time shape of md-divider was not probed \(TypeError: x\)/],
    [r => { delete r['md-divider']; }, /run-time shape of md-divider was not probed/],
    [r => { r['md-divider'].observed = null; }, /md-divider was not probed/],
    [r => { r['md-divider'].properties = null; }, /md-divider was not probed/],
    [r => { r['md-divider'].chain = null; }, /md-divider was not probed/],
    [r => { r['md-divider'].same = false; }, /md-divider was not probed/],
  ];
  for (const [edit, message] of cases) {
    const run = broken(edit);
    assert.throws(() => run(none), message);
    assert.throws(() => run({ ...none, manifest: ['md-divider'] }), message);
  }
  assert.throws(() => manifestGate({ inv, pending: none, ledger: noLedger, material, materialRegistration: undefined, ...asMaterial() }),
    /was not probed/);
});

test('fail closed: a Substance class that cannot be loaded or read is a difference, allowed only while pending', () => {
  for (const edit of [r => { r.observed = null; }, r => { r.properties = null; }, r => { r.chain = null; }, r => { delete r.properties; }]) {
    const registration = structuredClone(materialRun.registration);
    edit(registration['md-divider']);
    const data = { manifest: materialAsCandidate(), registration };
    assert.deepEqual(gate(data, none, noLedger).problems, ['manifest md-divider: run-time shape unreadable '
      + '(observed attributes, reactive properties or prototype chain)']);
    assert.deepEqual(gate(data, { ...none, manifest: ['md-divider'] }, noLedger).problems, []);
  }
  const registration = structuredClone(materialRun.registration);
  delete registration['md-divider'];
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration }, none, noLedger).problems,
    ['manifest md-divider: registration (importing divider/divider.js must define md-divider as its exported MdDivider)']);
});

test('fail closed: the probe reports a module that throws, a missing module and a class that is not a Lit element', () => {
  const dir = scratchDir('probe-');
  try {
    writeFileSync(path.join(dir, 'throws.js'), "throw new TypeError('boom');\n");
    // Nothing here loads Lit (and its registry), so the module brings a minimal one of its own.
    writeFileSync(path.join(dir, 'plain.js'), [
      'const defined = new Map();',
      'globalThis.customElements ??= { define: (n, c) => defined.set(n, c), get: n => defined.get(n) };',
      "export class MdPlain {}\ncustomElements.define('md-plain', MdPlain);\n",
    ].join('\n'));
    const r = probe(dir, { modules: ['throws.js', 'nope.js'], tags: [
      { tag: 'md-throws', module: 'throws.js', class: 'MdThrows' },
      { tag: 'md-nope', module: 'nope.js', class: 'MdNope' },
      { tag: 'md-plain', module: 'plain.js', class: 'MdPlain' },
    ] });
    assert.deepEqual(r.modules['throws.js'], { error: 'TypeError: boom' });
    assert.match(r.modules['nope.js'].error, /^Error: Cannot find module/);
    assert.deepEqual(r.tags['md-throws'], { error: 'TypeError: boom' });
    assert.match(r.tags['md-nope'].error, /Cannot find module/);
    const plain = r.tags['md-plain'];
    assert.equal(plain.same, true);
    assert.equal(plain.properties, null);
    assert.equal(plain.chain, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a ledger entry excuses exactly its difference, and fails once that difference is gone', () => {
  const entry = { gate: 'manifest', key: 'md-divider', item: 'member open extra', reason: 'test' };
  const l = { description: 'x', entries: [entry] };
  const edited = asMaterial((tag, d) => { if (tag === 'md-divider') d.members.push({ kind: 'method', name: 'open' }); });
  assert.deepEqual(gate(edited, none, l).problems, []);
  assert.deepEqual(gate(asMaterial(), none, l).problems,
    ['manifest md-divider: ledger entry no longer matches a difference; remove it: member open extra']);
  assert.deepEqual(gate(asMaterial(), { ...none, manifest: ['md-divider'] }, l).problems,
    ['manifest md-divider: pending but already matches; remove it from tests/api/pending.json',
      'manifest md-divider: ledger entry for a pending key: member open extra']);
});

test('the committed event backing is well formed: every entry names an existing spec and a literal test title in it', () => {
  const committed = eventTests();
  const r = eventTestProblems(committed, inv);
  assert.deepEqual(r.problems, []);
  assert.equal(r.entries.size, Object.values(committed.events.events).reduce((n, e) => n + Object.keys(e).length, 0));
  console.log(`# manifest: ${r.entries.size} documented events backed by product tests`);
});

test('rule: a spec\'s test titles are its literal test(...) titles only', () => {
  const source = [
    "test('a plain title', async () => {});",
    'test("double quoted", () => {});',
    'test(`back quoted`, () => {});',
    'test(`built ${x}`, () => {});',
    "test('escaped \\' quote', () => {});",
    "test.describe('a group', () => {});",
    "mytest('not a test', () => {});",
    "  test(\n    'on the next line', () => {});",
  ].join('\n');
  assert.deepEqual([...specTitles(source)].sort(), ['a plain title', 'back quoted', 'double quoted', 'on the next line']);
});

test('fail closed: an event without backing, a missing spec or test, a stale or malformed entry are problems, pending or not', () => {
  const manifest = materialAsCandidate();
  const all = backing(manifest);
  const run = (eventTests, p = none) => gate({ manifest, registration: materialRun.registration, eventTests }, p, noLedger).problems;
  assert.deepEqual(run(all), []);
  // Unbacked, also while the tag is pending.
  const unbacked = backing(manifest, (tag, name) => tag === 'md-dialog' && name === 'cancel');
  assert.deepEqual(run(unbacked), [`manifest md-dialog: event cancel has no backing product test in ${EVENT_TESTS}`]);
  assert.ok(run(unbacked, { ...none, manifest: ['md-dialog'] }).includes(`manifest md-dialog: event cancel has no backing product test in ${EVENT_TESTS}`));
  const edit = fn => { const b = structuredClone(all.events); fn(b.events); return { events: b, titles: all.titles }; };
  assert.deepEqual(run(edit(e => { e['md-dialog'].cancel.test = 'md-dialog cancels'; })), [
    `${EVENT_TESTS} md-dialog cancel: ${FIXTURE_SPEC} has no test titled "md-dialog cancels"`,
    `manifest md-dialog: event cancel has no backing product test in ${EVENT_TESTS}`]);
  assert.deepEqual(run(edit(e => { e['md-dialog'].cancel.spec = 'tests/product/dialog.spec.mjs'; })), [
    `${EVENT_TESTS} md-dialog cancel: tests/product/dialog.spec.mjs does not exist`,
    `manifest md-dialog: event cancel has no backing product test in ${EVENT_TESTS}`]);
  assert.deepEqual(run(edit(e => { e['md-dialog'].cancel.spec = 'tests/api/manifest-diff.test.mjs'; })), [
    `${EVENT_TESTS} md-dialog cancel: tests/api/manifest-diff.test.mjs is not a spec under tests/product/`,
    `manifest md-dialog: event cancel has no backing product test in ${EVENT_TESTS}`]);
  assert.deepEqual(run(edit(e => { e['md-dialog'].veto = { spec: FIXTURE_SPEC, test: 'md-dialog dispatches cancel' }; })),
    [`${EVENT_TESTS} md-dialog veto: Substance's manifest lists no such event; remove the entry`]);
  assert.deepEqual(run(edit(e => { e['md-dialog'].cancel.extra = true; })), [
    `${EVENT_TESTS} md-dialog cancel: expected {spec, test}`,
    `manifest md-dialog: event cancel has no backing product test in ${EVENT_TESTS}`]);
  assert.deepEqual(run(edit(e => { e['md-zz'] = { x: { spec: FIXTURE_SPEC, test: 'x' } }; })), [`${EVENT_TESTS} md-zz: not a tag of the inventory`]);
  assert.deepEqual(run(edit(e => { const d = e['md-dialog']; delete e['md-dialog']; e['md-dialog'] = d; })), [`${EVENT_TESTS}: tags not sorted`]);
  assert.deepEqual(run({ events: { events: {} }, titles: new Map() })[0], `${EVENT_TESTS}: expected a description and an events object`);
  // Without any backing (the default when none is given), every listed event fails.
  const r = manifestGate({ inv, pending: none, ledger: noLedger, material, materialRegistration: materialRun.registration,
    registration: materialRun.registration, manifest });
  assert.ok(r.problems.length > 1 && r.problems.every(p => /event|expected a description/.test(p)));
});
