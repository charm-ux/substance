// md-divider, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in
// the same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './divider.diff.mjs';
import { expect, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };

// Runs `fn(stage, arg)` in a fresh stage in both pages and returns [reference, candidate].
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  const run = page => page.evaluate(async ({ source, arg }) => {
    await window.harnessReady;
    const stage = document.createElement('div');
    document.body.replaceChildren(stage);
    return new Function('stage', 'arg', `return (${source})(stage, arg);`)(stage, arg);
  }, { source: fn.toString(), arg });
  return [await run(pages.reference), await run(pages.candidate)];
}

async function same(openPair, fn, expected, arg) {
  const [reference, candidate] = await both(openPair, fn, arg);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

test('md-divider is defined as the MdDivider exported by divider/divider.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-divider') === module.MdDivider,
        instance: document.createElement('md-divider') instanceof module.MdDivider };
    }, url);
    expect(result).toEqual({ exports: ['MdDivider'], defined: true, instance: true });
  }
});

test('md-divider properties default to false and reflect nothing until set', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-divider></md-divider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    return { inset: el.inset, insetStart: el.insetStart, insetEnd: el.insetEnd, attributes: el.getAttributeNames() };
  }, { inset: false, insetStart: false, insetEnd: false, attributes: [] });
});

for (const [property, attribute] of [['inset', 'inset'], ['insetStart', 'inset-start'], ['insetEnd', 'inset-end']]) {
  test(`md-divider ${property} reflects to the ${attribute} attribute and back`, async ({ openPair }) => {
    await same(openPair, async (stage, { property, attribute }) => {
      stage.innerHTML = '<md-divider></md-divider>';
      const el = stage.firstElementChild;
      const seen = [];
      el[property] = true;
      await el.updateComplete;
      seen.push(el.getAttribute(attribute));
      el[property] = false;
      await el.updateComplete;
      seen.push(el.getAttribute(attribute));
      el.setAttribute(attribute, '');
      seen.push(el[property]);
      el.removeAttribute(attribute);
      seen.push(el[property]);
      // Any attribute value, even "false", is true (a boolean attribute).
      el.setAttribute(attribute, 'false');
      seen.push(el[property]);
      return seen;
    }, ['', null, true, false, true], { property, attribute });
  });
}

test('md-divider renders an open, empty shadow root and adds nothing to its host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-divider inset role="separator"></md-divider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    return { mode: el.shadowRoot?.mode, children: el.shadowRoot?.children.length, text: el.shadowRoot?.textContent,
      attributes: el.getAttributeNames().sort(), role: el.getAttribute('role'), tabIndex: el.tabIndex };
  }, { mode: 'open', children: 0, text: '', attributes: ['inset', 'role'], role: 'separator', tabIndex: -1 });
});

test('md-divider dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-divider inset-start></md-divider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [el.dir, el.getAttribute('dir'), getComputedStyle(el).paddingRight];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), getComputedStyle(el).paddingLeft);
    el.removeAttribute('dir');
    await el.updateComplete;
    seen.push(el.dir, el.hasAttribute('dir'));
    return seen;
  }, ['', null, '16px', 'ltr', 'ltr', '16px', '', false]);
});

test('md-divider dispatches no event when it connects and first renders', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'slotchange', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-divider></md-divider>';
    await stage.firstElementChild.updateComplete;
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('quirk: the hidden attribute does not hide md-divider (its display: flex wins over the UA rule)', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.style.width = '200px';
    stage.innerHTML = '<md-divider hidden></md-divider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const box = el.getBoundingClientRect();
    return { hidden: el.hidden, display: getComputedStyle(el).display, width: box.width, height: box.height };
  }, { hidden: true, display: 'flex', width: 200, height: 1 });
});

test('quirk: inset with inset-start and inset-end pads 16px on each side once, inside the full width', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.style.width = '200px';
    stage.innerHTML = '<md-divider inset inset-start inset-end></md-divider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const cs = getComputedStyle(el);
    return [cs.paddingInlineStart, cs.paddingInlineEnd, cs.boxSizing, el.getBoundingClientRect().width];
  }, ['16px', '16px', 'border-box', 200]);
});

test('MdDivider.styles is one stylesheet with @material/web\'s rules', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => {
    const El = customElements.get('md-divider');
    const sheet = El.styles[0];
    return { array: Array.isArray(El.styles), length: El.styles.length, css: sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('') };
  });
  expect(reference).toMatchObject({ array: true, length: 1 });
  expect(candidate).toEqual(reference);
});

test.describe('forced colours', () => {
  // A context option, so every page of the pair (both libraries) renders with forced colours. The test asserts the media
  // query matches in both pages, so an engine that cannot emulate forced colours fails here instead of comparing two
  // ordinary renderings.
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode md-divider draws its line in CanvasText, not its colour token, as @material/web does', async ({ openPair }) => {
    const pages = await openPair(pair);
    const read = p => p.evaluate(async () => {
      await window.harnessReady;
      document.body.innerHTML = '<md-divider style="--md-divider-color: rgb(1, 2, 3)"></md-divider><span>x</span>';
      const el = document.body.firstElementChild;
      await el.updateComplete;
      const probe = document.createElement('div');
      probe.style.backgroundColor = 'CanvasText';
      document.body.append(probe);
      return { matches: matchMedia('(forced-colors: active)').matches, line: getComputedStyle(el, '::before').backgroundColor,
        canvasText: getComputedStyle(probe).backgroundColor };
    });
    const reference = await read(pages.reference);
    const candidate = await read(pages.candidate);
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(reference.line).not.toBe('rgb(1, 2, 3)');
    expect(reference.line).toBe(reference.canvasText);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition of md-divider wins), and divider/class.js defines
// nothing.
test('Substance: importing divider/divider.js when md-divider is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-divider');
    const module = await import(url);
    return { kept: customElements.get('md-divider') === before, differs: module.MdDivider !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: divider/class.js exports MdDivider and defines no element', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async () => {
    const module = await import('/lib/substance/divider/class.js');
    return { exports: Object.keys(module), defined: customElements.get('md-divider') ?? null, named: module.MdDivider.name };
  });
  expect(result).toEqual({ exports: ['MdDivider'], defined: null, named: 'MdDivider' });
});

// A throwaway probe of the failure report upload, never merged: this test fails on purpose.
test('probe: deliberately failing check of a long token name', async ({ page }) => {
  console.log('probe stdout', process.cwd());
  await page.setContent('<div style="--md-divider-probe-deliberately-long-token-name: 3px"></div>');
  const value = await page.evaluate(() => getComputedStyle(document.querySelector('div')).getPropertyValue('--md-divider-probe-deliberately-long-token-name'));
  expect(value, '--md-divider-probe-deliberately-long-token-name').toBe('4px');
});
