// The two field tags, visual differential (spec 6.5): every example of the field docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for field). The
// negative control proves a label drawn in a slightly different colour is caught.
import { entries, examples, PAGE } from './field.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };

for (const example of examples) {
  test(`field page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: a label one step off in colour fails the visual diff', async ({ openPair }) => {
  // The fixture draws md-outlined-field's resting label in rgb(73, 69, 80) instead of rgb(73, 69, 79).
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/field-wrong-label-color.js'] });
  const result = await visualDiff(pages, '<md-outlined-field label="Label"><input></md-outlined-field>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
