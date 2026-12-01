// md-menu, md-menu-item and md-sub-menu, visual differential (spec 6.5): every example of the menu docs page renders pixel
// for pixel as with @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for
// menu). Each example is rendered twice: verbatim (its menus closed, apart from the accessibility example's, which is open
// in its markup), and with every top-level menu open. The negative control proves an item label drawn one pixel further
// along the line is caught.
//
// Normalisations, the same in both pages: the examples use <md-icon> and <md-filled-text-field>, which Substance does not
// have yet, so both pages load @material/web's (menu.diff.mjs: exampleEntries); the examples' scripts (which open the
// menus on a click) do not run, as the markup is set as HTML; and in the open rendering each top-level menu (one not in a
// sub-menu's `menu` slot) is opened by adding `open quick default-focus="none"` to its start tag, so it opens without its
// animation and without moving focus (an attribute the markup already has keeps its value, as HTML keeps the first), and
// the example is placed in a block 400px tall, so the captured stage holds the open menus, which are out of flow.
import { exampleEntries, examples, PAGE } from './menu.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, loadConfig, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };

// Opens every top-level menu of `markup` (see above).
export function opened(markup) {
  return `<div style="min-height: 400px">${markup.replace(/<md-menu(?=[\s>])([^>]*)>/g, (tag, attributes) =>
    /\bslot="menu"/.test(attributes) ? tag : `<md-menu open quick default-focus="none"${attributes}>`)}</div>`;
}

test('the open rendering opens every top-level menu, and only those', () => {
  expect(opened('<md-menu id="a"><md-sub-menu><md-menu slot="menu"></md-menu></md-sub-menu></md-menu><md-menu-item>'))
    .toBe('<div style="min-height: 400px"><md-menu open quick default-focus="none" id="a"><md-sub-menu><md-menu slot="menu">'
      + '</md-menu></md-sub-menu></md-menu><md-menu-item></div>');
  for (const example of examples) expect(opened(example.markup), example.name).toContain('<md-menu open quick');
});

for (const example of examples) {
  for (const [variant, markup] of [['closed', example.markup], ['open', opened(example.markup)]]) {
    test(`menu page, ${example.name} example, ${variant}: renders as with @material/web`, async ({ openPair }, testInfo) => {
      const result = await visualDiff(await openPair(pair), markup);
      const verdict = assessVisual(result, allowed);
      if (!verdict.ok) {
        await testInfo.attach('reference.png', { body: result.png.reference, contentType: 'image/png' });
        await testInfo.attach('candidate.png', { body: result.png.candidate, contentType: 'image/png' });
      }
      expect(verdict.message).toBe(`${result.diffPixels} pixels differ (allowed ${allowed})`);
      expect(verdict.ok).toBe(true);
    });
  }
}

test('negative control: an item label one pixel further from the start fails the visual diff', async ({ openPair }) => {
  // The fixture adds 1px to md-menu-item's leading padding.
  const pages = await openPair({ reference: exampleEntries.material, candidate: ['/fixtures/menu-item-one-pixel.js'] });
  const markup = opened('<span style="position: relative"><button id="a">Anchor</button>'
    + '<md-menu anchor="a"><md-menu-item>Headline</md-menu-item></md-menu></span>');
  const result = await visualDiff(pages, markup);
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});
