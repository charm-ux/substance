// The select docs page examples, visual differential (spec 6.2, behavioural): each HTML example of @material/web
// 2.5.0's docs/components/select.md renders with @material/web and with Substance in the same engine and run, and the
// screenshots must match within the page's tolerance (tests/product/visual-diff.config.json). Each example is compared
// closed, as the page shows it, and open: once for each of its selects, opened with `quick` (without its animation) in
// a stage tall enough to hold the open menu, whose surface must be visible inside the captured stage before the pixels
// are compared. The negative controls prove the comparison catches an option one pixel off and a menu that does not
// show.
import { entries, examples, PAGE } from './select.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, comparePixels, decodePng, loadConfig, settleStage, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: entries.material, candidate: entries.substance };

// In the page: renders the example in a stage like the harness's captureStage, 400px tall, and opens its `index`-th
// select, quick.
async function renderOpen({ markup, index }) {
  await window.harnessReady;
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.cssText = 'display:flow-root;box-sizing:border-box;width:480px;padding:8px;background:#fff;color:#000';
  stage.innerHTML = `<div style="min-height: 400px">${markup}</div>`;
  document.body.style.margin = '0';
  document.body.replaceChildren(stage);
  await Promise.all([...stage.querySelectorAll('*')].filter(el => el.localName.includes('-'))
    .map(el => customElements.whenDefined(el.localName)));
  const select = stage.querySelectorAll('md-filled-select, md-outlined-select')[index];
  await select.updateComplete;
  select.quick = true;
  select.open = true;
  await select.updateComplete;
}

// In the page: the box of the open select's menu surface and of the stage.
function boxes(index) {
  const box = el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const stage = document.querySelector('#stage');
  const select = stage.querySelectorAll('md-filled-select, md-outlined-select')[index];
  const menu = select.shadowRoot.querySelector('md-menu');
  return { stage: box(stage), surface: box(menu.shadowRoot.querySelector('.menu')), open: menu.open };
}

async function captureOpen(page, markup, index) {
  await page.evaluate(renderOpen, { markup, index });
  await page.evaluate(settleStage);
  const seen = await page.evaluate(boxes, index);
  const png = await page.locator('#stage').screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
  return { seen, png };
}

// The open surface is visible and inside the captured stage.
function visibleProblems({ stage, surface, open }) {
  const inside = surface.width > 0 && surface.height > 0 && surface.left >= stage.left && surface.top >= stage.top
    && surface.right <= stage.right && surface.bottom <= stage.bottom;
  return open && inside ? [] : [`menu ${open ? 'open' : 'closed'}: ${JSON.stringify(surface)}`];
}

const selectCount = markup => (markup.match(/<md-(?:filled|outlined)-select[\s>]/g) ?? []).length;

for (const example of examples) {
  test(`select page, ${example.name} example, closed: renders as with @material/web`, async ({ openPair }, testInfo) => {
    const result = await visualDiff(await openPair(pair), example.markup);
    const verdict = assessVisual(result, allowed);
    if (!verdict.ok) {
      await testInfo.attach('reference.png', { body: result.png.reference, contentType: 'image/png' });
      await testInfo.attach('candidate.png', { body: result.png.candidate, contentType: 'image/png' });
    }
    expect(verdict.message).toBe(`${result.diffPixels} pixels differ (allowed ${allowed})`);
    expect(verdict.ok).toBe(true);
  });

  for (let index = 0; index < selectCount(example.markup); index++) {
    test(`select page, ${example.name} example, select ${index + 1} open: renders as with @material/web`, async ({ openPair }, testInfo) => {
      const pages = await openPair(pair);
      const reference = await captureOpen(pages.reference, example.markup, index);
      const candidate = await captureOpen(pages.candidate, example.markup, index);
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
}

test('negative control: an option label one pixel further from the start fails the visual diff', async ({ openPair }) => {
  // The fixture adds 1px to md-select-option's leading padding.
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/select-option-one-pixel.js'] });
  const markup = '<md-outlined-select><md-select-option selected value="a"><div slot="headline">Headline</div>'
    + '</md-select-option></md-outlined-select>';
  const reference = await captureOpen(pages.reference, markup, 0);
  const candidate = await captureOpen(pages.candidate, markup, 0);
  expect(visibleProblems(reference.seen)).toEqual([]);
  expect(visibleProblems(candidate.seen)).toEqual([]);
  const result = comparePixels(decodePng(reference.png), decodePng(candidate.png));
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});

test('negative control: a menu that does not show fails the visibility check of the open rendering', async ({ openPair }) => {
  // A select that is not displayed opens a menu with no box.
  const pages = await openPair(pair);
  const { seen } = await captureOpen(pages.candidate, '<md-outlined-select style="display: none"><md-select-option value="a">'
    + '<div slot="headline">A</div></md-select-option></md-outlined-select>', 0);
  expect(visibleProblems(seen)).toEqual([expect.stringMatching(/^menu (?:open|closed): /)]);
});
