// The icon font in the differential harness: every harness page declares the pinned Material Symbols Outlined font
// (support/serve.mjs), Google Fonts requests for it are answered with the same file (support/fixtures.mjs), and a visual
// capture fails closed when the font is not loaded (support/visual-diff.mjs: requireIconFont). These run in each engine,
// since font loading is the engine's.
import { entries } from './divider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { googleFontsCss, ICON_FONT_URL, ORIGIN } from './support/serve.mjs';
import { captureStage, iconFontReady, requireIconFont, visualDiff } from './support/visual-diff.mjs';

const pair = { reference: entries.material, candidate: entries.substance };

// In the page: the advance width of `text` in the icon font at 24px, and of the same text in the page's default font.
// Ligatures are asked for explicitly (text-rendering is md-icon's own, from the @material/web icon styles), since WebKit
// outside macOS may otherwise lay the text out without them, and the icon name would not become its glyph.
function widths(text) {
  const span = font => {
    const el = document.createElement('span');
    el.style.cssText = `font: 24px ${font}; white-space: nowrap; display: inline-block; text-rendering: optimizeLegibility;`
      + " font-variant-ligatures: common-ligatures; font-feature-settings: 'liga' 1";
    el.textContent = text;
    document.body.append(el);
    const width = el.getBoundingClientRect().width;
    el.remove();
    return width;
  };
  return { icon: span("'Material Symbols Outlined', monospace"), fallback: span('monospace') };
}

// In the page: removes the harness's own @font-face, so the page declares no icon font.
function dropDeclaredFace() {
  for (const style of document.head.querySelectorAll('style')) style.remove();
}

// In the page: links a Google Fonts stylesheet and waits until it has loaded (or failed).
async function linkGoogleFonts(href) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  await new Promise(resolve => { link.onload = link.onerror = resolve; document.head.append(link); });
}

test('both pages load the pinned icon font and draw a ligature as one 24px glyph', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const page of [pages.reference, pages.candidate]) {
    expect(await page.evaluate(iconFontReady)).toBe(true);
    const { icon, fallback } = await page.evaluate(widths, 'settings');
    // In this order, so a failure says which: the name became one glyph (not eight letters), and that glyph is 1em wide.
    expect(fallback).toBeGreaterThan(48);
    expect(icon).toBeLessThan(fallback / 2);
    expect(icon).toBeCloseTo(24, 1);
  }
});

test('a capture fails closed when the page declares no icon font', async ({ openPair }) => {
  const pages = await openPair(pair);
  await pages.candidate.evaluate(dropDeclaredFace);
  expect(await pages.candidate.evaluate(iconFontReady)).toBe(false);
  await expect(requireIconFont(pages.candidate)).rejects.toThrow(/font is not loaded/);
  await expect(visualDiff(pages, '<md-divider></md-divider>')).rejects.toThrow(/font is not loaded/);
});

test('a capture fails closed when the font file cannot be loaded', async ({ context, openPair }) => {
  await context.route(`${ORIGIN}${ICON_FONT_URL}`, route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found\n' }));
  const pages = await openPair(pair);
  expect(await pages.reference.evaluate(iconFontReady)).toBe(false);
  await expect(visualDiff(pages, '<md-divider></md-divider>')).rejects.toThrow(/font is not loaded/);
});

test('a Google Fonts link for Material Symbols Outlined gets the pinned font; other families get nothing', async ({ openPair }) => {
  const pages = await openPair(pair);
  await pages.reference.evaluate(dropDeclaredFace);
  await pages.reference.evaluate(linkGoogleFonts, 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL@20..48,100..700,0..1');
  expect(await pages.reference.evaluate(iconFontReady)).toBe(true);
  const { icon, fallback } = await pages.reference.evaluate(widths, 'settings');
  expect(icon).toBeLessThan(fallback / 2);
  expect(icon).toBeCloseTo(24, 1);
  await pages.candidate.evaluate(dropDeclaredFace);
  await pages.candidate.evaluate(linkGoogleFonts, 'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL@20..48,100..700,0..1');
  expect(await pages.candidate.evaluate(iconFontReady)).toBe(false);
});

test('a capture waits for the stage\'s font stylesheets, so the font check sees the faces they declare', async ({ context, openPair }) => {
  // The Google Fonts stylesheet arrives late: its Material Symbols Outlined face must still be loaded when the capture is.
  const late = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL@20..48,100..700,0..1&late=1';
  let answered = 0;
  await context.route(late, async route => {
    await new Promise(resolve => setTimeout(resolve, 750));
    answered++;
    return route.fulfill({ status: 200, contentType: 'text/css', body: googleFontsCss(late),
      headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
  });
  const pages = await openPair(pair);
  await captureStage(pages.reference, `<link href="${late}" rel="stylesheet"><md-divider></md-divider>`);
  // The capture waited for the stylesheet (without the wait it is answered only after the capture), and the font is ready
  // with the faces it declared.
  expect(answered, 'the late stylesheet was answered before the capture finished').toBe(1);
  expect(await pages.reference.evaluate(iconFontReady)).toBe(true);
});

test('no harness request leaves the harness origin and the routed Google Fonts stylesheet', async ({ context, openPair }) => {
  const hosts = new Set();
  context.on('request', request => hosts.add(new URL(request.url()).host));
  const pages = await openPair(pair);
  await pages.reference.evaluate(linkGoogleFonts, 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined');
  await visualDiff(pages, '<md-divider></md-divider>');
  expect([...hosts].sort()).toEqual(['fonts.googleapis.com', new URL(ORIGIN).host]);
});
