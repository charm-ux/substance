// md-radio, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in the
// same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './radio.diff.mjs';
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

// In the page: renders `markup` in the stage and waits until every radio has rendered and its selection controller has
// run (it reads the root and settles the group a microtask after connecting).
const RENDER = `async (stage, markup) => {
  stage.innerHTML = markup;
  const radios = [...stage.querySelectorAll('md-radio')];
  await Promise.all(radios.map(el => el.updateComplete));
  await new Promise(resolve => setTimeout(resolve));
  await Promise.all(radios.map(el => el.updateComplete));
  return radios;
}`;

test('md-radio is defined as the MdRadio exported by radio/radio.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      const El = module.MdRadio;
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-radio') === El,
        instance: document.createElement('md-radio') instanceof El, formAssociated: El.formAssociated,
        delegatesFocus: El.shadowRootOptions.delegatesFocus ?? null, mode: El.shadowRootOptions.mode };
    }, url);
    expect(result).toEqual({ exports: ['MdRadio'], defined: true, instance: true, formAssociated: true, delegatesFocus: null, mode: 'open' });
  }
});

test('md-radio renders @material/web\'s shadow tree', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, render) => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    for (const markup of ['<md-radio></md-radio>', '<md-radio checked></md-radio>', '<md-radio disabled required checked></md-radio>',
      '<md-radio touch-target="wrapper" aria-label="One" name="g" value="1"></md-radio>']) {
      const [el] = await new Function(`return (${render})`)()(stage, markup);
      // The mask id counts the radios created in the page; both pages create the same ones, in the same order.
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort().map(a => `${a}=${el.getAttribute(a)}`) });
    }
    return out;
  }, RENDER);
  expect(reference[0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('md-radio properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async () => {
      stage.innerHTML = '<md-radio></md-radio>';
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    const el = await make();
    const defaults = {};
    for (const p of ['checked', 'required', 'value', 'name', 'disabled', 'form', 'validationMessage', 'willValidate', 'tabIndex']) {
      defaults[p] = el[p] ?? null;
    }
    defaults.labels = el.labels.length;
    const initialAttributes = el.getAttributeNames();
    const reflected = {};
    for (const [p, v] of [['checked', true], ['required', true], ['value', 'v'], ['name', 'n'], ['disabled', true]]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
    }
    const fromAttribute = {};
    for (const a of ['checked', 'required', 'value', 'name', 'disabled']) {
      const fresh = await make();
      fresh.setAttribute(a, 'false');
      fromAttribute[a] = fresh[a];
      fresh.removeAttribute(a);
      fromAttribute[`${a} removed`] = fresh[a];
    }
    return { defaults, initialAttributes, reflected, fromAttribute };
  }, {
    defaults: { checked: false, required: false, value: 'on', name: '', disabled: false, form: null, validationMessage: '',
      willValidate: true, tabIndex: 0, labels: 0 },
    // The radio sets its own tabindex when it connects (the focusable behaviour).
    initialAttributes: ['tabindex'],
    // Quirk: checked, required and value do not reflect; name and disabled do.
    reflected: { checked: [], required: [], value: [], name: ['name=n'], disabled: ['disabled='] },
    // Quirk: removing the value attribute sets the property to null rather than back to 'on'.
    fromAttribute: {
      checked: true, 'checked removed': false, required: true, 'required removed': false, value: 'false',
      'value removed': null, name: 'false', 'name removed': '', disabled: true, 'disabled removed': false,
    },
  });
});

// Backs both documented events in tests/product/events.json.
test('md-radio dispatches change and then input when the user selects it', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [el] = await new Function(`return (${render})`)()(stage, '<md-radio name="g"></md-radio>');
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
    // Quirk: the radio selects itself a microtask after the click, so it is not checked yet when click() returns.
    const sync = el.checked;
    await new Promise(resolve => setTimeout(resolve));
    return { sync, seen };
  }, {
    sync: false,
    // Quirk: change comes first and does not compose, input composes; Material's docs page lists them the other way round.
    seen: [
      { type: 'change', constructor: 'Event', bubbles: true, composed: false, cancelable: false, checked: true },
      { type: 'input', constructor: 'InputEvent', bubbles: true, composed: true, cancelable: false, checked: true },
    ],
  }, RENDER);
});

test('quirk: clicking a radio that is already checked dispatches change and input again', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [el] = await new Function(`return (${render})`)()(stage, '<md-radio name="g" checked></md-radio>');
    const seen = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, e => seen.push(e.type));
    el.click();
    await new Promise(resolve => setTimeout(resolve));
    el.click();
    await new Promise(resolve => setTimeout(resolve));
    return { seen, checked: el.checked };
  }, { seen: ['change', 'input', 'change', 'input'], checked: true }, RENDER);
});

test('a click whose default is prevented, a disabled radio, and setting checked dispatch nothing', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [prevented, disabled, set] = await new Function(`return (${render})`)()(stage,
      '<md-radio name="a"></md-radio><md-radio name="b" disabled></md-radio><md-radio name="c"></md-radio>');
    const seen = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, e => seen.push(`${e.type}:${e.target.name}`));
    prevented.addEventListener('click', e => e.preventDefault());
    prevented.click();
    disabled.click();
    set.checked = true;
    await new Promise(resolve => setTimeout(resolve));
    return { seen, checked: [prevented.checked, disabled.checked, set.checked] };
  }, { seen: [], checked: [false, false, true] }, RENDER);
});

test('radios with the same name form a group: selecting one unchecks the others, without events', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const radios = await new Function(`return (${render})`)()(stage,
      '<md-radio name="g" value="1" checked></md-radio><md-radio name="g" value="2"></md-radio><md-radio name="g" value="3"></md-radio>' +
      '<md-radio name="h" checked></md-radio><md-radio checked></md-radio><md-radio checked></md-radio>');
    const seen = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, e => seen.push(`${e.type}:${e.target.value}`));
    const state = () => radios.map(r => r.checked);
    const out = { initial: state() };
    radios[1].click();
    await new Promise(resolve => setTimeout(resolve));
    out.clicked = state();
    radios[2].checked = true;
    out.set = state();
    radios[2].checked = false;
    out.unset = state();
    out.seen = seen;
    return out;
  }, {
    // A radio without a name is a group of its own.
    initial: [true, false, false, true, true, true],
    clicked: [false, true, false, true, true, true],
    set: [false, false, true, true, true, true],
    // Unchecking by property leaves the group with nothing checked.
    unset: [false, false, false, true, true, true],
    seen: ['change:2', 'input:2'],
  }, RENDER);
});

// A checked radio unchecks its group a microtask after it connects; the first one to connect does it first, and the
// others are no longer checked when their turn comes.
test('quirk: when several radios of a group are checked in markup, the first one stays checked (a native group keeps the last)', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const radios = await new Function(`return (${render})`)()(stage,
      '<md-radio name="g" checked></md-radio><md-radio name="g" checked></md-radio><md-radio name="g"></md-radio>');
    return radios.map(r => r.checked);
  }, [true, false, false], RENDER);
});

test('quirk: the group is every element with the name in the radio\'s root, across forms and of any kind', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const radios = await new Function(`return (${render})`)()(stage,
      '<form><md-radio name="g" checked></md-radio><input type="checkbox" name="g" checked></form>' +
      '<form><md-radio name="g"></md-radio></form>');
    const box = stage.querySelector('input');
    // The checked radio unchecked the checkbox when it connected.
    const before = [...radios.map(r => r.checked), box.checked];
    box.checked = true;
    radios[1].click();
    await new Promise(resolve => setTimeout(resolve));
    // A radio in a shadow root is in a different group, though it has the same name.
    const host = document.createElement('div');
    stage.append(host);
    host.attachShadow({ mode: 'open' }).innerHTML = '<md-radio name="g" checked></md-radio>';
    const inner = host.shadowRoot.firstElementChild;
    await inner.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    return { before, after: [...radios.map(r => r.checked), box.checked, inner.checked] };
  }, { before: [true, false, false], after: [false, true, false, true] }, RENDER);
});

test('the tab stop of a group is its checked radio, else the focused one, else every radio; quirk: a disabled radio is one too', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const radios = await new Function(`return (${render})`)()(stage,
      '<md-radio name="g"></md-radio><md-radio name="g" disabled></md-radio><md-radio name="g"></md-radio>');
    const tabs = () => radios.map(r => r.tabIndex);
    const out = { none: tabs() };
    radios[0].focus();
    out.focused = tabs();
    radios[0].blur();
    out.blurred = tabs();
    radios[2].checked = true;
    out.checked = tabs();
    radios[0].focus();
    out['checked, another focused'] = [...tabs(), document.activeElement === radios[0]];
    radios[0].blur();
    return out;
  }, {
    // The disabled radio keeps tabindex 0, though it cannot be focused (see the focus test).
    none: [0, 0, 0],
    focused: [0, -1, -1],
    blurred: [0, 0, 0],
    checked: [-1, -1, 0],
    'checked, another focused': [-1, -1, 0, true],
  }, RENDER);
});

test('arrow keys move the selection and focus through the group, wrapping and skipping disabled radios; quirk: only change is dispatched', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.evaluate(async () => {
      await window.harnessReady;
      const stage = document.createElement('div');
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-radio name="g" value="1" checked></md-radio><md-radio name="g" value="2" disabled></md-radio>' +
        '<md-radio name="g" value="3"></md-radio><md-radio name="g" value="4"></md-radio>';
      const radios = [...stage.children];
      await Promise.all(radios.map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      window.seen = [];
      for (const type of ['input', 'change']) stage.addEventListener(type, e => window.seen.push(`${e.type}:${e.target.value}`));
      window.state = () => ({ checked: radios.filter(r => r.checked).map(r => r.value), focused: document.activeElement?.value ?? null,
        tabs: radios.map(r => r.tabIndex), seen: window.seen });
      radios[0].focus();
    });
    const state = () => page.evaluate(() => window.state());
    await page.keyboard.press('ArrowDown');
    await expect.poll(state, { message: `${label}: ArrowDown` }).toEqual({ checked: ['3'], focused: '3', tabs: [-1, -1, 0, -1], seen: ['change:3'] });
    await page.keyboard.press('ArrowRight');
    await expect.poll(state, { message: `${label}: ArrowRight` }).toEqual({ checked: ['4'], focused: '4', tabs: [-1, -1, -1, 0], seen: ['change:3', 'change:4'] });
    await page.keyboard.press('ArrowDown');
    await expect.poll(state, { message: `${label}: ArrowDown wraps` }).toEqual({ checked: ['1'], focused: '1', tabs: [0, -1, -1, -1], seen: ['change:3', 'change:4', 'change:1'] });
    await page.keyboard.press('ArrowUp');
    await expect.poll(state, { message: `${label}: ArrowUp wraps` }).toEqual({ checked: ['4'], focused: '4', tabs: [-1, -1, -1, 0], seen: ['change:3', 'change:4', 'change:1', 'change:4'] });
    await page.keyboard.press('ArrowLeft');
    await expect.poll(state, { message: `${label}: ArrowLeft` }).toEqual({ checked: ['3'], focused: '3', tabs: [-1, -1, 0, -1], seen: ['change:3', 'change:4', 'change:1', 'change:4', 'change:3'] });
  }
});

test('in a right-to-left context the left and right arrows swap', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.evaluate(async () => {
      await window.harnessReady;
      const stage = document.createElement('div');
      stage.dir = 'rtl';
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-radio name="g" value="1" checked></md-radio><md-radio name="g" value="2"></md-radio><md-radio name="g" value="3"></md-radio>';
      const radios = [...stage.children];
      await Promise.all(radios.map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      window.state = () => radios.filter(r => r.checked).map(r => r.value);
      radios[0].focus();
    });
    const state = () => page.evaluate(() => window.state());
    await page.keyboard.press('ArrowLeft');
    await expect.poll(state, { message: `${label}: ArrowLeft` }).toEqual(['2']);
    await page.keyboard.press('ArrowRight');
    await expect.poll(state, { message: `${label}: ArrowRight` }).toEqual(['1']);
    await page.keyboard.press('ArrowDown');
    await expect.poll(state, { message: `${label}: ArrowDown` }).toEqual(['2']);
  }
});

test('Space selects a focused radio and dispatches change and input; Enter does not', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.evaluate(async () => {
      await window.harnessReady;
      const stage = document.createElement('div');
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-radio name="g" value="1"></md-radio><md-radio name="g" value="2"></md-radio>';
      const radios = [...stage.children];
      await Promise.all(radios.map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      window.seen = { keys: [], events: [] };
      for (const type of ['input', 'change']) stage.addEventListener(type, e => window.seen.events.push(`${e.type}:${e.target.value}`));
      stage.addEventListener('keydown', e => window.seen.keys.push(e.key));
      radios[1].focus();
    });
    const seen = () => page.evaluate(() => window.seen);
    await page.keyboard.press('Enter');
    await expect.poll(seen, { message: `${label}: Enter` }).toEqual({ keys: ['Enter'], events: [] });
    await page.keyboard.press('Space');
    await expect.poll(seen, { message: `${label}: Space` }).toEqual({ keys: ['Enter', ' '], events: ['change:2', 'input:2'] });
  }
});

test('focus() and blur() focus the host itself; a disabled radio is not focusable', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const out = {};
    for (const attrs of ['', ' disabled']) {
      const [el] = await new Function(`return (${render})`)()(stage, `<md-radio${attrs}></md-radio>`);
      el.focus();
      const focused = [document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null, el.tabIndex];
      el.blur();
      out[attrs.trim() || 'enabled'] = [...focused, document.activeElement === el];
    }
    return out;
    // A disabled radio keeps tabindex 0; it is the platform that does not focus a disabled form-associated element.
  }, { enabled: [true, null, 0, false], disabled: [false, null, 0, false] }, RENDER);
});

test('a group submits the name and value of its checked radio, nothing when none is checked or it is disabled', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const out = [];
    for (const markup of ['<md-radio name="g"></md-radio><md-radio name="g"></md-radio>',
      '<md-radio name="g"></md-radio><md-radio name="g" checked></md-radio>',
      '<md-radio name="g" value="a"></md-radio><md-radio name="g" value="b" checked></md-radio>',
      '<md-radio name="g" value="a" checked disabled></md-radio>',
      '<md-radio value="a" checked></md-radio>']) {
      await new Function(`return (${render})`)()(stage, `<form>${markup}</form>`);
      out.push([...new FormData(stage.firstElementChild)].map(p => p.join('=')));
    }
    return out;
  }, [[], ['g=on'], ['g=b'], [], []], RENDER);
});

test('a form reset restores each radio\'s checked from its checked attribute', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const radios = await new Function(`return (${render})`)()(stage,
      '<form><md-radio name="g" value="a" checked></md-radio><md-radio name="g" value="b"></md-radio></form>');
    const form = stage.firstElementChild;
    radios[1].click();
    await new Promise(resolve => setTimeout(resolve));
    const before = radios.map(r => r.checked);
    form.reset();
    await Promise.all(radios.map(r => r.updateComplete));
    return { before, after: radios.map(r => r.checked), data: [...new FormData(form)].map(p => p.join('=')) };
  }, { before: [false, true], after: [true, false], data: ['g=a'] }, RENDER);
});

test('formStateRestoreCallback checks the radio for the state \'true\' and unchecks it otherwise', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [el] = await new Function(`return (${render})`)()(stage, '<md-radio></md-radio>');
    const seen = [];
    for (const state of ['true', 'false', 'on', 'true']) {
      el.formStateRestoreCallback(state);
      seen.push(el.checked);
    }
    return seen;
  }, [true, false, false, true], RENDER);
});

// The message is the engine's own, so it is compared with a native required radio's rather than stated.
test('required: a group with no checked radio is invalid with the native message, on every radio; checking one makes the group valid', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, render) => {
    const radios = await new Function(`return (${render})`)()(stage,
      '<form><md-radio name="g" required></md-radio><md-radio name="g"></md-radio></form><md-radio name="h"></md-radio>');
    const form = stage.firstElementChild;
    const native = document.createElement('input');
    native.type = 'radio';
    native.name = 'x';
    native.required = true;
    const state = el => [el.validity.valid, el.validity.valueMissing, el.validationMessage === native.validationMessage,
      el.checkValidity()];
    const seen = { required: radios.map(state), form: [form.checkValidity()] };
    radios[1].click();
    await new Promise(resolve => setTimeout(resolve));
    seen.checked = radios.map(state);
    seen.form.push(form.checkValidity());
    return seen;
  }, RENDER);
  expect(reference).toEqual({
    // Quirk: the radio that is not required is invalid too, as one radio of its group is required.
    required: [[false, true, true, false], [false, true, true, false], [true, false, false, true]],
    form: [false, true],
    checked: [[true, false, false, true], [true, false, false, true], [true, false, false, true]],
  });
  expect(candidate).toEqual(reference);
});

test('setCustomValidity sets a custom error, and reportValidity dispatches a cancelable invalid event', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [el] = await new Function(`return (${render})`)()(stage, '<md-radio></md-radio>');
    const seen = [];
    el.addEventListener('invalid', e => { seen.push(e.cancelable); e.preventDefault(); });
    el.setCustomValidity('Pick one');
    const custom = [el.validity.customError, el.validity.valid, el.validationMessage, el.reportValidity()];
    el.setCustomValidity('');
    return { custom, cleared: [el.validity.customError, el.validity.valid, el.validationMessage, el.reportValidity()], seen };
  }, { custom: [true, false, 'Pick one', false], cleared: [false, true, '', true], seen: [true] }, RENDER);
});

test('quirk: a disabled fieldset disables the radio, which stays disabled when the fieldset is enabled again', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [el] = await new Function(`return (${render})`)()(stage,
      '<form><fieldset disabled><md-radio name="g" checked></md-radio></fieldset></form>');
    const form = stage.firstElementChild;
    const seen = [el.disabled, el.hasAttribute('disabled'), el.matches(':disabled'), [...new FormData(form)].length];
    stage.querySelector('fieldset').disabled = false;
    await el.updateComplete;
    seen.push(el.disabled, el.matches(':disabled'), [...new FormData(form)].length);
    return seen;
  }, [true, true, true, 0, true, true, 0], RENDER);
});

test('a label selects the radio and lists in labels, whether it names it with for or wraps it', async ({ openPair }) => {
  await same(openPair, async (stage, render) => {
    const [one, two] = await new Function(`return (${render})`)()(stage,
      '<md-radio id="one" name="g" value="1"></md-radio><label for="one">One</label><label id="wrap"><md-radio name="g" value="2"></md-radio> Two</label>');
    const seen = [];
    stage.addEventListener('change', e => seen.push(e.target.value));
    stage.querySelector('label[for=one]').click();
    await new Promise(resolve => setTimeout(resolve));
    const first = [one.checked, two.checked, document.activeElement === one];
    stage.querySelector('#wrap').click();
    await new Promise(resolve => setTimeout(resolve));
    return { seen, first, second: [one.checked, two.checked, document.activeElement === two],
      labels: [one, two].map(el => [...el.labels].map(l => l.textContent.trim())) };
  }, {
    seen: ['1', '2'],
    // A label's click focuses the radio it selects.
    first: [true, false, true],
    second: [false, true, true],
    labels: [['One'], ['Two']],
  }, RENDER);
});

// The role and checked state live on the element's ElementInternals, which page code cannot read; each library's own
// internals symbol (labs/behaviors/element-internals.js, the same module path in both) reaches them.
test('ARIA: the host is a radio by its ElementInternals, whose aria-checked follows checked; aria-label stays on the host', async ({ openPair }) => {
  const pages = await openPair(pair);
  const results = [];
  for (const [page, url] of [[pages.reference, '/lib/material/labs/behaviors/element-internals.js'], [pages.candidate, substanceUrl('labs/behaviors/element-internals')]]) {
    results.push(await page.evaluate(async url => {
      await window.harnessReady;
      const { internals } = await import(url);
      const stage = document.createElement('div');
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-radio name="g" aria-label="First" checked></md-radio><md-radio name="g" aria-label="Second"></md-radio>';
      const radios = [...stage.children];
      await Promise.all(radios.map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      const state = () => radios.map(el => [el[internals].role, el[internals].ariaChecked, el.getAttribute('role'),
        el.getAttribute('aria-label'), el.ariaLabel]);
      const before = state();
      radios[1].checked = true;
      await Promise.all(radios.map(el => el.updateComplete));
      return { before, after: state() };
    }, url));
  }
  expect(results[0]).toEqual({
    before: [['radio', 'true', null, 'First', 'First'], ['radio', 'false', null, 'Second', 'Second']],
    after: [['radio', 'false', null, 'First', 'First'], ['radio', 'true', null, 'Second', 'Second']],
  });
  expect(results[1]).toEqual(results[0]);
});

test('md-radio dispatches no event of its own when it connects and first renders', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-radio name="g" checked></md-radio><md-radio name="g" checked></md-radio>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('the radio class has @material/web\'s styles', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => customElements.get('md-radio').styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  }));
  expect(reference.length).toBe(1);
  expect(candidate).toEqual(reference);
});

test('the radio dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-radio></md-radio>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [el.dir, el.getAttribute('dir'), getComputedStyle(el).direction];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), getComputedStyle(el).direction);
    return seen;
  }, ['', null, 'rtl', 'ltr', 'ltr', 'ltr']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the radio draws with system colours, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-radio></md-radio><md-radio checked></md-radio><md-radio disabled checked></md-radio><md-radio disabled></md-radio>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const icon = getComputedStyle(el.shadowRoot.querySelector('.icon'));
        return [icon.fill, icon.opacity];
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and radio/class.js defines no radio.
test('Substance: importing radio/radio.js when md-radio is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-radio');
    const module = await import(url);
    return { kept: customElements.get('md-radio') === before, differs: module.MdRadio !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: radio/class.js exports MdRadio and defines no radio', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module), defined: Boolean(customElements.get('md-radio')), named: module.MdRadio.name };
  }, substanceUrl('radio/class'));
  expect(result).toEqual({ exports: ['MdRadio'], defined: false, named: 'MdRadio' });
});
