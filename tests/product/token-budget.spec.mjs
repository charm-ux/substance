// The token differential's per-test budget (support/token-diff.mjs, chargePartReads), in real Playwright tests: every
// tokenDiff call in one test charges its component's part count to that test, whatever page pair or component it uses,
// and the call that would pass PART_READS_PER_TEST (120 part styles per snapshot) is refused before it touches a page.
// A spec therefore cannot diff every state of a large component in one test (which unbalanced CI's shards) by opening a
// new pair per state, re-wrapping the pair or mixing components. The next test starts with a fresh budget.
//
// The components are md-divider with extra parts that match nothing (a missing part reads as absent in both libraries,
// so the diff passes and costs little): 40 parts, so three diffs use the whole budget; 20; 100; and the host alone.
import { component as divider, entries } from './divider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { PART_READS_PER_TEST, tokenDiff } from './support/token-diff.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const withParts = count => ({
  ...divider,
  parts: Object.fromEntries(Array.from({ length: count }, (_, i) => [i ? `missing ${i}` : 'host', i ? { shadow: `.missing-${i}` } : {}])),
});
const forty = withParts(40);
const twenty = withParts(20);
const hundred = withParts(100);
const one = withParts(1);

test('the budget is 120 part reads per test', () => {
  expect(PART_READS_PER_TEST).toBe(120);
});

test('token budget: a new page pair for each diff shares the test\'s budget', async ({ openPair }) => {
  for (let i = 0; i < 3; i++) expect((await tokenDiff(await openPair(pair), forty, { state: 'default' })).defaults).toEqual([]);
  await expect(tokenDiff(await openPair(pair), forty, { state: 'default' })).rejects.toThrow(/would read 160 part styles/);
});

test('token budget: a copy of the page pair for each diff shares the test\'s budget', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (let i = 0; i < 3; i++) expect((await tokenDiff({ ...pages }, forty, { state: 'inset' })).defaults).toEqual([]);
  await expect(tokenDiff({ ...pages }, forty, { state: 'inset' })).rejects.toThrow(/would read 160 part styles/);
});

test('token budget: many small diffs add up to the budget', async ({ openPair }) => {
  const pages = await openPair(pair);
  // Six 20-part diffs use the budget; the seventh is refused.
  for (let i = 0; i < 6; i++) await tokenDiff(pages, twenty, { state: 'default' });
  await expect(tokenDiff(pages, twenty, { state: 'default' })).rejects.toThrow(/would read 140 part styles/);
});

test('token budget: a 100-part diff and twenty one-part diffs fill it, a twenty-first one-part diff is refused', async ({ openPair }) => {
  const pages = await openPair(pair);
  await tokenDiff(pages, hundred, { state: 'default' });
  for (let i = 0; i < 20; i++) await tokenDiff(pages, one, { state: 'default' });
  await expect(tokenDiff(pages, one, { state: 'default' })).rejects.toThrow(/would read 121 part styles/);
});

// Two separate tests that each use the whole budget both pass: the budget belongs to a test, not to the worker.
for (const name of ['first', 'second']) {
  test(`token budget: the ${name} of two tests that each read 120 part styles passes`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (let i = 0; i < 3; i++) expect((await tokenDiff(pages, forty, { state: 'inset-end rtl' })).defaults).toEqual([]);
  });
}
