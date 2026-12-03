// Substance's element base (packages/substance/src/internal/substance-element.ts) as TypeScript consumers see it: typed as
// @material/web's elements are, LitElement's `styles`, `dir` and `firstUpdated` included, with the members kept from
// @charm-ux/core declared as core declares them. Proven on the built package: a consumer subclass written against
// Material compiles against Substance alike, the .d.ts comparison of the manifest gate passes, and the base's previous
// typing (core's) fails both (edited copies of the build, generated at run time).
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import {
  DECLARATION_OPTIONS, EXTRA, PACKAGE, buildSubstance, declarationChecks, inventory as inv, materialDir, readJson, root, scratchDir,
} from './support.mjs';

const ts = createRequire(path.join(root, 'package.json'))('typescript');
const build = buildSubstance();
const BASE_DTS = 'internal/substance-element.d.ts';
const pending = new Set(readJson('tests/api/pending.json').manifest);
const gated = inv.tags.tags.filter(t => !pending.has(t.tag));
const all = new Set(inv.tags.tags.map(t => t.tag));
const OPTIONS = { ...DECLARATION_OPTIONS, noImplicitOverride: true, module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 };

/** Runs `use(dir)` on a copy of the built package (`dir/dist`, with its dependencies) in which `edits` ([from, to]) are made to the base's .d.ts. */
function withCopy(edits, use) {
  const dir = scratchDir('base-');
  try {
    cpSync(path.join(build, 'dist'), path.join(dir, 'dist'), { recursive: true });
    writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
    symlinkSync(path.join(root, PACKAGE, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    const file = path.join(dir, 'dist', BASE_DTS);
    let text = readFileSync(file, 'utf8');
    for (const [from, to] of edits) {
      assert.equal(text.split(from).length, 2, from);
      text = text.replace(from, to);
    }
    writeFileSync(file, text);
    return use(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The base's previous typing, in parts: core's `firstUpdated` signature; core's class as the base type; and the whole of
// it, core's class with LitElement's `styles` through `Omit`, with core's `firstUpdated`.
const CORE_FIRST_UPDATED = [['protected firstUpdated(_changedProperties: PropertyValues): void;', 'protected firstUpdated(): void;']];
const CORE_BASE = [['declare const Base: typeof SubstanceBase;', 'declare const Base: typeof CharmElement;']];
const PREVIOUS = [...CORE_FIRST_UPDATED, ['declare const Base: typeof SubstanceBase;',
  'declare const Base: Omit<typeof CharmElement, "styles"> & { new (): CharmElement; styles?: import("lit").CSSResultGroup; };']];

/** The .d.ts differences of the landed tags in a copy of the build with `edits`: tag -> key -> difference. */
const declarationDiffs = edits => withCopy(edits, dir => {
  const checks = declarationChecks(materialDir(), path.join(dir, 'dist'), gated, new Set(gated.map(t => t.tag)));
  return Object.fromEntries(Object.entries(checks).map(([tag, c]) => [tag, Object.fromEntries(Object.entries(c).filter(([, d]) => d !== null))]));
});

/**
 * The TypeScript diagnostics of a consumer module subclassing `MdDivider` from `from` (a module specifier), compiled
 * strictly with `noImplicitOverride`, with its own subclass's `firstUpdated` and `dir` written as for @material/web.
 */
function consumerDiagnostics(dir, from) {
  const file = path.join(dir, 'consumer.ts');
  writeFileSync(file, [
    "import type { PropertyValues } from 'lit';",
    `import { MdDivider } from '${from}';`,
    'export class Consumer extends MdDivider {',
    '  seen = 0;',
    '  protected override firstUpdated(changedProperties: PropertyValues): void {',
    '    super.firstUpdated(changedProperties);',
    '    this.seen = changedProperties.size;',
    '  }',
    '  direction(value: string): string {',
    '    this.dir = value;',
    '    return this.dir;',
    '  }',
    '}',
    '',
  ].join('\n'));
  const program = ts.createProgram([file], OPTIONS);
  return ts.getPreEmitDiagnostics(program).filter(d => d.file?.fileName === file)
    .map(d => `TS${d.code}`);
}

test('the built base is typed as LitElement for styles, dir and firstUpdated, and its own .d.ts compiles', () => {
  const text = readFileSync(path.join(build, 'dist', BASE_DTS), 'utf8');
  assert.match(text, /declare class SubstanceBase extends LitElement \{/);
  assert.match(text, /declare const Base: typeof SubstanceBase;/);
  assert.match(text, /export declare class SubstanceElement extends Base \{\n\s+protected firstUpdated\(_changedProperties: PropertyValues\): void;\n\}/);
  // The emitted declarations are valid TypeScript in their own right (checked, not skipped as a library).
  withCopy([], dir => {
    const program = ts.createProgram([path.join(dir, 'dist', BASE_DTS)], { ...OPTIONS, skipLibCheck: false });
    const own = ts.getPreEmitDiagnostics(program).filter(d => d.file?.fileName.startsWith(path.join(dir, 'dist')));
    assert.deepEqual(own.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')), []);
  });
});

test('a consumer subclass overriding firstUpdated with lit\'s signature compiles against Substance as against Material', () => {
  const material = path.join(materialDir(), 'divider/divider.js');
  withCopy([], dir => {
    assert.deepEqual(consumerDiagnostics(dir, material), []);
    assert.deepEqual(consumerDiagnostics(dir, './dist/divider/divider.js'), []);
  });
  // Negative: with core's typing of the base, the same consumer does not compile: its firstUpdated does not override
  // core's (TS2416) nor can it pass lit's argument on (TS2554); a string is not assignable to core's dir (TS2322).
  const substance = edits => withCopy(edits, dir => consumerDiagnostics(dir, './dist/divider/divider.js'));
  assert.deepEqual(substance(CORE_FIRST_UPDATED), ['TS2416', 'TS2554']);
  assert.deepEqual(substance(CORE_BASE), ['TS2322']);
  assert.deepEqual(substance(PREVIOUS), ['TS2416', 'TS2554', 'TS2322']);
});

test('the manifest gate\'s .d.ts comparison passes on the built base, and fails every landed tag on core\'s typing', () => {
  assert.ok(gated.length > 0);
  // Clean apart from the members kept from core, which Material lacks (the manifest gate lists them as extensions).
  const kept = { customTag: EXTRA, emit: EXTRA, findRootNode: EXTRA, scope: EXTRA, 'static baseName': EXTRA, 'static dependencies': EXTRA };
  const clean = declarationDiffs([]);
  assert.deepEqual(clean, Object.fromEntries(gated.map(t => [t.tag, kept])));
  const firstUpdated = declarationDiffs(CORE_FIRST_UPDATED);
  const coreBase = declarationDiffs(CORE_BASE);
  const previous = declarationDiffs(PREVIOUS);
  const statics = {
    'static addInitializer': 'kind property != method',
    'static createProperty': 'kind property != method',
    'static finalize': 'missing from the .d.ts',
    'static finalizeStyles': 'missing from the .d.ts',
    'static finalized': 'missing from the .d.ts',
    'static getPropertyDescriptor': 'missing from the .d.ts',
    'static getPropertyOptions': 'kind property != method',
  };
  // SubMenu and Dialog declare their own firstUpdated without a parameter, as Material's do, so the base's typing does not
  // reach md-sub-menu's or md-dialog's: their firstUpdated matches on either base. Select declares its own firstUpdated with Select's
  // PropertyValues, a type built on the base, so on core's typing it differs with Select (as its update and its
  // [getValidityAnchor], which returns a Field, do), on either typing. Every other landed tag inherits the base's.
  const ownFirstUpdated = new Set(['md-sub-menu', 'md-dialog']);
  const select = new Set(['md-filled-select', 'md-outlined-select']);
  const SELECT_FU = 'parameter 1 PropertyValueMap<Select> != PropertyValueMap<Select>';
  const firstUpdatedOf = tag => (select.has(tag) ? SELECT_FU : ownFirstUpdated.has(tag) ? undefined : 'parameters 0 != 1');
  for (const { tag } of gated) {
    const fu = firstUpdatedOf(tag) ? { firstUpdated: firstUpdatedOf(tag) } : {};
    const own = select.has(tag) ? { '[getValidityAnchor]': 'return Field != Field' } : {};
    assert.equal(firstUpdated[tag].firstUpdated, fu.firstUpdated, tag);
    assert.equal(coreBase[tag].dir, 'kind accessor (get set) != field', tag);
    assert.equal(coreBase[tag].firstUpdated, select.has(tag) ? SELECT_FU : undefined, tag);
    // Checkbox, FocusRing, Ripple, Field, Chip, ListItemEl, Menu and Select, the internal classes their update (Field's
    // and Chip's updated, ListItemEl's and Menu's willUpdate) takes as PropertyValues<...>, differ with it; so does
    // md-chip-set's chips getter, which returns Chip[]; the tabs' [ANIMATE_INDICATOR], which takes a Tab; and md-tabs's
    // tabs, activeTab and scrollToTab, typed with Tab.
    const { update, updated, willUpdate, chips, '[ANIMATE_INDICATOR]': animateIndicator, tabs, activeTab, scrollToTab, ...rest } =
      previous[tag];
    assert.ok(update === undefined || /^parameter 1 PropertyValueMap<(Checkbox|FocusRing|Ripple|Field|Menu|Select)> != /.test(update), `${tag} ${update}`);
    assert.ok(updated === undefined || /^parameter 1 PropertyValueMap<(Field|Chip)> != /.test(updated), `${tag} ${updated}`);
    assert.ok(chips === undefined || (tag === 'md-chip-set' && chips === 'type Chip[] != Chip[]'), `${tag} ${chips}`);
    assert.ok(animateIndicator === undefined || (['md-primary-tab', 'md-secondary-tab'].includes(tag) && animateIndicator === 'parameter 1 Tab != Tab'),
      `${tag} ${animateIndicator}`);
    assert.deepEqual({ tabs, activeTab, scrollToTab }, tag === 'md-tabs'
      ? { tabs: 'type Tab[] != Tab[]', activeTab: 'type Tab | null != Tab | null',
        scrollToTab: 'parameter 1 Tab | null | undefined != Tab | null | undefined' }
      : { tabs: undefined, activeTab: undefined, scrollToTab: undefined }, tag);
    assert.ok(willUpdate === undefined || /^parameter 1 PropertyValueMap<(ListItemEl|Menu)> != /.test(willUpdate), `${tag} ${willUpdate}`);
    assert.deepEqual(rest, { ...fu, ...own, dir: 'kind accessor (get set) != field', ...statics, ...kept }, tag);
  }
  // An extra member on the base fails every landed tag: a type-only optional method, a property.
  const close = 'protected findRootNode(element: HTMLElement): Document | ShadowRoot;';
  const extra = declarationDiffs([[close, `${close}\n    foo?(): void;\n    bar: number;`]]);
  for (const { tag } of gated) assert.deepEqual(extra[tag], { ...kept, foo: EXTRA, bar: EXTRA }, tag);
  // The comparison covers what the tags inherit from lit and HTMLElement, statics included.
  const keys = withCopy([], dir => declarationChecks(materialDir(), path.join(dir, 'dist'), gated, all));
  for (const { tag } of gated) {
    for (const key of ['firstUpdated', 'dir', 'focus', 'requestUpdate', 'static finalize', 'static createProperty']) {
      assert.equal(keys[tag][key], null, `${tag} ${key}`);
    }
  }
});

test('the members the base keeps from @charm-ux/core are declared exactly as core declares them; the rest are LitElement\'s', () => {
  const source = path.join(root, PACKAGE, 'src', BASE_DTS.replace(/\.d\.ts$/, '.ts'));
  const resolved = ts.resolveModuleName('@charm-ux/core/dist/base/charm-element/charm-element.js', source, OPTIONS, ts.sys).resolvedModule;
  assert.ok(resolved?.resolvedFileName.endsWith('charm-element.d.ts'));
  const printer = ts.createPrinter({ removeComments: true });
  const members = (file, name) => {
    const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const cls = sf.statements.find(s => ts.isClassDeclaration(s) && s.name?.text === name);
    assert.ok(cls, `${name} in ${file}`);
    const heritage = cls.heritageClauses?.map(h => h.getText(sf)).join(' ');
    const out = new Map();
    for (const m of cls.members) {
      const isStatic = (m.modifiers ?? []).some(x => x.kind === ts.SyntaxKind.StaticKeyword);
      const kind = ts.isGetAccessor(m) ? 'get ' : ts.isSetAccessor(m) ? 'set ' : ts.isConstructorDeclaration(m) ? 'constructor' : '';
      const key = `${isStatic ? 'static ' : ''}${kind}${m.name?.getText(sf) ?? ''}`;
      // Declarations without bodies, as the .d.ts writes them.
      const text = printer.printNode(ts.EmitHint.Unspecified, m, sf).replace(/\s*\{[\s\S]*\}$/, ';').replace(/\s+/g, ' ');
      out.set(key, text);
    }
    return { heritage, out };
  };
  const core = members(resolved.resolvedFileName, 'CharmElement');
  const ours = members(source, 'SubstanceBase');
  assert.equal(core.heritage, 'extends LitElement');
  assert.equal(ours.heritage, 'extends LitElement');
  for (const [key, text] of ours.out) assert.equal(text, core.out.get(key), key);
  // Core's other members: retyped as LitElement's (styles, dir, firstUpdated), private, or the same as LitElement's.
  assert.deepEqual([...core.out.keys()].filter(k => !ours.out.has(k)).sort(),
    ['_dir', 'connectedCallback', 'constructor', 'firstUpdated', 'get dir', 'set dir', 'static styles']);
  assert.equal(core.out.get('_dir'), 'private _dir?;');
  assert.equal(core.out.get('constructor'), 'constructor();');
  assert.equal(core.out.get('connectedCallback'), 'connectedCallback(): void;');
});
