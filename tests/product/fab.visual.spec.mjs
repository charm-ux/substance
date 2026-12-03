// md-fab and md-branded-fab, visual differential (spec 6.5): every example of the FAB docs page renders pixel for pixel
// as with @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for fab). Both
// pages draw md-icon with the pinned Material Symbols Outlined font the harness serves (support/serve.mjs). The negative
// control proves a container drawn in a slightly different colour is caught.
import { both, entries, examples, PAGE } from './fab.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: both.material, candidate: both.substance };

for (const example of examples) {
  test(`fab page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: a container one step off in colour fails the visual diff', async ({ openPair }) => {
  // The fixture draws md-fab's container in rgb(236, 230, 241) instead of rgb(236, 230, 240).
  const pages = await openPair({ reference: [entries.fab.material], candidate: ['/fixtures/fab-wrong-container-color.js'] });
  const result = await visualDiff(pages, '<md-fab><svg slot="icon" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg></md-fab>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
