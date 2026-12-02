// The two text field tags, public API and quirks: every check runs the same page code (and the same real keyboard and
// pointer input) against @material/web 2.5.0 and Substance in the same engine and run, and expects the same, stated
// result from both. The registration checks at the end cover the Substance rules (idempotent registration, the
// class-only entry), which differ from @material/web on purpose.
import { entries, VARIANTS } from './text-field.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const CLASSES = { filled: 'MdFilledTextField', outlined: 'MdOutlinedTextField' };
const TAGS = VARIANTS.map(v => `md-${v}-text-field`);

// Runs `fn(stage, arg)` in a fresh stage of `page`.
function run(page, fn, arg) {
  return page.evaluate(async ({ source, arg }) => {
    await window.harnessReady;
    const stage = document.createElement('div');
    stage.id = 'stage';
    document.body.replaceChildren(stage);
    return new Function('stage', 'arg', `return (${source})(stage, arg);`)(stage, arg);
  }, { source: fn.toString(), arg });
}

// Runs `fn(stage, arg)` in a fresh stage in both pages and returns [reference, candidate].
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  return [await run(pages.reference, fn, arg), await run(pages.candidate, fn, arg)];
}

async function same(openPair, fn, expected, arg) {
  const [reference, candidate] = await both(openPair, fn, arg);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

// Runs `steps(page)` (Playwright input and page code) on both pages and expects the same, stated result from both.
async function sameWithInput(openPair, steps, expected) {
  const pages = await openPair(pair);
  const reference = await steps(pages.reference);
  const candidate = await steps(pages.candidate);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

// In the page: the value of the text field at `index` in the stage, and its inner input's selection start.
const valueAt = (page, index = 0) => page.evaluate(i => document.querySelectorAll('#stage > *')[i].value, index);
const caretAt = (page, index = 0) => page.evaluate(i => document.querySelectorAll('#stage > *')[i].selectionStart, index);

// In the page: renders `markup` into the stage and waits for every text field in it.
const render = (page, markup) => run(page, async (stage, markup) => {
  stage.innerHTML = markup;
  await Promise.all([...stage.querySelectorAll('*')].filter(el => el.updateComplete).map(el => el.updateComplete));
}, markup);

for (const [i, variant] of VARIANTS.entries()) {
  const tag = `md-${variant}-text-field`;
  const name = CLASSES[variant];

  test(`${tag} is defined as the ${name} exported by textfield/${variant}-text-field.js`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const [page, url] of [[pages.reference, entries.material[i]], [pages.candidate, entries.substance[i]]]) {
      const result = await page.evaluate(async ({ url, tag, name, variant }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: Boolean(El.formAssociated),
          options: { ...El.shadowRootOptions }, field: Boolean(customElements.get(`md-${variant}-field`)) };
      }, { url, tag, name, variant });
      expect(result).toEqual({ exports: [name], defined: true, instance: true, formAssociated: true,
        options: { mode: 'open', delegatesFocus: true }, field: true });
    }
  });

  test(`${tag} renders @material/web's shadow tree`, async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tag) => {
      const shape = node => node.nodeType === 1
        ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(),
          ...[...node.childNodes].map(shape).filter(Boolean)]
        : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
      const out = [];
      for (const markup of [`<${tag}></${tag}>`, `<${tag} label="L" value="v" required supporting-text="S"></${tag}>`,
        `<${tag} label="L" no-asterisk required placeholder="P" prefix-text="$" suffix-text="%" maxlength="5" minlength="1"`
          + ` type="number" min="1" max="9" step="2" no-spinner text-direction="rtl" inputmode="numeric" autocomplete="off"`
          + ` name="n" pattern="\\d+" readonly multiple><i slot="leading-icon"></i><i slot="trailing-icon"></i></${tag}>`,
        `<${tag} type="textarea" label="L" rows="4" cols="9" maxlength="20" value="a" disabled error error-text="E"></${tag}>`,
        `<${tag} aria-label="A" has-leading-icon has-trailing-icon></${tag}>`]) {
        stage.innerHTML = markup;
        const el = stage.firstElementChild;
        await el.updateComplete;
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
        await el.updateComplete;
        const field = el.shadowRoot.querySelector('.field');
        const input = el.shadowRoot.querySelector('.input');
        out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean),
          field: [...field.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort(),
          input: { value: input.value, required: input.required, disabled: input.disabled, readOnly: input.readOnly } });
      }
      return out;
    }, tag);
    expect(reference.length).toBe(5);
    expect(candidate).toEqual(reference);
  });

  // Quirk: inputMode, type and autocomplete reflect, so on its first render the host gains inputmode="", type="text" and
  // autocomplete="" attributes it was not given.
  test(`${tag} properties have @material/web's defaults and reflect as it does`, async ({ openPair }) => {
    await same(openPair, async (stage, tag) => {
      const el = document.createElement(tag);
      stage.append(el);
      await el.updateComplete;
      const props = ['error', 'errorText', 'label', 'noAsterisk', 'required', 'value', 'prefixText', 'suffixText', 'hasLeadingIcon',
        'hasTrailingIcon', 'supportingText', 'textDirection', 'rows', 'cols', 'inputMode', 'max', 'maxLength', 'min', 'minLength',
        'noSpinner', 'pattern', 'placeholder', 'readOnly', 'multiple', 'step', 'type', 'autocomplete', 'name', 'disabled',
        'selectionDirection', 'selectionEnd', 'selectionStart', 'valueAsNumber', 'valueAsDate', 'form', 'validationMessage',
        'willValidate'];
      // The validation message is the engine's own text, so only whether there is one is compared. An input's default
      // selection direction is the platform's, so it is compared with a native <input>'s in the same engine.
      const native = document.createElement('input');
      stage.append(native);
      const nativeDirection = native.selectionDirection;
      native.remove();
      const read = node => Object.fromEntries(props.map(p => [p, p === 'validationMessage' ? node[p] !== ''
        : p === 'selectionDirection' && node[p] !== null ? (node[p] === nativeDirection ? 'native default' : node[p])
          : Number.isNaN(node[p]) ? 'NaN' : node[p] ?? null]));
      const defaults = read(el);
      defaults.labels = el.labels.length;
      defaults.validity = el.validity.valid;
      const attributes = el.getAttributeNames().map(a => `${a}=${el.getAttribute(a)}`);
      // Attributes set the properties.
      const attrs = { error: '', 'error-text': 'E', label: 'L', 'no-asterisk': '', required: '', value: 'v', 'prefix-text': 'P',
        'suffix-text': 'S', 'has-leading-icon': '', 'has-trailing-icon': '', 'supporting-text': 'T', 'text-direction': 'rtl',
        rows: '3', cols: '7', inputmode: 'text', max: '9', maxlength: '8', min: '1', minlength: '2', 'no-spinner': '',
        pattern: 'v+', placeholder: 'H', readonly: '', multiple: '', step: '2', type: 'email', autocomplete: 'on', name: 'n',
        disabled: '' };
      const fromAttributes = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) fromAttributes.setAttribute(k, v);
      stage.append(fromAttributes);
      await fromAttributes.updateComplete;
      const set = read(fromAttributes);
      // Which properties write their attribute (beyond the three every text field writes on its first render).
      const reflected = {};
      for (const [p, v] of [['error', true], ['errorText', 'E'], ['label', 'L'], ['noAsterisk', true], ['required', true],
        ['value', 'v'], ['prefixText', 'P'], ['suffixText', 'S'], ['supportingText', 'T'], ['textDirection', 'rtl'], ['rows', 3],
        ['cols', 7], ['inputMode', 'text'], ['max', '9'], ['maxLength', 8], ['min', '1'], ['minLength', 2], ['noSpinner', true],
        ['pattern', 'v+'], ['placeholder', 'H'], ['readOnly', true], ['multiple', true], ['step', '2'], ['type', 'email'],
        ['autocomplete', 'on'], ['name', 'n'], ['disabled', true]]) {
        const fresh = document.createElement(tag);
        stage.append(fresh);
        await fresh.updateComplete;
        fresh[p] = v;
        await fresh.updateComplete;
        reflected[p] = fresh.getAttributeNames().map(a => `${a}=${fresh.getAttribute(a)}`).filter(a => !attributes.includes(a))
          .join(' ') || null;
        fresh.remove();
      }
      return { defaults, attributes, set, reflected };
    }, {
      defaults: { error: false, errorText: '', label: '', noAsterisk: false, required: false, value: '', prefixText: '', suffixText: '',
        hasLeadingIcon: false, hasTrailingIcon: false, supportingText: '', textDirection: '', rows: 2, cols: 20, inputMode: '',
        max: '', maxLength: -1, min: '', minLength: -1, noSpinner: false, pattern: '', placeholder: '', readOnly: false,
        multiple: false, step: '', type: 'text', autocomplete: '', name: '', disabled: false, selectionDirection: 'native default',
        selectionEnd: 0, selectionStart: 0, valueAsNumber: 'NaN', valueAsDate: null, form: null, validationMessage: false,
        willValidate: true, labels: 0, validity: true },
      attributes: ['inputmode=', 'type=text', 'autocomplete='],
      set: { error: true, errorText: 'E', label: 'L', noAsterisk: true, required: true, value: 'v', prefixText: 'P', suffixText: 'S',
        hasLeadingIcon: true, hasTrailingIcon: true, supportingText: 'T', textDirection: 'rtl', rows: 3, cols: 7, inputMode: 'text',
        max: '9', maxLength: 8, min: '1', minLength: 2, noSpinner: true, pattern: 'v+', placeholder: 'H', readOnly: true,
        multiple: true, step: '2', type: 'email', autocomplete: 'on', name: 'n', disabled: true, selectionDirection: null,
        selectionEnd: null, selectionStart: null, valueAsNumber: 'NaN', valueAsDate: null, form: null,
        validationMessage: true, willValidate: false },
      reflected: { error: 'error=', errorText: null, label: null, noAsterisk: null, required: 'required=', value: null,
        prefixText: null, suffixText: null, supportingText: null, textDirection: null, rows: null, cols: null,
        inputMode: 'inputmode=text', max: null, maxLength: null, min: null, minLength: null, noSpinner: null, pattern: null,
        placeholder: 'placeholder=H', readOnly: 'readonly=', multiple: 'multiple=', step: null, type: 'type=email',
        autocomplete: 'autocomplete=on', name: 'name=n', disabled: 'disabled=' },
    }, tag);
  });
}

test('the text fields dispatch input, change and select from their inner input as @material/web does', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    // A button after the fields, so Tab from the last one moves focus to it in every engine.
    await render(page, `${TAGS.map(t => `<${t} label="L"></${t}>`).join('')}<button>after</button>`);
    await page.evaluate(() => {
      window.seen = [];
      // Listened on the document, so whether each one bubbles out of the stage and composes is seen.
      for (const type of ['input', 'change', 'select']) {
        document.addEventListener(type, e => {
          if (!e.target.localName?.endsWith('-text-field')) return;
          window.seen.push({ tag: e.target.localName, type: e.type, constructor: e.constructor.name, bubbles: e.bubbles,
            composed: e.composed, cancelable: e.cancelable, value: e.target.value });
        });
      }
    });
    for (const [i] of TAGS.entries()) {
      await page.locator('#stage > *').nth(i).click();
      await page.keyboard.type('ab');
      await expect.poll(() => valueAt(page, i)).toBe('ab');
      // Blurring commits the change.
      await page.keyboard.press('Tab');
      await expect.poll(() => page.evaluate(() => window.seen.filter(e => e.type === 'change').length)).toBe(i + 1);
      await page.evaluate(i => document.querySelectorAll('#stage > *')[i].select(), i);
      await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)));
    }
    return page.evaluate(() => window.seen);
  }, TAGS.flatMap(tag => [
    { tag, type: 'input', constructor: 'InputEvent', bubbles: true, composed: true, cancelable: false, value: 'a' },
    { tag, type: 'input', constructor: 'InputEvent', bubbles: true, composed: true, cancelable: false, value: 'ab' },
    { tag, type: 'change', constructor: 'Event', bubbles: true, composed: false, cancelable: false, value: 'ab' },
    { tag, type: 'select', constructor: 'Event', bubbles: true, composed: false, cancelable: false, value: 'ab' },
  ]));
});

// The inner input's own select event, which setSelectionRange() queues in some engines, is redispatched as it is by
// @material/web; it is compared with @material/web, not stated, since engines differ.
test('setting value or the selection by property, or reset(), dispatches no input, change, focus or invalid event', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, tags) => {
    const seen = [];
    for (const tag of tags) {
      const el = document.createElement(tag);
      for (const type of ['input', 'change', 'select', 'focus', 'blur', 'invalid']) {
        el.addEventListener(type, e => seen.push(`${tag} ${e.type}`));
      }
      el.label = 'L';
      stage.append(el);
      await el.updateComplete;
      el.value = 'abc';
      el.setSelectionRange(0, 1);
      el.selectionEnd = 2;
      await el.updateComplete;
      el.reset();
      await el.updateComplete;
    }
    // select events are queued: wait for them.
    await new Promise(resolve => setTimeout(resolve, 50));
    return seen;
  }, TAGS);
  expect(reference.filter(e => !e.endsWith(' select')), '@material/web').toEqual([]);
  expect(candidate, 'Substance').toEqual(reference);
});

test('typing sets value; quirk: after typing, the value attribute no longer changes the value until reset()', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, '<md-outlined-text-field label="L" value="start"></md-outlined-text-field>');
    const el = page.locator('#stage > *');
    const before = await page.evaluate(async () => {
      const el = document.querySelector('#stage > *');
      // Before any typing, the attribute drives the value.
      el.setAttribute('value', 'attr');
      await el.updateComplete;
      return el.value;
    });
    await el.click();
    await page.keyboard.press('End');
    await expect.poll(() => caretAt(page)).toBe(4);
    await page.keyboard.type('!');
    await expect.poll(() => valueAt(page)).toBe('attr!');
    return [before, ...await page.evaluate(async () => {
      const el = document.querySelector('#stage > *');
      const typed = el.value;
      el.setAttribute('value', 'ignored');
      await el.updateComplete;
      const afterAttribute = el.value;
      el.reset();
      await el.updateComplete;
      return [typed, afterAttribute, el.value, el.shadowRoot.querySelector('.input').value];
    })];
  }, ['attr', 'attr!', 'attr!', 'ignored', 'ignored']);
});

test('a text field submits its name and value, a disabled or nameless one nothing', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    stage.innerHTML = `<form>${tags.map((t, i) => `<${t} name="n${i}" value="v${i}"></${t}>`).join('')}
      <md-filled-text-field name="disabled" value="x" disabled></md-filled-text-field>
      <md-outlined-text-field value="nameless"></md-outlined-text-field>
      <md-filled-text-field name="area" type="textarea" value="a\nb"></md-filled-text-field></form>`;
    await Promise.all([...stage.querySelectorAll('*')].filter(el => el.updateComplete).map(el => el.updateComplete));
    const form = stage.querySelector('form');
    const entries = () => [...new FormData(form)];
    const first = entries();
    stage.querySelector('[name=n0]').value = 'changed';
    await stage.querySelector('[name=n0]').updateComplete;
    return [first, entries(), [...form.elements].map(e => e.localName)];
  }, [
    [['n0', 'v0'], ['n1', 'v1'], ['area', 'a\nb']],
    [['n0', 'changed'], ['n1', 'v1'], ['area', 'a\nb']],
    ['md-filled-text-field', 'md-outlined-text-field', 'md-filled-text-field', 'md-outlined-text-field', 'md-filled-text-field'],
  ], TAGS);
});

test('a form reset restores the value attribute and clears a reported error; formStateRestoreCallback sets the value', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><md-outlined-text-field name="n" value="initial" required></md-outlined-text-field></form>';
    const el = stage.querySelector('md-outlined-text-field');
    await el.updateComplete;
    el.value = '';
    el.reportValidity();
    await el.updateComplete;
    const field = el.shadowRoot.querySelector('.field');
    // The message is the engine's own text: the field shows the validation message.
    const reported = [el.value, field.error, field.errorText !== '' && field.errorText === el.validationMessage];
    stage.querySelector('form').reset();
    await el.updateComplete;
    const afterReset = [el.value, field.error, field.errorText];
    el.formStateRestoreCallback('restored');
    await el.updateComplete;
    return [reported, afterReset, el.value];
  }, [['', true, true], ['initial', false, ''], 'restored']);
});

test('required: an empty text field is invalid with the native message; reportValidity shows it as error text', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    stage.innerHTML = '<md-filled-text-field label="L" required supporting-text="S"></md-filled-text-field>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const field = el.shadowRoot.querySelector('.field');
    const input = el.shadowRoot.querySelector('.input');
    const invalid = [];
    el.addEventListener('invalid', e => invalid.push({ cancelable: e.cancelable, bubbles: e.bubbles, composed: e.composed }));
    const snap = () => ({ value: el.value, valid: el.validity.valid, valueMissing: el.validity.valueMissing,
      message: el.validationMessage, fieldError: field.error, errorText: field.errorText, native: input.validationMessage });
    const checked = [el.checkValidity(), snap()];
    await el.updateComplete;
    const reported = [el.reportValidity(), snap()];
    await el.updateComplete;
    const shown = [field.error, field.errorText];
    el.value = 'ok';
    await el.updateComplete;
    // Setting a value does not clear the reported error until validity is reported again.
    const stale = [field.error, field.errorText];
    const again = [el.reportValidity()];
    await el.updateComplete;
    again.push(field.error, field.errorText);
    return { checked, reported, shown, stale, again, invalid };
  });
  expect(reference.checked[0]).toBe(false);
  expect(reference.checked[1]).toMatchObject({ valid: false, valueMissing: true, fieldError: false, errorText: '' });
  expect(reference.checked[1].message).toBe(reference.checked[1].native);
  expect(reference.checked[1].message).not.toBe('');
  expect(reference.shown).toEqual([true, reference.checked[1].message]);
  expect(reference.stale).toEqual(reference.shown);
  expect(reference.again).toEqual([true, false, '']);
  expect(reference.invalid).toEqual([{ cancelable: true, bubbles: false, composed: false }, { cancelable: true, bubbles: false, composed: false }]);
  expect(candidate).toEqual(reference);
});

test('error and error-text override the reported error; setCustomValidity sets a custom error', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-outlined-text-field label="L" required></md-outlined-text-field>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const field = el.shadowRoot.querySelector('.field');
    const snap = () => [el.error, field.error, field.errorText, el.validity.valid];
    el.reportValidity();
    await el.updateComplete;
    const native = snap();
    el.error = true;
    el.errorText = 'Manual';
    await el.updateComplete;
    const manual = snap();
    el.error = false;
    await el.updateComplete;
    const back = snap();
    el.value = 'x';
    el.setCustomValidity('Custom');
    const custom = [el.validity.customError, el.validationMessage, el.reportValidity()];
    await el.updateComplete;
    custom.push(field.errorText);
    el.setCustomValidity('');
    return { native: native.slice(0, 2), manual, back: back.slice(0, 2), custom, valid: el.checkValidity() };
  }, {
    native: [false, true],
    manual: [true, true, 'Manual', false],
    back: [false, true],
    custom: [true, 'Custom', false, 'Custom'],
    valid: true,
  });
});

test('constraint attributes reach validity: pattern, type, min and max, minlength; maxlength only stops typing', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, `
      <md-filled-text-field pattern="[a-z]+" value="A1"></md-filled-text-field>
      <md-filled-text-field type="email" value="nope"></md-filled-text-field>
      <md-filled-text-field type="number" min="1" max="5" value="9"></md-filled-text-field>
      <md-filled-text-field minlength="3" value="ab"></md-filled-text-field>
      <md-filled-text-field maxlength="3" value="abcdef"></md-filled-text-field>
      <md-outlined-text-field type="url" value="https://example.com"></md-outlined-text-field>`);
    const validity = await page.evaluate(() => [...document.querySelectorAll('#stage > *')].map(el => {
      const v = el.validity;
      return Object.keys(Object.getPrototypeOf(v)).filter(k => k !== 'valid' && v[k]);
    }));
    // A programmatic value past maxlength stays; typing stops at maxlength.
    const maxed = page.locator('#stage > *').nth(4);
    await page.evaluate(() => { document.querySelectorAll('#stage > *')[4].value = ''; });
    await maxed.click();
    await page.keyboard.type('wxyz');
    await expect.poll(() => valueAt(page, 4)).toBe('wxy');
    const typed = await page.evaluate(() => document.querySelectorAll('#stage > *')[4].value);
    return { validity, typed };
  }, {
    validity: [['patternMismatch'], ['typeMismatch'], ['rangeOverflow'], [], [], []],
    typed: 'wxy',
  });
});

test('quirk: minlength reports tooShort only after the user edits, as the native input does', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, '<md-outlined-text-field minlength="3" value="ab"></md-outlined-text-field>');
    const before = await page.evaluate(() => document.querySelector('#stage > *').validity.tooShort);
    await page.locator('#stage > *').click();
    await page.keyboard.press('End');
    await expect.poll(() => caretAt(page)).toBe(2);
    await page.keyboard.press('Backspace');
    await expect.poll(() => valueAt(page)).toBe('a');
    return [before, await page.evaluate(() => {
      const el = document.querySelector('#stage > *');
      return [el.value, el.validity.tooShort];
    })];
  }, [false, ['a', true]]);
});

test('a form submission with an invalid text field is blocked and shows the error; quirk: a disabled one is not validated but reports valueMissing', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = `<form><md-filled-text-field name="a" required></md-filled-text-field>
      <md-outlined-text-field name="b" required disabled></md-outlined-text-field></form>`;
    const [a, b] = stage.querySelectorAll('form > *');
    await Promise.all([a.updateComplete, b.updateComplete]);
    const form = stage.querySelector('form');
    let submitted = 0;
    form.addEventListener('submit', e => { submitted++; e.preventDefault(); });
    form.requestSubmit();
    await a.updateComplete;
    await new Promise(resolve => setTimeout(resolve, 0));
    const blocked = [submitted, a.shadowRoot.querySelector('.field').error, b.shadowRoot.querySelector('.field').error,
      b.willValidate, b.validity.valid];
    a.value = 'x';
    await a.updateComplete;
    form.requestSubmit();
    await a.updateComplete;
    // A successful submission clears the reported error.
    return { blocked, submitted, after: a.shadowRoot.querySelector('.field').error };
  }, { blocked: [0, true, false, false, false], submitted: 1, after: false });
});

test('reporting validity focuses the reported text field: alone, or the first invalid one of a form; a fixed form clears the errors', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = `<button id="other">other</button><md-outlined-text-field id="lone" label="L" required></md-outlined-text-field>
      <form><md-filled-text-field label="A" required></md-filled-text-field>
      <md-outlined-text-field label="B" required></md-outlined-text-field></form>`;
    const lone = stage.querySelector('#lone');
    const form = stage.querySelector('form');
    const [a, b] = form.children;
    const all = [lone, a, b];
    await Promise.all(all.map(el => el.updateComplete));
    const settle = async () => {
      await Promise.all(all.map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve, 0));
      await Promise.all(all.map(el => el.updateComplete));
    };
    const name = el => el?.id || el?.getAttribute?.('label') || el?.localName || null;
    const focus = () => [name(document.activeElement), document.activeElement?.shadowRoot?.activeElement?.localName ?? null];
    const errors = () => [a, b].map(el => el.shadowRoot.querySelector('.field').error);
    const other = stage.querySelector('#other');
    const out = {};
    // A lone text field that is not focused: its own reportValidity() focuses it.
    other.focus();
    out.lone = [lone.reportValidity()];
    await settle();
    out.lone.push(...focus(), lone.shadowRoot.querySelector('.field').error);
    // Two invalid text fields in a form: form.reportValidity() focuses only the first, and both show their errors.
    other.focus();
    out.formReport = [form.reportValidity()];
    await settle();
    out.formReport.push(...focus(), ...errors());
    // The same through a submission that is blocked.
    other.focus();
    form.requestSubmit();
    await settle();
    out.formSubmit = [...focus(), ...errors()];
    // Fixed: form.reportValidity() passes and clears both errors.
    a.value = 'x';
    b.value = 'y';
    await settle();
    out.fixed = [form.reportValidity()];
    await settle();
    out.fixed.push(...errors());
    // An invalid event that is not trusted (dispatched by a script) is ignored: no error is shown.
    const fresh = document.createElement('md-filled-text-field');
    fresh.required = true;
    stage.append(fresh);
    await fresh.updateComplete;
    fresh.dispatchEvent(new Event('invalid', { cancelable: true }));
    await fresh.updateComplete;
    out.synthetic = [fresh.validity.valid, fresh.shadowRoot.querySelector('.field').error];
    return out;
  }, {
    lone: [false, 'lone', 'input', true],
    formReport: [false, 'A', 'input', true, true],
    formSubmit: ['A', 'input', true, true],
    fixed: [true, false, false],
    synthetic: [false, false],
  });
});

// Every type @material/web's TextFieldType lists, typed into with the real keyboard: the native control it renders,
// the value, the input and change events, and the selection where the native type supports one. Selection support is
// stated, and the result is also compared with a native <input> (or <textarea>) of the same type in the same engine.
const TYPED = [
  ['text', 'abc'], ['email', 'user'], ['number', '42'], ['password', 'hunter'], ['search', 'query'], ['tel', '555'],
  ['url', 'https://example.com'], ['textarea', 'line'],
];
test('every supported input type renders its native control and takes typed input with input and change events', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, `${TYPED.map(([type]) => `<md-outlined-text-field type="${type}" label="L"></md-outlined-text-field>`).join('')}
      <button>after</button>`);
    await page.evaluate(() => {
      window.seen = [];
      for (const type of ['input', 'change']) {
        document.addEventListener(type, e => {
          if (e.target.localName === 'md-outlined-text-field') window.seen.push(`${e.target.type} ${e.type}`);
        });
      }
    });
    const out = [];
    for (const [i, [type, text]] of TYPED.entries()) {
      await page.evaluate(i => document.querySelectorAll('#stage > *')[i].focus(), i);
      await expect.poll(() => page.evaluate(i => document.activeElement === document.querySelectorAll('#stage > *')[i], i)).toBe(true);
      await page.keyboard.type(text);
      await expect.poll(() => valueAt(page, i)).toBe(text);
      await page.keyboard.press('Tab');
      await expect.poll(() => page.evaluate(() => window.seen.filter(e => e.endsWith(' change')).length)).toBe(i + 1);
      out.push(await page.evaluate(async ({ i, type, text }) => {
        const el = document.querySelectorAll('#stage > *')[i];
        await el.updateComplete;
        const control = el.shadowRoot.querySelector('.input');
        const native = document.createElement(type === 'textarea' ? 'textarea' : 'input');
        if (type !== 'textarea') native.type = type;
        native.value = text;
        document.body.append(native);
        const selection = node => {
          try {
            node.setSelectionRange(1, 2);
            return [node.selectionStart, node.selectionEnd];
          } catch (e) {
            return e.name;
          }
        };
        const result = {
          type, control: control.localName, controlType: control.type, value: el.value, populated: el.shadowRoot.querySelector('.field').populated,
          events: window.seen.filter(e => e.startsWith(`${type} `)), selection: selection(el),
        };
        result.asNative = JSON.stringify(result.selection) === JSON.stringify(selection(native));
        native.remove();
        return result;
      }, { i, type, text }));
    }
    return out;
  }, TYPED.map(([type, text]) => ({
    type, control: type === 'textarea' ? 'textarea' : 'input', controlType: type, value: text, populated: true,
    events: [...[...text].map(() => `${type} input`), `${type} change`],
    selection: ['email', 'number'].includes(type) ? 'InvalidStateError' : [1, 2], asNative: true,
  })));
});

// The date and time types (Material's UnsupportedTextFieldType, which it renders all the same): the inner input has the
// type a native <input> of that type has in the same engine (an engine without the type falls back to text), and value,
// valueAsNumber, valueAsDate, stepUp() and the selection behave as on that native input.
const DATED = [['date', '2024-01-02'], ['time', '10:30'], ['datetime-local', '2024-01-02T10:30'], ['month', '2024-01'], ['week', '2024-W02']];
test('the date and time types render their native input, and value, valueAsNumber, valueAsDate, stepUp() and selection behave as on it', async ({ openPair }) => {
  await same(openPair, async (stage, dated) => {
    const out = [];
    for (const [type, value] of dated) {
      stage.innerHTML = `<md-outlined-text-field type="${type}" label="L"></md-outlined-text-field><input type="${type}">`;
      const el = stage.firstElementChild;
      const native = stage.lastElementChild;
      await el.updateComplete;
      const control = el.shadowRoot.querySelector('.input');
      const read = node => {
        const date = node.valueAsDate;
        let selection;
        try {
          node.setSelectionRange(0, 1);
          selection = [node.selectionStart, node.selectionEnd];
        } catch (e) {
          selection = e.name;
        }
        return [node.value, String(node.valueAsNumber), date ? date.toISOString() : null, selection];
      };
      const step = node => {
        try {
          node.stepUp();
          return node.value;
        } catch (e) {
          return e.name;
        }
      };
      el.value = value;
      native.value = value;
      await el.updateComplete;
      const set = JSON.stringify(read(el)) === JSON.stringify(read(native));
      const stepped = [step(el), step(native)];
      await el.updateComplete;
      out.push({ type, controlType: control.type === native.type, set,
        stepped: stepped[0] === stepped[1], populated: el.shadowRoot.querySelector('.field').populated });
    }
    return out;
  }, DATED.map(([type]) => ({ type, controlType: true, set: true, stepped: true, populated: true })), DATED);
});

test('quirk: a disabled fieldset disables the text field, which stays disabled when the fieldset is enabled again', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><fieldset><md-outlined-text-field name="n" value="v"></md-outlined-text-field></fieldset></form>';
    const fieldset = stage.querySelector('fieldset');
    const el = stage.querySelector('md-outlined-text-field');
    await el.updateComplete;
    const input = () => el.shadowRoot.querySelector('.input');
    fieldset.disabled = true;
    await el.updateComplete;
    const off = [el.disabled, input().disabled, [...new FormData(stage.querySelector('form'))].length];
    fieldset.disabled = false;
    await el.updateComplete;
    return [off, [el.disabled, input().disabled]];
  }, [[true, true, 0], [true, true]]);
});

test('Tab and focus() reach the inner input; a disabled text field is skipped; the field shows focus', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, `<button id="before">b</button><md-filled-text-field label="A"></md-filled-text-field>
      <md-outlined-text-field label="B" disabled></md-outlined-text-field><md-outlined-text-field label="C"></md-outlined-text-field>`);
    const where = () => page.evaluate(async () => {
      const active = document.activeElement;
      await active?.updateComplete;
      return [active?.localName ?? null, active?.label ?? null, active?.shadowRoot?.activeElement?.localName ?? null,
        active?.shadowRoot?.querySelector('.field')?.focused ?? null];
    });
    await page.locator('#before').focus();
    const seen = [];
    for (const label of ['A', 'C']) {
      await page.keyboard.press('Tab');
      await expect.poll(async () => (await where())[1]).toBe(label);
      seen.push(await where());
    }
    await page.evaluate(() => document.querySelectorAll('#stage > *')[1].focus());
    seen.push(await where());
    await page.evaluate(() => document.querySelectorAll('#stage > *')[1].blur());
    seen.push(await where());
    return seen;
  }, [
    ['md-filled-text-field', 'A', 'input', true],
    ['md-outlined-text-field', 'C', 'input', true],
    ['md-filled-text-field', 'A', 'input', true],
    ['body', null, null, null],
  ]);
});

// Quirk: focus() renders the inner input at once, but the field around it has not yet rendered the slot that shows it.
// Whether an engine focuses an input not yet slotted differs (Chromium does not, WebKit does), so that outcome is compared
// with @material/web rather than stated.
test('focus() renders the input of a text field connected in the same task; once rendered, focus() focuses the input', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      const el = document.createElement(tag);
      stage.append(el);
      el.focus();
      const now = [document.activeElement === el, Boolean(el.shadowRoot.querySelector('.input'))];
      await el.updateComplete;
      await el.shadowRoot.querySelector('.field').updateComplete;
      el.focus();
      out.push([now, document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null]);
    }
    return out;
  }, TAGS);
  expect(reference.map(([[, rendered], ...rest]) => [rendered, ...rest]), '@material/web').toEqual(TAGS.map(() => [true, true, 'input']));
  expect(candidate, 'Substance').toEqual(reference);
});

test('type="textarea" renders a textarea: Enter adds a line, rows and cols size it, and value methods do not apply', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, '<md-filled-text-field type="textarea" rows="3" cols="10" label="L"></md-filled-text-field>');
    await page.locator('#stage > *').click();
    await page.keyboard.type('a');
    await expect.poll(() => valueAt(page)).toBe('a');
    await page.keyboard.press('Enter');
    await expect.poll(() => valueAt(page)).toBe('a\n');
    await page.keyboard.type('b');
    await expect.poll(() => valueAt(page)).toBe('a\nb');
    return page.evaluate(() => {
      const el = document.querySelector('#stage > *');
      const area = el.shadowRoot.querySelector('textarea');
      const thrown = [];
      for (const method of ['stepUp', 'stepDown', 'showPicker']) {
        try { el[method](); thrown.push(null); } catch (e) { thrown.push(e.name); }
      }
      return { value: el.value, rows: area.rows, cols: area.cols, valueAsNumber: String(el.valueAsNumber), valueAsDate: el.valueAsDate,
        thrown, populated: el.shadowRoot.querySelector('.field').populated };
    });
  }, { value: 'a\nb', rows: 3, cols: 10, valueAsNumber: 'NaN', valueAsDate: null, thrown: [null, null, null], populated: true });
});

// Quirk: the value is bound to the inner input as a property, never as its value attribute, so steps count from 0 (not
// from the value attribute, as a native input with a value attribute and no min would).
test('quirk: number fields step from 0 with stepUp(), stepDown() and the arrow keys; valueAsNumber reads and writes the value', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, '<md-outlined-text-field type="number" value="1" step="2" max="6" label="L"></md-outlined-text-field>');
    const steps = await page.evaluate(() => {
      const el = document.querySelector('#stage > *');
      const out = [];
      el.stepUp();
      out.push(el.value);
      el.stepUp(5);
      out.push(el.value);
      el.stepDown();
      out.push(el.value, el.valueAsNumber);
      el.valueAsNumber = 3;
      out.push(el.value);
      return out;
    });
    await page.locator('#stage > *').click();
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => valueAt(page)).toBe('4');
    return [...steps, await page.evaluate(() => document.querySelector('#stage > *').value)];
  }, ['2', '6', '4', 4, '3', '4']);
});

test('select(), setSelectionRange() and setRangeText() act on the inner input', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-filled-text-field value="hello world"></md-filled-text-field><input value="hello world">';
    const el = stage.firstElementChild;
    const native = stage.lastElementChild;
    await el.updateComplete;
    // The direction of a selection made without one is the platform's, so it is compared with a native <input>'s after
    // the same call in the same engine.
    const sel = () => [el.selectionStart, el.selectionEnd, el.selectionDirection === native.selectionDirection ? 'as native'
      : el.selectionDirection];
    el.select();
    native.select();
    const all = sel();
    el.setSelectionRange(1, 3, 'backward');
    native.setSelectionRange(1, 3, 'backward');
    const range = [el.selectionStart, el.selectionEnd, el.selectionDirection];
    el.selectionStart = 0;
    el.setRangeText('HE');
    const immediate = [el.value, el.shadowRoot.querySelector('.input').value];
    await el.updateComplete;
    const after = el.value;
    // The four-argument form replaces the given range and sets the selection as selectMode says.
    el.setRangeText('__', 2, 4, 'select');
    const ranged = [el.value, el.selectionStart, el.selectionEnd];
    el.setRangeText('!', 0, 0, 'end');
    ranged.push(el.value, el.selectionStart, el.selectionEnd);
    await el.updateComplete;
    return { all, range, immediate, after, ranged };
  }, { all: [0, 11, 'as native'], range: [1, 3, 'backward'], immediate: ['HElo world', 'HElo world'], after: 'HElo world',
    ranged: ['HE__ world', 2, 4, '!HE__ world', 1, 1] });
});

test('icons: slotting an icon sets has-leading-icon or has-trailing-icon and lays out the field ends', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      stage.innerHTML = `<${tag} label="L"><span slot="leading-icon">L</span></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => setTimeout(resolve, 0));
      await el.updateComplete;
      const field = el.shadowRoot.querySelector('.field');
      // has-leading-icon and has-trailing-icon do not reflect.
      const state = () => [el.hasLeadingIcon, el.hasTrailingIcon, field.hasStart, field.hasEnd, el.hasAttribute('has-leading-icon'),
        el.hasAttribute('has-trailing-icon')];
      const leading = state();
      const trailing = document.createElement('span');
      trailing.slot = 'trailing-icon';
      el.append(trailing);
      await new Promise(resolve => setTimeout(resolve, 0));
      await el.updateComplete;
      out.push([leading, state()]);
    }
    return out;
  }, TAGS.map(() => [[true, false, true, false, false, false], [true, true, true, true, false, false]]), TAGS);
});

test('prefix, suffix, counter, placeholder and text-direction render as @material/web renders them', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = `<md-outlined-text-field label="L" prefix-text="$" suffix-text=".00" maxlength="10" value="12"
      placeholder="P" text-direction="rtl"></md-outlined-text-field>`;
    const el = stage.firstElementChild;
    await el.updateComplete;
    const root = el.shadowRoot;
    const field = root.querySelector('.field');
    const out = [root.querySelector('.prefix')?.textContent, root.querySelector('.suffix')?.textContent, field.count, field.max,
      root.querySelector('.input').placeholder, root.querySelector('.input').style.direction,
      field.shadowRoot.querySelector('.counter')?.textContent];
    el.value = '';
    await el.updateComplete;
    // Without a value and unfocused the affixes are hidden by the field, but still rendered.
    out.push(Boolean(root.querySelector('.prefix')), field.populated);
    return out;
  }, ['$', '.00', 2, 10, 'P', 'rtl', '2 / 10', true, false]);
});

test('ARIA: the label, aria-label and supporting text name and describe the inner input', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = `<md-filled-text-field label="Name" supporting-text="Help"></md-filled-text-field>
      <md-outlined-text-field label="Name" aria-label="Override"></md-outlined-text-field>
      <md-outlined-text-field type="textarea" label="Area" required></md-outlined-text-field>`;
    const els = [...stage.children];
    await Promise.all(els.map(el => el.updateComplete));
    return els.map(el => {
      const input = el.shadowRoot.querySelector('.input');
      return [input.getAttribute('aria-label'), input.getAttribute('aria-describedby'), input.getAttribute('aria-invalid'),
        el.getAttribute('role')];
    });
  }, [['Name', 'description', 'false', null], ['Override', 'description', 'false', null], ['Area', 'description', 'false', null]]);
});

test('a label lists the text field in labels, and clicking it focuses the inner input', async ({ openPair }) => {
  await sameWithInput(openPair, async page => {
    await render(page, '<label for="t">Text</label><md-outlined-text-field id="t"></md-outlined-text-field>');
    await page.locator('label').click();
    return page.evaluate(() => {
      const el = document.getElementById('t');
      return [el.labels.length, document.activeElement === el, el.shadowRoot.activeElement?.localName ?? null];
    });
  }, [1, true, 'input']);
});

test('the text fields dispatch no event of their own when they connect, render and change state', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const seen = [];
    for (const tag of tags) {
      const el = document.createElement(tag);
      for (const type of ['change', 'input', 'select', 'invalid', 'focus', 'blur', 'click']) {
        el.addEventListener(type, e => seen.push(`${tag} ${e.type}`));
      }
      el.label = 'L';
      stage.append(el);
      await el.updateComplete;
      el.error = true;
      el.disabled = true;
      el.value = 'v';
      await el.updateComplete;
    }
    return seen;
  }, [], TAGS);
});

test('the text field classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, (stage, tags) => tags.map(tag => customElements.get(tag).styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })), TAGS);
  expect(reference.map(s => s.length)).toEqual([2, 2]);
  expect(candidate).toEqual(reference);
});

test('the text field dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-outlined-text-field label="L"><i slot="leading-icon">i</i></md-outlined-text-field>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve, 0));
    await el.updateComplete;
    const leadingRight = () => el.shadowRoot.querySelector('.icon.leading').getBoundingClientRect().x
      > el.shadowRoot.querySelector('.input').getBoundingClientRect().x;
    const seen = [el.dir, el.getAttribute('dir'), leadingRight()];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), leadingRight());
    return seen;
  }, ['', null, true, 'ltr', 'ltr', false]);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the text fields draw with system colours, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tags) => {
      stage.innerHTML = tags.map(t => `<${t} label="L" value="v" disabled></${t}><${t} label="L" value="v"></${t}>`).join('');
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const input = getComputedStyle(el.shadowRoot.querySelector('.input'));
        return [input.color, input.backgroundColor, input.opacity];
      }) };
    }, TAGS);
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and textfield/class.js defines no text field.
test('Substance: importing a text field module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async urls => {
    const out = [];
    for (const url of urls) {
      const tag = `md-${/textfield\/(.+)-text-field\.js$/.exec(url)[1]}-text-field`;
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, entries.substance);
  expect(result).toEqual(VARIANTS.map(() => ({ kept: true, differs: true })));
});

test('Substance: textfield/class.js exports the two classes and defines no text field, only the fields they render', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async ({ url, tags }) => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: tags.filter(t => customElements.get(t)),
      fields: ['md-filled-field', 'md-outlined-field'].filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, { url: substanceUrl('textfield/class'), tags: TAGS });
  expect(result).toEqual({ exports: Object.values(CLASSES).sort(), defined: [], fields: ['md-filled-field', 'md-outlined-field'],
    named: VARIANTS.map(() => true) });
});
