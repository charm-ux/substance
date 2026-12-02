// The five button tags, public API and quirks: every check runs the same page code against @material/web 2.5.0 and
// Substance in the same engine and run, and expects the same, stated result from both. The registration checks at the end
// cover the Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries, VARIANTS } from './button.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const CLASSES = {
  elevated: 'MdElevatedButton', filled: 'MdFilledButton', 'filled-tonal': 'MdFilledTonalButton', outlined: 'MdOutlinedButton',
  text: 'MdTextButton',
};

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
  const tag = `md-${variant}-button`;
  const name = CLASSES[variant];

  test(`${tag} is defined as the ${name} exported by button/${variant}-button.js`, async ({ openPair }) => {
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
      for (const markup of [`<${tag}>A</${tag}>`, `<${tag} href="https://example.test/" target="_blank" download="f">A</${tag}>`,
        `<${tag} trailing-icon disabled>A<span slot="icon"></span></${tag}>`, `<${tag} soft-disabled aria-label="x">A</${tag}>`]) {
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

// The rest of the behaviour lives in the shared Button base, so it is checked on md-filled-button, plus md-text-button
// where the text button renders differently (it has no elevation or outline).
for (const tag of ['md-filled-button', 'md-text-button']) {
  test(`${tag} properties have @material/web's defaults and reflect as it does`, async ({ openPair }) => {
    await same(openPair, async (stage, tag) => {
      const make = async () => {
        stage.innerHTML = `<${tag}></${tag}>`;
        await stage.firstElementChild.updateComplete;
        return stage.firstElementChild;
      };
      const el = await make();
      const defaults = {};
      for (const p of ['disabled', 'softDisabled', 'href', 'download', 'target', 'trailingIcon', 'hasIcon', 'type', 'value', 'name', 'form']) {
        defaults[p] = el[p] ?? null;
      }
      const initialAttributes = el.getAttributeNames();
      // The attributes each property writes when set on a fresh element.
      const reflected = {};
      for (const [p, v] of [['disabled', true], ['softDisabled', true], ['trailingIcon', true], ['hasIcon', true], ['href', 'x'],
        ['download', 'd'], ['target', '_blank'], ['type', 'button'], ['value', 'v'], ['name', 'n']]) {
        const fresh = await make();
        fresh[p] = v;
        await fresh.updateComplete;
        reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
      }
      const fromAttribute = {};
      for (const [a, p] of [['soft-disabled', 'softDisabled'], ['trailing-icon', 'trailingIcon'], ['has-icon', 'hasIcon'],
        ['disabled', 'disabled'], ['type', 'type'], ['value', 'value'], ['name', 'name'], ['href', 'href'], ['target', 'target'], ['download', 'download']]) {
        const fresh = await make();
        fresh.setAttribute(a, 'false');
        fromAttribute[a] = fresh[p];
        fresh.removeAttribute(a);
        fromAttribute[`${a} removed`] = fresh[p];
      }
      return { defaults, initialAttributes, reflected, fromAttribute };
    }, {
      defaults: { disabled: false, softDisabled: false, href: '', download: '', target: '', trailingIcon: false, hasIcon: false,
        type: 'submit', value: '', name: '', form: null },
      // Quirk: the value attribute is written on the first render, empty.
      initialAttributes: ['value'],
      reflected: {
        disabled: ['disabled='], softDisabled: ['soft-disabled='], trailingIcon: ['trailing-icon='], hasIcon: ['has-icon='], href: [],
        download: [], target: [], type: [], value: [], name: ['name=n'],
      },
      // Quirks: type takes any string unchecked, and removing the type, value, href, target or download attribute sets the
      // property to null rather than back to its default (name, read from the attribute, goes back to '').
      fromAttribute: {
        'soft-disabled': true, 'soft-disabled removed': false, 'trailing-icon': true, 'trailing-icon removed': false,
        'has-icon': true, 'has-icon removed': false, disabled: true, 'disabled removed': false, type: 'false', 'type removed': null,
        value: 'false', 'value removed': null, name: 'false', 'name removed': '', href: 'false', 'href removed': null,
        target: 'false', 'target removed': null, download: 'false', 'download removed': null,
      },
    }, tag);
  });
}

test('an icon in the icon slot sets has-icon, and removing it clears it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-filled-button>Label</md-filled-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const settle = async () => { await new Promise(resolve => setTimeout(resolve)); await el.updateComplete; };
    const seen = [el.hasIcon];
    const icon = document.createElement('span');
    icon.slot = 'icon';
    el.append(icon);
    await settle();
    seen.push(el.hasIcon, el.hasAttribute('has-icon'));
    icon.remove();
    await settle();
    seen.push(el.hasIcon, el.hasAttribute('has-icon'));
    // A text node in the icon slot is not an icon (assigned elements only).
    el.trailingIcon = true;
    await settle();
    const icon2 = document.createElement('i');
    icon2.slot = 'icon';
    el.append(icon2);
    await settle();
    seen.push(el.hasIcon, [...el.shadowRoot.querySelector('.button').children].map(c => c.localName === 'slot' ? `slot:${c.name}` : c.className));
    return seen;
  }, [false, true, true, false, false, true, ['touch', 'label', 'slot:icon']]);
});

test('quirk: has-icon set by hand without an icon is kept until the icon slot changes', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-filled-button has-icon>Label</md-filled-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    return [el.hasIcon, getComputedStyle(el).paddingInlineStart];
  }, [true, '16px']);
});

test('click() on the host dispatches one click; a disabled button dispatches none, and a soft-disabled one stops it', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled', ' soft-disabled', ' href="#x" disabled']) {
      stage.innerHTML = `<md-filled-button${attrs}>Label</md-filled-button>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const seen = [];
      stage.addEventListener('click', e => seen.push(`${e.target.localName}:${e.defaultPrevented}`));
      el.click();
      out[attrs.trim() || 'enabled'] = seen;
    }
    return out;
  }, { enabled: ['md-filled-button:false'], disabled: [], 'soft-disabled': [], 'href="#x" disabled': [] });
});

test('focus() and blur() move focus to and from the inner button; disabled is not focusable, soft-disabled is', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled', ' soft-disabled']) {
      stage.innerHTML = `<md-filled-button${attrs}>Label</md-filled-button>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      el.focus();
      const focused = [document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null];
      el.blur();
      out[attrs.trim() || 'enabled'] = [...focused, document.activeElement === el];
    }
    return out;
  }, { enabled: [true, 'button', false], disabled: [false, null, false], 'soft-disabled': [true, 'button', false] });
});

test('a button submits and resets its form, sends its name and value, and type=button does nothing', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const type of ['submit', 'reset', 'button']) {
      stage.innerHTML = `<form><input name="field" value="v"><md-filled-button type="${type}" name="b" value="bv">Go</md-filled-button></form>`;
      const form = stage.firstElementChild;
      const input = form.querySelector('input');
      const el = form.querySelector('md-filled-button');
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

test('quirk: click() on a disabled submit button does not submit its form, but on a soft-disabled one it does', async ({ openPair }) => {
  // The soft-disabled click handler calls stopImmediatePropagation() before preventDefault(), and the stop already runs the
  // form submitter's after-dispatch hook, which sees the click not yet cancelled.
  await same(openPair, async stage => {
    const out = [];
    for (const attrs of [' disabled', ' soft-disabled']) {
      stage.innerHTML = `<form><md-filled-button${attrs}>Go</md-filled-button></form>`;
      const form = stage.firstElementChild;
      const el = form.querySelector('md-filled-button');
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

test('quirk: a disabled fieldset sets the button\'s disabled attribute, which stays when the fieldset is enabled again', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><fieldset disabled><md-filled-button>Go</md-filled-button></fieldset></form>';
    const el = stage.querySelector('md-filled-button');
    await el.updateComplete;
    const inner = el.shadowRoot.querySelector('button');
    const seen = [el.disabled, el.hasAttribute('disabled'), inner.disabled, el.matches(':disabled')];
    stage.querySelector('fieldset').disabled = false;
    await el.updateComplete;
    seen.push(el.disabled, inner.disabled);
    return seen;
  }, [true, true, true, true, true, true]);
});

test('a label activates the button', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><label for="b">Name</label><md-filled-button id="b" type="button">Go</md-filled-button></form>';
    const el = stage.querySelector('md-filled-button');
    await el.updateComplete;
    const seen = [];
    el.addEventListener('click', e => seen.push(e.target.localName));
    stage.querySelector('label').click();
    await new Promise(resolve => setTimeout(resolve));
    return { seen, labels: [...el.labels].map(l => l.textContent), focused: document.activeElement === el };
  }, { seen: ['md-filled-button'], labels: ['Name'], focused: true });
});

test('the form attribute associates a button outside the form: it submits and resets that form; an unknown id, none', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const [type, id] of [['submit', 'f'], ['reset', 'f'], ['submit', 'nope']]) {
      stage.innerHTML = `<form id="f"><input name="field" value="v"></form><md-filled-button form="${id}" type="${type}" name="b" value="bv">Go</md-filled-button>`;
      const form = stage.querySelector('form');
      const input = form.querySelector('input');
      const el = stage.querySelector('md-filled-button');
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

// Enter and Space with real key input on the focused button, in both pages: what the host and its form see. The
// soft-disabled quirk of click() holds for keys too: the host's own click listener stops the click before a listener
// added later sees it, but the form submitter's after-dispatch hook has already run, and the form submits.
test('Enter and Space activate a focused button and submit its form; quirk: a soft-disabled one submits without a click', async ({ openPair }) => {
  const pages = await openPair(pair);
  const submits = ['click', 'submit true b=bv'];
  const softSubmits = ['submit true b=bv'];
  const cases = [['Enter', 'type="submit"', submits], ['Space', 'type="submit"', submits], ['Enter', 'type="button"', ['click']],
    ['Space', 'type="button"', ['click']], ['Enter', 'type="submit" soft-disabled', softSubmits],
    ['Space', 'type="submit" soft-disabled', softSubmits]];
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    for (const [key, attrs, expected] of cases) {
      await page.evaluate(async attrs => {
        await window.harnessReady;
        const stage = document.createElement('div');
        document.body.replaceChildren(stage);
        stage.innerHTML = `<form><md-filled-button ${attrs} name="b" value="bv">Go</md-filled-button></form>`;
        const form = stage.firstElementChild;
        const el = form.querySelector('md-filled-button');
        await el.updateComplete;
        window.seen = [];
        el.addEventListener('click', () => window.seen.push('click'));
        form.addEventListener('submit', e => {
          e.preventDefault();
          window.seen.push(`submit ${e.submitter === el} ${[...new FormData(form)].map(p => p.join('=')).join('&')}`);
        });
        el.focus();
      }, attrs);
      await page.keyboard.press(key);
      await expect.poll(() => page.evaluate(() => window.seen), { message: `${label}: ${key} on ${attrs}` }).toEqual(expected);
    }
  }
});

test('ARIA on the host is delegated to the inner button and moved to data-aria-* attributes on the host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-filled-button aria-label="Add" aria-haspopup="menu" aria-expanded="true">+</md-filled-button>';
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

test('a link button renders an anchor with href, target and download, and a disabled link is out of the tab order', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-text-button href="#top" target="_blank" download="file">Go</md-text-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const a = () => el.shadowRoot.querySelector('.button');
    const seen = [a().localName, a().getAttribute('href'), a().getAttribute('target'), a().getAttribute('download'), a().getAttribute('tabindex')];
    el.disabled = true;
    await el.updateComplete;
    seen.push(a().getAttribute('aria-disabled'), a().getAttribute('tabindex'));
    el.softDisabled = true;
    await el.updateComplete;
    seen.push(a().getAttribute('aria-disabled'), a().getAttribute('tabindex'));
    return seen;
  }, ['a', '#top', '_blank', 'file', null, 'true', '-1', 'true', null]);
});

test('quirk: a link button renders a trailing icon after the label like a button', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-text-button href="#x" trailing-icon>Go<i slot="icon"></i></md-text-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    return [...el.shadowRoot.querySelector('.button').children].map(c => c.localName === 'slot' ? `slot:${c.name}` : c.className);
  }, ['touch', 'label', 'slot:icon']);
});

test('the buttons dispatch no event of their own when they connect and first render', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-filled-button>A</md-filled-button><md-text-button>B</md-text-button>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('the button classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => ['md-elevated-button', 'md-filled-button', 'md-filled-tonal-button',
    'md-outlined-button', 'md-text-button'].map(tag => customElements.get(tag).styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })));
  expect(reference.map(s => s.length)).toEqual([3, 3, 3, 2, 2]);
  expect(candidate).toEqual(reference);
});

test('the button dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-filled-button>A<i slot="icon"></i></md-filled-button>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    const seen = [el.dir, el.getAttribute('dir'), getComputedStyle(el).paddingRight];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), getComputedStyle(el).paddingLeft);
    return seen;
  }, ['', null, '16px', 'ltr', 'ltr', '16px']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode a disabled button draws a CanvasText border and GrayText label, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-filled-button disabled>A</md-filled-button><md-outlined-button disabled>B</md-outlined-button>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const bg = getComputedStyle(el.shadowRoot.querySelector('.background'));
        const label = getComputedStyle(el.shadowRoot.querySelector('.label'));
        return [bg.borderTopStyle, bg.borderTopColor, label.color, label.opacity];
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and button/class.js defines no button.
test('Substance: importing a button module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async urls => {
    const out = [];
    for (const url of urls) {
      const tag = `md-${/button\/(.+)-button\.js$/.exec(url)[1]}-button`;
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, entries.substance);
  expect(result).toEqual(VARIANTS.map(() => ({ kept: true, differs: true })));
});

test('Substance: button/class.js exports the five classes and defines no button', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async ({ url, tags }) => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: tags.filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, { url: substanceUrl('button/class'), tags: VARIANTS.map(v => `md-${v}-button`) });
  expect(result).toEqual({ exports: Object.values(CLASSES).sort(), defined: [], named: VARIANTS.map(() => true) });
});
