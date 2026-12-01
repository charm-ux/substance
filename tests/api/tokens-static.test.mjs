// The static token gate (spec section 6.2, static): for each of the 43 components and the typography style module in
// inventory/tokens.json, the built Substance element's finalized styles (or the module's exported stylesheets) read the
// same public --md-* tokens with the same fallbacks, by the inventory's own rule (whitespace-normalised fallback text,
// every distinct fallback recorded when a token is read with more than one), apart from what tests/api/pending.json lists.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffTokens, ledgerProblems, pendingProblems, tokensFromTexts, tokensGate } from './gates.mjs';
import { committedLists, inventory as inv, materialData, substanceData } from './support.mjs';

const { pending, ledger } = committedLists();
const material = materialData();
const substance = substanceData();
const none = { description: 'none', 'import-surface': {}, manifest: [], tokens: [], docs: [] };
const noLedger = { description: 'none', entries: [] };
const gate = (data, p = pending, l = ledger) => tokensGate({ inv, pending: p, ledger: l, ...data });

test('the pending list and the ledger are well formed and name only what the inventory holds', () => {
  assert.deepEqual(pendingProblems(pending, inv), []);
  assert.deepEqual(ledgerProblems(ledger, inv), []);
});

test('@material/web 2.5.0 itself passes with nothing pending: its run-time styles agree with the inventory', () => {
  // The inventory was read from the compiled .css files; this reads each element's finalized styles at run time.
  assert.deepEqual(gate(material, none, noLedger), { problems: [], extensions: [], notes: [], ledgered: [] });
  assert.equal(Object.keys(material.styles).length, 44);
  for (const [key, r] of Object.entries(material.styles)) assert.ok(r.styles?.length > 0, key);
  const all = gate(material, pending, noLedger);
  assert.equal(all.problems.length, pending.tokens.length);
  assert.ok(all.problems.every(p => /: pending but already matches; remove it/.test(p)));
});

test('the built Substance package passes: every component not pending reads the same tokens', () => {
  const r = gate(substance);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.ledgered, []);
  console.log(`# tokens: ${pending.tokens.length} of 44 components and style modules pending`);
});

/** Asserts that removing any one pending entry fails the gate for `data`; returns how many were checked (0 when none). */
function everyPendingEntryIsNeeded(data, p) {
  for (const key of p.tokens) {
    const r = gate(data, { ...p, tokens: p.tokens.filter(k => k !== key) }, noLedger);
    assert.ok(r.problems.some(x => x.startsWith(`tokens ${key}: `)), key);
  }
  return p.tokens.length;
}

test('permanent negative: removing any one pending entry from the committed list fails the gate', () => {
  // Over whatever is pending; nothing need remain (the empty, finished list is tested below).
  console.log(`# tokens: ${everyPendingEntryIsNeeded(substance, pending)} pending entries each shown to be needed`);
});

test('permanent negative on a fixed fixture: a candidate without md-divider or the typescale styles needs both pending', () => {
  // Material with one element and the style module unbuilt, whatever the committed list holds.
  const unbuilt = ['md-divider', 'typography/md-typescale-styles.js'];
  const styles = structuredClone(material.styles);
  for (const key of unbuilt) delete styles[key];
  const fixture = { ...none, tokens: [...unbuilt] };
  assert.deepEqual(gate({ ...material, styles }, fixture, noLedger).problems, []);
  assert.equal(everyPendingEntryIsNeeded({ ...material, styles }, fixture), 2);
});

test('the finished state passes: nothing pending, the committed ledger, a candidate that satisfies everything', () => {
  assert.deepEqual(gate(material, none, ledger).problems, []);
  assert.equal(everyPendingEntryIsNeeded(material, none), 0);
});

test('the inventory\'s rule: whitespace-normalised fallbacks, private --_* ignored, every distinct fallback recorded', () => {
  assert.deepEqual(tokensFromTexts([':host{a:var(--md-x,  var(--md-y ,\n 4px ) );b:var(--_p, 1px)}', ':host{c:var(--md-x, var(--md-y, 4px))}']),
    { '--md-x': ['var(--md-y , 4px )', 'var(--md-y, 4px)'], '--md-y': '4px' });
  assert.deepEqual(tokensFromTexts([':host{a:var(--md-z);b:var(--md-z, 0px)}']), { '--md-z': [null, '0px'] });
  // The upstream quirk the inventory keeps as data: one token read with a different fallback per corner.
  assert.deepEqual(inv.tokens.components['filled-field'].tokens['--md-filled-field-container-shape'],
    tokensFromTexts(material.styles['md-filled-field'].styles)['--md-filled-field-container-shape']);
});

test('negative: a changed fallback, a missing or extra token and unreadable styles fail when not pending', () => {
  const edit = (tag, fn) => {
    const styles = structuredClone(material.styles);
    styles[tag] = { styles: styles[tag].styles.map(fn) };
    return gate({ ...material, styles }, none, noLedger).problems;
  };
  assert.deepEqual(edit('md-divider', css => css.replace('--md-divider-thickness, 1px', '--md-divider-thickness, 2px')),
    ['tokens md-divider: token --md-divider-thickness fallback ("2px" != "1px")']);
  assert.deepEqual(edit('md-divider', css => css.replace('var(--md-divider-thickness, 1px)', '1px')),
    ['tokens md-divider: token --md-divider-thickness missing']);
  assert.deepEqual(edit('md-divider', css => `${css}:host{margin:var(--md-divider-margin, 0)}`),
    ['tokens md-divider: token --md-divider-margin extra']);
  // Whitespace inside a fallback is representation: it is normalised, by the inventory's rule.
  assert.deepEqual(edit('md-divider', css => css.replace('--md-divider-thickness, 1px', '--md-divider-thickness,\n  1px ')), []);
  // A multi-fallback token must read every fallback (and the nested reads around it are checked too).
  const none4 = 'var(--md-filled-field-container-shape, var(--md-sys-shape-corner-none, 0px))';
  const small4 = 'var(--md-filled-field-container-shape, var(--md-sys-shape-corner-extra-small, 4px))';
  assert.deepEqual(edit('md-filled-field', css => css.replaceAll(none4, small4)), [
    'tokens md-filled-field: token --md-filled-field-container-shape fallback ("var(--md-sys-shape-corner-extra-small, 4px)" != '
      + '["var(--md-sys-shape-corner-extra-small, 4px)","var(--md-sys-shape-corner-none, 0px)"])',
    `tokens md-filled-field: token --md-filled-field-container-shape-end-end fallback (${JSON.stringify(small4)} != ${JSON.stringify(none4)})`,
    `tokens md-filled-field: token --md-filled-field-container-shape-end-start fallback (${JSON.stringify(small4)} != ${JSON.stringify(none4)})`,
    'tokens md-filled-field: token --md-sys-shape-corner-none missing',
  ]);
  // A component that reads no public token still needs readable styles; so does the typography module.
  const styles = { ...material.styles, 'md-tabs': { error: 'TypeError: x' } };
  delete styles['typography/md-typescale-styles.js'];
  assert.deepEqual(gate({ ...material, styles }, none, noLedger).problems, [
    'tokens md-tabs: styles unreadable (TypeError: x)', 'tokens typography/md-typescale-styles.js: styles unreadable (not built)',
  ]);
  assert.deepEqual(inv.tokens.components.tabs.tokens, {});
  assert.deepEqual(diffTokens({ '--md-a': '1px' }, { '--md-a': '1px' }), []);
});

test('a ledger entry excuses exactly its difference, and fails once that difference is gone', () => {
  const entry = { gate: 'tokens', key: 'md-divider', item: 'token --md-divider-margin extra', reason: 'test' };
  const l = { description: 'x', entries: [entry] };
  const styles = structuredClone(material.styles);
  styles['md-divider'].styles.push(':host{margin:var(--md-divider-margin, 0)}');
  assert.deepEqual(gate({ ...material, styles }, none, l).problems, []);
  assert.deepEqual(gate(material, none, l).problems,
    ['tokens md-divider: ledger entry no longer matches a difference; remove it: token --md-divider-margin extra']);
});
