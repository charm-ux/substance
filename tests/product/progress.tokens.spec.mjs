// md-circular-progress and md-linear-progress, token differential (spec 6.2, behavioural): for every public token each
// reads, in every state its styles distinguish, Substance's computed styles equal @material/web 2.5.0's with the token
// unset and with it set, and the token visibly changes the rendering (or is listed with the state that shows it). The
// still states go through the token harness, one test per token per chunk of states (stateChunks); the animated states
// (indeterminate, and the moving buffer dots) through frozenDiff, which pauses both libraries' infinite animations at the
// same moments (progress.diff.mjs), one test per token per chunk of animated states (animatedChunks, within the same
// budget). The negative controls prove both catch a wrong token: fixtures that register a
// deliberately wrong element must fail them.
import { animatedChunks, circular, frozenDiff, linear } from './progress.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const valueFor = fallbacks => probeFor(fallbacks.find(f => f !== null) ?? null);

for (const component of [circular, linear]) {
  const { tag, tokens, noEffect } = component;
  const animated = Object.keys(component.animated);
  // A token may be listed as showing in an animated state, so the known states are both kinds.
  const options = { noEffect, states: [...Object.keys(component.states), ...animated] };
  const pair = { reference: [component.entries.reference], candidate: [component.entries.candidate] };

  test(`the ${tag} token list from the inventory is not empty and every token has a probe value`, () => {
    expect(tokens.size).toBeGreaterThan(0);
    for (const [token, fallbacks] of tokens) expect(valueFor(fallbacks), token).toBeTruthy();
  });

  for (const chunk of stateChunks(component)) {
    test(`${tag}: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
      expect(problems).toEqual([]);
    });
  }

  for (const chunk of animatedChunks(component)) {
    test(`${tag}: the computed styles equal @material/web's with no token set, at every moment, in ${chunk.label}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) {
        const result = await frozenDiff(pages, component, { state });
        // Each animated state runs its infinite animations in both libraries, the same number of them.
        expect(result.infinite.reference, `${state}: infinite animations`).toBeGreaterThan(0);
        expect(result.infinite.candidate, `${state}: infinite animations`).toBe(result.infinite.reference);
        problems.push(...assessTokenDiff(result, options));
      }
      expect(problems).toEqual([]);
    });
  }

  for (const [token, fallbacks] of tokens) {
    const value = valueFor(fallbacks);
    for (const chunk of stateChunks(component)) {
      test(`${tag}: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
        expect(problems).toEqual([]);
      });
    }
    for (const chunk of animatedChunks(component)) {
      test(`${tag}: ${token} has the same effect as in @material/web, at every moment, in ${chunk.label}`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        for (const state of chunk.states) problems.push(...assessTokenDiff(await frozenDiff(pages, component, { state, token, value }), options));
        expect(problems).toEqual([]);
      });
    }
  }
}

// Negative controls. Each fixture registers Substance's class-only element (progress/class.js) with one rule appended
// that a wrong implementation could have; nothing in the component changes.
const control = (component, fixture) => ({ reference: [component.entries.reference], candidate: [`/fixtures/${fixture}`] });
const optionsFor = component => ({ noEffect: component.noEffect, states: [...Object.keys(component.states), ...Object.keys(component.animated)] });

test('negative control: a wrong --md-circular-progress-active-indicator-width default fails the token diff', async ({ openPair }) => {
  const pages = await openPair(control(circular, 'circular-progress-wrong-width.js'));
  const problems = assessTokenDiff(await tokenDiff(pages, circular, { state: 'value' }), optionsFor(circular));
  expect(problems).toEqual(expect.arrayContaining([
    expect.stringMatching(/^value, no token set: active-track stroke-width: reference "10%", candidate "8\.3+%"$/),
  ]));
});

test('negative control: a linear track that skips --md-linear-progress-track-color fails the token diff when it is set', async ({ openPair }) => {
  const pages = await openPair(control(linear, 'linear-progress-wrong-track-color.js'));
  const options = optionsFor(linear);
  // The default colour is the same literal, so the rendering without tokens matches...
  expect(assessTokenDiff(await tokenDiff(pages, linear, { state: 'value' }), options)).toEqual([]);
  // ...and only setting the token shows that the track does not read it.
  const result = await tokenDiff(pages, linear, { state: 'value', token: '--md-linear-progress-track-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    'value, --md-linear-progress-track-color: rgb(1, 2, 3): inactive-track background-color: reference "rgb(1, 2, 3)", candidate "rgb(230, 224, 233)"',
  ]));
});

test('negative control: a four-colour cycle with two colours swapped fails the frozen diff, at the moments that show them', async ({ openPair }) => {
  const pages = await openPair(control(circular, 'circular-progress-wrong-four-color.js'));
  const options = optionsFor(circular);
  // One colour: the cycle is not drawn, so nothing differs.
  expect(assessTokenDiff(await frozenDiff(pages, circular, { state: 'indeterminate' }), options)).toEqual([]);
  const problems = assessTokenDiff(await frozenDiff(pages, circular, { state: 'indeterminate four-color' }), options);
  // The second and third colours are swapped: the moments that hold them (1600ms and 2933ms) differ; 0 and 4266ms do not.
  expect(problems).toEqual(expect.arrayContaining([
    'indeterminate four-color, no token set: @1600ms left circle border-top-color: reference "rgb(234, 221, 255)", candidate "rgb(125, 82, 96)"',
    'indeterminate four-color, no token set: @2933ms left circle border-top-color: reference "rgb(125, 82, 96)", candidate "rgb(234, 221, 255)"',
  ]));
  expect(problems.filter(p => /@(?:0|4266)ms /.test(p))).toEqual([]);
});
