// The five button tags, token differential (spec 6.2, behavioural): for every public token each button reads, in every
// state its styles distinguish (hover, keyboard focus and press done with real input), Substance's computed styles equal
// @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed
// with the state that shows it). One test per token per chunk of states (stateChunks). The negative controls prove the harness
// catches a wrong token in an interaction state and in the light DOM: fixtures that register a deliberately wrong
// md-filled-button must fail it.
import { components, noEffect, probe, tokens, VARIANTS } from './button.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);
const pairFor = component => ({ reference: [component.entries.reference], candidate: [component.entries.candidate] });

for (const variant of VARIANTS) {
  const component = components[variant];
  const states = Object.keys(component.states);
  const options = { noEffect: noEffect[variant], states };
  const pair = pairFor(component);

  test(`the ${component.tag} token list from the inventory is not empty and every token has a probe value`, () => {
    expect(tokens[variant].size).toBeGreaterThan(0);
    for (const [token, fallbacks] of tokens[variant]) expect(valueFor(token, fallbacks), token).toBeTruthy();
  });

  for (const chunk of stateChunks(component)) {
    test(`${component.tag}: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
      expect(problems).toEqual([]);
    });
  }

  for (const [token, fallbacks] of tokens[variant]) {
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

// Negative controls. Each fixture registers Substance's class-only MdFilledButton (button/class.js) with one rule appended
// that a wrong implementation could have; nothing in the component changes.
const filled = components.filled;
const filledOptions = { noEffect: noEffect.filled, states: Object.keys(filled.states) };
const control = fixture => ({ reference: [filled.entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a hover label colour that reads the resting token fails the token diff in the hover state', async ({ openPair }) => {
  const pages = await openPair(control('button-wrong-hover.js'));
  // The fallback is the same colour, so nothing differs until the hover token is set...
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'hover' }), filledOptions)).toEqual([]);
  const result = await tokenDiff(pages, filled, { state: 'hover', token: '--md-filled-button-hover-label-text-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, filledOptions)).toEqual(expect.arrayContaining([
    'hover, --md-filled-button-hover-label-text-color: rgb(1, 2, 3): button color: reference "rgb(1, 2, 3)", candidate "rgb(255, 255, 255)"',
  ]));
  // ...and only while hovered: at rest the rule does not apply.
  const rest = await tokenDiff(pages, filled, { state: 'icon', token: '--md-filled-button-hover-label-text-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(rest, filledOptions)).toEqual([]);
});

test('negative control: a wrong focus elevation fails the token diff only in the keyboard-focus state', async ({ openPair }) => {
  const pages = await openPair(control('button-wrong-focus.js'));
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'default' }), filledOptions)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, filled, { state: 'focus' }), filledOptions);
  expect(problems.length).toBeGreaterThan(0);
  expect(problems.every(p => p.startsWith('focus, no token set: shadow '))).toBe(true);
});

test('negative control: a wrong pressed elevation fails the token diff only in the press state', async ({ openPair }) => {
  const pages = await openPair(control('button-wrong-press.js'));
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'hover' }), filledOptions)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, filled, { state: 'press' }), filledOptions);
  expect(problems.length).toBeGreaterThan(0);
  expect(problems.every(p => p.startsWith('press, no token set: shadow '))).toBe(true);
});

test('negative control: a wrong --md-filled-button-icon-size default fails the token diff on the slotted icon', async ({ openPair }) => {
  const pages = await openPair(control('button-wrong-icon-size.js'));
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'default' }), filledOptions)).toEqual([]);
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'icon' }), filledOptions)).toEqual(expect.arrayContaining([
    'icon, no token set: icon font-size: reference "18px", candidate "20px"',
  ]));
});
