// md-checkbox, token differential (spec 6.2, behavioural): for every public token md-checkbox reads, in every state its
// styles distinguish (hover, keyboard focus and press done with real input), Substance's computed styles equal
// @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed
// with the state that shows it). One test per token per chunk of states (stateChunks). The negative controls prove the harness
// catches a wrong token in an interaction state and a wrong fallback: fixtures that register a deliberately wrong
// md-checkbox must fail it.
import { component, entries, noEffect, tokens } from './checkbox.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const states = Object.keys(component.states);
const options = { noEffect, states };
const pair = { reference: entries.material, candidate: entries.substance };
const valueFor = fallbacks => probeFor(fallbacks.find(f => f !== null) ?? null);

test('the md-checkbox token list from the inventory is not empty and every token has a probe value', () => {
  expect(tokens.size).toBeGreaterThan(0);
  for (const [token, fallbacks] of tokens) expect(valueFor(fallbacks), token).toBeTruthy();
});

for (const chunk of stateChunks(component)) {
  test(`md-checkbox: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const problems = [];
    for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
    expect(problems).toEqual([]);
  });
}

for (const [token, fallbacks] of tokens) {
  const value = valueFor(fallbacks);
  for (const chunk of stateChunks(component)) {
    test(`md-checkbox: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
      expect(value, 'a probe value for the token').toBeTruthy();
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
      expect(problems).toEqual([]);
    });
  }
}

// Negative controls. Each fixture registers Substance's class-only MdCheckbox (checkbox/class.js) with one rule appended
// that a wrong implementation could have; nothing in the component changes.
const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a hover outline that reads the resting token fails the token diff in the hover state only', async ({ openPair }) => {
  const pages = await openPair(control('checkbox-wrong-hover.js'));
  const token = '--md-checkbox-hover-outline-color';
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'unselected', token, value: 'rgb(1, 2, 3)' }), options)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'hover' }), options);
  expect(problems).toEqual(expect.arrayContaining([
    'hover, no token set: outline border-bottom-color: reference "rgb(29, 27, 32)", candidate "rgb(73, 69, 79)"',
  ]));
});

test('negative control: a wrong --md-checkbox-selected-disabled-container-opacity default fails it when disabled and checked', async ({ openPair }) => {
  const pages = await openPair(control('checkbox-wrong-disabled-opacity.js'));
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'disabled' }), options)).toEqual([]);
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'disabled checked' }), options)).toEqual([
    'disabled checked, no token set: background opacity: reference "0.38", candidate "0.5"',
  ]);
});
