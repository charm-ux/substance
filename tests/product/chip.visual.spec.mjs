// The chips, visual differential (spec 6.5): every example of the chip docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for chip). The
// negative control proves an outline drawn in a slightly different colour is caught.
import { entries, exampleEntries, examples, PAGE } from './chip.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };

for (const example of examples) {
  test(`chip page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: an outline one step off in colour fails the visual diff', async ({ openPair }) => {
  // The fixture draws the outline in rgb(121, 116, 127) instead of the default outline rgb(121, 116, 126).
  const pages = await openPair({ reference: [entries.material[0]], candidate: ['/fixtures/assist-chip-wrong-outline-color.js'] });
  const result = await visualDiff(pages, '<md-assist-chip label="Assist"></md-assist-chip>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
