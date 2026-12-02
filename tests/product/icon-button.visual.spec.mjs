// The four icon button tags, visual differential (spec 6.5): every example of the icon button docs page renders pixel for
// pixel as with @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for
// icon-button). Each page loads its own library's <md-icon> (icon-button.diff.mjs: exampleEntries), drawn with the
// pinned Material Symbols Outlined font the harness serves. The negative control proves an outline one pixel wider is
// caught.
import { entries, exampleEntries, examples, PAGE, VARIANTS } from './icon-button.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };

for (const example of examples) {
  test(`icon button page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: an outline one pixel wider fails the visual diff', async ({ openPair }) => {
  // The fixture draws md-outlined-icon-button's outline 2px wide instead of 1px.
  const outlined = VARIANTS.indexOf('outlined-icon-button');
  const pages = await openPair({ reference: [entries.material[outlined]], candidate: ['/fixtures/outlined-icon-button-one-pixel.js'] });
  const result = await visualDiff(pages, '<md-outlined-icon-button><svg viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg></md-outlined-icon-button>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
