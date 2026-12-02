// md-icon, token differential (spec 6.2, behavioural): for every public token md-icon reads, in every state its styles
// distinguish, Substance's computed styles equal @material/web 2.5.0's with the token unset and with it set, and the
// token visibly changes the rendering. One test per token per chunk of states (stateChunks). The negative controls prove the harness catches a wrong fallback: fixtures that
// register a deliberately wrong md-icon must fail it.
import { component, entries, noEffect, probe, tokens } from './icon.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const states = Object.keys(component.states);
const options = { noEffect, states };
const pair = { reference: entries.material, candidate: entries.substance };
const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);

test('the md-icon token list from the inventory is not empty and every token has a probe value', () => {
  expect([...tokens.keys()]).toEqual(['--md-icon-font', '--md-icon-size']);
  for (const [token, fallbacks] of tokens) expect(valueFor(token, fallbacks), token).toBeTruthy();
});

for (const chunk of stateChunks(component)) {
  test(`md-icon: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const problems = [];
    for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
    expect(problems).toEqual([]);
  });
}

for (const [token, fallbacks] of tokens) {
  const value = valueFor(token, fallbacks);
  for (const chunk of stateChunks(component)) {
    test(`md-icon: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
      expect(value, 'a probe value for the token').toBeTruthy();
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
      expect(problems).toEqual([]);
    });
  }
}

// Negative controls. Each fixture registers Substance's class-only md-icon (icon/class.js) with one rule appended that a
// wrong implementation could have; nothing in the component changes.
const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a wrong --md-icon-size default fails the token diff', async ({ openPair }) => {
  const pages = await openPair(control('icon-wrong-size.js'));
  const result = await tokenDiff(pages, component, { state: 'svg' });
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    'svg, no token set: host width: reference "24px", candidate "25px"',
  ]));
});

test('negative control: a font that ignores --md-icon-font fails the token diff only once the token is set', async ({ openPair }) => {
  const pages = await openPair(control('icon-no-font-token.js'));
  // The default font is the same literal, so the rendering without tokens matches...
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'ligature' }), options)).toEqual([]);
  // ...and only setting the token shows that the candidate does not read it.
  const result = await tokenDiff(pages, component, { state: 'ligature', token: '--md-icon-font', value: 'serif' });
  // Engines serialise the family with or without quotes.
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    expect.stringMatching(/^ligature, --md-icon-font: serif: host font-family: reference "serif", candidate "(?:\\")?Material Symbols Outlined(?:\\")?"$/),
  ]));
});
