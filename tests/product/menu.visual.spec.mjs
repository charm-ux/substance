// md-menu, md-menu-item and md-sub-menu, visual differential (spec 6.5): every example of the menu docs page renders pixel
// for pixel as with @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for
// menu). Each example is rendered twice: verbatim (its menus closed, apart from the accessibility example's, which is open
// in its markup), and run as its page runs it with every top-level menu open. The negative controls prove an item label
// drawn one pixel further along the line is caught, and that a menu left closed fails the open rendering's visibility
// check.
//
// Normalisations, the same in both pages: the examples use <md-icon> and <md-filled-text-field>, which Substance does not
// have yet, so both pages load @material/web's (menu.diff.mjs: exampleEntries). In the closed rendering the markup is
// set as HTML, so the examples' scripts (which open the menus on a click) do not run. The open rendering is the
// example as its page runs it, opened: the markup in a block 400px tall (so the captured stage holds the open menus,
// which are out of flow), the example's scripts run (they set up the anchors, among them the element-reference anchor
// of the usage example, and the click listeners), and then every top-level menu (one not in a sub-menu's `menu` slot)
// is opened with `quick` and `default-focus="none"`, so it opens without its animation and without moving focus. Each
// open surface must be visible inside the captured stage before the pixels are compared.
import { exampleEntries, examples, PAGE } from './menu.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, comparePixels, decodePng, loadConfig, requireIconFont, settleStage, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };

// In the page: renders the example (see above) in a stage like the harness's captureStage, opens its menus, and returns
// the box of each top-level menu's surface and of the stage.
async function renderOpen(markup) {
  await window.harnessReady;
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.cssText = 'display:flow-root;box-sizing:border-box;width:480px;padding:8px;background:#fff;color:#000';
  stage.innerHTML = `<div style="min-height: 400px">${markup}</div>`;
  document.body.style.margin = '0';
  document.body.replaceChildren(stage);
  await Promise.all([...stage.querySelectorAll('*')].filter(el => el.localName.includes('-'))
    .map(el => customElements.whenDefined(el.localName)));
  for (const script of stage.querySelectorAll('script')) new Function(script.textContent)();
  const menus = [...stage.querySelectorAll('md-menu')].filter(menu => menu.slot !== 'menu');
  for (const menu of menus) {
    await menu.updateComplete;
    menu.quick = true;
    menu.defaultFocus = 'none';
    menu.open = true;
  }
}

// In the page: the boxes of the top-level menus' surfaces and of the stage.
function boxes() {
  const box = el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const stage = document.querySelector('#stage');
  return { stage: box(stage), surfaces: [...stage.querySelectorAll('md-menu')].filter(menu => menu.slot !== 'menu')
    .map(menu => ({ id: menu.id, box: box(menu.shadowRoot.querySelector('.menu')) })) };
}

async function captureOpen(page, markup) {
  await page.evaluate(renderOpen, markup);
  // The font first, so the glyphs' layout has settled before the screenshot (as in captureStage).
  await requireIconFont(page);
  await page.evaluate(settleStage);
  const seen = await page.evaluate(boxes);
  const png = await page.locator('#stage').screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
  return { seen, png };
}

// Every intended surface is open, visible and inside the captured stage.
function visibleProblems({ stage, surfaces }) {
  return surfaces.filter(({ box }) => !(box.width > 0 && box.height > 0 && box.left >= stage.left && box.top >= stage.top
    && box.right <= stage.right && box.bottom <= stage.bottom)).map(({ id, box }) => `${id || 'menu'}: ${JSON.stringify(box)}`);
}

for (const example of examples) {
  test(`menu page, ${example.name} example, closed: renders as with @material/web`, async ({ openPair }, testInfo) => {
    const result = await visualDiff(await openPair(pair), example.markup);
    const verdict = assessVisual(result, allowed);
    if (!verdict.ok) {
      await testInfo.attach('reference.png', { body: result.png.reference, contentType: 'image/png' });
      await testInfo.attach('candidate.png', { body: result.png.candidate, contentType: 'image/png' });
    }
    expect(verdict.message).toBe(`${result.diffPixels} pixels differ (allowed ${allowed})`);
    expect(verdict.ok).toBe(true);
  });

  test(`menu page, ${example.name} example, open: renders as with @material/web`, async ({ openPair }, testInfo) => {
    const pages = await openPair(pair);
    const reference = await captureOpen(pages.reference, example.markup);
    const candidate = await captureOpen(pages.candidate, example.markup);
    // Every menu the example has outside a sub-menu is open and visible, in both pages.
    const count = (example.markup.match(/<md-menu[\s>]/g) ?? []).length - (example.markup.match(/<md-menu[^>]*slot="menu"/g) ?? []).length;
    expect(reference.seen.surfaces.length).toBe(count);
    expect(visibleProblems(reference.seen), '@material/web').toEqual([]);
    expect(visibleProblems(candidate.seen), 'Substance').toEqual([]);
    const result = comparePixels(decodePng(reference.png), decodePng(candidate.png));
    const verdict = assessVisual(result, allowed);
    if (!verdict.ok) {
      await testInfo.attach('reference.png', { body: reference.png, contentType: 'image/png' });
      await testInfo.attach('candidate.png', { body: candidate.png, contentType: 'image/png' });
    }
    expect(verdict.message).toBe(`${result.diffPixels} pixels differ (allowed ${allowed})`);
    expect(verdict.ok).toBe(true);
  });
}

test('negative control: an item label one pixel further from the start fails the visual diff', async ({ openPair }) => {
  // The fixture adds 1px to md-menu-item's leading padding.
  const pages = await openPair({ reference: exampleEntries.material, candidate: ['/fixtures/menu-item-one-pixel.js'] });
  const markup = '<span style="position: relative"><button id="a">Anchor</button>'
    + '<md-menu anchor="a"><md-menu-item>Headline</md-menu-item></md-menu></span>';
  const reference = await captureOpen(pages.reference, markup);
  const candidate = await captureOpen(pages.candidate, markup);
  expect(visibleProblems(reference.seen)).toEqual([]);
  expect(visibleProblems(candidate.seen)).toEqual([]);
  const result = comparePixels(decodePng(reference.png), decodePng(candidate.png));
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});

test('negative control: a menu left closed fails the visibility check of the open rendering', async ({ openPair }) => {
  // A menu with no anchor (here, an element-reference anchor that is never set) does not show its surface.
  const pages = await openPair(pair);
  const { seen } = await captureOpen(pages.candidate, '<md-menu id="lost"><md-menu-item>Headline</md-menu-item></md-menu>');
  expect(visibleProblems(seen)).toEqual([expect.stringMatching(/^lost: /)]);
});
