// md-fab and md-branded-fab, public API and quirks: every check runs the same page code against @material/web 2.5.0 and
// Substance in the same engine and run, and expects the same, stated result from both. The registration checks at the end
// cover the Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { both as entriesOfBoth, entries } from './fab.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entriesOfBoth.material, candidate: entriesOfBoth.substance };
const FABS = [['md-fab', 'MdFab', 'fab'], ['md-branded-fab', 'MdBrandedFab', 'branded-fab']];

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

for (const [tag, name, variant] of FABS) {
  test(`${tag} is defined as the ${name} exported by fab/${variant}.js`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const [page, url] of [[pages.reference, entries[variant].material], [pages.candidate, entries[variant].substance]]) {
      const result = await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: Boolean(El.formAssociated),
          delegatesFocus: El.shadowRootOptions.delegatesFocus, mode: El.shadowRootOptions.mode };
      }, { url, tag, name });
      expect(result).toEqual({ exports: [name], defined: true, instance: true, formAssociated: false, delegatesFocus: true, mode: 'open' });
    }
  });

  test(`${tag} renders @material/web's shadow tree`, async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tag) => {
      const shape = node => node.nodeType === 1
        ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
        : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
      const out = [];
      for (const markup of [`<${tag}></${tag}>`, `<${tag} label="Add" lowered></${tag}>`,
        `<${tag} size="small" variant="primary" aria-label="Add"><i slot="icon"></i></${tag}>`,
        `<${tag} size="large" variant="tertiary"><i slot="icon"></i></${tag}>`, `<${tag} size="large" label="Add"></${tag}>`]) {
        stage.innerHTML = markup;
        const el = stage.firstElementChild;
        await el.updateComplete;
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
        await el.updateComplete;
        out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort() });
      }
      return out;
    }, tag);
    expect(reference[0].shadow.length).toBeGreaterThan(0);
    expect(candidate).toEqual(reference);
  });

  test(`${tag} properties have @material/web's defaults and reflect as it does`, async ({ openPair }) => {
    await same(openPair, async (stage, tag) => {
      const make = async () => {
        stage.innerHTML = `<${tag}></${tag}>`;
        await stage.firstElementChild.updateComplete;
        return stage.firstElementChild;
      };
      const el = await make();
      const defaults = Object.fromEntries(['variant', 'size', 'label', 'lowered'].map(p => [p, el[p]]));
      const initialAttributes = el.getAttributeNames();
      const reflected = {};
      for (const [p, v] of [['variant', 'primary'], ['size', 'large'], ['label', 'L'], ['lowered', true]]) {
        const fresh = await make();
        fresh[p] = v;
        await fresh.updateComplete;
        reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
      }
      const fromAttribute = {};
      for (const [a, value] of [['variant', 'secondary'], ['size', 'small'], ['label', 'L'], ['lowered', '']]) {
        const fresh = await make();
        fresh.setAttribute(a, value);
        fromAttribute[a] = fresh[a];
        fresh.removeAttribute(a);
        fromAttribute[`${a} removed`] = fresh[a];
      }
      return { defaults, initialAttributes, reflected, fromAttribute };
    }, {
      defaults: { variant: 'surface', size: 'medium', label: '', lowered: false },
      // size reflects, and is written on the first render.
      initialAttributes: ['size'],
      reflected: { variant: [], size: [], label: [], lowered: [] },
      // Quirk: removing the size, variant or label attribute sets the property to null rather than back to its default.
      fromAttribute: { variant: 'secondary', 'variant removed': null, size: 'small', 'size removed': null, label: 'L',
        'label removed': null, lowered: true, 'lowered removed': false },
    }, tag);
  });
}

test('the classes each FAB renders: its size, colour and extension, as @material/web sets them', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const tag of ['md-fab', 'md-branded-fab']) {
      for (const attrs of ['', ' size="small"', ' size="large"', ' variant="primary"', ' variant="secondary"', ' variant="tertiary"',
        ' lowered', ' label="L" size="large"', ' label="L" variant="tertiary"']) {
        stage.innerHTML = `<${tag}${attrs}></${tag}>`;
        const el = stage.firstElementChild;
        await el.updateComplete;
        out[`${tag}${attrs}`] = el.shadowRoot.querySelector('button').className.trim().split(/\s+/).sort().join(' ');
      }
    }
    return out;
  }, {
    'md-fab': 'fab',
    'md-fab size="small"': 'fab small',
    'md-fab size="large"': 'fab large',
    'md-fab variant="primary"': 'fab primary',
    'md-fab variant="secondary"': 'fab secondary',
    'md-fab variant="tertiary"': 'fab tertiary',
    'md-fab lowered': 'fab lowered',
    // An extended FAB has no size class.
    'md-fab label="L" size="large"': 'extended fab',
    'md-fab label="L" variant="tertiary"': 'extended fab tertiary',
    // Quirks: a branded FAB has no small size and no colour variant; it renders medium and surface instead.
    'md-branded-fab': 'fab',
    'md-branded-fab size="small"': 'fab',
    'md-branded-fab size="large"': 'fab large',
    'md-branded-fab variant="primary"': 'fab',
    'md-branded-fab variant="secondary"': 'fab',
    'md-branded-fab variant="tertiary"': 'fab',
    'md-branded-fab lowered': 'fab lowered',
    'md-branded-fab label="L" size="large"': 'extended fab',
    'md-branded-fab label="L" variant="tertiary"': 'extended fab',
  });
});

test('the icon slot is hidden from assistive technology when the FAB has a label or an aria-label', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' label="Add"', ' aria-label="Add"', ' label="Add" aria-label="Add item"']) {
      stage.innerHTML = `<md-fab${attrs}><i slot="icon"></i></md-fab>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => setTimeout(resolve));
      await el.updateComplete;
      const button = el.shadowRoot.querySelector('button');
      out[attrs.trim() || 'none'] = [el.shadowRoot.querySelector('slot[name=icon]').getAttribute('aria-hidden'),
        button.getAttribute('aria-label'), el.shadowRoot.querySelector('.label')?.textContent ?? null];
    }
    return out;
  }, {
    none: [null, null, null],
    'label="Add"': ['true', null, 'Add'],
    'aria-label="Add"': ['true', 'Add', null],
    'label="Add" aria-label="Add item"': ['true', 'Add item', 'Add'],
  });
});

test('ARIA on the host is delegated to the inner button and moved to data-aria-* attributes on the host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-fab aria-label="Add" aria-haspopup="menu" aria-expanded="true"></md-fab>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    await el.updateComplete;
    const inner = el.shadowRoot.querySelector('button');
    return { host: el.getAttributeNames().sort(), role: el.getAttribute('role'), ariaLabel: el.ariaLabel,
      inner: ['aria-label', 'aria-haspopup', 'aria-expanded'].map(a => inner.getAttribute(a)) };
  }, { host: ['data-aria-expanded', 'data-aria-haspopup', 'data-aria-label', 'size'], role: null, ariaLabel: 'Add',
    // Quirk: a FAB delegates aria-label only; the other ARIA attributes move to data-aria-* and reach no element.
    inner: ['Add', null, null] });
});

test('click() on the host dispatches one click, and focus() and blur() move focus to and from the inner button', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-fab label="Add"></md-fab><md-branded-fab label="Add"></md-branded-fab>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    const out = [];
    for (const el of stage.children) {
      const seen = [];
      stage.addEventListener('click', e => seen.push(e.target.localName));
      el.click();
      el.focus();
      const focused = [document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null];
      el.blur();
      out.push([seen.length, ...focused, document.activeElement === el]);
    }
    return out;
  }, [[1, true, 'button', false], [1, true, 'button', false]]);
});

// Enter and Space with real key input on the focused FAB, in both pages: the inner button clicks, and the click reaches
// the host. A FAB is not a form control: in a form it neither submits nor resets it.
test('Enter and Space activate a focused FAB with one click, and it does not submit its form', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    for (const key of ['Enter', 'Space']) {
      await page.evaluate(async () => {
        await window.harnessReady;
        const stage = document.createElement('div');
        document.body.replaceChildren(stage);
        stage.innerHTML = '<form><md-fab label="Add"></md-fab></form>';
        const form = stage.firstElementChild;
        const el = form.querySelector('md-fab');
        await el.updateComplete;
        window.seen = [];
        el.addEventListener('click', e => window.seen.push(`click ${e.target.localName}`));
        form.addEventListener('submit', e => {
          e.preventDefault();
          window.seen.push('submit');
        });
        el.focus();
      });
      await page.keyboard.press(key);
      await expect.poll(() => page.evaluate(() => window.seen), { message: `${label}: ${key}` }).toEqual(['click md-fab']);
    }
  }
});

test('the FABs dispatch no event of their own when they connect and first render', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-fab></md-fab><md-branded-fab label="L"></md-branded-fab>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('the FAB classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => ['md-fab', 'md-branded-fab'].map(tag => customElements.get(tag).styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })));
  expect(reference.map(s => s.length)).toEqual([3, 3]);
  expect(candidate).toEqual(reference);
});

test('the FABs\' dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-fab label="Add"><i slot="icon"></i></md-fab>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const button = () => getComputedStyle(el.shadowRoot.querySelector('button'));
    const seen = [el.dir, el.getAttribute('dir'), button().paddingRight, button().paddingLeft];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), button().paddingRight, button().paddingLeft);
    return seen;
  }, ['', null, '16px', '20px', 'ltr', 'ltr', '20px', '16px']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode a FAB draws a ButtonText border and an extended FAB narrows its padding, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-fab></md-fab><md-branded-fab label="Add"></md-branded-fab>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const fab = getComputedStyle(el.shadowRoot.querySelector('.fab'));
        return [fab.borderTopStyle, fab.borderTopWidth, fab.paddingInlineStart, fab.paddingInlineEnd];
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(reference.parts.map(p => p[0])).toEqual(['solid', 'solid']);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and fab/class.js defines no FAB.
test('Substance: importing a FAB module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entriesOfBoth.material, candidate: entriesOfBoth.material });
  const result = await pages.candidate.evaluate(async fabs => {
    const out = [];
    for (const [tag, url] of fabs) {
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, FABS.map(([tag, , variant]) => [tag, entries[variant].substance]));
  expect(result).toEqual([{ kept: true, differs: true }, { kept: true, differs: true }]);
});

test('Substance: fab/class.js exports the two classes and defines no FAB', async ({ openPair }) => {
  const pages = await openPair({ reference: entriesOfBoth.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: ['md-fab', 'md-branded-fab'].filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, substanceUrl('fab/class'));
  expect(result).toEqual({ exports: ['MdBrandedFab', 'MdFab'], defined: [], named: [true, true] });
});
