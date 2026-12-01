// md-list and md-list-item, token differential (spec 6.2, behavioural): for every public token each tag reads, in every
// state its styles distinguish (hover, keyboard focus and press done with real input), Substance's computed styles equal
// @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed
// with the state that shows it). One test per token per chunk of states (stateChunks). The negative controls prove the harness
// catches a wrong token in a slotted line, one in a state only some items have, and a wrong rule in the own stylesheet of
// md-item (the labs layout element the item renders): fixtures that register a deliberately wrong element must fail it.
import { components, entries, KEYS, noEffect, probe, tokens } from './list.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);
// Both tags in both pages, so a list renders its items.
const pair = { reference: entries.material, candidate: entries.substance };

for (const key of KEYS) {
  const component = components[key];
  const states = Object.keys(component.states);
  const options = { noEffect: noEffect[key], states };

  test(`the ${component.tag} token list from the inventory is not empty and every token has a probe value`, () => {
    expect(tokens[key].size).toBeGreaterThan(0);
    for (const [token, fallbacks] of tokens[key]) expect(valueFor(token, fallbacks), token).toBeTruthy();
  });

  for (const chunk of stateChunks(component)) {
    test(`${component.tag}: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
      expect(problems).toEqual([]);
    });
  }

  for (const [token, fallbacks] of tokens[key]) {
    const value = valueFor(token, fallbacks);
    for (const chunk of stateChunks(component)) {
      test(`${component.tag}: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        for (const state of chunk.states) {
          problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
        }
        expect(problems).toEqual([]);
      });
    }
  }
}

// A part that matches nothing reads as missing in both pages, which the diff cannot tell from a match; so every part,
// md-item's shadow slots included, must exist in a button item with every slot, in both libraries.
test('md-list-item: every compared part, md-item\'s layout slots included, exists in both libraries', async ({ openPair }) => {
  const pages = await openPair(pair);
  const missing = [];
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    missing.push(...(await page.evaluate(async ({ markup, parts }) => {
      await window.harnessReady;
      document.body.innerHTML = markup;
      const host = document.body.firstElementChild;
      await host.updateComplete;
      await host.shadowRoot.querySelector('md-item').updateComplete;
      return Object.entries(parts).filter(([, p]) => {
        if (p.light) return !host.querySelector(p.light);
        let el = host;
        for (const selector of p.shadow ? [p.shadow].flat() : []) el = el?.shadowRoot?.querySelector(selector) ?? null;
        return !el;
      }).map(([name]) => name);
    }, { markup: components['list-item'].states.button.markup, parts: components['list-item'].parts })).map(n => `${label}: ${n}`));
  }
  expect(missing).toEqual([]);
});

// Negative controls. Each fixture registers Substance's class-only MdListItem (list/class.js) with one rule appended that
// a wrong implementation could have; nothing in the component changes.
const listItem = components['list-item'];
const itemOptions = { noEffect: noEffect['list-item'], states: Object.keys(listItem.states) };
const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a supporting text colour that skips its token fails the token diff on the slotted line', async ({ openPair }) => {
  const pages = await openPair(control('list-item-wrong-supporting-color.js'));
  // The fallback is the same colour, so nothing differs until the token is set...
  expect(assessTokenDiff(await tokenDiff(pages, listItem, { state: 'full' }), itemOptions)).toEqual([]);
  const result = await tokenDiff(pages, listItem, { state: 'full', token: '--md-list-item-supporting-text-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, itemOptions)).toEqual(expect.arrayContaining([
    'full, --md-list-item-supporting-text-color: rgb(1, 2, 3): supporting-text color: reference "rgb(1, 2, 3)", candidate "rgb(73, 69, 79)"',
  ]));
});

test('negative control: a wrong disabled opacity fails the token diff on a disabled item, not on a disabled link', async ({ openPair }) => {
  const pages = await openPair(control('list-item-wrong-disabled-opacity.js'));
  expect(assessTokenDiff(await tokenDiff(pages, listItem, { state: 'disabled link' }), itemOptions)).toEqual([]);
  for (const state of ['disabled', 'disabled text']) {
    expect(assessTokenDiff(await tokenDiff(pages, listItem, { state }), itemOptions)).toEqual([
      `${state}, no token set: item opacity: reference "0.3", candidate "0.38"`,
    ]);
  }
});

test('negative control: a wrong rule in md-item\'s own stylesheet fails the token diff on the layout parts', async ({ openPair }) => {
  const pages = await openPair(control('item-wrong-text-padding.js'));
  const problems = assessTokenDiff(await tokenDiff(pages, listItem, { state: 'full' }), itemOptions);
  expect(problems).toEqual(expect.arrayContaining([
    'full, no token set: layout text padding-top: reference "0px", candidate "1px"',
  ]));
});
