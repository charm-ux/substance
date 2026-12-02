// md-slider, token differential (spec 6.2, behavioural): for every public token md-slider reads, in every state its
// styles distinguish (hover, keyboard focus and press done with real input), Substance's computed styles equal
// @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed
// with the state that shows it). One test per token per chunk of states (stateChunks). The negative controls prove the
// harness catches a hovered handle that reads the wrong token and a wrong fallback: fixtures that register a deliberately
// wrong md-slider must fail it.
import { component, entries, noEffect, probe, tokens } from './slider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const states = Object.keys(component.states);
const options = { noEffect, states };
const pair = { reference: entries.material, candidate: entries.substance };
const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);

test('the md-slider token list from the inventory is not empty and every token has a probe value', () => {
  expect(tokens.size).toBeGreaterThan(0);
  for (const [token, fallbacks] of tokens) expect(valueFor(token, fallbacks), token).toBeTruthy();
});

for (const chunk of stateChunks(component)) {
  test(`md-slider: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const problems = [];
    for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
    expect(problems).toEqual([]);
  });
}

for (const [token, fallbacks] of tokens) {
  const value = valueFor(token, fallbacks);
  for (const chunk of stateChunks(component)) {
    test(`md-slider: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
      expect(value, 'a probe value for the token').toBeTruthy();
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
      expect(problems).toEqual([]);
    });
  }
}

// Negative controls. Each fixture registers Substance's class-only MdSlider (slider/class.js) with one rule appended that
// a wrong implementation could have; nothing in the component changes.
const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a hovered handle that reads the resting token fails the token diff in the hover state only', async ({ openPair }) => {
  const pages = await openPair(control('slider-wrong-hover.js'));
  const token = '--md-slider-hover-handle-color';
  const value = 'rgb(1, 2, 3)';
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'default', token, value }), options)).toEqual([]);
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'hover', token, value }), options)).toEqual([
    'hover, --md-slider-hover-handle-color: rgb(1, 2, 3): nub end background-color: reference "rgb(1, 2, 3)", candidate "rgb(103, 80, 164)"',
  ]);
});

test('negative control: a wrong --md-slider-disabled-inactive-track-opacity default fails it when disabled', async ({ openPair }) => {
  const pages = await openPair(control('slider-wrong-disabled-opacity.js'));
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'default' }), options)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'disabled' }), options);
  expect(problems.length).toBe(1);
  expect(problems[0]).toMatch(/^disabled, no token set: inactive track opacity: reference "0\.315\d*", candidate "0\.5"$/);
});
