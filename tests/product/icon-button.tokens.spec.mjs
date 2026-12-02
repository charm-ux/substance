// The four icon button tags, token differential (spec 6.2, behavioural): for every public token each icon button reads,
// in every state its styles distinguish (hover, keyboard focus and press done with real input), Substance's computed
// styles equal @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering
// (or is listed with the state that shows it). One test per token per chunk of states (stateChunks). The negative
// controls prove the harness catches a wrong token in a selected interaction state and in the light DOM: fixtures that
// register a deliberately wrong icon button must fail it.
import { components, noEffect, probe, tokens, VARIANTS } from './icon-button.diff.mjs';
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

// Negative controls. Each fixture registers Substance's class-only icon button (iconbutton/class.js) with one rule appended
// that a wrong implementation could have; nothing in the component changes.
const optionsFor = variant => ({ noEffect: noEffect[variant], states: Object.keys(components[variant].states) });
const control = (variant, fixture) => ({ reference: [components[variant].entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a selected hover icon colour that reads the resting selected token fails only while hovered', async ({ openPair }) => {
  const filled = components['filled-icon-button'];
  const options = optionsFor('filled-icon-button');
  const token = '--md-filled-icon-button-toggle-selected-hover-icon-color';
  const pages = await openPair(control('filled-icon-button', 'filled-icon-button-wrong-selected-hover.js'));
  // The fallback is the same colour, so nothing differs until the hover token is set...
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'selected hover' }), options)).toEqual([]);
  const result = await tokenDiff(pages, filled, { state: 'selected hover', token, value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    `selected hover, ${token}: rgb(1, 2, 3): button color: reference "rgb(1, 2, 3)", candidate "rgb(255, 255, 255)"`,
  ]));
  // ...and only while hovered: at rest the rule does not apply.
  expect(assessTokenDiff(await tokenDiff(pages, filled, { state: 'selected', token, value: 'rgb(1, 2, 3)' }), options)).toEqual([]);
});

test('negative control: a wrong --md-icon-button-icon-size default fails the token diff on the slotted icon', async ({ openPair }) => {
  const standard = components['icon-button'];
  const pages = await openPair(control('icon-button', 'icon-button-wrong-icon-size.js'));
  expect(assessTokenDiff(await tokenDiff(pages, standard, { state: 'default' }), optionsFor('icon-button'))).toEqual(expect.arrayContaining([
    'default, no token set: slotted icon font-size: reference "24px", candidate "20px"',
  ]));
});
