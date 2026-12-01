// md-icon, visual differential (spec 6.5): every example of the icon docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for icon). The
// negative control proves an <svg> filled one colour step off is caught.
//
// One normalisation, the same in both pages: the theming example links the Material Symbols fonts from an external host,
// which is refused in both pages, so neither depends on the network and both draw the ligatures in the same fallback font.
import { entries, examples, PAGE } from './icon.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };
const EXTERNAL = /^https:\/\/fonts\.googleapis\.com\//;

for (const example of examples) {
  test(`icon page, ${example.name} example: renders as with @material/web`, async ({ context, openPair }, testInfo) => {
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

test('negative control: an svg filled one colour step off fails the visual diff', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/icon-wrong-svg-fill.js'] });
  const result = await visualDiff(pages, '<md-icon><svg viewBox="0 0 48 48"><path d="M6 40V8l38 16Z"/></svg></md-icon>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
