// md-divider, token differential (spec 6.2, behavioural): for every public token md-divider reads, in every state its
// styles distinguish, Substance's computed styles equal @material/web 2.5.0's with the token unset and with it set, and
// the token visibly changes the rendering (or is listed with the state that shows it). The negative controls prove the
// harness catches a wrong fallback: fixtures that register a deliberately wrong md-divider must fail it.
import { component, entries, noEffect, tokens } from './divider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, tokenDiff } from './support/token-diff.mjs';

const states = Object.keys(component.states);
const pair = { reference: entries.material, candidate: entries.substance };

test('the divider token list from the inventory is not empty and every token has a probe value', () => {
  expect(tokens.size).toBeGreaterThan(0);
  for (const [token, fallbacks] of tokens) expect(probeFor(fallbacks.find(f => f !== null) ?? null), token).toBeTruthy();
});

for (const state of states) {
  test(`md-divider ${state}: the computed styles equal @material/web's with no token set`, async ({ openPair }) => {
    const result = await tokenDiff(await openPair(pair), component, { state });
    expect(assessTokenDiff(result, { noEffect, states })).toEqual([]);
  });
}

for (const [token, fallbacks] of tokens) {
  const value = probeFor(fallbacks.find(f => f !== null) ?? null);
  for (const state of states) {
    test(`md-divider ${state}: ${token} has the same effect as in @material/web`, async ({ openPair }) => {
      expect(value, 'a probe value for the token').toBeTruthy();
      const result = await tokenDiff(await openPair(pair), component, { state, token, value });
      expect(assessTokenDiff(result, { noEffect, states })).toEqual([]);
    });
  }
}

// Negative controls. Each fixture registers Substance's class-only md-divider (divider/class.js) with one rule appended
// that a wrong implementation could have; nothing in the component changes.
test('negative control: a wrong --md-divider-thickness default fails the token diff', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/divider-wrong-thickness.js'] });
  const result = await tokenDiff(pages, component, { state: 'default' });
  expect(assessTokenDiff(result, { noEffect, states })).toEqual(expect.arrayContaining([
    'default, no token set: host height: reference "1px", candidate "2px"',
  ]));
});

test('negative control: a colour default that skips --md-sys-color-outline-variant fails the token diff', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/divider-no-system-color.js'] });
  // The default colour is the same literal, so the rendering without tokens matches...
  const plain = await tokenDiff(pages, component, { state: 'default' });
  expect(assessTokenDiff(plain, { noEffect, states })).toEqual([]);
  // ...and only setting the system token shows that the fallback chain is wrong.
  const result = await tokenDiff(pages, component, { state: 'default', token: '--md-sys-color-outline-variant', value: 'rgb(1, 2, 3)' });
  const problems = assessTokenDiff(result, { noEffect, states });
  expect(problems).toEqual(expect.arrayContaining([
    'default, --md-sys-color-outline-variant: rgb(1, 2, 3): host color: reference "rgb(1, 2, 3)", candidate "rgb(202, 196, 208)"',
  ]));
});
