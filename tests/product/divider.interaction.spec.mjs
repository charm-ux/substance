// This spec tests the token harness (support/token-diff.mjs); md-divider is only its fixture. It is mapped to divider
// in tests/product/components.json for selection, and a change to the harness still runs every spec.
//
// The token differential's interaction check (support/token-diff.mjs, readInPage), in real Playwright tests: for each
// read, the state's interaction must hold on the page being read (:hover or :active on the host, :focus-visible on the
// deepest focused element), or the diff fails, naming the state, the page and the read, instead of comparing a snapshot
// taken outside the state it claims to be in. The input is never repeated.
//
// md-divider made unreachable (pointer-events: none) and not focusable can never be hovered, pressed or focused, so every
// interaction state of it must fail on the first page read; the same md-divider without an interaction passes.
import { component as divider, entries } from './divider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { tokenDiff } from './support/token-diff.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const markup = '<md-divider style="display: block; width: 100px; height: 20px; pointer-events: none"></md-divider>';
const unreachable = {
  ...divider,
  parts: { host: {} },
  states: Object.fromEntries([['at rest', null], ['hover', 'hover'], ['press', 'press'], ['focus', 'focus']]
    .map(([name, interact]) => [name, interact ? { markup, interact } : { markup }])),
};

test('token interaction: a state without an interaction reads with no check', async ({ openPair }) => {
  const result = await tokenDiff(await openPair(pair), unreachable, { state: 'at rest', token: '--md-divider-thickness', value: '7px' });
  expect(result.defaults).toEqual([]);
});

for (const [state, pseudo] of [['hover', ':hover'], ['press', ':active'], ['focus', ':focus-visible']]) {
  test(`token interaction: a ${state} state that does not hold ${pseudo} fails before the default read, naming the page`, async ({ openPair }) => {
    await expect(tokenDiff(await openPair(pair), unreachable, { state, token: '--md-divider-thickness', value: '7px' }))
      .rejects.toThrow(`state ${state}: the reference page's md-divider did not hold ${pseudo} before the default read`);
  });
}
