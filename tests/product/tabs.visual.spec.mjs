// The tabs, visual differential (spec 6.5): every example of the tabs docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for tabs). Each page
// loads its own library's <md-icon> (tabs.diff.mjs: exampleEntries), drawn with the pinned Material Symbols Outlined font
// the harness serves. The negative control proves a tab row one pixel lower is caught.
import { entries, exampleEntries, examples, PAGE } from './tabs.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };

for (const example of examples) {
  test(`tabs page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: a tab row one pixel lower fails the visual diff', async ({ openPair }) => {
  // The fixture draws md-tabs's tab row 1px lower.
  const pages = await openPair({ reference: entries.material.slice(0, 2), candidate: ['/fixtures/tabs-one-pixel.js'] });
  const result = await visualDiff(pages, '<md-tabs><md-primary-tab>Video</md-primary-tab><md-primary-tab>Photos</md-primary-tab></md-tabs>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
