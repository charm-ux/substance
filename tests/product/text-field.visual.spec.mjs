// The two text field tags, visual differential (spec 6.5): every example of the text field docs page renders pixel for
// pixel as with @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for
// text-field). The negative control proves input text drawn in a slightly different colour is caught.
import { entries, examples, PAGE } from './text-field.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };

for (const example of examples) {
  test(`text field page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: input text one step off in colour fails the visual diff', async ({ openPair }) => {
  // The fixture draws md-outlined-text-field's input text in rgb(29, 27, 33) instead of rgb(29, 27, 32).
  const pages = await openPair({ reference: [entries.material[1]], candidate: ['/fixtures/text-field-wrong-input-color.js'] });
  const result = await visualDiff(pages, '<md-outlined-text-field label="Label" value="Value"></md-outlined-text-field>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
