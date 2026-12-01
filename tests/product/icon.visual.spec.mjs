// md-icon, visual differential (spec 6.5): every example of the icon docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for icon). The
// negative control proves an <svg> filled one colour step off is caught.
//
// Both pages draw with the pinned Material Symbols Outlined font the harness serves (support/serve.mjs), and every
// capture requires it loaded. The theming example's Google Fonts links are answered by the harness, not the network:
// Outlined with that same font, Rounded and Sharp with no face, so those rows draw their names in the same fallback font
// in both pages.
import { entries, examples, PAGE } from './icon.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, captureStage, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };

for (const example of examples) {
  test(`icon page, ${example.name} example: renders as with @material/web`, async ({ openPair }, testInfo) => {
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

// In the page, after a capture of one md-icon holding `text`: the font family and font features md-icon computes (and its
// parent's features), the laid-out width of its text, and the width of the same text in a font without ligatures.
function measureIcon(text) {
  const stage = document.querySelector('#stage');
  const icon = stage.querySelector('md-icon');
  const range = document.createRange();
  range.selectNodeContents(icon);
  const plain = document.createElement('span');
  plain.style.cssText = 'font: 24px monospace; white-space: nowrap; display: inline-block';
  plain.textContent = text;
  stage.append(plain);
  const fallback = plain.getBoundingClientRect().width;
  plain.remove();
  return { family: getComputedStyle(icon).fontFamily, features: getComputedStyle(icon).fontFeatureSettings,
    parentFeatures: getComputedStyle(icon.parentElement).fontFeatureSettings, text: range.getBoundingClientRect().width, fallback };
}

test('md-icon draws a ligature name as one glyph of the icon font, in both libraries', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const page of [pages.reference, pages.candidate]) {
    await captureStage(page, '<md-icon>settings</md-icon>');
    const { family, text, fallback } = await page.evaluate(measureIcon, 'settings');
    expect(family.replace(/["']/g, '')).toBe('Material Symbols Outlined');
    // In this order, so a failure says which: the name became one glyph (not eight letters), and that glyph is 1em wide.
    expect(fallback).toBeGreaterThan(48);
    expect(text).toBeLessThan(fallback / 2);
    expect(text).toBeCloseTo(24, 1);
  }
});

// Font features inherit into md-icon, as in Material (neither library's styles set them), and an author rule on md-icon
// overrides them. The font draws its icons through required ligatures ('rlig'), so the ancestor turns both 'liga' and
// 'rlig' off. Whether the name is then laid out as letters is the engine's: Chromium does so, WebKit on macOS applies
// required ligatures regardless. So what is asserted in every engine is what holds in every engine: md-icon computes its
// ancestor's setting, the author rule wins and the name is one 24px glyph again, and Substance lays out exactly what
// Material does in both cases.
const FEATURES_OFF = "'liga' 0, 'rlig' 0";
const LIGATURES_OFF = `<div style="font-feature-settings: ${FEATURES_OFF}"><md-icon>settings</md-icon></div>`;
const LIGATURES_RESTORED = "<style>md-icon.liga { font-feature-settings: 'liga' 1, 'rlig' 1; }</style>"
  + `<div style="font-feature-settings: ${FEATURES_OFF}"><md-icon class="liga">settings</md-icon></div>`;

// Both cases in one page: the measurements with the ancestor's setting inherited, and with the author rule restoring it.
async function featureCases(page) {
  await captureStage(page, LIGATURES_OFF);
  const inherited = await page.evaluate(measureIcon, 'settings');
  await captureStage(page, LIGATURES_RESTORED);
  const restored = await page.evaluate(measureIcon, 'settings');
  return { inherited, restored };
}

test('md-icon inherits font-feature-settings, and an author rule on md-icon overrides them, as in @material/web', async ({ openPair }) => {
  const pages = await openPair(pair);
  const reference = await featureCases(pages.reference);
  const { inherited, restored } = reference;
  // Material: md-icon computes its ancestor's setting.
  expect(inherited.parentFeatures).not.toBe('normal');
  expect(inherited.features).toBe(inherited.parentFeatures);
  // Material: the author rule on md-icon wins over the inherited setting, and the name is one 24px glyph.
  expect(restored.features).not.toBe(restored.parentFeatures);
  expect(restored.features).not.toBe('normal');
  expect(restored.text).toBeLessThan(restored.fallback / 2);
  expect(restored.text).toBeCloseTo(24, 1);
  // Substance: the same, value for value, including how the inherited setting lays the name out.
  expect(await featureCases(pages.candidate)).toEqual(reference);
});

test('negative control: an md-icon that resets font-feature-settings fails the inheritance comparison', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/icon-reset-font-features.js'] });
  const reference = await featureCases(pages.reference);
  const candidate = await featureCases(pages.candidate);
  expect(candidate.inherited.features).toBe('normal');
  expect(candidate).not.toEqual(reference);
});

test('negative control: an svg filled one colour step off fails the visual diff', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/icon-wrong-svg-fill.js'] });
  const result = await visualDiff(pages, '<md-icon><svg viewBox="0 0 48 48"><path d="M6 40V8l38 16Z"/></svg></md-icon>');
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
