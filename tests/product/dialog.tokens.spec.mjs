// md-dialog, token differential (spec 6.2, behavioural): for every public token md-dialog reads, in every state its
// styles distinguish, Substance's computed styles equal @material/web 2.5.0's with the token unset and with it set, and
// the token visibly changes the rendering (or is listed with the state that shows it). One test per token per chunk of
// states (stateChunks). The negative controls prove the harness catches a wrong token and a wrong fallback: fixtures that
// register a deliberately wrong md-dialog must fail it.
import { component, entries, noEffect, probe, tokens } from './dialog.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const states = Object.keys(component.states);
const options = { noEffect, states };
const pair = { reference: entries.material, candidate: entries.substance };
const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);

test('the md-dialog token list from the inventory is not empty and every token has a probe value', () => {
  expect(tokens.size).toBeGreaterThan(0);
  for (const [token, fallbacks] of tokens) expect(valueFor(token, fallbacks), token).toBeTruthy();
});

for (const chunk of stateChunks(component)) {
  test(`md-dialog: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const problems = [];
    for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
    expect(problems).toEqual([]);
  });
}

for (const [token, fallbacks] of tokens) {
  const value = valueFor(token, fallbacks);
  for (const chunk of stateChunks(component)) {
    test(`md-dialog: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
      expect(value, 'a probe value for the token').toBeTruthy();
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
      expect(problems).toEqual([]);
    });
  }
}

const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a headline that reads the wrong token fails the token diff once the token is set', async ({ openPair }) => {
  // The fixture's headline reads --md-sys-color-on-surface-variant, whose default is not the headline's.
  const pages = await openPair(control('dialog-wrong-headline-color.js'));
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'open', token: '--md-dialog-headline-color',
    value: 'rgb(1, 2, 3)' }), options);
  expect(problems).toEqual(expect.arrayContaining([
    'open, no token set: headline color: reference "rgb(29, 27, 32)", candidate "rgb(73, 69, 79)"',
    'open, --md-dialog-headline-color: rgb(1, 2, 3): headline color: reference "rgb(1, 2, 3)", candidate "rgb(73, 69, 79)"',
  ]));
});

test('negative control: a wrong container shape fallback fails the token diff', async ({ openPair }) => {
  const pages = await openPair(control('dialog-wrong-container-shape.js'));
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'closed' }), options);
  expect(problems).toEqual(expect.arrayContaining([
    'closed, no token set: host border-start-start-radius: reference "28px", candidate "24px"',
  ]));
});
