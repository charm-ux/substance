// md-slider, visual differential (spec 6.5): every example of the slider docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for slider). The
// negative control proves an active track drawn in a slightly different colour is caught.
import { entries, examples, PAGE } from './slider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };

for (const example of examples) {
  test(`slider page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: an active track one step off in colour fails the visual diff', async ({ openPair }) => {
  // The fixture fills the active track with rgb(103, 80, 165) instead of the default primary rgb(103, 80, 164).
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/slider-wrong-track-color.js'] });
  const result = await visualDiff(pages, '<md-slider value="50"></md-slider>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
