// md-switch, token differential (spec 6.2, behavioural): for every public token md-switch reads, in every state its
// styles distinguish (hover, keyboard focus and press done with real input), Substance's computed styles equal
// @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed
// with the state that shows it). One test per token per chunk of states (stateChunks). The quirk tokens that show in no state are
// proven to change nothing in either library. The negative controls prove the harness catches a wrong token in an
// interaction state and a wrong fallback: fixtures that register a deliberately wrong md-switch must fail it.
import { component, entries, NEVER_SHOWN, noEffect, tokens } from './switch.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const states = Object.keys(component.states);
const options = { noEffect, states };
const pair = { reference: entries.material, candidate: entries.substance };
const valueFor = fallbacks => probeFor(fallbacks.find(f => f !== null) ?? null);

test('the md-switch token list from the inventory is not empty and every token has a probe value', () => {
  expect(tokens.size).toBeGreaterThan(0);
  for (const [token, fallbacks] of tokens) expect(valueFor(fallbacks), token).toBeTruthy();
  for (const token of NEVER_SHOWN) expect(tokens.has(token), token).toBe(true);
});

for (const chunk of stateChunks(component)) {
  test(`md-switch: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const problems = [];
    for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
    expect(problems).toEqual([]);
  });
}

for (const [token, fallbacks] of tokens) {
  const value = valueFor(fallbacks);
  if (NEVER_SHOWN.has(token)) {
    for (const chunk of stateChunks(component)) {
      test(`quirk: md-switch: ${token} changes nothing in ${chunk.label}, as in @material/web`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        const effects = [];
        for (const state of chunk.states) {
          const result = await tokenDiff(pages, component, { state, token, value });
          // Equal to @material/web with and without the token; the only problem left is the missing effect itself.
          problems.push(...assessTokenDiff(result, options).filter(p => !p.startsWith(`${token} has no visible effect in `)));
          effects.push(...result.effect.map(e => `${state}: ${e}`));
        }
        expect(problems).toEqual([]);
        expect(effects).toEqual([]);
      });
    }
    continue;
  }
  for (const chunk of stateChunks(component)) {
    test(`md-switch: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
      expect(value, 'a probe value for the token').toBeTruthy();
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
      expect(problems).toEqual([]);
    });
  }
}

// Negative controls. Each fixture registers Substance's class-only MdSwitch (switch/class.js) with one rule appended that
// a wrong implementation could have; nothing in the component changes.
const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a hovered handle that reads the resting token fails the token diff in the hover state only', async ({ openPair }) => {
  const pages = await openPair(control('switch-wrong-hover.js'));
  const token = '--md-switch-hover-handle-color';
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'unselected', token, value: 'rgb(1, 2, 3)' }), options)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'hover' }), options);
  expect(problems).toEqual(expect.arrayContaining([
    'hover, no token set: handle layer background-color: reference "rgb(73, 69, 79)", candidate "rgb(121, 116, 126)"',
  ]));
});

test('negative control: a wrong --md-switch-disabled-handle-opacity default fails it when disabled and unselected', async ({ openPair }) => {
  const pages = await openPair(control('switch-wrong-disabled-opacity.js'));
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'disabled selected' }), options)).toEqual([]);
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'disabled' }), options)).toEqual([
    'disabled, no token set: handle layer opacity: reference "0.38", candidate "0.5"',
  ]);
});
