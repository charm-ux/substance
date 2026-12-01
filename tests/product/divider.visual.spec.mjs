// md-divider, visual differential (spec 6.5): every example of the divider docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for divider). The
// negative control proves a one-pixel change is caught.
import { entries, examples, PAGE } from './divider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };

for (const example of examples) {
  test(`divider page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: a one-pixel change fails the visual diff', async ({ openPair }) => {
  // The fixture widens the leading inset by 1px, so on a 1px line exactly one pixel differs.
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/divider-one-pixel.js'] });
  const result = await visualDiff(pages, '<md-divider inset-start></md-divider>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBe(1);
  expect(assessVisual(result, 0)).toEqual({ ok: false, message: `1 pixels differ (allowed 0); first at ${result.first.x},${result.first.y}` });
  // The same capture passes only once a tolerance of one pixel is allowed.
  expect(assessVisual(result, 1).ok).toBe(true);
});
