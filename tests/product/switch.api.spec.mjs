// md-switch, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in the
// same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './switch.diff.mjs';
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

test('md-switch is defined as the MdSwitch exported by switch/switch.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      const El = module.MdSwitch;
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-switch') === El,
        instance: document.createElement('md-switch') instanceof El, formAssociated: El.formAssociated,
        delegatesFocus: El.shadowRootOptions.delegatesFocus, mode: El.shadowRootOptions.mode };
    }, url);
    expect(result).toEqual({ exports: ['MdSwitch'], defined: true, instance: true, formAssociated: true, delegatesFocus: true, mode: 'open' });
  }
});

test('md-switch renders @material/web\'s shadow tree', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    for (const markup of ['<md-switch></md-switch>', '<md-switch selected></md-switch>', '<md-switch icons></md-switch>',
      '<md-switch icons selected aria-label="Lights"></md-switch>', '<md-switch show-only-selected-icon></md-switch>',
      '<md-switch icons show-only-selected-icon selected></md-switch>', '<md-switch disabled required selected></md-switch>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await el.updateComplete;
      const input = el.shadowRoot.querySelector('input');
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort(),
        input: [input.checked, input.disabled, input.required] });
    }
    return out;
  });
  expect(reference[0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('md-switch properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async () => {
      stage.innerHTML = '<md-switch></md-switch>';
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    const el = await make();
    const defaults = {};
    for (const p of ['selected', 'icons', 'showOnlySelectedIcon', 'required', 'value', 'name', 'disabled', 'form',
      'validationMessage', 'willValidate']) {
      defaults[p] = el[p] ?? null;
    }
    defaults.labels = el.labels.length;
    // Quirk: the switch has neither a checked nor a touchTarget property (its styles read the touch-target attribute).
    defaults.absent = ['checked', 'touchTarget', 'type'].filter(p => !(p in el));
    const initialAttributes = el.getAttributeNames();
    const reflected = {};
    for (const [p, v] of [['selected', true], ['icons', true], ['showOnlySelectedIcon', true], ['required', true],
      ['value', 'v'], ['name', 'n'], ['disabled', true]]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
    }
    const fromAttribute = {};
    for (const [a, p] of [['selected', 'selected'], ['icons', 'icons'], ['show-only-selected-icon', 'showOnlySelectedIcon'],
      ['required', 'required'], ['value', 'value'], ['name', 'name'], ['disabled', 'disabled']]) {
      const fresh = await make();
      fresh.setAttribute(a, 'false');
      fromAttribute[a] = fresh[p];
      fresh.removeAttribute(a);
      fromAttribute[`${a} removed`] = fresh[p];
    }
    return { defaults, initialAttributes, reflected, fromAttribute };
  }, {
    defaults: { selected: false, icons: false, showOnlySelectedIcon: false, required: false, value: 'on', name: '',
      disabled: false, form: null, validationMessage: '', willValidate: true, labels: 0, absent: ['checked', 'touchTarget', 'type'] },
    initialAttributes: [],
    // Quirk: selected, icons, show-only-selected-icon, required and value do not reflect; name and disabled do.
    reflected: { selected: [], icons: [], showOnlySelectedIcon: [], required: [], value: [], name: ['name=n'], disabled: ['disabled='] },
    // Quirk: removing the value attribute sets the property to null rather than back to 'on'.
    fromAttribute: {
      selected: true, 'selected removed': false, icons: true, 'icons removed': false, 'show-only-selected-icon': true,
      'show-only-selected-icon removed': false, required: true, 'required removed': false, value: 'false',
      'value removed': null, name: 'false', 'name removed': '', disabled: true, 'disabled removed': false,
    },
  });
});

// Backs both documented events in tests/product/events.json.
test('md-switch dispatches input and change when the user toggles it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-switch></md-switch>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    for (const type of ['input', 'change']) {
      // Listened on the document, so whether each one bubbles out of the stage and composes is seen.
      document.addEventListener(type, e => {
        if (e.target !== el) return;
        seen.push({ type: e.type, constructor: e.constructor.name, bubbles: e.bubbles, composed: e.composed,
          cancelable: e.cancelable, selected: el.selected });
      });
    }
    el.click();
    await el.updateComplete;
    el.click();
    return seen;
  }, [
    { type: 'input', constructor: 'Event', bubbles: true, composed: true, cancelable: false, selected: true },
    { type: 'change', constructor: 'Event', bubbles: true, composed: false, cancelable: false, selected: true },
    { type: 'input', constructor: 'Event', bubbles: true, composed: true, cancelable: false, selected: false },
    { type: 'change', constructor: 'Event', bubbles: true, composed: false, cancelable: false, selected: false },
  ]);
});

// The host's click handler forwards an activation click to the inner input, and squelches any further activation click
// until the next microtask (Material's guard against a label's click arriving twice). It also focuses the switch.
test('quirk: a click() focuses the switch, and a second click() in the same task is swallowed', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-switch></md-switch>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    // Captured on the stage, before the host's own click listener stops the swallowed click.
    for (const type of ['click', 'input', 'change']) stage.addEventListener(type, e => seen.push(e.type), { capture: true });
    el.click();
    const focused = document.activeElement === el;
    el.click();
    const sync = el.selected;
    await Promise.resolve();
    el.click();
    return { seen, focused, sync, selected: el.selected };
  }, {
    seen: ['click', 'input', 'change', 'click', 'click', 'input', 'change'],
    focused: true,
    sync: true,
    selected: false,
  });
});

test('setting selected by property dispatches no event; a disabled switch does not toggle', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-switch></md-switch><md-switch disabled></md-switch>';
    const [el, disabled] = stage.children;
    await Promise.all([el.updateComplete, disabled.updateComplete]);
    const seen = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, e => seen.push(`${e.type}:${e.target === el ? 'el' : 'disabled'}`));
    el.selected = true;
    await el.updateComplete;
    const input = el.shadowRoot.querySelector('input').checked;
    disabled.click();
    await disabled.updateComplete;
    return { seen, input, disabled: disabled.selected };
  }, { seen: [], input: true, disabled: false });
});

test('Space and Enter toggle a focused switch; Enter does nothing when its keydown is canceled', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.evaluate(async () => {
      await window.harnessReady;
      const stage = document.createElement('div');
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-switch></md-switch>';
      const el = stage.firstElementChild;
      await el.updateComplete;
      // The keys the switch received (each key's keyup) and its changes, apart: Enter toggles on keydown, Space on keyup.
      window.seen = { keys: [], changes: [] };
      window.cancelEnter = false;
      el.addEventListener('change', () => window.seen.changes.push(el.selected));
      el.addEventListener('keyup', e => window.seen.keys.push(e.key));
      el.addEventListener('keydown', e => { if (window.cancelEnter && e.key === 'Enter') e.preventDefault(); });
      el.focus();
    });
    const seen = () => page.evaluate(() => window.seen);
    await page.keyboard.press('Enter');
    await expect.poll(seen, { message: `${label}: Enter` }).toEqual({ keys: ['Enter'], changes: [true] });
    await page.keyboard.press('Space');
    await expect.poll(seen, { message: `${label}: Space` }).toEqual({ keys: ['Enter', ' '], changes: [true, false] });
    await page.evaluate(() => { window.cancelEnter = true; });
    await page.keyboard.press('Enter');
    await expect.poll(seen, { message: `${label}: canceled Enter` }).toEqual({ keys: ['Enter', ' ', 'Enter'], changes: [true, false] });
  }
});

test('focus() and blur() move focus to and from the inner input; a disabled switch is not focusable', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled']) {
      stage.innerHTML = `<md-switch${attrs}></md-switch>`;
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

test('a switch submits its name and value when selected, nothing when unselected, disabled or unnamed', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const attrs of [' name="s"', ' name="s" selected', ' name="s" selected value="yes"', ' name="s" selected disabled', ' selected']) {
      stage.innerHTML = `<form><md-switch${attrs}></md-switch></form>`;
      const form = stage.firstElementChild;
      const el = form.firstElementChild;
      await el.updateComplete;
      out.push([...new FormData(form)].map(p => p.join('=')));
    }
    return out;
  }, [[], ['s=on'], ['s=yes'], [], []]);
});

test('quirk: a form reset restores selected from the selected attribute, which the property never writes', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><md-switch name="a" selected></md-switch><md-switch name="b"></md-switch></form>';
    const form = stage.firstElementChild;
    const [a, b] = form.children;
    await Promise.all([a.updateComplete, b.updateComplete]);
    a.click();
    await a.updateComplete;
    await Promise.resolve();
    b.click();
    await b.updateComplete;
    const before = [a.selected, b.selected, a.hasAttribute('selected'), b.hasAttribute('selected')];
    form.reset();
    await Promise.all([a.updateComplete, b.updateComplete]);
    return { before, after: [a.selected, b.selected], data: [...new FormData(form)].map(p => p.join('=')) };
  }, { before: [false, true, true, false], after: [true, false], data: ['a=on'] });
});

test('formStateRestoreCallback selects the switch for the state \'true\' and unselects it otherwise', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-switch></md-switch>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    for (const state of ['true', 'false', 'on', 'true']) {
      el.formStateRestoreCallback(state);
      seen.push(el.selected);
    }
    return seen;
  }, [true, false, false, true]);
});

// The message is the engine's own, so it is compared with a native required checkbox's rather than stated.
test('required: an unselected switch is invalid with the native message; selecting it makes it valid; quirk: disabled, it still reports valueMissing', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    stage.innerHTML = '<form><md-switch required name="s"></md-switch></form>';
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
    seen.selected = state();
    el.selected = false;
    el.disabled = true;
    await el.updateComplete;
    seen.disabled = [...state(), el.willValidate];
    seen.invalid = invalid;
    return seen;
  });
  expect(reference).toEqual({
    required: [false, true, true, true, false, false],
    selected: [true, false, false, false, true, true],
    // Barred from validation (willValidate false), so checkValidity() passes, but the validity flags are unchanged.
    disabled: [false, true, true, true, true, true, false],
    invalid: [true, true],
  });
  expect(candidate).toEqual(reference);
});

test('setCustomValidity sets a custom error, and reportValidity dispatches a cancelable invalid event', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-switch></md-switch>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    el.addEventListener('invalid', e => { seen.push(e.cancelable); e.preventDefault(); });
    el.setCustomValidity('Turn it on');
    const custom = [el.validity.customError, el.validity.valid, el.validationMessage, el.reportValidity()];
    el.setCustomValidity('');
    return { custom, cleared: [el.validity.customError, el.validity.valid, el.validationMessage, el.reportValidity()], seen };
  }, { custom: [true, false, 'Turn it on', false], cleared: [false, true, '', true], seen: [true] });
});

test('quirk: a disabled fieldset disables the switch, which stays disabled when the fieldset is enabled again', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><fieldset disabled><md-switch name="s" selected></md-switch></fieldset></form>';
    const form = stage.firstElementChild;
    const el = stage.querySelector('md-switch');
    await el.updateComplete;
    const inner = el.shadowRoot.querySelector('input');
    const seen = [el.disabled, el.hasAttribute('disabled'), inner.disabled, el.matches(':disabled'), [...new FormData(form)].length];
    stage.querySelector('fieldset').disabled = false;
    await el.updateComplete;
    seen.push(el.disabled, inner.disabled, el.matches(':disabled'), [...new FormData(form)].length);
    return seen;
  }, [true, true, true, true, 0, true, true, true, 0]);
});

test('a label toggles the switch and lists in labels, whether it wraps it or names it with for', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<label id="wrap">Wi-Fi <md-switch></md-switch></label><label for="two">Bluetooth</label><md-switch id="two"></md-switch>';
    const [one, two] = stage.querySelectorAll('md-switch');
    await Promise.all([one.updateComplete, two.updateComplete]);
    const seen = [];
    for (const el of [one, two]) el.addEventListener('change', () => seen.push(el === one ? 'one' : 'two'));
    stage.querySelector('#wrap').click();
    await new Promise(resolve => setTimeout(resolve));
    stage.querySelector('label[for=two]').click();
    await new Promise(resolve => setTimeout(resolve));
    return { seen, selected: [one.selected, two.selected], labels: [one, two].map(el => [...el.labels].map(l => l.textContent.trim())) };
  }, { seen: ['one', 'two'], selected: [true, true], labels: [['Wi-Fi'], ['Bluetooth']] });
});

test('ARIA: the inner input has the switch role, and aria-label on the host labels it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-switch aria-label="Lights" selected></md-switch><md-switch></md-switch>';
    const [labelled, plain] = stage.children;
    await Promise.all([labelled.updateComplete, plain.updateComplete]);
    await new Promise(resolve => setTimeout(resolve));
    await Promise.all([labelled.updateComplete, plain.updateComplete]);
    return [labelled, plain].map(el => {
      const input = el.shadowRoot.querySelector('input');
      return { host: el.getAttributeNames().sort(), role: el.getAttribute('role'), ariaLabel: el.ariaLabel,
        inner: [input.type, input.getAttribute('role'), input.getAttribute('aria-label'), input.checked] };
    });
  }, [
    { host: ['data-aria-label', 'selected'], role: null, ariaLabel: 'Lights', inner: ['checkbox', 'switch', 'Lights', true] },
    { host: [], role: null, ariaLabel: null, inner: ['checkbox', 'switch', null, false] },
  ]);
});

test('the icons: icons shows both, show-only-selected-icon only the selected one, and slotted icons replace them', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const [name, markup] of [
      ['none', '<md-switch></md-switch>'],
      ['icons', '<md-switch icons></md-switch>'],
      ['icons selected', '<md-switch icons selected></md-switch>'],
      // Quirk: show-only-selected-icon shows the selected icon without icons, and overrides icons; the handle is sized for
      // an icon only while selected.
      ['only', '<md-switch show-only-selected-icon></md-switch>'],
      ['only selected', '<md-switch show-only-selected-icon selected></md-switch>'],
      ['both attributes', '<md-switch icons show-only-selected-icon></md-switch>'],
      ['slotted', '<md-switch icons selected><b slot="on-icon">on</b><i slot="off-icon">off</i></md-switch>'],
    ]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const root = el.shadowRoot;
      const slot = n => root.querySelector(`slot[name=${n}]`);
      out[name] = {
        slots: [...root.querySelectorAll('slot')].map(s => s.name),
        withIcon: root.querySelector('.handle').classList.contains('with-icon'),
        assigned: ['on-icon', 'off-icon'].map(n => slot(n)?.assignedElements().map(e => e.localName) ?? null),
        opacity: ['on-icon', 'off-icon'].map(n => slot(n) ? getComputedStyle(slot(n)).opacity : null),
      };
    }
    return out;
  }, {
    none: { slots: [], withIcon: false, assigned: [null, null], opacity: [null, null] },
    icons: { slots: ['on-icon', 'off-icon'], withIcon: true, assigned: [[], []], opacity: ['0', '1'] },
    'icons selected': { slots: ['on-icon', 'off-icon'], withIcon: true, assigned: [[], []], opacity: ['1', '0'] },
    only: { slots: ['on-icon'], withIcon: false, assigned: [[], null], opacity: ['0', null] },
    'only selected': { slots: ['on-icon'], withIcon: true, assigned: [[], null], opacity: ['1', null] },
    'both attributes': { slots: ['on-icon'], withIcon: false, assigned: [[], null], opacity: ['0', null] },
    slotted: { slots: ['on-icon', 'off-icon'], withIcon: true, assigned: [['b'], ['i']], opacity: ['1', '0'] },
  });
});

test('quirk: the touch-target attribute, which no property backs, sets the margin or removes the touch target', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const value of [null, 'wrapper', 'none']) {
      stage.innerHTML = '<md-switch></md-switch>';
      const el = stage.firstElementChild;
      if (value) el.setAttribute('touch-target', value);
      await el.updateComplete;
      const cs = getComputedStyle(el);
      out[value ?? 'default'] = [cs.marginTop, cs.marginLeft, getComputedStyle(el.shadowRoot.querySelector('input')).display,
        el.touchTarget ?? null];
    }
    return out;
  }, {
    default: ['0px', '0px', 'block', null],
    wrapper: ['8px', '0px', 'block', null],
    none: ['0px', '0px', 'none', null],
  });
});

test('md-switch dispatches no event of its own when it connects and first renders', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-switch></md-switch><md-switch selected icons></md-switch>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('the switch class has @material/web\'s styles', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => customElements.get('md-switch').styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  }));
  expect(reference.length).toBe(1);
  expect(candidate).toEqual(reference);
});

test('the switch dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-switch selected></md-switch>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const container = () => {
      // The margin transitions (300ms): read its end value.
      for (const a of el.shadowRoot.getAnimations()) a.finish();
      return getComputedStyle(el.shadowRoot.querySelector('.handle-container'));
    };
    const seen = [el.dir, el.getAttribute('dir'), container().marginRight];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), container().marginLeft);
    return seen;
  }, ['', null, '20px', 'ltr', 'ltr', '20px']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the switch draws with system colours, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-switch icons></md-switch><md-switch icons selected></md-switch>'
        + '<md-switch icons disabled></md-switch><md-switch icons disabled selected></md-switch>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const root = el.shadowRoot;
        const track = getComputedStyle(root.querySelector('.track'), '::before');
        const handle = getComputedStyle(root.querySelector('.handle'), '::before');
        const icons = [...root.querySelectorAll('.icon')].map(i => {
          const cs = getComputedStyle(i);
          return [cs.fill, cs.opacity];
        });
        return [track.backgroundColor, track.borderTopColor, track.opacity, handle.backgroundColor, handle.opacity, icons];
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and switch/class.js defines no switch.
test('Substance: importing switch/switch.js when md-switch is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-switch');
    const module = await import(url);
    return { kept: customElements.get('md-switch') === before, differs: module.MdSwitch !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: switch/class.js exports MdSwitch and defines no switch', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module), defined: Boolean(customElements.get('md-switch')), named: module.MdSwitch.name };
  }, substanceUrl('switch/class'));
  expect(result).toEqual({ exports: ['MdSwitch'], defined: false, named: 'MdSwitch' });
});
