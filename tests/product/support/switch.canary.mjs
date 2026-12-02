// The runtime load check's canary (scripts/ci/runtime-loads.mjs), run by verify:product on its own, never with the
// product specs (tests/product/playwright.config.mjs runs it only under SUBSTANCE_PRODUCT_CANARY). It loads switch, as a
// switch spec does, and then radio/radio.js, which switch's components.json entry does not reach, by a URL the page
// builds itself, which no static scan of the specs could see. The check must name exactly that request; if it does not,
// verify:product fails.
import { expect, substanceUrl, test } from './fixtures.mjs';

test('canary: a switch spec that also requests radio/radio.js', async ({ openPair }) => {
  const pages = await openPair({ reference: ['/fixtures/empty.js'], candidate: [substanceUrl('switch/switch')] });
  const loaded = await pages.candidate.evaluate(async url => {
    await import(new URL('../radio/radio.js', new URL(url, location.href)).href);
    return [customElements.get('md-switch') !== undefined, customElements.get('md-radio') !== undefined];
  }, substanceUrl('switch/switch'));
  expect(loaded).toEqual([true, true]);
});
