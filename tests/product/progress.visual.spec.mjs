// md-circular-progress and md-linear-progress, visual differential (spec 6.5): every example of the progress docs page
// renders pixel for pixel as with @material/web 2.5.0 in the same engine, within the page's tolerance in
// visual-diff.config.json (0 for progress). The screenshot cancels infinite animations (support/visual-diff.mjs), so an
// indeterminate indicator is compared in its un-animated styles, not at a keyframe; the token differential compares the
// keyframes at fixed moments (progress.tokens.spec.mjs). The negative control proves an active indicator drawn in a slightly
// different colour is caught.
import { both, examples, PAGE } from './progress.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: both.material, candidate: both.substance };

for (const example of examples) {
  test(`progress page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

test('negative control: a linear active indicator one step off in colour fails the visual diff', async ({ openPair }) => {
  // The fixture fills the bar with rgb(103, 80, 165) instead of the default primary rgb(103, 80, 164).
  const pages = await openPair({ reference: both.material, candidate: ['/fixtures/linear-progress-wrong-bar-color.js'] });
  const result = await visualDiff(pages, '<md-linear-progress value="0.5"></md-linear-progress>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
