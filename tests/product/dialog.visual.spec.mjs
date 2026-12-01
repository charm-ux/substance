// md-dialog, visual differential (spec 6.5): every example of the dialog docs page renders pixel for pixel as with
// @material/web 2.5.0 in the same engine, within the page's tolerance in visual-diff.config.json (0 for dialog). Each
// example is rendered twice: verbatim (its dialog closed, apart from the examples whose markup opens it), and opened,
// as a page shows it once a button opens it. The negative controls prove a headline one pixel lower is caught, and that
// a dialog left closed fails the open rendering's visibility check.
//
// Normalisations, the same in both pages: the examples use <md-text-button>, which both libraries have, so each page
// loads its own (dialog.diff.mjs: exampleEntries). In the verbatim rendering the markup is set as HTML. The open
// rendering is a modal dialog, drawn in the top layer over the whole viewport and centred in it, so it captures the
// viewport rather than the stage: the markup is set as HTML, every dialog that is not open yet is opened with `quick`
// (without its animation) and with its dividers hidden until its scroll observer has reported (see renderOpen), and the
// dialog's surface must be visible inside the viewport before the pixels are compared.
import { exampleEntries, examples, PAGE } from './dialog.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessVisual, comparePixels, decodePng, loadConfig, requireIconFont, settleStage, toleranceFor, visualDiff } from './support/visual-diff.mjs';

const allowed = toleranceFor(loadConfig(), PAGE);
const pair = { reference: exampleEntries.material, candidate: exampleEntries.substance };

// In the page: renders the example in a stage, opens its dialogs and waits until each is open and settled.
async function renderOpen(markup) {
  await window.harnessReady;
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.cssText = 'display:flow-root;box-sizing:border-box;width:480px;padding:8px;background:#fff;color:#000';
  stage.innerHTML = markup;
  document.body.style.margin = '0';
  document.body.replaceChildren(stage);
  await Promise.all([...stage.querySelectorAll('*')].filter(el => el.localName.includes('-'))
    .map(el => customElements.whenDefined(el.localName)));
  const dialogs = [...stage.querySelectorAll('md-dialog')];
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
  // Until its scroll observer first reports, an opening dialog shows as scrollable, with its dividers, for a frame or so.
  // In Chromium, whether that frame is painted leaves the container's rounded corners antialiased one of two ways, at
  // random per page, with either library (two @material/web pages differ as often). So the dividers are hidden while
  // the dialog opens, and shown again (as the dialog's own styles decide) before the capture.
  const hideDividers = new CSSStyleSheet();
  hideDividers.replaceSync('md-divider { display: none !important; }');
  const opened = [];
  await Promise.all(dialogs.map(async dialog => {
    await dialog.updateComplete;
    if (dialog.open) {
      // Opened by its markup: its animation is finished by settleStage.
      return;
    }
    opened.push(dialog);
    dialog.shadowRoot.adoptedStyleSheets = [...dialog.shadowRoot.adoptedStyleSheets, hideDividers];
    dialog.quick = true;
    await dialog.show();
  }));
  // Until the scroll observer has reported both ends of the content (isAtScrollTop and isAtScrollBottom, the state both
  // libraries keep) and the update it causes has rendered; a fixed count of frames is too few on a loaded machine. Content
  // that really scrolls never reports both, so the wait is bounded (60 frames) and the dialog's own state decides after it.
  for (let i = 0; i < 60 && !opened.every(dialog => dialog.isAtScrollTop && dialog.isAtScrollBottom); i++) await frame();
  await frame();
  await Promise.all(dialogs.map(dialog => dialog.updateComplete));
  for (const dialog of opened) {
    dialog.shadowRoot.adoptedStyleSheets = dialog.shadowRoot.adoptedStyleSheets.filter(sheet => sheet !== hideDividers);
  }
  await frame();
  await frame();
}

// In the page: the box of each dialog's native <dialog> and of the viewport.
function boxes() {
  const box = el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  return { viewport: { left: 0, top: 0, right: innerWidth, bottom: innerHeight },
    surfaces: [...document.querySelectorAll('#stage md-dialog')].map(dialog => ({ open: dialog.open,
      box: box(dialog.shadowRoot.querySelector('dialog')) })) };
}

async function captureOpen(page, markup) {
  // The font first, before the dialog renders: loading it later repaints the open dialog, which brings back the corner
  // antialiasing renderOpen avoids.
  await requireIconFont(page);
  await page.evaluate(renderOpen, markup);
  await page.evaluate(settleStage);
  const seen = await page.evaluate(boxes);
  const png = await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
  return { seen, png };
}

// Every dialog is open, and its surface is visible inside the viewport.
function visibleProblems({ viewport, surfaces }) {
  return surfaces.filter(({ open, box }) => !(open && box.width > 0 && box.height > 0 && box.left >= viewport.left
    && box.top >= viewport.top && box.right <= viewport.right && box.bottom <= viewport.bottom))
    .map(({ open, box }) => `open ${open}: ${JSON.stringify(box)}`);
}

for (const example of examples) {
  test(`dialog page, ${example.name} example, verbatim: renders as with @material/web`, async ({ openPair }, testInfo) => {
    const result = await visualDiff(await openPair(pair), example.markup);
    const verdict = assessVisual(result, allowed);
    if (!verdict.ok) {
      await testInfo.attach('reference.png', { body: result.png.reference, contentType: 'image/png' });
      await testInfo.attach('candidate.png', { body: result.png.candidate, contentType: 'image/png' });
    }
    expect(verdict.message).toBe(`${result.diffPixels} pixels differ (allowed ${allowed})`);
    expect(verdict.ok).toBe(true);
  });

  test(`dialog page, ${example.name} example, open: renders as with @material/web`, async ({ openPair }, testInfo) => {
    const pages = await openPair(pair);
    const reference = await captureOpen(pages.reference, example.markup);
    const candidate = await captureOpen(pages.candidate, example.markup);
    expect(reference.seen.surfaces.length).toBe((example.markup.match(/<md-dialog[\s>]/g) ?? []).length);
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

test('negative control: a headline one pixel lower fails the visual diff', async ({ openPair }) => {
  // The fixture sets the slotted headline's top padding to 25px instead of 24px.
  const pages = await openPair({ reference: exampleEntries.material, candidate: ['/fixtures/dialog-one-pixel.js'] });
  const markup = '<md-dialog><div slot="headline">Headline</div><div slot="content">Text</div></md-dialog>';
  const reference = await captureOpen(pages.reference, markup);
  const candidate = await captureOpen(pages.candidate, markup);
  expect(visibleProblems(reference.seen)).toEqual([]);
  expect(visibleProblems(candidate.seen)).toEqual([]);
  const result = comparePixels(decodePng(reference.png), decodePng(candidate.png));
  expect(result.sameSize).toBe(true);
  expect(result.diffPixels).toBeGreaterThan(0);
  expect(assessVisual(result, 0).ok).toBe(false);
});

test('negative control: a dialog left closed fails the visibility check of the open rendering', async ({ openPair }) => {
  // A dialog whose open event is canceled stays closed: a capturing listener on the document cancels it.
  const pages = await openPair(pair);
  await pages.candidate.evaluate(() => document.addEventListener('open', event => event.preventDefault(), true));
  const { seen } = await captureOpen(pages.candidate, '<md-dialog><div slot="content">Text</div></md-dialog>');
  expect(visibleProblems(seen)).toEqual([expect.stringMatching(/^open false: /)]);
});
