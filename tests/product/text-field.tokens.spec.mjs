// The two text field tags, token differential (spec 6.2, behavioural): for every public token each text field reads, in
// every state its styles distinguish (hover and keyboard focus done with real input), Substance's computed styles equal
// @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed
// with the state that shows it).
// One test per token per chunk of states (stateChunks). The quirk tokens that show in no state are proven to change nothing in
// either library. The negative controls prove the harness catches a wrong token in the focused state and a wrong default
// on the prefix.
import { components, NEVER_SHOWN, noEffect, probe, tokens, VARIANTS } from './text-field.diff.mjs';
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
    if (NEVER_SHOWN.has(token)) {
      for (const chunk of stateChunks(component)) {
        test(`quirk: ${component.tag}: ${token} changes nothing in ${chunk.label}, as in @material/web`, async ({ openPair }) => {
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

// Negative controls. Each fixture registers Substance's class-only MdFilledTextField (textfield/class.js) with one rule
// appended that a wrong implementation could have; nothing in the component changes.
const filled = components.filled;
const filledOptions = { noEffect: noEffect.filled, states: Object.keys(filled.states) };
const control = fixture => ({ reference: [filled.entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a focused caret that reads the resting token fails the token diff in the focused state', async ({ openPair }) => {
  const pages = await openPair(control('text-field-wrong-focus-caret.js'));
  // The fallback is the same colour, so nothing differs until the focus token is set...
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'focused' }), filledOptions)).toEqual([]);
  const result = await tokenDiff(pages, filled, { state: 'focused', token: '--md-filled-text-field-focus-caret-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, filledOptions)).toEqual(expect.arrayContaining([
    'focused, --md-filled-text-field-focus-caret-color: rgb(1, 2, 3): input caret-color: reference "rgb(1, 2, 3)", candidate "rgb(103, 80, 164)"',
  ]));
  // ...and only while focused: at rest the rule does not apply.
  const rest = await tokenDiff(pages, filled, { state: 'icons', token: '--md-filled-text-field-focus-caret-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(rest, filledOptions)).toEqual([]);
});

test('negative control: a wrong --md-filled-text-field-input-text-prefix-trailing-space default fails the token diff on the prefix', async ({ openPair }) => {
  const pages = await openPair(control('text-field-wrong-prefix-space.js'));
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'prefix and suffix' }), filledOptions)).toEqual(expect.arrayContaining([
    'prefix and suffix, no token set: prefix padding-inline-end: reference "2px", candidate "4px"',
  ]));
});
