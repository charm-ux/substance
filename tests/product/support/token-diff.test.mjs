// The pure parts of the token differential harness (support/token-diff.mjs): the token list from the inventory,
// probe values, style diffs and the assessment rules. The browser half runs in the product specs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  assessTokenDiff, changedProperties, checkComponent, diffStyles, innermostFallback, probeFor, tokensFromInventory,
} from './token-diff.mjs';

test('tokensFromInventory reads the divider entry of inventory/tokens.json', () => {
  const inventory = JSON.parse(readFileSync(new URL('../../../inventory/tokens.json', import.meta.url), 'utf8'));
  const expected = Object.entries(inventory.components.divider.tokens).map(([name, f]) => [name, Array.isArray(f) ? f : [f]]).sort();
  assert.deepEqual([...tokensFromInventory('divider')], expected);
  assert.ok(expected.length > 0);
});

test('tokensFromInventory sorts names and fallbacks, keeps null, and refuses another source or a missing component', () => {
  const inventory = { source: '@material/web 2.5.0', components: { x: { tokens: { '--md-x-b': ['2px', '1px'], '--md-x-a': null } } } };
  assert.deepEqual([...tokensFromInventory('x', inventory)], [['--md-x-a', [null]], ['--md-x-b', ['1px', '2px']]]);
  assert.throws(() => tokensFromInventory('x', { ...inventory, source: '@material/web 2.4.0' }), /2\.5\.0 required/);
  assert.throws(() => tokensFromInventory('y', inventory), /no tokens for y/);
  assert.throws(() => tokensFromInventory('x', { ...inventory, components: { x: { tokens: {} } } }), /no tokens for x/);
});

test('innermostFallback follows a fallback chain to its literal', () => {
  assert.equal(innermostFallback('var(--md-sys-color-outline-variant, #cac4d0)'), '#cac4d0');
  assert.equal(innermostFallback('var(--a, var(--b, 1px))'), '1px');
  assert.equal(innermostFallback('1px'), '1px');
  assert.equal(innermostFallback('var(--a)'), null);
  assert.equal(innermostFallback(null), null);
});

test('probeFor picks a value of the default type that differs from the default', () => {
  assert.equal(probeFor('var(--md-sys-color-outline-variant, #cac4d0)'), 'rgb(1, 2, 3)');
  assert.equal(probeFor('rgba(0, 0, 0, 0.5)'), 'rgb(1, 2, 3)');
  assert.equal(probeFor('1px'), '7px');
  assert.equal(probeFor('7px'), '9px');
  assert.equal(probeFor('1.5rem'), '7rem');
  assert.equal(probeFor('0.38'), '0.37');
  assert.equal(probeFor('0.37'), '0.63');
  assert.equal(probeFor('Roboto'), null);
  assert.equal(probeFor(null), null);
});

test('diffStyles lists every differing property and missing part, and nothing for equal snapshots', () => {
  const a = { host: { color: 'red', height: '1px' }, line: { width: '2px' } };
  assert.deepEqual(diffStyles(a, structuredClone(a)), []);
  assert.deepEqual(diffStyles(a, { host: { color: 'blue', height: '1px', extra: 'x' }, line: null }), [
    { part: 'host', property: 'color', reference: 'red', candidate: 'blue' },
    { part: 'host', property: 'extra', reference: '(absent)', candidate: 'x' },
    { part: 'line', property: '(part)', reference: 'present', candidate: 'missing' },
  ]);
  assert.deepEqual(changedProperties(a, { ...a, host: { color: 'red', height: '7px' } }), ['host.height']);
});

const result = over => ({ state: 'default', token: '--md-x', value: '7px', defaults: [], overridden: [], effect: ['host.height'], ...over });
const states = ['default', 'inset'];

test('assessTokenDiff passes equal styles with a visible effect', () => {
  assert.deepEqual(assessTokenDiff(result(), { states }), []);
  assert.deepEqual(assessTokenDiff(result({ token: null, value: null, effect: [] }), { states }), []);
});

test('assessTokenDiff reports wrong defaults and wrong overridden styles', () => {
  const d = { part: 'host', property: 'height', reference: '1px', candidate: '2px' };
  assert.deepEqual(assessTokenDiff(result({ defaults: [d] }), { states }), ['default, no token set: host height: reference "1px", candidate "2px"']);
  assert.deepEqual(assessTokenDiff(result({ token: null, defaults: [d] }), { states }), ['default, no token set: host height: reference "1px", candidate "2px"']);
  assert.deepEqual(assessTokenDiff(result({ overridden: [d] }), { states }), ['default, --md-x: 7px: host height: reference "1px", candidate "2px"']);
});

test('a token without visible effect must be listed with the state that shows it, and a listing must be true', () => {
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states }), ['--md-x has no visible effect in default; list it with the state that shows it']);
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states, noEffect: { '--md-x': { default: 'inset' } } }), []);
  assert.deepEqual(assessTokenDiff(result(), { states, noEffect: { '--md-x': { default: 'inset' } } }),
    ['--md-x is listed as having no effect in default but changes host.height']);
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states, noEffect: { '--md-x': { default: 'hover' } } }),
    ['--md-x in default: listed with an unknown state "hover"']);
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states, noEffect: { '--md-x': { default: 'default' } } }),
    ['--md-x in default: listed with its own state']);
});

test('checkComponent accepts a well-formed component and refuses malformed ones', () => {
  const good = { tag: 'md-x', entries: { reference: '/a', candidate: '/b' }, parts: { host: {}, line: { pseudo: '::before' }, inner: { shadow: '.x' } },
    states: { default: { markup: '<md-x></md-x>' }, rtl: { markup: '<md-x></md-x>', dir: 'rtl' } } };
  assert.deepEqual(checkComponent(good), ['default', 'rtl']);
  for (const bad of [
    { ...good, tag: 'x' },
    { ...good, entries: { reference: '/a' } },
    { ...good, parts: {} },
    { ...good, parts: { host: { other: 1 } } },
    { ...good, parts: { host: { pseudo: '::selection' } } },
    { ...good, states: {} },
    { ...good, states: { default: { markup: '<md-x></md-x>', dir: 'up' } } },
    { ...good, states: { default: {} } },
  ]) assert.throws(() => checkComponent(bad), /token-diff component/);
});

test('checkComponent accepts nested shadow and light-DOM parts and interaction states, and refuses malformed ones', () => {
  const good = { tag: 'md-x', entries: { reference: '/a', candidate: '/b' },
    parts: { host: {}, deep: { shadow: ['md-y', '.surface'], pseudo: '::after' }, icon: { light: '[slot=icon]' } },
    states: { default: { markup: '<md-x></md-x>' }, hover: { markup: '<md-x></md-x>', interact: 'hover' },
      focus: { markup: '<md-x></md-x>', interact: 'focus' }, press: { markup: '<md-x></md-x>', interact: 'press' } } };
  assert.deepEqual(checkComponent(good), ['default', 'hover', 'focus', 'press']);
  for (const bad of [
    { ...good, parts: { deep: { shadow: [] } } },
    { ...good, parts: { deep: { shadow: ['md-y', ''] } } },
    { ...good, parts: { deep: { shadow: 1 } } },
    { ...good, parts: { icon: { light: '' } } },
    { ...good, parts: { icon: { light: 'i', shadow: '.x' } } },
    { ...good, states: { default: { markup: '<md-x></md-x>', interact: 'drag' } } },
    { ...good, states: { default: { markup: '<md-x></md-x>', other: 1 } } },
  ]) assert.throws(() => checkComponent(bad), /token-diff component/);
});
