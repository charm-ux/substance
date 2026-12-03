// The custom elements manifest gate (spec section 6.3): for each of the 43 tags, Substance's custom-elements.json (as the
// package build writes it, inheritance-aware) declares the same class with the same public and protected members (kind,
// type text, default, static, privacy, readonly where recorded, attribute, reflection, parameters, return type),
// attributes, events, and the slots, parts and CSS properties Material's manifest records, as @material/web 2.5.0's
// custom-elements.json flattened along its inheritance; and importing the tag's module defines it, observing the same
// attributes; and every member Material's tag class has in its .d.ts, those inherited from lit and HTMLElement included,
// has an equivalent declaration in Substance's built .d.ts (TypeScript's checker). Every normalisation rule in
// tests/api/gates.mjs has a test here; the analyzer and .d.ts fixtures are generated and read at run time by the
// installed analyzer and TypeScript.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import {
  CORE_DENIED, DENIED, DTS_EXTENSIONS, EVENT_TESTS, candidateTags, diffDeclarations, eventTestProblems, flattenMaterial,
  itemsOf, isTagName, ledgerProblems, manifestGate, pendingProblems, prepareMaterial, requiredChainNames, specRefusals,
  specTitles,
} from './gates.mjs';
import {
  DECLARATION_OPTIONS, EXTRA, PACKAGE, analyzeFixture, committedLists, declarationChecks, denyPlugins, eventTests,
  inventory as inv, materialData, materialDir, materialManifest, probe, root, scratchDir, substanceData,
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
  inv, pending: p, ledger: l, material, materialRegistration: materialRun.registration, declarations: materialRun.declarations,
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
  assert.deepEqual(r, { diffs: [], extensions: [], privateExcluded: { material: 0, substance: 2 }, unmapped: [] });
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

// The gen-manifest alignment rules of packages/substance/custom-elements-manifest.config.mjs change the candidate before
// the gate reads it; each is shown on an analyzer run, with the difference it must not hide.
const ALIGNED = analyzeFixture({
  'src/g.ts': [
    "import { LitElement } from 'lit';",
    "import { property } from 'lit/decorators.js';",
    'export const DELAY = 200;',
    "export const Corner = { A: 'a' } as const;",
    '/** @tag md-g */',
    'export class G extends LitElement {',
    '  config = {',
    "    mode: 'open',",
    '    delegatesFocus: true,',
    '  };',
    "  @property() target: '_blank' | '_self' | '' = '';",
    '  @property({ type: Boolean }) on = false;',
    '  @property({ type: Number }) count = 0;',
    '  protected renderExtra?(): unknown;',
    '  run?(a: string): void;',
    '  run?(a: number): void;',
    '  run?(a: unknown): void {}',
    "  @property({ attribute: 'corner' }) corner: string = Corner.A;",
    '  onEnter = () => {',
    '    this.count++;',
    '  };',
    '  @property({ type: Number }) delay = DELAY;',
    '  get text() {',
    "    return '';",
    '  }',
    "  @property({ attribute: 'text-attr' })",
    '  set text(_value: string) {}',
    '  @property({ type: Boolean })',
    '  get on2() {',
    '    return false;',
    '  }',
    '  set on2(_value: boolean) {}',
    "  kind = 'option' as const;",
    "  label = 'x' as string;",
    '}',
    "customElements.define('md-g', G);",
    '/** @tag md-h */',
    'export class H extends G {}',
    "customElements.define('md-h', H);",
    '',
  ].join('\n'),
});
const aligned = candidateTags(ALIGNED).get('md-g')[0];
const alignedSub = candidateTags(ALIGNED).get('md-h')[0];
const alignedMember = name => aligned.members.find(m => m.name === name);
const alignedDiffs = edit => { const want = structuredClone(aligned); edit(want); return diffDeclarations(want, aligned).diffs; };

test('alignment rule 1, on an analyzer run: a multi-line default keeps its line breaks; any other difference is reported', () => {
  assert.equal(alignedMember('config').default, "{\n    mode: 'open',\n    delegatesFocus: true,\n  }");
  assert.deepEqual(alignedDiffs(() => {}), []);
  const differs = alignedDiffs(w => { w.members.find(m => m.name === 'config').default = "{\n    mode: 'closed',\n    delegatesFocus: true,\n  }"; });
  assert.deepEqual(differs.map(d => d.item), ['member config default']);
  // Collapsed whitespace is a different text too: the gate compares the default exactly.
  const collapsed = alignedDiffs(w => { w.members.find(m => m.name === 'config').default = "{ mode: 'open', delegatesFocus: true, }"; });
  assert.deepEqual(collapsed.map(d => d.item), ['member config default']);
});

test('alignment rule 2, on an analyzer run: an attribute has its converter type; the member type is still compared', () => {
  const type = name => aligned.attributes.find(a => a.fieldName === name).type.text;
  assert.deepEqual([type('target'), type('on'), type('count')], ['string', 'boolean', 'number']);
  assert.equal(alignedMember('target').type.text, "'_blank' | '_self' | ''");
  const differs = alignedDiffs(w => { w.members.find(m => m.name === 'target').type = { text: 'string' }; });
  assert.deepEqual(differs.map(d => d.item), ['member target type']);
  const attr = alignedDiffs(w => { w.attributes.find(a => a.fieldName === 'on').type = { text: 'string' }; });
  assert.deepEqual(attr.map(d => d.item), ['attribute on type']);
});

test('alignment rule 3, on an analyzer run: a body-less optional method is dropped; one with an implementation is kept', () => {
  assert.equal(alignedMember('renderExtra'), undefined);
  assert.ok(alignedMember('run'), 'an optional method with overloads and an implementation is a real member');
  assert.equal(alignedMember('run').kind, 'method');
  // So the gate reports it as an extra when Material's class lacks it.
  const extra = alignedDiffs(w => { w.members = w.members.filter(m => m.name !== 'run'); });
  assert.deepEqual(extra.map(d => d.item), ['member run extra']);
});

test('alignment rule 4, on an analyzer run: a property access or arrow function default is kept as written', () => {
  assert.equal(alignedMember('corner').default, 'Corner.A');
  assert.equal(aligned.attributes.find(a => a.fieldName === 'corner').default, 'Corner.A');
  assert.equal(alignedMember('onEnter').default, '() => {\n    this.count++;\n  }');
  const differs = alignedDiffs(w => { w.members.find(m => m.name === 'corner').default = 'Corner.B'; });
  assert.deepEqual(differs.map(d => d.item), ['member corner default']);
  const missing = alignedDiffs(w => { delete w.members.find(m => m.name === 'onEnter').default; });
  assert.deepEqual(missing.map(d => d.item), ['member onEnter default']);
});

test('alignment rule 5, on an analyzer run: a module constant default is its name, on the class and its subclasses', () => {
  assert.equal(alignedMember('delay').default, 'DELAY');
  assert.equal(aligned.attributes.find(a => a.fieldName === 'delay').default, 'DELAY');
  assert.equal(alignedSub.members.find(m => m.name === 'delay').default, 'DELAY');
  // The constant's value is a different text: the gate compares the default exactly.
  const value = alignedDiffs(w => { w.members.find(m => m.name === 'delay').default = '200'; });
  assert.deepEqual(value.map(d => d.item), ['member delay default']);
});

test('alignment rule 6, on an analyzer run: a decorated setter records no attribute, a decorated getter does; one recorded is reported', () => {
  assert.ok(alignedMember('text'));
  assert.equal(alignedMember('text').attribute, undefined);
  assert.equal(aligned.attributes.find(a => a.fieldName === 'text'), undefined);
  // A getter decorated with @property keeps its attribute, as in gen-manifest (md-radio's checked).
  assert.equal(alignedMember('on2').attribute, 'on2');
  assert.deepEqual(aligned.attributes.find(a => a.fieldName === 'on2').type, { text: 'boolean' });
  const dropped = alignedDiffs(w => { delete w.members.find(m => m.name === 'on2').attribute; });
  assert.deepEqual(dropped.map(d => d.item), ['member on2 attribute']);
  const differs = alignedDiffs(w => { w.members.find(m => m.name === 'text').attribute = 'text-attr'; });
  assert.deepEqual(differs.map(d => d.item), ['member text attribute']);
});

test('alignment rule 7, on an analyzer run: a const assertion default is kept as written, any other assertion is not', () => {
  assert.equal(alignedMember('kind').default, "'option' as const");
  assert.equal(alignedMember('label').default, "'x'");
  const differs = alignedDiffs(w => { w.members.find(m => m.name === 'kind').default = "'option'"; });
  assert.deepEqual(differs.map(d => d.item), ['member kind default']);
});

test('alignment rule 8, on an analyzer run: a plain method rebound in the constructor is the public field gen-manifest records; any other, overloaded ones included, stays a method', () => {
  const run = analyzeFixture({
    'src/r.ts': [
      "import { LitElement } from 'lit';",
      '/** @tag md-r */',
      'export class R extends LitElement {',
      '  constructor() {',
      '    super();',
      '    this.onFocus = this.onFocus.bind(this);',
      '    this.onKey = this.onKey.bind(this);',
      '    this.onValue = this.onValue.bind(this);',
      '    this.other = this.onLater.bind(this);',
      '    this.onAsync = this.onAsync.bind(this);',
      '    this.onGenerator = this.onGenerator.bind(this);',
      '    this.onDefault = this.onDefault.bind(this);',
      '    this.onUntyped = this.onUntyped.bind(this);',
      '    this.onGeneric = this.onGeneric.bind(this);',
      '    this.onOverload = this.onOverload.bind(this);',
      '  }',
      '  other?: () => void;',
      '  private onFocus() {}',
      '  private onKey(event: KeyboardEvent, extra?: number): boolean {',
      '    return !!event && !extra;',
      '  }',
      '  private onValue() {',
      '    return 1;',
      '  }',
      '  private onLater() {}',
      '  private async onAsync() {}',
      '  private *onGenerator() {',
      '    yield 1;',
      '  }',
      '  private onDefault(count = 1) {',
      '    void count;',
      '  }',
      '  private onUntyped(event) {',
      '    void event;',
      '  }',
      '  private onGeneric<T>(value: T) {',
      '    void value;',
      '  }',
      '  private onOverload(value: string): void;',
      '  private onOverload(): void {}',
      '}',
      "customElements.define('md-r', R);",
      '/** @tag md-s */',
      'export class S extends R {}',
      "customElements.define('md-s', S);",
      '',
    ].join('\n'),
  });
  const r = candidateTags(run).get('md-r')[0];
  const s = candidateTags(run).get('md-s')[0];
  const named = (decl, name) => decl.members.filter(m => m.name === name);
  // As gen-manifest records it (multi-action-chip's handleTrailingActionFocus): one public field with the function type.
  assert.deepEqual(named(r, 'onFocus').map(m => [m.kind, m.privacy, m.type?.text]), [['field', 'public', '() => void']]);
  assert.deepEqual(named(r, 'onKey').map(m => [m.kind, m.privacy, m.type?.text]),
    [['field', 'public', '(event: KeyboardEvent, extra?: number) => boolean']]);
  // On a subclass too, through the inheritance plugin.
  assert.deepEqual(named(s, 'onFocus').map(m => [m.kind, m.privacy, m.type?.text]), [['field', 'public', '() => void']]);
  // Fail closed: an undeclared non-void return, a method only rebound under another name, an async method, a generator
  // (whose real return types are a Promise and an iterator), a defaulted or untyped parameter and a type parameter all
  // stay the analyzer's private methods.
  for (const name of ['onValue', 'onLater', 'onAsync', 'onGenerator', 'onDefault', 'onUntyped', 'onGeneric']) {
    assert.deepEqual(named(r, name).map(m => [m.kind, m.privacy]), [['method', 'private']], name);
    assert.deepEqual(named(s, name).map(m => [m.kind, m.privacy]), [['method', 'private']], `md-s ${name}`);
  }
  // So does an overloaded method, whose callable signatures are its overloads, not the implementation's: its records stay
  // as the analyzer makes them, the overload with its parameter (the subclass inherits one record per name).
  const overload = decl => named(decl, 'onOverload').map(m => [m.kind, m.privacy, (m.parameters ?? []).map(p => p.type?.text)]);
  assert.deepEqual(overload(r), [['method', 'private', ['string']], ['method', 'private', []]]);
  assert.deepEqual(overload(s), [['method', 'private', ['string']]]);
  const field = name => ({ kind: 'field', name, privacy: 'public', type: { text: '() => void' } });
  const replace = (decl, name, record) => {
    const out = structuredClone(decl);
    out.members = out.members.map(m => (m.name === name ? record : m));
    return out;
  };
  // A signature change is still reported: had the reference rebound a synchronous method (the `() => void` field) where
  // the candidate's is async or a generator, the gate reports the member's kind and privacy.
  for (const name of ['onAsync', 'onGenerator']) {
    const items = diffDeclarations(replace(r, name, field(name)), r).diffs.map(d => d.item);
    assert.ok(items.includes(`member ${name} kind`) && items.includes(`member ${name} privacy`), `${name}: ${items}`);
  }
  // And the other way round: a reference that keeps a private method where the candidate rebinds it is reported too.
  const method = { kind: 'method', name: 'onFocus', privacy: 'private' };
  const items = diffDeclarations(replace(r, 'onFocus', method), r).diffs.map(d => d.item);
  assert.ok(items.includes('member onFocus kind') && items.includes('member onFocus privacy'), `onFocus: ${items}`);
  // The field still differs from a different record: privacy and type are compared.
  assert.deepEqual(diffDeclarations(replace(r, 'onFocus', { ...field('onFocus'), privacy: 'private' }), r).diffs.map(d => d.item),
    ['member onFocus privacy']);
  assert.deepEqual(diffDeclarations(replace(r, 'onFocus', { ...field('onFocus'), type: { text: '() => Promise<void>' } }), r).diffs
    .map(d => d.item), ['member onFocus type']);
  // On two analyzer runs: a rebound plain method in the reference and, in the candidate, the same implementation behind
  // an overload that requires a parameter are reported (the implementation alone would have made the same field).
  const rebound = body => candidateTags(analyzeFixture({
    'src/t.ts': ["import { LitElement } from 'lit';", '/** @tag md-t */', 'export class T extends LitElement {', '  constructor() {',
      '    super();', '    this.onFocus = this.onFocus.bind(this);', '  }', ...body, '}', "customElements.define('md-t', T);", '']
      .join('\n'),
  })).get('md-t')[0];
  const plain = rebound(['  private onFocus(): void {}']);
  const overloaded = rebound(['  private onFocus(value: string): void;', '  private onFocus(): void {}']);
  assert.deepEqual(named(plain, 'onFocus').map(m => [m.kind, m.type?.text]), [['field', '() => void']]);
  assert.deepEqual(diffDeclarations(plain, overloaded).diffs.map(d => d.item),
    ['member onFocus kind', 'member onFocus type', 'member onFocus privacy', 'member onFocus return']);
});

test('alignment rule 9, on an analyzer run: a redeclared member is the class\'s own declaration, on the class and its subclasses', () => {
  const tags = candidateTags(analyzeFixture({
    'src/b.ts': [
      "import { LitElement } from 'lit';",
      "import { property } from 'lit/decorators.js';",
      '/** @tag md-b */',
      'export class B extends LitElement {',
      "  @property() variant = 'a';",
      '  protected classes() {',
      '    return {};',
      '  }',
      '  protected hidden() {}',
      '}',
      "customElements.define('md-b', B);",
      '/** @tag md-d */',
      'export class D extends B {',
      '  declare variant: string;',
      '  override classes() {',
      '    return {};',
      '  }',
      '  /** @private */',
      '  override hidden() {}',
      '}',
      "customElements.define('md-d', D);",
      '/** @tag md-e */',
      'export class E extends D {}',
      "customElements.define('md-e', E);",
      '',
    ].join('\n'),
  }));
  const [b, d, e] = ['md-b', 'md-d', 'md-e'].map(tag => tags.get(tag)[0]);
  const view = decl => ['variant', 'classes', 'hidden'].map(name => {
    const m = decl.members.find(x => x.name === name);
    return [name, m.privacy ?? 'public', m.default ?? null, m.attribute ?? null];
  });
  // The base keeps its own records; the subclass and its subclass have the redeclarations: the privacy they state (a
  // JSDoc tag included) and a declare field with no default or attribute.
  assert.deepEqual(view(b), [['variant', 'public', "'a'", 'variant'], ['classes', 'protected', null, null],
    ['hidden', 'protected', null, null]]);
  for (const decl of [d, e]) {
    assert.deepEqual(view(decl), [['variant', 'public', null, null], ['classes', 'public', null, null],
      ['hidden', 'private', null, null]], decl.name);
    // The attribute is still observed, with no default copied from the field.
    assert.deepEqual(decl.attributes.filter(a => a.fieldName === 'variant').map(a => [a.name, a.default ?? null]), [['variant', null]]);
  }
  // The analyzer's merged record is a difference from the declaration: privacy, default and attribute are compared.
  const merged = structuredClone(d);
  Object.assign(merged.members.find(m => m.name === 'classes'), { privacy: 'protected' });
  Object.assign(merged.members.find(m => m.name === 'variant'), { default: "'a'", attribute: 'variant' });
  assert.deepEqual(diffDeclarations(merged, d).diffs.map(x => x.item).sort(),
    ['member classes privacy', 'member variant attribute', 'member variant default']);
});

test('negative: each compared field of a member, attribute or event differs; extras fail unless inherited from core', () => {
  // The type, parameter and return text is compared for members Material's .d.ts does not declare: here, these.
  const textOnly = structuredClone(materialRun.declarations);
  delete textOnly['md-divider'].inset;
  delete textOnly['md-checkbox']['[getFormValue]'];
  delete textOnly['md-checkbox'].formStateRestoreCallback;
  const run = edit => gate({ ...asMaterial(edit), declarations: textOnly }, none, noLedger).problems;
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

test('rule: a Material manifest attribute its class neither observes nor maps at run time is not compared, and is listed', () => {
  // The premise, on Material's class: returnValue is attribute: false, so md-dialog observes no returnvalue, though
  // Material's manifest records the attribute and the member's attribute field.
  const run = materialRun.registration['md-dialog'];
  assert.equal(run.properties.returnValue.attribute, null);
  assert.ok(!run.observed.includes('returnvalue'));
  const dialog = flat('md-dialog');
  assert.equal(dialog.members.find(m => m.name === 'returnValue').attribute, 'returnvalue');
  assert.ok(dialog.attributes.some(a => a.name === 'returnvalue'));
  // Substance's analyzer records no attribute for it: not compared, and listed in the tag's note.
  const unmap = (tag, d) => {
    if (tag !== 'md-dialog') return;
    delete d.members.find(m => m.name === 'returnValue').attribute;
    d.attributes = d.attributes.filter(a => a.name !== 'returnvalue');
  };
  const r = gate(asMaterial(unmap), none, noLedger);
  assert.deepEqual(r.problems, []);
  const notes = r.notes.filter(n => n.includes('not compared, its class neither observes nor maps them'));
  assert.equal(notes.length, 1);
  assert.match(notes[0], /^md-dialog: .*: returnvalue$/);
  for (const line of notes) console.log(`# manifest: ${line}`);
  // Material against itself: nothing to excuse, nothing listed.
  assert.ok(!gate(asMaterial(), none, noLedger).notes.some(n => n.includes('neither observes nor maps')));
});

test('permanent negatives: the unmapped-attribute rule excuses nothing Material observes or maps, and run time stays exact', () => {
  const unmap = (tag, d) => {
    if (tag !== 'md-dialog') return;
    delete d.members.find(m => m.name === 'returnValue').attribute;
    d.attributes = d.attributes.filter(a => a.name !== 'returnvalue');
  };
  const missing = ['manifest md-dialog: attribute returnvalue missing',
    'manifest md-dialog: member returnValue attribute (null != "returnvalue")'];
  // Substance observing returnvalue (mapping it) while Material does not fails at run time, whatever its manifest says.
  const observing = structuredClone(materialRun.registration);
  observing['md-dialog'].observed = [...observing['md-dialog'].observed, 'returnvalue'].sort();
  observing['md-dialog'].properties.returnValue.attribute = 'returnvalue';
  const want = materialRun.registration['md-dialog'];
  const got = observing['md-dialog'];
  const runTime = [
    `manifest md-dialog: observed attributes (${got.observed.join(' ')} != ${want.observed.join(' ')})`,
    `manifest md-dialog: reactive property returnValue (${JSON.stringify(got.properties.returnValue)} != ${JSON.stringify(want.properties.returnValue)})`,
  ];
  assert.deepEqual(gate(asMaterial(unmap, observing), none, noLedger).problems.sort(), runTime.sort());
  assert.deepEqual(gate(asMaterial(undefined, observing), none, noLedger).problems.sort(), runTime.sort());
  // An attribute Material's class does observe still requires Substance's: quick, dropped the same way, fails.
  const noQuick = (tag, d) => {
    if (tag !== 'md-dialog') return;
    delete d.members.find(m => m.name === 'quick').attribute;
    d.attributes = d.attributes.filter(a => a.name !== 'quick');
  };
  assert.deepEqual(gate(asMaterial(noQuick), none, noLedger).problems.sort(), [
    'manifest md-dialog: attribute quick missing', 'manifest md-dialog: member quick attribute (null != "quick")']);
  // Were Material's class to observe returnvalue, or to map it, Substance's manifest would need it again.
  const observed = structuredClone(materialRun.registration);
  observed['md-dialog'].observed = [...observed['md-dialog'].observed, 'returnvalue'].sort();
  assert.deepEqual(gate({ ...asMaterial(unmap, observed), materialRegistration: observed }, none, noLedger).problems.sort(), missing);
  const mapped = structuredClone(materialRun.registration);
  mapped['md-dialog'].properties.returnValue.attribute = 'returnvalue';
  assert.deepEqual(gate({ ...asMaterial(unmap, mapped), materialRegistration: mapped }, none, noLedger).problems.sort(), missing);
  // Fail closed: without Material's run-time shape nothing is excused.
  const candidate = materialAsCandidate(unmap).modules.find(m => m.declarations[0].tagName === 'md-dialog').declarations[0];
  assert.deepEqual(diffDeclarations(flat('md-dialog'), candidate).diffs.map(x => x.item).sort(),
    ['attribute returnvalue missing', 'member returnValue attribute']);
  const unread = { chain: [], observed: want.observed, properties: null };
  assert.equal(diffDeclarations(flat('md-dialog'), candidate, unread).diffs.length, 2);
});

test('run-time presence: the names Material\'s class has that Substance must have, and what is excluded', async () => {
  // DENIED and CORE_DENIED are exactly what the installed analyzer's deny-list plugins drop.
  const names = [...DENIED, ...CORE_DENIED, 'keep'];
  const moduleDoc = { declarations: [{ kind: 'class', name: 'X', members: names.map(name => ({ kind: 'method', name })) }] };
  for (const plugin of await denyPlugins()) plugin.moduleLinkPhase({ moduleDoc });
  assert.deepEqual(moduleDoc.declarations[0].members.map(m => m.name), ['keep']);
  // CORE_DENIED names stay required at run time.
  assert.ok(requiredChainNames(materialRun.registration['md-ripple'].chain, flattenMaterial(material.raw, 'md-ripple')).includes('connectedCallback'));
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
    return p => manifestGate({ inv, pending: p, ledger: noLedger, material, materialRegistration,
      declarations: materialRun.declarations, ...asMaterial() });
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
  assert.throws(() => manifestGate({ inv, pending: none, ledger: noLedger, material, materialRegistration: undefined,
    declarations: materialRun.declarations, ...asMaterial() }), /was not probed/);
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

// An element with md-ripple's attachable API, written for this test: a custom element callback and getters typed as
// Material's .d.ts declares them.
const ATTACHABLE_LIKE = {
  'src/halo/halo.ts': [
    "import { LitElement } from 'lit';",
    '/** @tag md-halo */',
    'export class MdHalo extends LitElement {',
    '  get htmlFor(): string | null { return null; }',
    '  set htmlFor(value: string | null) {}',
    '  override connectedCallback(): void { super.connectedCallback(); }',
    '}',
    "customElements.define('md-halo', MdHalo);",
    '',
  ].join('\n'),
};

test('rule, proven on an analyzer run: the analyzer drops custom element callbacks, so Material\'s are dropped too', async () => {
  const halo = candidateTags(analyzeFixture(ATTACHABLE_LIKE)).get('md-halo')[0];
  assert.deepEqual(halo.members.map(m => m.name), ['htmlFor']);
  // Material's manifest records connectedCallback for md-ripple; prepared with the analyzer's deny-lists it does not.
  assert.ok(flattenMaterial(material.raw, 'md-ripple').members.some(m => m.name === 'connectedCallback'));
  assert.ok(!flat('md-ripple').members.some(m => m.name === 'connectedCallback'));
  // Without the core deny-list a candidate written by the analyzer would always miss it.
  const litOnly = prepareMaterial(rawMaterial, (await denyPlugins()).slice(0, 2));
  assert.deepEqual(diffDeclarations(flattenMaterial(litOnly, 'md-ripple'), structuredClone(flat('md-ripple'))).diffs,
    [{ item: 'member connectedCallback missing' }]);
  // Negative: presence is still checked at run time; a candidate whose chain lacks connectedCallback fails.
  const registration = structuredClone(materialRun.registration);
  registration['md-ripple'].chain = registration['md-ripple'].chain.filter(n => n !== 'connectedCallback');
  assert.deepEqual(gate({ manifest: materialAsCandidate(), registration }, none, noLedger).problems,
    ['manifest md-ripple: run-time member connectedCallback missing']);
});

// A small pair of packages for the .d.ts comparison, written for this test: Material's side and a candidate made from it
// by text edits. Both import lit (one copy), as both real packages do.
const DTS_MATERIAL = [
  "import type { PropertyValues, TemplateResult } from 'lit';",
  'declare const MARK: unique symbol;',
  'interface MarkEvent extends Event {',
  '    [MARK]: true;',
  '    mark(by: string): void;',
  '}',
  'export declare class MdX extends HTMLElement {',
  '    constructor(host?: HTMLElement);',
  '    pair: [any, string];',
  '    options: { readonly a: string };',
  '    table: Record<string, string>;',
  '    handlers: { f(a: string): void };',
  '    slug: `${string}-x`;',
  '    isMark(v: unknown): v is MarkEvent;',
  '    protected render(): TemplateResult<1>;',
  '    [MARK]: string;',
  '    factory: new () => HTMLElement;',
  '    chain(): this;',
  "    convert<T extends string = 'a'>(v: T): T;",
  '    get htmlFor(): string | null;',
  '    set htmlFor(htmlFor: string | null);',
  "    target: '_blank' | '_top' | '';",
  '    count: number;',
  '    value: Promise<string>;',
  '    readonly label: string;',
  '    hint?: string;',
  '    static shadow: boolean;',
  '    attach(control: HTMLElement): void;',
  '    pick(a: string, b?: number, ...rest: string[]): boolean;',
  '    handleEvent(event: MarkEvent): void;',
  '    protected update(changed: PropertyValues<MdX>): void;',
  '    connectedCallback(): void;',
  '    private secret;',
  '}',
  'declare global {',
  '    interface HTMLElementTagNameMap {',
  "        'md-x': MdX;",
  '    }',
  '}',
  'export {};',
  '',
].join('\n');
const X_TAGS = [{ tag: 'md-x', module: 'x/x.js', class: 'MdX' }];
// Classes named in member types: a controller that is no tag's class (with a method naming itself) and another tag's class.
const DTS_FILES = {
  'x/x.d.ts': DTS_MATERIAL,
  'y/y.d.ts': ['export declare class MdY extends HTMLElement {', '    level: number;', '}',
    "declare global {\n    interface HTMLElementTagNameMap {\n        'md-y': MdY;\n    }\n}", ''].join('\n'),
  'z/z.d.ts': [
    "import type { MdY } from '../y/y.js';",
    'export declare class Controller {',
    '    value: string;',
    '    follow(next: Controller): boolean;',
    '}',
    'export declare class MdZ extends HTMLElement {',
    '    controller: Controller;',
    '    peer: MdY | null;',
    '}',
    "declare global {\n    interface HTMLElementTagNameMap {\n        'md-z': MdZ;\n    }\n}",
    '',
  ].join('\n'),
};
// A LitElement, as Material's elements are: what it inherits from lit and from HTMLElement is compared.
DTS_FILES['w/w.d.ts'] = ["import { LitElement } from 'lit';", 'export declare class MdW extends LitElement {', '    open: boolean;', '}',
  "declare global {\n    interface HTMLElementTagNameMap {\n        'md-w': MdW;\n    }\n}", ''].join('\n');
const DTS_TAGS = [...X_TAGS, { tag: 'md-y', module: 'y/y.js', class: 'MdY' }, { tag: 'md-z', module: 'z/z.js', class: 'MdZ' },
  { tag: 'md-w', module: 'w/w.js', class: 'MdW' }];

/** The instance members TypeScript's DOM lib declares on HTMLElement, by name (read apart from the comparison). */
function htmlElementKeys() {
  const ts = createRequire(path.join(root, 'package.json'))('typescript');
  const dir = scratchDir('dts-');
  try {
    const file = path.join(dir, 'e.d.ts');
    writeFileSync(file, 'export declare const e: HTMLElement;\n');
    const program = ts.createProgram([file], { ...DECLARATION_OPTIONS, module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
    const checker = program.getTypeChecker();
    const [e] = checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file)));
    return checker.getTypeOfSymbol(e).getProperties().map(p => p.name);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The .d.ts differences of `tag` in a candidate made from DTS_FILES by `edits` ([from, to] text replacements, each in the
 * one file that has `from`; null: no files), with the tags in `gated` not pending; `both`: edits made to both sides first.
 */
function dtsDiffs(edits, tag = 'md-x', gated = new Set(DTS_TAGS.map(t => t.tag)), both = []) {
  const dir = scratchDir('dts-');
  try {
    writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
    symlinkSync(path.join(root, PACKAGE, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    const apply = (files, list) => {
      for (const [from, to] of list) {
        const hits = Object.keys(files).filter(rel => files[rel].includes(from));
        assert.equal(hits.length, 1, from);
        files[hits[0]] = files[hits[0]].replace(from, to);
      }
      return files;
    };
    const material = apply({ ...DTS_FILES }, both);
    const files = { ...material };
    for (const [from, to] of edits ?? []) {
      const hits = Object.keys(files).filter(rel => files[rel].includes(from));
      assert.equal(hits.length, 1, from);
      files[hits[0]] = files[hits[0]].replace(from, to);
    }
    for (const [rel, text] of Object.entries(material)) {
      mkdirSync(path.dirname(path.join(dir, 'material', rel)), { recursive: true });
      writeFileSync(path.join(dir, 'material', rel), text);
      if (edits === null) continue;
      mkdirSync(path.dirname(path.join(dir, 'candidate', rel)), { recursive: true });
      writeFileSync(path.join(dir, 'candidate', rel), files[rel]);
    }
    const checks = declarationChecks(path.join(dir, 'material'), path.join(dir, 'candidate'), DTS_TAGS, gated)[tag];
    return Object.fromEntries(Object.entries(checks).filter(([, d]) => d !== null));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('rule, proven with TypeScript\'s checker: members are compared on the .d.ts, strictly, with no escape', () => {
  // The checker runs strict, with strictNullChecks and strictFunctionTypes.
  assert.deepEqual(DECLARATION_OPTIONS, { strict: true, strictNullChecks: true, strictFunctionTypes: true, noEmit: true, skipLibCheck: true });
  // Every member declared with a type is compared, callbacks included, and every member the class inherits from outside
  // the package (here HTMLElement's); a private one has no type and is not.
  const all = (() => {
    const dir = scratchDir('dts-');
    try {
      writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
      symlinkSync(path.join(root, PACKAGE, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
      mkdirSync(path.join(dir, 'x'));
      writeFileSync(path.join(dir, 'x/x.d.ts'), DTS_MATERIAL);
      return declarationChecks(dir, dir, X_TAGS, new Set(['md-x']))['md-x'];
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  })();
  const own = ['[MARK]', 'attach', 'chain', 'connectedCallback', 'convert', 'count', 'factory', 'handleEvent', 'handlers',
    'hint', 'htmlFor', 'isMark', 'label', 'new', 'options', 'pair', 'pick', 'render', 'slug', 'static shadow', 'table',
    'tag map', 'target', 'update', 'value'];
  const inherited = htmlElementKeys().filter(k => !own.includes(k));
  assert.ok(inherited.length > 200 && ['dir', 'focus', 'addEventListener', 'innerHTML'].every(k => inherited.includes(k)));
  assert.deepEqual(Object.keys(all).sort(), [...own, ...inherited].sort());
  assert.ok(Object.values(all).every(d => d === null));
  // Passes: quote style and union order; private members of the candidate's own (no type in a .d.ts, an ES private
  // name); the class itself in PropertyValues<MdX> and the module's own unique symbol, each declared again by the candidate.
  const count = '    count: number;';
  assert.deepEqual(dtsDiffs([["target: '_blank' | '_top' | '';", 'target: "" | "_top" | "_blank";'], [count, `${count}\n    private covert;\n    #private;`]]), {});
  // The other direction: a public or protected member Material's class lacks fails, whatever it is: a type-only optional
  // method, a property, a protected method, a static, a getter; one inherited from a base in the candidate's package; one
  // Material has only as private.
  assert.deepEqual(dtsDiffs([[count, `${count}\n    foo?(): void;`]]), { foo: EXTRA });
  assert.deepEqual(dtsDiffs([[count, `${count}\n    scope: string;`]]), { scope: EXTRA });
  assert.deepEqual(dtsDiffs([[count, `${count}\n    protected emit(name: string): void;`]]), { emit: EXTRA });
  assert.deepEqual(dtsDiffs([[count, `${count}\n    static baseName: string;`]]), { 'static baseName': EXTRA });
  assert.deepEqual(dtsDiffs([[count, `${count}\n    get customTag(): string;`]]), { customTag: EXTRA });
  assert.deepEqual(dtsDiffs([['export declare class MdX extends HTMLElement {',
    'declare class Base extends HTMLElement {\n    findRootNode(): Node;\n}\nexport declare class MdX extends Base {']]), { findRootNode: EXTRA });
  assert.deepEqual(dtsDiffs([['    private secret;', '    secret: string;']]), { secret: EXTRA });
  // Negatives.
  assert.deepEqual(dtsDiffs([['get htmlFor(): string | null;', 'get htmlFor(): string;']]), { htmlFor: 'type string != string | null' });
  assert.deepEqual(dtsDiffs([['get htmlFor(): string | null;', 'get htmlFor(): number;']]), { htmlFor: 'type number != string | null' });
  assert.deepEqual(dtsDiffs([['get htmlFor(): string | null;', 'get htmlFor(): any;']]), { htmlFor: 'type any != string | null' });
  assert.deepEqual(dtsDiffs([['set htmlFor(htmlFor: string | null);', 'set htmlFor(htmlFor: string);']]), { htmlFor: 'setter type string != string | null' });
  assert.deepEqual(dtsDiffs([['count: number;', 'count: unknown;']]), { count: 'type unknown != number' });
  assert.deepEqual(dtsDiffs([['count: number;', 'count: never;']]), { count: 'type never != number' });
  assert.deepEqual(dtsDiffs([['value: Promise<string>;', 'value: Promise<any>;']]), { value: 'type Promise<any> != Promise<string>' });
  assert.deepEqual(dtsDiffs([['readonly label: string;', 'label: string;']]), { label: 'readonly false != true' });
  assert.deepEqual(dtsDiffs([['hint?: string;', 'hint: string;']]), { hint: 'optional false != true' });
  assert.deepEqual(dtsDiffs([['static shadow: boolean;', 'shadow: boolean;']]), { 'static shadow': 'missing from the .d.ts', shadow: EXTRA });
  assert.deepEqual(dtsDiffs([['attach(control: HTMLElement): void;', '']]), { attach: 'missing from the .d.ts' });
  // A narrowed method parameter fails although the method types are assignable both ways (method parameters are bivariant).
  assert.deepEqual(dtsDiffs([['attach(control: HTMLElement): void;', 'attach(control: HTMLButtonElement): void;']]),
    { attach: 'parameter 1 HTMLButtonElement != HTMLElement' });
  assert.deepEqual(dtsDiffs([['attach(control: HTMLElement): void;', 'attach(control: HTMLElement): boolean;']]), { attach: 'return boolean != void' });
  assert.deepEqual(dtsDiffs([['attach(control: HTMLElement): void;', 'attach: (control: HTMLElement) => void;']]), { attach: 'kind property != method' });
  assert.deepEqual(dtsDiffs([['pick(a: string, b?: number, ...rest: string[])', 'pick(a: string, b: number, ...rest: string[])']]),
    { pick: 'parameter 2 optional false != true' });
  assert.deepEqual(dtsDiffs([['pick(a: string, b?: number, ...rest: string[])', 'pick(a: string, b?: number)']]), { pick: 'parameters 2 != 3' });
  const markEvent = { handleEvent: 'parameter 1 MarkEvent != MarkEvent', isMark: 'type predicate MarkEvent != MarkEvent' };
  assert.deepEqual(dtsDiffs([['    [MARK]: true;', '    [MARK]: false;']]), markEvent);
  // No escape and no assignability at any depth: in a corresponding interface (a member set to any, a narrowed method
  // parameter), an alias's arguments, a tuple, an object type (a member set to any, readonly dropped, a narrowed method
  // parameter), a mapped type's index signature, a template literal type.
  assert.deepEqual(dtsDiffs([['    [MARK]: true;', '    [MARK]: any;']]), markEvent);
  assert.deepEqual(dtsDiffs([['    mark(by: string): void;', "    mark(by: 'a'): void;"]]), markEvent);
  assert.deepEqual(dtsDiffs([['render(): TemplateResult<1>;', 'render(): TemplateResult<any>;']]), { render: 'return TemplateResult<any> != TemplateResult<1>' });
  assert.deepEqual(dtsDiffs([['pair: [any, string];', 'pair: [any, any];']]), { pair: 'type [any, any] != [any, string]' });
  assert.deepEqual(dtsDiffs([['options: { readonly a: string };', 'options: { readonly a: any };']]),
    { options: 'type { readonly a: any; } != { readonly a: string; }' });
  assert.deepEqual(dtsDiffs([['options: { readonly a: string };', 'options: { a: string };']]), { options: 'type { a: string; } != { readonly a: string; }' });
  assert.deepEqual(dtsDiffs([['handlers: { f(a: string): void };', "handlers: { f(a: 'a'): void };"]]),
    { handlers: 'type { f(a: "a"): void; } != { f(a: string): void; }' });
  assert.deepEqual(dtsDiffs([['table: Record<string, string>;', 'table: Record<string, any>;']]), { table: 'type Record<string, any> != Record<string, string>' });
  assert.deepEqual(dtsDiffs([['slug: `${string}-x`;', 'slug: `${string}-y`;']]), { slug: 'type `${string}-y` != `${string}-x`' });
  // Public and protected are compared, both ways.
  assert.deepEqual(dtsDiffs([['    connectedCallback(): void;', '    protected connectedCallback(): void;']]), { connectedCallback: 'protected != public' });
  assert.deepEqual(dtsDiffs([['    protected update(', '    update(']]), { update: 'public != protected' });
  // A getter and a readonly field, a dropped type predicate, the constructor and abstract.
  assert.deepEqual(dtsDiffs([['readonly label: string;', 'get label(): string;']]), { label: 'kind accessor (get) != field' });
  assert.deepEqual(dtsDiffs([['    get htmlFor(): string | null;\n', '']]), { htmlFor: 'kind accessor (set) != accessor (get set)' });
  assert.deepEqual(dtsDiffs([['set htmlFor(htmlFor: string | null);', 'protected set htmlFor(htmlFor: string | null);']]),
    { htmlFor: 'get public, set protected != get public, set public' });
  assert.deepEqual(dtsDiffs([['isMark(v: unknown): v is MarkEvent;', 'isMark(v: unknown): boolean;']]), { isMark: 'type predicate none != v is MarkEvent' });
  assert.deepEqual(dtsDiffs([['    constructor(host?: HTMLElement);\n', '']]), { new: 'parameters 0 != 1' });
  assert.deepEqual(dtsDiffs([['export declare class MdX', 'export declare abstract class MdX']]), { new: 'abstract true != false' });
  // The constructor's accessibility; an implicit constructor has its base class constructor's.
  assert.deepEqual(dtsDiffs([['    constructor(host?: HTMLElement);', '    protected constructor(host?: HTMLElement);']]),
    { new: 'access protected != public' });
  assert.deepEqual(dtsDiffs([['    constructor(host?: HTMLElement);', '    private constructor(host?: HTMLElement);']]), { new: 'access private != public' });
  const base = 'declare class Base extends HTMLElement {\n    protected constructor();\n}\nexport declare class MdY extends Base {';
  assert.deepEqual(dtsDiffs([['export declare class MdY extends HTMLElement {', base]], 'md-y'), { new: 'access protected != public' });
  // Signatures merged into the class, and the index signatures of its instances and its static side.
  assert.deepEqual(dtsDiffs([['export {};', 'export interface MdX {\n    (): void;\n}\nexport {};']]), { new: 'call signatures 1 != 0' });
  assert.deepEqual(dtsDiffs([['    count: number;', '    count: number;\n    [k: string]: unknown;']]),
    { new: 'index signatures [string]: unknown != none' });
  assert.deepEqual(dtsDiffs([['    static shadow: boolean;', '    static shadow: boolean;\n    static [k: string]: unknown;']]),
    { new: 'static index signatures [string]: unknown != none' });
  // An abstract construct signature in a function type, both ways.
  const abstractNew = [['factory: new () => HTMLElement;', 'factory: abstract new () => HTMLElement;']];
  assert.deepEqual(dtsDiffs(abstractNew), { factory: 'type abstract new () => HTMLElement != new () => HTMLElement' });
  assert.deepEqual(dtsDiffs([['factory: abstract new () => HTMLElement;', 'factory: new () => HTMLElement;']], 'md-x', undefined, abstractNew),
    { factory: 'type new () => HTMLElement != abstract new () => HTMLElement' });
  // Polymorphic this is its own form: this and the class are not the same type, either way, in a parameter, and in an
  // interface's member; this matches this.
  assert.deepEqual(dtsDiffs([['chain(): this;', 'chain(): MdX;']]), { chain: 'as declared (polymorphic this): return MdX != this' });
  assert.deepEqual(dtsDiffs([['chain(): MdX;', 'chain(): this;']], 'md-x', undefined, [['chain(): this;', 'chain(): MdX;']]),
    { chain: 'as declared (polymorphic this): return this != MdX' });
  assert.deepEqual(dtsDiffs([['chain(next: this): void;', 'chain(next: MdX): void;']], 'md-x', undefined, [['chain(): this;', 'chain(next: this): void;']]),
    { chain: 'as declared (polymorphic this): parameter 1 MdX != this' });
  const markThis = [['    mark(by: string): void;', '    mark(by: string): this;']];
  assert.deepEqual(dtsDiffs([], 'md-x', undefined, markThis), {});
  assert.deepEqual(dtsDiffs([['    mark(by: string): this;', '    mark(by: string): MarkEvent;']], 'md-x', undefined, markThis), markEvent);
  // A generic method: type parameters pair by position, with each one's constraint and default compared.
  assert.deepEqual(dtsDiffs([["convert<T extends string = 'a'>(v: T): T;", "convert<T extends string | number = 'a'>(v: T): T;"]]),
    { convert: 'type parameter 1 constraint string | number != string' });
  assert.deepEqual(dtsDiffs([["convert<T extends string = 'a'>(v: T): T;", "convert<T extends string = 'b'>(v: T): T;"]]),
    { convert: 'type parameter 1 default "b" != "a"' });
  assert.deepEqual(dtsDiffs([["convert<T extends string = 'a'>(v: T): T;", "convert<const T extends string = 'a'>(v: T): T;"]]),
    { convert: 'type parameter 1 modifiers const != none' });
  assert.deepEqual(dtsDiffs([["convert<T extends string = 'a'>(v: T): T;", "convert<T extends string = 'a'>(v: string): T;"]]),
    { convert: 'parameter 1 string != T' });
  // The tag's entry in HTMLElementTagNameMap, one in the package, in the tag module, the class's instance type: missing,
  // another class, optional, the class's static side, a second entry in another module, the only entry in another module.
  const tagMap = "        'md-x': MdX;";
  assert.deepEqual(dtsDiffs([[tagMap, '']]), { 'tag map': "HTMLElementTagNameMap['md-x'] missing" });
  assert.deepEqual(dtsDiffs([[tagMap, "        'md-x': HTMLElement;"]]), { 'tag map': "HTMLElementTagNameMap['md-x'] in x/x.d.ts is not its class" });
  assert.deepEqual(dtsDiffs([[tagMap, "        'md-x'?: MdX;"]]), { 'tag map': "HTMLElementTagNameMap['md-x'] in x/x.d.ts is not its class" });
  assert.deepEqual(dtsDiffs([[tagMap, "        'md-x': typeof MdX;"]]), { 'tag map': "HTMLElementTagNameMap['md-x'] in x/x.d.ts is not its class" });
  assert.deepEqual(dtsDiffs([["        'md-z': MdZ;", "        'md-z': MdZ;\n        'md-x': HTMLElement;"]]),
    { 'tag map': "HTMLElementTagNameMap['md-x'] declared 2 times (x/x.d.ts, z/z.d.ts)" });
  assert.deepEqual(dtsDiffs([[tagMap, ''], ["        'md-z': MdZ;", "        'md-z': MdZ;\n        'md-x': HTMLElement;"]]),
    { 'tag map': "HTMLElementTagNameMap['md-x'] in z/z.d.ts, not in x/x.d.ts" });
  // Keys are resolved: a string key with a symbol key's text, a constant of a literal type or of a well-known symbol's
  // type, and another module's symbol of the same name, are not the module's own unique symbol.
  assert.deepEqual(dtsDiffs([['    [MARK]: string;', '    "[MARK]": string;']]), { '[MARK]': 'missing from the .d.ts', '"[MARK]"': EXTRA });
  assert.deepEqual(dtsDiffs([['    [MARK]: true;', '    "[MARK]": true;']]), markEvent);
  assert.deepEqual(dtsDiffs([['declare const MARK: unique symbol;', 'declare const MARK: "x";']]), { ...markEvent, '[MARK]': 'missing from the .d.ts', x: EXTRA });
  assert.deepEqual(dtsDiffs([['declare const MARK: unique symbol;', 'declare const MARK: typeof Symbol.iterator;']]),
    { ...markEvent, '[MARK]': 'key symbol iterator != symbol MARK in x/x.d.ts' });
  const controller = 'export declare class Controller {';
  // Two members whose keys read alike (a base class's own MARK and the module's) cannot be compared: a difference.
  const twoMarks = [["import type { PropertyValues, TemplateResult } from 'lit';", "import type { PropertyValues, TemplateResult } from 'lit';\nimport { ZBase } from '../z/z.js';"],
    ['export declare class MdX extends HTMLElement {', 'export declare class MdX extends ZBase {'],
    [controller, `declare const MARK: unique symbol;\nexport declare class ZBase extends HTMLElement {\n    [MARK]: number;\n}\n${controller}`]];
  assert.deepEqual(dtsDiffs([], 'md-x', undefined, twoMarks), { '[MARK]': 'ambiguous key' });
  assert.deepEqual(dtsDiffs([['declare const MARK: unique symbol;', "import { MARK } from '../z/z.js';"],
    [controller, `export declare const MARK: unique symbol;\n${controller}`]]),
  { ...markEvent, '[MARK]': 'key symbol MARK in z/z.d.ts != symbol MARK in x/x.d.ts' });
  // Fail closed on a type form the comparison does not handle, even when both sides are the same.
  const shout = [['    count: number;', '    count: number;\n    shout: Uppercase<string>;']];
  assert.deepEqual(dtsDiffs(shout, 'md-x', undefined, shout), { shout: 'type unhandled type form StringMapping' });
  // The custom element callbacks the deny-lists drop from the manifests: a changed parameter list or return type fails.
  assert.deepEqual(dtsDiffs([['connectedCallback(): void;', 'connectedCallback(force: boolean): void;']]), { connectedCallback: 'parameters 1 != 0' });
  assert.deepEqual(dtsDiffs([['connectedCallback(): void;', 'connectedCallback(): number;']]), { connectedCallback: 'return number != void' });
  // Fail closed: no candidate .d.ts at all.
  assert.ok(Object.values(dtsDiffs(null)).every(d => d === 'x/x.d.ts does not export MdX'));
  assert.equal(Object.keys(dtsDiffs(null)).length, own.length + inherited.length);
  assert.throws(() => declarationChecks(root, root, X_TAGS), /set of gated tags/);
});

test('rule, proven with TypeScript\'s checker: members inherited from outside the package, lit\'s and HTMLElement\'s, are compared', () => {
  // A LitElement's own members, lit's lifecycle and statics and HTMLElement's members all match themselves ...
  assert.deepEqual(dtsDiffs([], 'md-w'), {});
  const keys = Object.keys(dtsDiffs(null, 'md-w'));
  for (const key of ['open', 'firstUpdated', 'updated', 'requestUpdate', 'renderRoot', 'static styles', 'static finalize',
    'static createProperty', 'static elementProperties', 'dir', 'focus', 'addEventListener']) assert.ok(keys.includes(key), key);
  // ... and each differs. On the class itself: HTMLElement's dir narrowed, a parameter of its focus dropped, its click
  // made protected.
  const count = '    count: number;';
  assert.deepEqual(dtsDiffs([[count, `${count}\n    dir: 'ltr' | 'rtl' | 'auto';`]]), { dir: 'type "ltr" | "rtl" | "auto" != string' });
  assert.deepEqual(dtsDiffs([[count, `${count}\n    focus(): void;`]]), { focus: 'parameters 0 != 1' });
  assert.deepEqual(dtsDiffs([[count, `${count}\n    protected click(): void;`]]), { click: 'protected != public' });
  // Through a base class of the candidate's, as @charm-ux/core's CharmElement declares them: dir as an accessor of
  // another type, firstUpdated without lit's parameter.
  const litBase = "import { LitElement } from 'lit';";
  const coreLike = [[litBase, `${litBase}\ndeclare class CoreBase extends LitElement {\n    get dir(): 'ltr' | 'rtl' | 'auto';\n`
    + "    set dir(val: 'ltr' | 'rtl' | 'auto');\n    protected firstUpdated(): void;\n}"],
  ['export declare class MdW extends LitElement {', 'export declare class MdW extends CoreBase {']];
  assert.deepEqual(dtsDiffs(coreLike, 'md-w'), { dir: 'kind accessor (get set) != field', firstUpdated: 'parameters 0 != 1' });
  // An accessor of HTMLElement's type is still not its field.
  const stringDir = [[litBase, `${litBase}\ndeclare class CoreBase extends LitElement {\n    get dir(): string;\n    set dir(val: string);\n}`],
    coreLike[1]];
  assert.deepEqual(dtsDiffs(stringDir, 'md-w'), { dir: 'kind accessor (get set) != field' });
  // The static side typed through a mapped type (Omit) loses lit's protected statics and makes its methods properties.
  const omit = [[litBase, `import { LitElement, type CSSResultGroup } from 'lit';\ndeclare const Base: Omit<typeof LitElement, 'styles'> & {\n`
    + '    new (): LitElement;\n    styles?: CSSResultGroup;\n};'], ['export declare class MdW extends LitElement {', 'export declare class MdW extends Base {']];
  assert.deepEqual(dtsDiffs(omit, 'md-w'), {
    'static addInitializer': 'kind property != method',
    'static createProperty': 'kind property != method',
    'static finalize': 'missing from the .d.ts',
    'static finalizeStyles': 'missing from the .d.ts',
    'static finalized': 'missing from the .d.ts',
    'static getPropertyDescriptor': 'missing from the .d.ts',
    'static getPropertyOptions': 'kind property != method',
  });
  // A base typed as LitElement plus members of its own: LitElement's match, and its own are each `EXTRA` (the manifest
  // gate allows only the listed ones).
  const typedBase = [[litBase, `${litBase}\ndeclare class TypedBase extends LitElement {\n    static baseName: string;\n`
    + '    protected emit(name: string, options?: CustomEventInit): CustomEvent<any>;\n}\ndeclare const Base: typeof TypedBase;'],
  ['export declare class MdW extends LitElement {', 'export declare class MdW extends Base {']];
  assert.deepEqual(dtsDiffs(typedBase, 'md-w'), { 'static baseName': EXTRA, emit: EXTRA });
});

/**
 * The .d.ts differences, over all of Material's tags, of a copy of Material's own `.d.ts` files with `edits` ([module
 * path, from, to]): every declaration in the copy is a different one, at the same module path.
 */
function materialCopyDiffs(edits) {
  const real = realpathSync(materialDir());
  const dir = scratchDir('material-copy-');
  try {
    const copy = path.join(dir, 'web');
    cpSync(real, copy, { recursive: true, filter: src => {
      const rel = path.relative(real, src);
      return !rel.split(path.sep).includes('node_modules') && (!rel.includes('.') || /(\.d\.ts|package\.json)$/.test(rel));
    } });
    // The packages Material's .d.ts files import, found as Node finds them from Material's (lit-html from lit's).
    const find = (from, name) => {
      for (let d = from; d !== path.dirname(d); d = path.dirname(d)) {
        if (existsSync(path.join(d, 'node_modules', name, 'package.json'))) return realpathSync(path.join(d, 'node_modules', name));
      }
      throw new Error(`no ${name} from ${from}`);
    };
    const lit = find(real, 'lit');
    mkdirSync(path.join(dir, 'node_modules'));
    symlinkSync(lit, path.join(dir, 'node_modules', 'lit'), 'dir');
    symlinkSync(find(lit, 'lit-html'), path.join(dir, 'node_modules', 'lit-html'), 'dir');
    for (const [rel, from, to] of edits) {
      const text = readFileSync(path.join(copy, rel), 'utf8');
      assert.equal(text.split(from).length, 2, from);
      writeFileSync(path.join(copy, rel), text.replace(from, to));
    }
    const all = new Set(inv.tags.tags.map(t => t.tag));
    const checks = declarationChecks(real, copy, inv.tags.tags, all);
    const diffs = Object.entries(checks).flatMap(([tag, c]) => Object.entries(c).filter(([, d]) => d !== null).map(([k, d]) => `${tag} ${k}: ${d}`));
    return { checks, diffs };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('rule, proven on Material\'s own .d.ts: a copy of it matches on every tag; each one-line edit of it is a difference', () => {
  const self = declarationChecks(materialDir(), materialDir(), inv.tags.tags, new Set(inv.tags.tags.map(t => t.tag)));
  const { checks, diffs } = materialCopyDiffs([]);
  assert.deepEqual(diffs, []);
  assert.deepEqual(Object.fromEntries(Object.entries(checks).map(([t, c]) => [t, Object.keys(c)])),
    Object.fromEntries(Object.entries(self).map(([t, c]) => [t, Object.keys(c)])));
  assert.ok(Object.values(checks).reduce((n, c) => n + Object.keys(c).length, 0) > 1000);
  // A string key with the text of the module's unique symbol key (in FocusRingEvent, which FocusRing's handleEvent
  // names, and FocusRing is named in update's PropertyValues<FocusRing>); a protected constructor; an escape in an
  // alias's argument.
  assert.deepEqual(materialCopyDiffs([['focus/internal/focus-ring.d.ts', '[HANDLED_BY_FOCUS_RING]: true;', '"[HANDLED_BY_FOCUS_RING]": true;']]).diffs,
    ['md-focus-ring handleEvent: parameter 1 FocusRingEvent != FocusRingEvent',
      'md-focus-ring update: parameter 1 PropertyValueMap<FocusRing> != PropertyValueMap<FocusRing>']);
  assert.deepEqual(materialCopyDiffs([['ripple/ripple.d.ts', 'export declare class MdRipple extends Ripple {',
    'export declare class MdRipple extends Ripple {\n    protected constructor();']]).diffs, ['md-ripple new: access protected != public']);
  // The tag map entry naming the class's static side, and a second entry in a module the tag module imports.
  assert.deepEqual(materialCopyDiffs([['ripple/ripple.d.ts', "'md-ripple': MdRipple;", "'md-ripple': typeof MdRipple;"]]).diffs,
    ["md-ripple tag map: HTMLElementTagNameMap['md-ripple'] in ripple/ripple.d.ts is not its class"]);
  assert.deepEqual(materialCopyDiffs([['ripple/internal/ripple.d.ts', 'export declare class Ripple ',
    "declare global {\n    interface HTMLElementTagNameMap {\n        'md-ripple': HTMLElement;\n    }\n}\nexport declare class Ripple "]]).diffs,
  ["md-ripple tag map: HTMLElementTagNameMap['md-ripple'] declared 2 times (ripple/internal/ripple.d.ts, ripple/ripple.d.ts)"]);
  assert.deepEqual(materialCopyDiffs([['elevation/internal/elevation.d.ts', 'TemplateResult<1>', 'TemplateResult<any>']]).diffs,
    ['md-elevation render: return TemplateResult<any> != TemplateResult<1>']);
  // What Material's classes inherit from lit and HTMLElement is compared: overriding lit's firstUpdated without its
  // parameter, or narrowing HTMLElement's dir, in Divider's declaration.
  const insetEnd = '    insetEnd: boolean;';
  assert.deepEqual(materialCopyDiffs([['divider/internal/divider.d.ts', insetEnd, `${insetEnd}\n    protected firstUpdated(): void;`]]).diffs,
    ['md-divider firstUpdated: parameters 0 != 1']);
  assert.deepEqual(materialCopyDiffs([['divider/internal/divider.d.ts', insetEnd, `${insetEnd}\n    dir: 'ltr' | 'rtl' | 'auto';`]]).diffs,
    ['md-divider dir: type "ltr" | "rtl" | "auto" != string']);
});

test('rule, proven with TypeScript\'s checker: only the class of a gated tag is taken as itself; any other is compared', () => {
  const pendingY = new Set(['md-x', 'md-z']);
  // Identical: a controller (whose method names it again) and a pending tag's class both pass, compared member by member.
  assert.deepEqual(dtsDiffs([], 'md-z', pendingY), {});
  // A class that is no tag's class, with a changed member type, a narrowed method parameter (though both classes are
  // assignable each way: method parameters are bivariant) or a missing member, fails.
  assert.deepEqual(dtsDiffs([['    value: string;', '    value: number;']], 'md-z'), { controller: 'type Controller != Controller' });
  assert.deepEqual(dtsDiffs([['follow(next: Controller): boolean;', 'follow(next: Controller & { x: 1 }): boolean;']], 'md-z'),
    { controller: 'type Controller != Controller' });
  assert.deepEqual(dtsDiffs([['    value: string;\n', '']], 'md-z'), { controller: 'type Controller != Controller' });
  // ... an extra member does not (a candidate member Material's .d.ts does not declare is not compared).
  assert.deepEqual(dtsDiffs([['    value: string;', '    value: string;\n    extra: number;']], 'md-z'), {});
  // A pending tag's class named in a type, with a changed member type, fails ...
  const level = [['    level: number;', '    level: string;']];
  assert.deepEqual(dtsDiffs(level, 'md-z', pendingY), { peer: 'type MdY | null != MdY | null' });
  // ... and once that tag is gated its class is taken as itself: the difference is reported on the tag itself.
  assert.deepEqual(dtsDiffs(level, 'md-z'), {});
  assert.deepEqual(dtsDiffs(level, 'md-y'), { level: 'type string != number' });
});

test('the .d.ts comparison on the real packages: Material passes against itself on all 43 tags, callbacks included', () => {
  for (const t of inv.tags.tags) {
    const checks = materialRun.declarations[t.tag];
    assert.ok(Object.keys(checks).length > 0, t.tag);
    assert.deepEqual(Object.entries(checks).filter(([, d]) => d !== null), [], t.tag);
  }
  // Material's .d.ts declares htmlFor nullable where its manifest does not; the callbacks and Lit's are compared.
  assert.equal(flat('md-ripple').members.find(m => m.name === 'htmlFor').type.text, 'string');
  for (const key of ['htmlFor', 'control', 'attach', 'detach', 'connectedCallback', 'render', 'update', 'static styles']) {
    assert.ok(Object.hasOwn(materialRun.declarations['md-ripple'], key), key);
  }
  // Substance's built elements match on every member Material's .d.ts declares, and have no other public or protected
  // member than the listed extensions, each reported as EXTRA (the manifest gate allows them).
  for (const tag of inv.tags.tags.map(t => t.tag).filter(t => !pending.manifest.includes(t))) {
    assert.deepEqual(Object.keys(substance.declarations[tag]).sort(), [...Object.keys(materialRun.declarations[tag]), ...DTS_EXTENSIONS].sort(), tag);
    for (const key of DTS_EXTENSIONS) assert.equal(substance.declarations[tag][key], EXTRA, `${tag} ${key}`);
  }
  // The list is exactly the members SubstanceElement keeps from @charm-ux/core.
  assert.deepEqual([...DTS_EXTENSIONS].sort(), ['customTag', 'emit', 'findRootNode', 'scope', 'static baseName', 'static dependencies']);
});

test('the gate reads the .d.ts comparison: a difference fails, the manifest text is not compared for it, missing fails closed', () => {
  const with_ = (tag, key, diff) => ({ ...materialRun.declarations, [tag]: { ...materialRun.declarations[tag], [key]: diff } });
  assert.deepEqual(gate({ ...asMaterial(), declarations: with_('md-ripple', 'htmlFor', 'type string != string | null') }, none, noLedger).problems,
    ['manifest md-ripple: member htmlFor .d.ts (type string != string | null)']);
  // For a member compared on the .d.ts the manifest's type, parameter and return text is not compared ...
  const text = asMaterial((tag, d) => {
    if (tag !== 'md-ripple') return;
    d.members.find(m => m.name === 'htmlFor').type = { text: 'whatever' };
    d.members.find(m => m.name === 'attach').parameters = [{ name: 'control', type: { text: 'whatever' } }];
  });
  assert.deepEqual(gate(text, none, noLedger).problems, []);
  // ... and a member Material's .d.ts does not declare keeps the manifest text comparison.
  const withoutHtmlFor = { ...materialRun.declarations, 'md-ripple': { ...materialRun.declarations['md-ripple'] } };
  delete withoutHtmlFor['md-ripple'].htmlFor;
  assert.deepEqual(gate({ ...text, declarations: withoutHtmlFor }, none, noLedger).problems,
    ['manifest md-ripple: member htmlFor type ("whatever" != "string")']);
  // Fail closed: no comparison at all stops the gate; one missing for a tag is a difference.
  assert.throws(() => manifestGate({ inv, pending: none, ledger: noLedger, material, materialRegistration: materialRun.registration, ...asMaterial() }),
    /no \.d\.ts comparison/);
  const noRipple = { ...materialRun.declarations };
  delete noRipple['md-ripple'];
  assert.deepEqual(gate({ ...asMaterial(), declarations: noRipple }, none, noLedger).problems, ['manifest md-ripple: .d.ts comparison missing']);
  // A member Material's class lacks (EXTRA) fails, unless it is a listed extension, which is listed instead; a listed name
  // with any other difference still fails.
  assert.deepEqual(gate({ ...asMaterial(), declarations: with_('md-ripple', 'foo', EXTRA) }, none, noLedger).problems,
    [`manifest md-ripple: member foo .d.ts (${EXTRA})`]);
  assert.deepEqual(gate({ ...asMaterial(), declarations: with_('md-ripple', 'static foo', EXTRA) }, none, noLedger).problems,
    [`manifest md-ripple: member static foo .d.ts (${EXTRA})`]);
  const kept = gate({ ...asMaterial(), declarations: with_('md-ripple', 'emit', EXTRA) }, none, noLedger);
  assert.deepEqual(kept.problems, []);
  assert.deepEqual(kept.extensions.filter(e => e.includes('.d.ts')), ["md-ripple .d.ts member emit (kept from @charm-ux/core's CharmElement)"]);
  assert.deepEqual(gate({ ...asMaterial(), declarations: with_('md-ripple', 'emit', 'parameters 1 != 2') }, none, noLedger).problems,
    ['manifest md-ripple: member emit .d.ts (parameters 1 != 2)']);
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

test('rule: a spec\'s titles are the tests it registers unconditionally, read from its syntax', () => {
  const source = [
    "import { expect, test } from './support/fixtures.mjs';",
    "test('a plain title', async () => {});",
    'test("double quoted", () => {});',
    'test(`back quoted`, () => {});',
    'test(`built ${x}`, () => {});',
    "test('escaped \\' quote', () => {});",
    "test('with options', { tag: '@x' }, async () => {});",
    "  test(\n    'on the next line', () => {});",
    "mytest('not a test', () => {});",
    "test.describe('a group', () => {",
    "  test('in a group', async () => {});",
    "  test.describe.serial('a nested group', () => { test('nested', () => {}); });",
    '});',
  ].join('\n');
  assert.deepEqual([...specTitles(source)].sort(),
    ['a plain title', 'back quoted', 'double quoted', 'escaped \' quote', 'in a group', 'nested', 'on the next line', 'with options']);
});

test('permanent negatives: a title only in a comment, a string, dead code or a skipped scope or body names no test', () => {
  const titles = source => [...specTitles(`import { test } from './support/fixtures.mjs';\n${source}\n`)];
  const cases = {
    'line comment': "// test('t', () => {});",
    'block comment': "/* test('t', () => {}); */",
    'string literal': "const s = \"test('t', () => {})\";",
    'template literal': 'const s = `test(\'t\', () => {})`;',
    'test.skip': "test.skip('t', () => {});",
    'test.fixme': "test.fixme('t', () => {});",
    'test.only': "test.only('t', () => {});",
    'describe.skip': "test.describe.skip('g', () => { test('t', () => {}); });",
    'describe.fixme': "test.describe.fixme('g', () => { test('t', () => {}); });",
    'test.skip(true) in its body': "test('t', async () => { test.skip(true, 'not yet'); });",
    'conditional skip in its body': "test('t', async ({ browserName }) => { if (browserName === 'webkit') test.skip(); });",
    'test.fixme() in its body': "test('t', () => { test.fixme(); });",
    'skip in its describe': "test.describe('g', () => { test.skip(); test('t', () => {}); });",
    'skip at the top level': "test.skip(true);\ntest('t', () => {});",
    'skip in an if (true)': "if (true) test.skip();\ntest('t', () => {});",
    'skip in a hook': "test.beforeEach(() => test.skip());\ntest('t', () => {});",
    'skip in a describe\'s hook': "test.describe('g', () => { test.beforeEach(() => test.skip()); test('t', () => {}); });",
    'aliased skip': "const t = test;\nt.skip(true, 'pending');\ntest('t', () => {});",
    'aliased skip in a describe': "test.describe('g', () => { const t = test; t.skip(); test('t', () => {}); });",
    'skip by element access': "test['skip']();\ntest('t', () => {});",
    'skip by a computed name': "const k = 'sk' + 'ip';\ntest[k]();\ntest('t', () => {});",
    'skip on another object': "const runner = { skip() {} };\nrunner.skip();\ntest('t', () => {});",
    'only elsewhere': "test.describe.only('g', () => {});\ntest('t', () => {});",
    'local function test': "function test() {}\ntest('t', () => {});",
    'local const test': "{ const test = () => {}; }\ntest('t', () => {});",
    'parameter named test': "const f = test => test;\ntest('t', () => {});",
    'test aliased': "const t = test;\ntest('t', () => {});",
    'test passed on': "register(test);\ntest('t', () => {});",
    'test in shorthand': "const o = { test };\ntest('t', () => {});",
    'dead if (false)': "if (false) { test('t', () => {}); }",
    'inside a block': "{ test('t', () => {}); }",
    'inside a function': "function later() { test('t', () => {}); }",
    'inside a loop': "for (const x of []) { test('t', () => {}); }",
    'no function': "test('t');",
    'a describe with a built title body only': "test.describe(name, () => { test('t', () => {}); });",
  };
  for (const [name, source] of Object.entries(cases)) assert.deepEqual(titles(source), [], name);
  // The same spec without the defect does register it.
  assert.deepEqual(titles("test('t', () => {});"), ['t']);
});

test('rule: only a spec that imports test under that name, exactly once, from the fixtures or Playwright can back events', () => {
  const body = "\ntest('t', () => {});\n";
  const accepted = [
    "import { test } from './support/fixtures.mjs';",
    "import { expect, test } from '@playwright/test';",
    "import { expect, test } from './support/fixtures.mjs';\nimport { MATERIAL } from './support/fixtures.mjs';",
  ];
  for (const head of accepted) {
    assert.deepEqual(specRefusals(head + body), [], head);
    assert.deepEqual([...specTitles(head + body)], ['t'], head);
  }
  const refused = {
    'no import': ["does not import test exactly once from ./support/fixtures.mjs or @playwright/test"],
    "import { test } from './elsewhere.mjs';": [
      'binds or aliases test other than by importing it', 'does not import test exactly once from ./support/fixtures.mjs or @playwright/test'],
    "import { run as test } from './support/fixtures.mjs';": [
      'binds or aliases test other than by importing it', 'does not import test exactly once from ./support/fixtures.mjs or @playwright/test'],
    "import test from '@playwright/test';": [
      'binds or aliases test other than by importing it', 'does not import test exactly once from ./support/fixtures.mjs or @playwright/test'],
    "import * as test from '@playwright/test';": [
      'binds or aliases test other than by importing it', 'does not import test exactly once from ./support/fixtures.mjs or @playwright/test'],
    "import { test } from './support/fixtures.mjs';\nimport { test } from '@playwright/test';": [
      'does not import test exactly once from ./support/fixtures.mjs or @playwright/test'],
  };
  for (const [head, want] of Object.entries(refused)) {
    const source = (head === 'no import' ? '' : head) + body;
    assert.deepEqual(specRefusals(source), want, head);
    assert.deepEqual([...specTitles(source)], [], head);
  }
  // Sol's case: the runner aliased away, a local no-op named test.
  const aliased = [
    "import { test as productTest } from './support/fixtures.mjs';",
    'function test() {}',
    "test('dispatches', () => {});",
    "productTest('unrelated', () => {});",
  ].join('\n');
  assert.deepEqual(specRefusals(aliased), [
    'binds or aliases test other than by importing it', 'does not import test exactly once from ./support/fixtures.mjs or @playwright/test']);
  assert.deepEqual([...specTitles(aliased)], []);
  assert.deepEqual(specRefusals("import { test } from './support/fixtures.mjs';\nif (true) test.skip();\n"), ['uses .skip']);
  assert.deepEqual(specRefusals("import { test } from './support/fixtures.mjs';\ntest.describe.fixme('g', () => {});\n"), ['uses .fixme']);
});

test('negative: a spec that cannot back events fails each entry naming it, with the reason, pending or not', () => {
  const manifest = materialAsCandidate();
  const all = backing(manifest);
  const source = [
    "import { test as productTest } from './support/fixtures.mjs';",
    'function test() {}',
    "test('md-dialog dispatches cancel', () => {});",
  ].join('\n');
  const events = structuredClone(all.events);
  events.events = { 'md-dialog': { cancel: events.events['md-dialog'].cancel } };
  const refused = { events, titles: new Map([[FIXTURE_SPEC, new Set(['md-dialog dispatches cancel'])]]),
    refusals: new Map([[FIXTURE_SPEC, specRefusals(source)]]) };
  assert.deepEqual(eventTestProblems(refused, inv).problems, [
    `${EVENT_TESTS} md-dialog cancel: ${FIXTURE_SPEC} cannot back an event: it binds or aliases test other than by importing it`,
    `${EVENT_TESTS} md-dialog cancel: ${FIXTURE_SPEC} cannot back an event: it does not import test exactly once from ./support/fixtures.mjs or @playwright/test`,
  ]);
  // And through specTitles alone: the refused spec registers no title.
  assert.deepEqual(eventTestProblems({ events, titles: new Map([[FIXTURE_SPEC, specTitles(source)]]) }, inv).problems,
    [`${EVENT_TESTS} md-dialog cancel: ${FIXTURE_SPEC} has no test titled "md-dialog dispatches cancel"`]);
});

test('negative: a backing entry whose title is only in a comment of the spec fails', () => {
  const manifest = materialAsCandidate();
  const all = backing(manifest);
  const commented = new Map([[FIXTURE_SPEC, specTitles("// test('md-dialog dispatches cancel', () => {});\n")]]);
  const events = structuredClone(all.events);
  events.events = { 'md-dialog': { cancel: events.events['md-dialog'].cancel } };
  assert.deepEqual(eventTestProblems({ events, titles: commented }, inv).problems,
    [`${EVENT_TESTS} md-dialog cancel: ${FIXTURE_SPEC} has no test titled "md-dialog dispatches cancel"`]);
});

test('negative: an unbacked event fails on a tag declared twice, also while the tag is pending', () => {
  const manifest = materialAsCandidate();
  const all = backing(manifest);
  const twice = structuredClone(manifest);
  const module = twice.modules.find(m => (m.declarations ?? []).some(d => d.tagName === 'md-divider'));
  const decl = module.declarations.find(d => d.tagName === 'md-divider');
  decl.events = [...(decl.events ?? []), { name: 'unbacked', type: { text: 'Event' } }];
  module.declarations.push({ ...structuredClone(decl), name: 'MdDividerAgain', events: [{ name: 'also-unbacked', type: { text: 'Event' } }] });
  const run = p => gate({ manifest: twice, registration: materialRun.registration, eventTests: all }, p, noLedger).problems;
  const want = [
    `manifest md-divider: event unbacked has no backing product test in ${EVENT_TESTS}`,
    `manifest md-divider: event also-unbacked has no backing product test in ${EVENT_TESTS}`,
  ];
  assert.deepEqual(run({ ...none, manifest: ['md-divider'] }), want);
  assert.deepEqual(run(none), [...want, 'manifest md-divider: declared more than once']);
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
    registration: materialRun.registration, declarations: materialRun.declarations, manifest });
  assert.ok(r.problems.length > 1 && r.problems.every(p => /event|expected a description/.test(p)));
});
