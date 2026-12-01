// md-list and md-list-item, visual differential (spec 6.5): every example of the list docs page renders pixel for pixel
// as with @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for list).
// The negative control proves a headline drawn one pixel further along the line is caught.
//
// Two normalisations, the same in both pages: the examples use <md-icon>, which Substance does not have yet, so both
// pages load @material/web's (list.diff.mjs: exampleEntries); and the image examples point at an external host, which is
// refused in both pages, so neither depends on the network.
import { exampleEntries, examples, PAGE } from './list.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };
const EXTERNAL = /^https:\/\/placekitten\.com\//;

for (const example of examples) {
  test(`list page, ${example.name} example: renders as with @material/web`, async ({ context, openPair }, testInfo) => {
    await context.route(EXTERNAL, route => route.abort());
    const result = await visualDiff(await openPair(pair), example.markup);
    const verdict = assessVisual(result, allowed);
    if (!verdict.ok) {
      await testInfo.attach('reference.png', { body: result.png.reference, contentType: 'image/png' });
      await testInfo.attach('candidate.png', { body: result.png.candidate, contentType: 'image/png' });
    }
    expect(verdict.message).toBe(`${result.diffPixels} pixels differ (allowed ${allowed})`);
    expect(verdict.ok).toBe(true);
  });
}

test('negative control: a headline one pixel further from the start fails the visual diff', async ({ openPair }) => {
  // The fixture adds 1px to md-list-item's leading padding.
  const pages = await openPair({ reference: exampleEntries.material, candidate: ['/fixtures/list-item-one-pixel.js'] });
  const result = await visualDiff(pages, '<md-list><md-list-item>Headline</md-list-item></md-list>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
