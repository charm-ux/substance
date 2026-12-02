// md-checkbox, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in
// the same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './checkbox.diff.mjs';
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

test('md-checkbox is defined as the MdCheckbox exported by checkbox/checkbox.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      const El = module.MdCheckbox;
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-checkbox') === El,
        instance: document.createElement('md-checkbox') instanceof El, formAssociated: El.formAssociated,
        delegatesFocus: El.shadowRootOptions.delegatesFocus, mode: El.shadowRootOptions.mode };
    }, url);
    expect(result).toEqual({ exports: ['MdCheckbox'], defined: true, instance: true, formAssociated: true, delegatesFocus: true, mode: 'open' });
  }
});

test('md-checkbox renders @material/web\'s shadow tree', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    for (const markup of ['<md-checkbox></md-checkbox>', '<md-checkbox checked></md-checkbox>',
      '<md-checkbox indeterminate aria-label="All"></md-checkbox>', '<md-checkbox disabled required checked></md-checkbox>',
      '<md-checkbox touch-target="wrapper" aria-invalid="true"></md-checkbox>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await el.updateComplete;
      const input = el.shadowRoot.querySelector('input');
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort(),
        input: [input.checked, input.indeterminate, input.disabled, input.required] });
    }
    return out;
  });
  expect(reference[0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('md-checkbox properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async () => {
      stage.innerHTML = '<md-checkbox></md-checkbox>';
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    const el = await make();
    const defaults = {};
    for (const p of ['checked', 'indeterminate', 'required', 'value', 'name', 'disabled', 'form', 'validationMessage', 'willValidate']) {
      defaults[p] = el[p] ?? null;
    }
    defaults.labels = el.labels.length;
    const initialAttributes = el.getAttributeNames();
    const reflected = {};
    for (const [p, v] of [['checked', true], ['indeterminate', true], ['required', true], ['value', 'v'], ['name', 'n'], ['disabled', true]]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
    }
    const fromAttribute = {};
    for (const a of ['checked', 'indeterminate', 'required', 'value', 'name', 'disabled']) {
      const fresh = await make();
      fresh.setAttribute(a, 'false');
      fromAttribute[a] = fresh[a];
      fresh.removeAttribute(a);
      fromAttribute[`${a} removed`] = fresh[a];
    }
    return { defaults, initialAttributes, reflected, fromAttribute };
  }, {
    defaults: { checked: false, indeterminate: false, required: false, value: 'on', name: '', disabled: false, form: null,
      validationMessage: '', willValidate: true, labels: 0 },
    initialAttributes: [],
    // Quirk: checked, indeterminate, required and value do not reflect; name and disabled do.
    reflected: { checked: [], indeterminate: [], required: [], value: [], name: ['name=n'], disabled: ['disabled='] },
    // Quirk: removing the value attribute sets the property to null rather than back to 'on'.
    fromAttribute: {
      checked: true, 'checked removed': false, indeterminate: true, 'indeterminate removed': false, required: true,
      'required removed': false, value: 'false', 'value removed': null, name: 'false', 'name removed': '', disabled: true,
      'disabled removed': false,
    },
  });
});

// Backs both documented events in tests/product/events.json.
test('md-checkbox dispatches input and change when the user toggles it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-checkbox></md-checkbox>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    for (const type of ['input', 'change']) {
      // Listened on the document, so whether each one bubbles out of the stage and composes is seen.
      document.addEventListener(type, e => {
        if (e.target !== el) return;
        seen.push({ type: e.type, constructor: e.constructor.name, bubbles: e.bubbles, composed: e.composed,
          cancelable: e.cancelable, checked: el.checked });
      });
    }
    el.click();
    await el.updateComplete;
    el.click();
    return seen;
  }, [
    { type: 'input', constructor: 'Event', bubbles: true, composed: true, cancelable: false, checked: true },
    { type: 'change', constructor: 'Event', bubbles: true, composed: false, cancelable: false, checked: true },
    { type: 'input', constructor: 'Event', bubbles: true, composed: true, cancelable: false, checked: false },
    { type: 'change', constructor: 'Event', bubbles: true, composed: false, cancelable: false, checked: false },
  ]);
});

// The host's click handler forwards an activation click to the inner input, and squelches any further activation click
// until the next microtask (Material's guard against a label's click arriving twice).
test('quirk: a second click() in the same task is swallowed: it neither toggles nor dispatches events', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-checkbox></md-checkbox>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    // Captured on the stage, before the host's own click listener stops the swallowed click.
    for (const type of ['click', 'input', 'change']) stage.addEventListener(type, e => seen.push(e.type), { capture: true });
    el.click();
    el.click();
    const sync = el.checked;
    await Promise.resolve();
    el.click();
    return { seen, sync, checked: el.checked };
  }, {
    seen: ['click', 'input', 'change', 'click', 'click', 'input', 'change'],
    sync: true,
    checked: false,
  });
});

test('setting checked or indeterminate by property dispatches no event; a disabled checkbox does not toggle', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-checkbox></md-checkbox><md-checkbox disabled></md-checkbox>';
    const [el, disabled] = stage.children;
    await Promise.all([el.updateComplete, disabled.updateComplete]);
    const seen = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, e => seen.push(`${e.type}:${e.target === el ? 'el' : 'disabled'}`));
    el.checked = true;
    el.indeterminate = true;
    await el.updateComplete;
    disabled.click();
    await disabled.updateComplete;
    return { seen, disabled: disabled.checked };
  }, { seen: [], disabled: false });
});

test('clicking an indeterminate checkbox clears indeterminate and toggles checked, as the native input does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const markup of ['<md-checkbox indeterminate></md-checkbox>', '<md-checkbox indeterminate checked></md-checkbox>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const input = el.shadowRoot.querySelector('input');
      const before = input.getAttribute('aria-checked');
      el.click();
      await el.updateComplete;
      out.push([before, el.checked, el.indeterminate, input.getAttribute('aria-checked')]);
    }
    return out;
  }, [['mixed', true, false, null], ['mixed', false, false, null]]);
});

test('Space toggles a focused checkbox; Enter does not', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.evaluate(async () => {
      await window.harnessReady;
      const stage = document.createElement('div');
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-checkbox></md-checkbox>';
      const el = stage.firstElementChild;
      await el.updateComplete;
      // The keys the checkbox received (each key's keyup) and its changes, apart: a checkbox toggles on Space's keyup.
      window.seen = { keys: [], changes: [] };
      el.addEventListener('change', () => window.seen.changes.push(el.checked));
      el.addEventListener('keyup', e => window.seen.keys.push(e.key));
      el.focus();
    });
    const seen = () => page.evaluate(() => window.seen);
    await page.keyboard.press('Enter');
    await expect.poll(seen, { message: `${label}: Enter` }).toEqual({ keys: ['Enter'], changes: [] });
    await page.keyboard.press('Space');
    await expect.poll(seen, { message: `${label}: Space` }).toEqual({ keys: ['Enter', ' '], changes: [true] });
    await page.keyboard.press('Space');
    await expect.poll(seen, { message: `${label}: Space again` }).toEqual({ keys: ['Enter', ' ', ' '], changes: [true, false] });
  }
});

test('focus() and blur() move focus to and from the inner input; a disabled checkbox is not focusable', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled']) {
      stage.innerHTML = `<md-checkbox${attrs}></md-checkbox>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      el.focus();
      const focused = [document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null];
      el.blur();
      out[attrs.trim() || 'enabled'] = [...focused, document.activeElement === el];
    }
    return out;
  }, { enabled: [true, 'input', false], disabled: [false, null, false] });
});

test('a checkbox submits its name and value when checked, nothing when unchecked or indeterminate', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const attrs of ['', ' checked', ' checked value="yes"', ' checked indeterminate', ' indeterminate', ' checked disabled']) {
      stage.innerHTML = `<form><md-checkbox name="c"${attrs}></md-checkbox></form>`;
      const form = stage.firstElementChild;
      const el = form.firstElementChild;
      await el.updateComplete;
      out.push([...new FormData(form)].map(p => p.join('=')));
    }
    return out;
  }, [[], ['c=on'], ['c=yes'], [], [], []]);
});

test('quirk: a form reset restores checked from the checked attribute but leaves indeterminate as it is', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><md-checkbox name="a" checked></md-checkbox><md-checkbox name="b"></md-checkbox></form>';
    const form = stage.firstElementChild;
    const [a, b] = form.children;
    await Promise.all([a.updateComplete, b.updateComplete]);
    a.click();
    await a.updateComplete;
    b.click();
    b.indeterminate = true;
    await Promise.all([a.updateComplete, b.updateComplete]);
    const before = [a.checked, b.checked, b.indeterminate];
    form.reset();
    await Promise.all([a.updateComplete, b.updateComplete]);
    return { before, after: [a.checked, b.checked, b.indeterminate], data: [...new FormData(form)].map(p => p.join('=')) };
  }, { before: [false, true, true], after: [true, false, true], data: ['a=on'] });
});

test('formStateRestoreCallback checks the checkbox for the state \'true\' and unchecks it otherwise', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-checkbox></md-checkbox>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    for (const state of ['true', 'false', 'on', 'true']) {
      el.formStateRestoreCallback(state);
      seen.push(el.checked);
    }
    return seen;
  }, [true, false, false, true]);
});

// The message is the engine's own, so it is compared with a native required checkbox's rather than stated.
test('required: an unchecked checkbox is invalid with the native message; checking it makes it valid; quirk: disabled, it still reports valueMissing', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    stage.innerHTML = '<form><md-checkbox required name="c"></md-checkbox></form>';
    const form = stage.firstElementChild;
    const el = form.firstElementChild;
    await el.updateComplete;
    const invalid = [];
    el.addEventListener('invalid', e => invalid.push(e.cancelable));
    const native = document.createElement('input');
    native.type = 'checkbox';
    native.required = true;
    const state = () => [el.validity.valid, el.validity.valueMissing, el.validationMessage === native.validationMessage,
      el.validationMessage.length > 0, el.checkValidity(), form.checkValidity()];
    const seen = { required: state() };
    el.click();
    await el.updateComplete;
    seen.checked = state();
    el.checked = false;
    el.disabled = true;
    await el.updateComplete;
    seen.disabled = [...state(), el.willValidate];
    seen.invalid = invalid;
    return seen;
  });
  expect(reference).toEqual({
    required: [false, true, true, true, false, false],
    checked: [true, false, false, false, true, true],
    // Barred from validation (willValidate false), so checkValidity() passes, but the validity flags are unchanged.
    disabled: [false, true, true, true, true, true, false],
    invalid: [true, true],
  });
  expect(candidate).toEqual(reference);
});

test('setCustomValidity sets a custom error, and reportValidity dispatches a cancelable invalid event', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-checkbox></md-checkbox>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    el.addEventListener('invalid', e => { seen.push(e.cancelable); e.preventDefault(); });
    el.setCustomValidity('Pick it');
    const custom = [el.validity.customError, el.validity.valid, el.validationMessage, el.reportValidity()];
    el.setCustomValidity('');
    return { custom, cleared: [el.validity.customError, el.validity.valid, el.validationMessage, el.reportValidity()], seen };
  }, { custom: [true, false, 'Pick it', false], cleared: [false, true, '', true], seen: [true] });
});

test('quirk: a disabled fieldset disables the checkbox, which stays disabled when the fieldset is enabled again', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><fieldset disabled><md-checkbox name="c" checked></md-checkbox></fieldset></form>';
    const form = stage.firstElementChild;
    const el = stage.querySelector('md-checkbox');
    await el.updateComplete;
    const inner = el.shadowRoot.querySelector('input');
    const seen = [el.disabled, el.hasAttribute('disabled'), inner.disabled, el.matches(':disabled'), [...new FormData(form)].length];
    stage.querySelector('fieldset').disabled = false;
    await el.updateComplete;
    seen.push(el.disabled, inner.disabled, el.matches(':disabled'), [...new FormData(form)].length);
    return seen;
  }, [true, true, true, true, 0, true, true, true, 0]);
});

test('a label toggles the checkbox and lists in labels, whether it wraps it or names it with for', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<label id="wrap"><md-checkbox></md-checkbox> One</label><md-checkbox id="two"></md-checkbox><label for="two">Two</label>';
    const [one, two] = stage.querySelectorAll('md-checkbox');
    await Promise.all([one.updateComplete, two.updateComplete]);
    const seen = [];
    for (const el of [one, two]) el.addEventListener('change', () => seen.push(el === one ? 'one' : 'two'));
    stage.querySelector('#wrap').click();
    await new Promise(resolve => setTimeout(resolve));
    stage.querySelector('label[for=two]').click();
    await new Promise(resolve => setTimeout(resolve));
    return { seen, checked: [one.checked, two.checked], labels: [one, two].map(el => [...el.labels].map(l => l.textContent.trim())) };
  }, { seen: ['one', 'two'], checked: [true, true], labels: [['One'], ['Two']] });
});

test('ARIA: aria-label and aria-invalid on the host label the inner input, and indeterminate is aria-checked mixed', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-checkbox aria-label="Select all" aria-invalid="true" indeterminate></md-checkbox>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    await el.updateComplete;
    const input = el.shadowRoot.querySelector('input');
    return { host: el.getAttributeNames().sort(), role: el.getAttribute('role'), ariaLabel: el.ariaLabel,
      inner: ['aria-label', 'aria-invalid', 'aria-checked'].map(a => input.getAttribute(a)) };
  }, { host: ['data-aria-invalid', 'data-aria-label', 'indeterminate'], role: null, ariaLabel: 'Select all',
    inner: ['Select all', 'true', 'mixed'] });
});

test('md-checkbox dispatches no event of its own when it connects and first renders', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-checkbox></md-checkbox><md-checkbox checked indeterminate></md-checkbox>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('the checkbox class has @material/web\'s styles', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => customElements.get('md-checkbox').styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  }));
  expect(reference.length).toBe(1);
  expect(candidate).toEqual(reference);
});

test('the checkbox dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-checkbox style="--md-checkbox-container-shape-start-start: 5px"></md-checkbox>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [el.dir, el.getAttribute('dir'), getComputedStyle(el).borderTopRightRadius];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), getComputedStyle(el).borderTopLeftRadius);
    return seen;
  }, ['', null, '5px', 'ltr', 'ltr', '5px']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the checkbox draws with system colours, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-checkbox></md-checkbox><md-checkbox checked></md-checkbox><md-checkbox disabled checked></md-checkbox><md-checkbox disabled></md-checkbox>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const bg = getComputedStyle(el.shadowRoot.querySelector('.background'));
        const outline = getComputedStyle(el.shadowRoot.querySelector('.outline'));
        const icon = getComputedStyle(el.shadowRoot.querySelector('.icon'));
        return [bg.backgroundColor, bg.opacity, outline.borderTopColor, outline.opacity, icon.fill];
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and checkbox/class.js defines no checkbox.
test('Substance: importing checkbox/checkbox.js when md-checkbox is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-checkbox');
    const module = await import(url);
    return { kept: customElements.get('md-checkbox') === before, differs: module.MdCheckbox !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: checkbox/class.js exports MdCheckbox and defines no checkbox', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module), defined: Boolean(customElements.get('md-checkbox')), named: module.MdCheckbox.name };
  }, substanceUrl('checkbox/class'));
  expect(result).toEqual({ exports: ['MdCheckbox'], defined: false, named: 'MdCheckbox' });
});
