// The four icon button tags, public API and quirks: every check runs the same page code against @material/web 2.5.0 and
// Substance in the same engine and run, and expects the same, stated result from both. The registration checks at the end
// cover the Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries, VARIANTS } from './icon-button.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const CLASSES = {
  'icon-button': 'MdIconButton', 'filled-icon-button': 'MdFilledIconButton',
  'filled-tonal-icon-button': 'MdFilledTonalIconButton', 'outlined-icon-button': 'MdOutlinedIconButton',
};
const TAGS = VARIANTS.map(v => `md-${v}`);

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

for (const [i, variant] of VARIANTS.entries()) {
  const tag = `md-${variant}`;
  const name = CLASSES[variant];

  test(`${tag} is defined as the ${name} exported by iconbutton/${variant}.js`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const [page, url] of [[pages.reference, entries.material[i]], [pages.candidate, entries.substance[i]]]) {
      const result = await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: El.formAssociated,
          delegatesFocus: El.shadowRootOptions.delegatesFocus, mode: El.shadowRootOptions.mode };
      }, { url, tag, name });
      expect(result).toEqual({ exports: [name], defined: true, instance: true, formAssociated: true, delegatesFocus: true, mode: 'open' });
    }
  });

  test(`${tag} renders @material/web's shadow tree`, async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tag) => {
      const shape = node => node.nodeType === 1
        ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
        : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
      const out = [];
      for (const [markup, dir] of [[`<${tag}><i>a</i></${tag}>`], [`<${tag} href="https://example.test/" target="_blank" download="f"><i>a</i></${tag}>`],
        [`<${tag} toggle aria-label="Off" aria-label-selected="On"><i>a</i><i slot="selected">b</i></${tag}>`],
        [`<${tag} toggle selected disabled aria-label="Off" aria-label-selected="On"><i>a</i><i slot="selected">b</i></${tag}>`],
        [`<${tag} soft-disabled aria-haspopup="menu" aria-expanded="true"><i>a</i></${tag}>`],
        [`<${tag} flip-icon-in-rtl><i>a</i></${tag}>`, 'rtl']]) {
        stage.dir = dir ?? '';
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
}

// The rest of the behaviour lives in the shared IconButton base, so it is checked on md-icon-button (and on the other
// variants where they differ: only their styles and render classes do).
test('md-icon-button properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async () => {
      stage.innerHTML = '<md-icon-button></md-icon-button>';
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    const el = await make();
    const defaults = {};
    for (const p of ['disabled', 'softDisabled', 'flipIconInRtl', 'href', 'download', 'target', 'ariaLabelSelected', 'toggle',
      'selected', 'type', 'value', 'name', 'form']) {
      defaults[p] = el[p] ?? null;
    }
    const initialAttributes = el.getAttributeNames();
    // The attributes each property writes when set on a fresh element.
    const reflected = {};
    for (const [p, v] of [['disabled', true], ['softDisabled', true], ['flipIconInRtl', true], ['href', 'x'], ['download', 'd'],
      ['target', '_blank'], ['ariaLabelSelected', 'S'], ['toggle', true], ['selected', true], ['type', 'button'], ['value', 'v'],
      ['name', 'n']]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
    }
    const fromAttribute = {};
    for (const [a, p] of [['soft-disabled', 'softDisabled'], ['flip-icon-in-rtl', 'flipIconInRtl'], ['disabled', 'disabled'],
      ['toggle', 'toggle'], ['selected', 'selected'], ['aria-label-selected', 'ariaLabelSelected'], ['type', 'type'],
      ['value', 'value'], ['name', 'name'], ['href', 'href'], ['target', 'target'], ['download', 'download']]) {
      const fresh = await make();
      fresh.setAttribute(a, 'false');
      fromAttribute[a] = fresh[p];
      fresh.removeAttribute(a);
      fromAttribute[`${a} removed`] = fresh[p];
    }
    return { defaults, initialAttributes, reflected, fromAttribute };
  }, {
    defaults: { disabled: false, softDisabled: false, flipIconInRtl: false, href: '', download: '', target: '',
      ariaLabelSelected: '', toggle: false, selected: false, type: 'submit', value: '', name: '', form: null },
    // Quirk: the value attribute is written on the first render, empty.
    initialAttributes: ['value'],
    reflected: {
      disabled: ['disabled='], softDisabled: ['soft-disabled='], flipIconInRtl: [], href: [], download: [], target: [],
      ariaLabelSelected: [], toggle: [], selected: ['selected='], type: [], value: [], name: ['name=n'],
    },
    // Quirks: type takes any string unchecked, and removing the type, value, href, target, download or aria-label-selected
    // attribute sets the property to null rather than back to its default (name, read from the attribute, goes back to '').
    fromAttribute: {
      'soft-disabled': true, 'soft-disabled removed': false, 'flip-icon-in-rtl': true, 'flip-icon-in-rtl removed': false,
      disabled: true, 'disabled removed': false, toggle: true, 'toggle removed': false, selected: true, 'selected removed': false,
      'aria-label-selected': 'false', 'aria-label-selected removed': null, type: 'false', 'type removed': null,
      value: 'false', 'value removed': null, name: 'false', 'name removed': '', href: 'false', 'href removed': null,
      target: 'false', 'target removed': null, download: 'false', 'download removed': null,
    },
  });
});

test('the icon buttons dispatch input and change when a toggle button is clicked', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = {};
    for (const tag of tags) {
      stage.innerHTML = `<${tag} toggle><i>a</i><i slot="selected">b</i></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const seen = [];
      for (const type of ['input', 'change']) {
        // Listened on the document, so whether each one bubbles out of the stage and composes is seen.
        const listener = e => {
          if (e.target !== el) return;
          seen.push([e.type, e.constructor.name, e.bubbles, e.composed, e.cancelable, el.selected]);
        };
        document.addEventListener(type, listener);
        stage.addEventListener('removed', () => document.removeEventListener(type, listener), { once: true });
      }
      el.click();
      await el.updateComplete;
      el.click();
      await el.updateComplete;
      out[tag] = { seen, selected: el.selected, pressed: el.shadowRoot.querySelector('button').getAttribute('aria-pressed') };
      stage.dispatchEvent(new Event('removed'));
    }
    return out;
  }, Object.fromEntries(TAGS.map(tag => [tag, {
    seen: [['input', 'InputEvent', true, true, false, true], ['change', 'Event', true, false, false, true],
      ['input', 'InputEvent', true, true, false, false], ['change', 'Event', true, false, false, false]],
    selected: false, pressed: 'false',
  }])), TAGS);
});

test('a toggle button does not toggle when not a toggle, disabled, soft-disabled, or when its click is cancelled', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const [label, attrs, cancel] of [['not toggle', '', false], ['disabled', ' toggle disabled', false],
      ['soft-disabled', ' toggle soft-disabled', false], ['cancelled', ' toggle', true], ['enabled', ' toggle', false]]) {
      stage.innerHTML = `<md-icon-button${attrs}><i>a</i></md-icon-button>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const seen = [];
      for (const type of ['input', 'change']) el.addEventListener(type, e => seen.push(e.type));
      if (cancel) el.addEventListener('click', e => e.preventDefault());
      el.click();
      await el.updateComplete;
      out[label] = { selected: el.selected, seen };
    }
    return out;
  }, {
    'not toggle': { selected: false, seen: [] }, disabled: { selected: false, seen: [] }, 'soft-disabled': { selected: false, seen: [] },
    cancelled: { selected: false, seen: [] }, enabled: { selected: true, seen: ['input', 'change'] },
  });
});

test('a click listener that flips selected itself does not flip it twice: the button sets the inverse of what it saw', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon-button toggle><i>a</i></md-icon-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    el.addEventListener('click', () => { el.selected = !el.selected; });
    el.click();
    const first = el.selected;
    el.click();
    return [first, el.selected];
  }, [true, false]);
});

test('a toggle button shows its selected icon when selected, or its default icon when it has none', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const markup of ['<md-icon-button toggle><i>a</i><i slot="selected">b</i></md-icon-button>',
      '<md-icon-button toggle selected><i>a</i><i slot="selected">b</i></md-icon-button>',
      '<md-icon-button toggle selected><i>a</i></md-icon-button>', '<md-icon-button selected><i>a</i><i slot="selected">b</i></md-icon-button>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const shown = [...el.shadowRoot.querySelectorAll('.icon')].flatMap(span => {
        const slot = span.querySelector('slot');
        return [`${span.className}: ${slot.assignedElements({ flatten: true }).map(e => e.textContent).join('')}`];
      });
      out.push({ shown, classes: el.shadowRoot.querySelector('.icon-button').className.trim().split(/\s+/).sort(),
        pressed: el.shadowRoot.querySelector('button').getAttribute('aria-pressed') });
    }
    return out;
  }, [
    { shown: ['icon: a'], classes: ['icon-button', 'standard'], pressed: 'false' },
    { shown: ['icon icon--selected: b'], classes: ['icon-button', 'selected', 'standard'], pressed: 'true' },
    { shown: ['icon icon--selected: a'], classes: ['icon-button', 'selected', 'standard'], pressed: 'true' },
    // Quirk: selected without toggle still shows the selected icon, but neither styles as selected nor sets aria-pressed.
    { shown: ['icon icon--selected: b'], classes: ['icon-button', 'standard'], pressed: null },
  ]);
});

test('the filled and tonal icon buttons add their toggle class to a toggle button; the others do not', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = {};
    for (const tag of tags) {
      stage.innerHTML = `<${tag}></${tag}><${tag} toggle></${tag}>`;
      await Promise.all([...stage.children].map(el => el.updateComplete));
      out[tag] = [...stage.children].map(el => el.shadowRoot.querySelector('.icon-button').className.trim().split(/\s+/).sort());
    }
    return out;
  }, {
    'md-icon-button': [['icon-button', 'standard'], ['icon-button', 'standard']],
    'md-filled-icon-button': [['filled', 'icon-button'], ['filled', 'icon-button', 'toggle-filled']],
    'md-filled-tonal-icon-button': [['filled-tonal', 'icon-button'], ['filled-tonal', 'icon-button', 'toggle-filled-tonal']],
    'md-outlined-icon-button': [['icon-button', 'outlined'], ['icon-button', 'outlined']],
  }, TAGS);
});

test('aria-label-selected replaces the inner button\'s label while selected, only when aria-label is set too', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const attrs of [' aria-label="Off" aria-label-selected="On"', ' aria-label-selected="On"']) {
      stage.innerHTML = `<md-icon-button toggle${attrs}><i>a</i></md-icon-button>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => setTimeout(resolve));
      await el.updateComplete;
      const label = () => el.shadowRoot.querySelector('button').getAttribute('aria-label');
      const seen = [label()];
      el.click();
      await el.updateComplete;
      seen.push(label());
      out.push(seen);
    }
    return out;
  }, [['Off', 'On'], [null, null]]);
});

test('flip-icon-in-rtl flips the icon in a right-to-left context, read when the button connects', async ({ openPair }) => {
  await same(openPair, async stage => {
    const flipped = el => el.shadowRoot.querySelector('.icon-button').classList.contains('flip-icon');
    stage.dir = 'rtl';
    stage.innerHTML = '<md-icon-button flip-icon-in-rtl><i>a</i></md-icon-button><md-icon-button><i>a</i></md-icon-button>';
    const [el, plain] = stage.children;
    await el.updateComplete;
    await plain.updateComplete;
    const seen = [flipped(el), flipped(plain), getComputedStyle(el.shadowRoot.querySelector('.icon')).transform];
    // Quirk: the direction is read on connection only, so a change of direction later is not seen until it reconnects.
    stage.dir = 'ltr';
    el.requestUpdate();
    await el.updateComplete;
    seen.push(flipped(el));
    stage.append(el);
    await el.updateComplete;
    seen.push(flipped(el));
    return seen;
  }, [true, false, 'matrix(-1, 0, 0, 1, 0, 0)', true, false]);
});

test('click() on the host dispatches one click; a disabled button dispatches none, and a soft-disabled one stops it', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled', ' soft-disabled']) {
      stage.innerHTML = `<md-icon-button${attrs}><i>a</i></md-icon-button>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const seen = [];
      stage.addEventListener('click', e => seen.push(`${e.target.localName}:${e.defaultPrevented}`));
      el.click();
      out[attrs.trim() || 'enabled'] = seen;
    }
    return out;
  }, { enabled: ['md-icon-button:false'], disabled: [], 'soft-disabled': [] });
});

test('focus() and blur() move focus to and from the inner button; disabled is not focusable, soft-disabled is', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled', ' soft-disabled', ' href="#x"']) {
      stage.innerHTML = `<md-icon-button${attrs}><i>a</i></md-icon-button>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      el.focus();
      const focused = [document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null];
      el.blur();
      out[attrs.trim() || 'enabled'] = [...focused, document.activeElement === el];
    }
    return out;
  }, { enabled: [true, 'button', false], disabled: [false, null, false], 'soft-disabled': [true, 'button', false],
    'href="#x"': [true, 'a', false] });
});

test('an icon button submits and resets its form, sends its name and value, and type=button does nothing', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const type of ['submit', 'reset', 'button']) {
      stage.innerHTML = `<form><input name="field" value="v"><md-icon-button type="${type}" name="b" value="bv"><i>a</i></md-icon-button></form>`;
      const form = stage.firstElementChild;
      const input = form.querySelector('input');
      const el = form.querySelector('md-icon-button');
      await el.updateComplete;
      input.value = 'changed';
      const events = [];
      form.addEventListener('submit', e => {
        e.preventDefault();
        events.push(['submit', e.submitter === el, [...new FormData(form)].map(p => p.join('='))]);
      });
      form.addEventListener('reset', () => events.push(['reset']));
      el.click();
      out.push({ type, events, input: input.value, form: el.form === form });
    }
    return out;
  }, [
    { type: 'submit', events: [['submit', true, ['field=changed', 'b=bv']]], input: 'changed', form: true },
    { type: 'reset', events: [['reset']], input: 'v', form: true },
    { type: 'button', events: [], input: 'changed', form: true },
  ]);
});

test('an icon button outside its form is associated with form=<id>, and submits and resets it; an unknown id leaves it without one', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const [type, id] of [['submit', 'f'], ['reset', 'f'], ['submit', 'nope']]) {
      stage.innerHTML = `<form id="f"><input name="field" value="v"></form><md-icon-button form="${id}" type="${type}" name="b" value="bv"><i>a</i></md-icon-button>`;
      const form = stage.querySelector('form');
      const input = form.querySelector('input');
      const el = stage.querySelector('md-icon-button');
      await el.updateComplete;
      input.value = 'changed';
      const events = [];
      form.addEventListener('submit', e => {
        e.preventDefault();
        events.push(['submit', e.submitter === el, [...new FormData(form)].map(p => p.join('='))]);
      });
      form.addEventListener('reset', () => events.push(['reset']));
      el.click();
      out.push({ type, id, events, input: input.value, form: el.form === form, none: el.form === null });
    }
    return out;
  }, [
    { type: 'submit', id: 'f', events: [['submit', true, ['field=changed', 'b=bv']]], input: 'changed', form: true, none: false },
    { type: 'reset', id: 'f', events: [['reset']], input: 'v', form: true, none: false },
    { type: 'submit', id: 'nope', events: [], input: 'changed', form: false, none: true },
  ]);
});

test('quirk: a toggle button in a form both toggles and submits it, as its type defaults to submit', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><md-icon-button toggle name="b" value="bv"><i>a</i></md-icon-button></form>';
    const form = stage.firstElementChild;
    const el = form.querySelector('md-icon-button');
    await el.updateComplete;
    const seen = [];
    form.addEventListener('submit', e => { e.preventDefault(); seen.push(`submit ${[...new FormData(form)].map(p => p.join('=')).join('&')}`); });
    el.addEventListener('change', () => seen.push(`change ${el.selected}`));
    el.click();
    return seen;
  }, ['submit b=bv', 'change true']);
});

test('quirk: click() on a disabled submit icon button does not submit its form, but on a soft-disabled one it does', async ({ openPair }) => {
  // The soft-disabled click handler calls stopImmediatePropagation() before preventDefault(), and the stop already runs the
  // form submitter's after-dispatch hook, which sees the click not yet cancelled.
  await same(openPair, async stage => {
    const out = [];
    for (const attrs of [' disabled', ' soft-disabled']) {
      stage.innerHTML = `<form><md-icon-button${attrs}><i>a</i></md-icon-button></form>`;
      const form = stage.firstElementChild;
      const el = form.querySelector('md-icon-button');
      await el.updateComplete;
      let submitted = 0;
      form.addEventListener('submit', e => { e.preventDefault(); submitted++; });
      el.click();
      await new Promise(resolve => setTimeout(resolve));
      out.push(submitted);
    }
    return out;
  }, [0, 1]);
});

test('a label activates the icon button', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><label for="b">Name</label><md-icon-button id="b" type="button" toggle><i>a</i></md-icon-button></form>';
    const el = stage.querySelector('md-icon-button');
    await el.updateComplete;
    const seen = [];
    el.addEventListener('click', e => seen.push(e.target.localName));
    stage.querySelector('label').click();
    await new Promise(resolve => setTimeout(resolve));
    return { seen, labels: [...el.labels].map(l => l.textContent), selected: el.selected };
  }, { seen: ['md-icon-button'], labels: ['Name'], selected: true });
});

// Enter and Space with real key input on the focused icon button, in both pages: what the host and its form see.
test('Enter and Space activate a focused toggle icon button: it toggles and dispatches click, input and change', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    for (const key of ['Enter', 'Space']) {
      await page.evaluate(async () => {
        await window.harnessReady;
        const stage = document.createElement('div');
        document.body.replaceChildren(stage);
        stage.innerHTML = '<md-icon-button toggle type="button"><i>a</i></md-icon-button>';
        const el = stage.firstElementChild;
        await el.updateComplete;
        window.seen = [];
        for (const type of ['click', 'input', 'change']) el.addEventListener(type, () => window.seen.push(`${type} ${el.selected}`));
        el.focus();
      });
      await page.keyboard.press(key);
      await expect.poll(() => page.evaluate(() => window.seen), { message: `${label}: ${key}` })
        .toEqual(['click false', 'input true', 'change true']);
    }
  }
});

test('ARIA on the host is delegated to the inner button and moved to data-aria-* attributes on the host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon-button aria-label="Add" aria-haspopup="menu" aria-expanded="true"><i>a</i></md-icon-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    await el.updateComplete;
    const inner = el.shadowRoot.querySelector('button');
    return { host: el.getAttributeNames().sort(), role: el.getAttribute('role'), ariaLabel: el.ariaLabel,
      inner: ['aria-label', 'aria-haspopup', 'aria-expanded'].map(a => inner.getAttribute(a)) };
  }, { host: ['data-aria-expanded', 'data-aria-haspopup', 'data-aria-label', 'value'], role: null, ariaLabel: 'Add',
    inner: ['Add', 'menu', 'true'] });
});

test('a link icon button renders an anchor with href, target, download and the label; quirk: it cannot be disabled', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon-button href="#top" target="_blank" download="file" aria-label="Top" disabled soft-disabled><i>a</i></md-icon-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    await el.updateComplete;
    const a = el.shadowRoot.querySelector('a');
    const root = el.shadowRoot.querySelector('.icon-button');
    return [root.localName, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('download'), a.getAttribute('aria-label'),
      root.getAttribute('aria-label'), el.disabled, el.softDisabled, el.hasAttribute('disabled')];
  }, ['div', '#top', '_blank', 'file', 'Top', null, false, false, false]);
});

test('the icon buttons dispatch no event of their own when they connect and first render', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = tags.map(tag => `<${tag} toggle selected><i>a</i></${tag}>`).join('');
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, [], TAGS);
});

test('the icon button classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, (stage, tags) => tags.map(tag => customElements.get(tag).styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })), TAGS);
  expect(reference.map(s => s.length)).toEqual([2, 2, 2, 2]);
  expect(candidate).toEqual(reference);
});

test('the icon button dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-icon-button><i>a</i></md-icon-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [el.dir, el.getAttribute('dir')];
    el.dir = 'rtl';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'));
    return seen;
  }, ['', null, 'rtl', 'rtl']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode disabled and selected icon buttons draw as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tags) => {
      stage.innerHTML = tags.flatMap(tag => [`<${tag} disabled><i>a</i></${tag}>`, `<${tag} toggle selected><i>a</i></${tag}>`,
        `<${tag} toggle selected disabled><i>a</i></${tag}>`]).join('');
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const button = getComputedStyle(el.shadowRoot.querySelector('.icon-button'));
        const before = getComputedStyle(el.shadowRoot.querySelector('.icon-button'), '::before');
        const icon = getComputedStyle(el.shadowRoot.querySelector('.icon'));
        return [button.color, before.borderTopStyle, before.borderTopColor, before.borderTopWidth, before.opacity, icon.opacity];
      }) };
    }, TAGS);
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and iconbutton/class.js defines no icon button.
test('Substance: importing an icon button module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async urls => {
    const out = [];
    for (const url of urls) {
      const tag = `md-${/iconbutton\/(.+)\.js$/.exec(url)[1]}`;
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, entries.substance);
  expect(result).toEqual(VARIANTS.map(() => ({ kept: true, differs: true })));
});

test('Substance: iconbutton/class.js exports the four classes and defines no icon button', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async ({ tags, url }) => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: tags.filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, { tags: TAGS, url: substanceUrl('iconbutton/class') });
  expect(result).toEqual({ exports: Object.values(CLASSES).sort(), defined: [], named: VARIANTS.map(() => true) });
});
