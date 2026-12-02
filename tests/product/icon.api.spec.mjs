// md-icon, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in the
// same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './icon.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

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

test('md-icon is defined as the MdIcon exported by icon/icon.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-icon') === module.MdIcon,
        instance: document.createElement('md-icon') instanceof module.MdIcon };
    }, url);
    expect(result).toEqual({ exports: ['MdIcon'], defined: true, instance: true });
  }
});

test('md-icon renders an open shadow root holding one default slot, and adds only aria-hidden to its host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon>settings</md-icon>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const slots = [...el.shadowRoot.children].map(c => [c.localName, c.getAttribute('name')]);
    return { mode: el.shadowRoot?.mode, slots, text: el.shadowRoot?.textContent, attributes: el.getAttributeNames(),
      role: el.getAttribute('role'), tabIndex: el.tabIndex, assigned: el.shadowRoot.querySelector('slot').assignedNodes().length };
  }, { mode: 'open', slots: [['slot', null]], text: '', attributes: ['aria-hidden'], role: null, tabIndex: -1, assigned: 1 });
});

test('quirk: md-icon sets aria-hidden="true" when it connects, before its first render, and not before', async ({ openPair }) => {
  await same(openPair, async stage => {
    const el = document.createElement('md-icon');
    const seen = [el.getAttribute('aria-hidden')];
    stage.append(el);
    // Synchronously on connection, before the element has rendered.
    seen.push(el.getAttribute('aria-hidden'), el.hasUpdated);
    await el.updateComplete;
    seen.push(el.getAttribute('aria-hidden'));
    return seen;
  }, [null, 'true', false, 'true']);
});

test('quirk: md-icon connected with aria-hidden="false" removes the attribute instead of keeping it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon aria-hidden="false">settings</md-icon>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    return { has: el.hasAttribute('aria-hidden'), ariaHidden: el.ariaHidden ?? null };
  }, { has: false, ariaHidden: null });
});

test('quirk: md-icon overrides any other aria-hidden value with "true" when it connects', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const value of ['', 'FALSE', 'False', 'no', 'true', 'undefined']) {
      stage.innerHTML = `<md-icon aria-hidden="${value}"></md-icon>`;
      await stage.firstElementChild.updateComplete;
      seen.push(stage.firstElementChild.getAttribute('aria-hidden'));
    }
    return seen;
  }, ['true', 'true', 'true', 'true', 'true', 'true']);
});

test('quirk: aria-hidden changed after connection stays until the next connection, which applies the rule again', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon></md-icon>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    // Set while connected: kept, the element does not observe the attribute.
    el.setAttribute('aria-hidden', 'false');
    await el.updateComplete;
    seen.push(el.getAttribute('aria-hidden'));
    // Reconnected with "false": removed.
    el.remove();
    stage.append(el);
    seen.push(el.getAttribute('aria-hidden'));
    // Removed while connected: stays removed; reconnected without it: "true" again.
    el.removeAttribute('aria-hidden');
    seen.push(el.getAttribute('aria-hidden'));
    el.remove();
    stage.append(el);
    seen.push(el.getAttribute('aria-hidden'));
    // Set to another value while disconnected: overridden on connection.
    el.remove();
    el.setAttribute('aria-hidden', 'maybe');
    stage.append(el);
    seen.push(el.getAttribute('aria-hidden'));
    return seen;
  }, ['false', null, null, 'true', 'true']);
});

test('quirk: aria-hidden set as the ariaHidden property before connection follows the same rule', async ({ openPair }) => {
  await same(openPair, async stage => {
    const a = document.createElement('md-icon');
    a.ariaHidden = 'false';
    const b = document.createElement('md-icon');
    b.ariaHidden = 'nope';
    stage.append(a, b);
    await Promise.all([a.updateComplete, b.updateComplete]);
    return [a.getAttribute('aria-hidden'), b.getAttribute('aria-hidden')];
  }, [null, 'true']);
});

test('quirk: an aria-label or role on the host does not stop md-icon hiding itself', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon aria-label="settings">settings</md-icon>'
      + '<md-icon role="img" aria-label="home">home</md-icon>'
      + '<md-icon aria-label="send" aria-hidden="false">send</md-icon>';
    const icons = [...stage.children];
    await Promise.all(icons.map(i => i.updateComplete));
    return icons.map(i => [i.getAttribute('aria-label'), i.getAttribute('role'), i.getAttribute('aria-hidden')]);
  }, [['settings', null, 'true'], ['home', 'img', 'true'], ['send', null, null]]);
});

test('md-icon has no public properties of its own: ligature text, code points and svg children are plain content', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon>settings</md-icon><md-icon>&#xe834;</md-icon><md-icon><svg viewBox="0 0 48 48"></svg></md-icon>';
    const icons = [...stage.children];
    await Promise.all(icons.map(i => i.updateComplete));
    const own = Object.getOwnPropertyNames(customElements.get('md-icon').prototype).sort();
    return { own, text: icons.map(i => i.textContent), svg: icons[2].firstElementChild.localName };
  }, { own: ['constructor'], text: ['settings', '\ue834', ''], svg: 'svg' });
});

test('md-icon is 24px square by default, follows --md-icon-size, and clips its content', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon>a_very_long_ligature_name</md-icon><md-icon style="--md-icon-size: 40px">x</md-icon>';
    const [a, b] = stage.children;
    await Promise.all([a.updateComplete, b.updateComplete]);
    const box = el => { const r = el.getBoundingClientRect(); return [r.width, r.height]; };
    const cs = getComputedStyle(a);
    return { a: box(a), b: box(b), fontSize: [cs.fontSize, getComputedStyle(b).fontSize], overflow: cs.overflow,
      display: cs.display, whiteSpace: cs.whiteSpace, userSelect: cs.userSelect ?? cs.webkitUserSelect, flexShrink: cs.flexShrink };
  }, { a: [24, 24], b: [40, 40], fontSize: ['24px', '40px'], overflow: 'hidden', display: 'inline-flex',
    whiteSpace: 'nowrap', userSelect: 'none', flexShrink: '0' });
});

test('md-icon inherits colour and font-variation-settings from its parent', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.style.color = 'rgb(1, 2, 3)';
    stage.style.fontVariationSettings = '"FILL" 1';
    stage.innerHTML = '<md-icon>settings</md-icon>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const cs = getComputedStyle(el);
    return [cs.color, cs.fontVariationSettings, cs.fontWeight, cs.fontStyle];
  }, ['rgb(1, 2, 3)', '"FILL" 1', '400', 'normal']);
});

test('quirk: a slotted svg is filled with the current colour and stretched to the icon, and so is any slotted element', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.style.color = 'rgb(4, 5, 6)';
    stage.innerHTML = '<md-icon style="--md-icon-size: 32px"><svg viewBox="0 0 48 48"><path d="M0 0h48v48H0z"/></svg></md-icon>'
      + '<md-icon style="--md-icon-size: 32px"><span>&#xe88a;</span></md-icon>';
    const [a, b] = stage.children;
    await Promise.all([a.updateComplete, b.updateComplete]);
    const svg = a.firstElementChild;
    const span = b.firstElementChild;
    const box = el => { const r = el.getBoundingClientRect(); return [r.width, r.height]; };
    return { fill: getComputedStyle(svg).fill, svg: box(svg), span: box(span), spanFill: getComputedStyle(span).fill };
  }, { fill: 'rgb(4, 5, 6)', svg: [32, 32], span: [32, 32], spanFill: 'rgb(0, 0, 0)' });
});

test('quirk: an svg\'s own fill attribute loses to the slotted fill; an inline style wins', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.style.color = 'rgb(4, 5, 6)';
    stage.innerHTML = '<md-icon><svg fill="red" viewBox="0 0 48 48"></svg></md-icon>'
      + '<md-icon><svg style="fill: rgb(7, 8, 9)" viewBox="0 0 48 48"></svg></md-icon>';
    await Promise.all([...stage.children].map(i => i.updateComplete));
    return [...stage.children].map(i => getComputedStyle(i.firstElementChild).fill);
  }, ['rgb(4, 5, 6)', 'rgb(7, 8, 9)']);
});

test('md-icon dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-icon>settings</md-icon>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [el.dir, el.getAttribute('dir'), getComputedStyle(el).direction];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), getComputedStyle(el).direction);
    el.removeAttribute('dir');
    await el.updateComplete;
    seen.push(el.dir, el.hasAttribute('dir'));
    return seen;
  }, ['', null, 'rtl', 'ltr', 'ltr', 'ltr', '', false]);
});

test('md-icon dispatches no event when it connects and first renders', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'slotchange', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-icon>settings</md-icon>';
    await stage.firstElementChild.updateComplete;
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('md-icon is not focusable unless given a tabindex, and then takes focus as the docs page\'s examples do', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<button>before</button><md-icon>settings</md-icon><md-icon tabindex="0">home</md-icon>';
    const [, plain, focusable] = stage.children;
    await Promise.all([plain.updateComplete, focusable.updateComplete]);
    plain.focus();
    const plainFocused = document.activeElement === plain;
    focusable.focus();
    return { plainFocused, focusableFocused: document.activeElement === focusable, tabIndex: [plain.tabIndex, focusable.tabIndex] };
  }, { plainFocused: false, focusableFocused: true, tabIndex: [-1, 0] });
});

test('quirk: the hidden attribute does not hide md-icon (its display: inline-flex wins over the UA rule)', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon hidden>settings</md-icon>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const box = el.getBoundingClientRect();
    return { hidden: el.hidden, display: getComputedStyle(el).display, width: box.width, height: box.height };
  }, { hidden: true, display: 'inline-flex', width: 24, height: 24 });
});

test('MdIcon.styles is one stylesheet with @material/web\'s rules', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => {
    const El = customElements.get('md-icon');
    const sheet = El.styles[0];
    return { array: Array.isArray(El.styles), length: El.styles.length, css: sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('') };
  });
  expect(reference).toMatchObject({ array: true, length: 1 });
  expect(candidate).toEqual(reference);
});

// Substance rules: registration never throws (an earlier definition of md-icon wins), and icon/class.js defines nothing.
test('Substance: importing icon/icon.js when md-icon is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-icon');
    const module = await import(url);
    return { kept: customElements.get('md-icon') === before, differs: module.MdIcon !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: icon/class.js exports MdIcon and defines no element', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module), defined: customElements.get('md-icon') ?? null, named: module.MdIcon.name };
  }, substanceUrl('icon/class'));
  expect(result).toEqual({ exports: ['MdIcon'], defined: null, named: 'MdIcon' });
});
