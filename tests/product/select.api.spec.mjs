// md-filled-select, md-outlined-select and md-select-option, public API and quirks: every check runs the same page code
// against @material/web 2.5.0 and Substance in the same engine and run, and expects the same, stated result from both.
// Pointer selection, keyboard navigation, typeahead and focus use real input. The registration checks at the end cover
// the Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './select.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const MODULES = [['md-filled-select', 'MdFilledSelect', 0], ['md-outlined-select', 'MdOutlinedSelect', 1],
  ['md-select-option', 'MdSelectOption', 2]];
const SELECTS = ['md-filled-select', 'md-outlined-select'];

// Runs `fn(stage, arg)` in a fresh stage in a page. `window.settle(root)` waits for every select, option and menu in
// `root` to finish updating and for two frames.
const run = (page, fn, arg) => page.evaluate(async ({ source, arg }) => {
  await window.harnessReady;
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.cssText = 'position: relative; padding: 8px';
  document.body.replaceChildren(stage);
  window.settle = async root => {
    const all = () => [...root.querySelectorAll('md-filled-select, md-outlined-select, md-select-option')]
      .flatMap(el => [el, ...(el.shadowRoot?.querySelectorAll('md-menu') ?? [])]);
    await Promise.all(all().map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(all().map(el => el.updateComplete));
  };
  return new Function('stage', 'arg', `return (${source})(stage, arg);`)(stage, arg);
}, { source: fn.toString(), arg });

// Runs `fn(stage, arg)` in both pages and returns [reference, candidate]; a page that fails is named in the error.
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  const named = (name, promise) => promise.catch(error => { throw new Error(`${name}: ${error.message}`); });
  return [await named('@material/web', run(pages.reference, fn, arg)), await named('Substance', run(pages.candidate, fn, arg))];
}

async function same(openPair, fn, expected, arg) {
  const [reference, candidate] = await both(openPair, fn, arg);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

// Runs `script(page)` (Playwright input and page reads) on both pages, each after `setup` ran in a fresh stage, and
// expects the same, stated result from both.
async function drivenSame(openPair, setup, arg, script, expected) {
  const pages = await openPair(pair);
  const out = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, setup, arg);
    out.push(await script(page));
  }
  expect(out[0], '@material/web').toEqual(expected);
  expect(out[1], 'Substance').toEqual(out[0]);
}

const option = (value, headline, attributes = '') =>
  `<md-select-option value="${value}"${attributes}><div slot="headline">${headline}</div></md-select-option>`;
// A select of `tag` with a blank option and three fruits; `attributes` go on the select, `selected` names the selected
// fruit's value.
const SELECT = (tag, attributes = '', selected = '') => `<${tag} id="select" label="Fruit"${attributes}>`
  + '<md-select-option aria-label="blank"></md-select-option>'
  + ['apple', 'apricot', 'banana'].map(v => option(v, v[0].toUpperCase() + v.slice(1), v === selected ? ' selected' : '')).join('')
  + `</${tag}>`;

// Renders `markup`, logs every select and option event (window.log) and settles.
async function logged(stage, markup) {
  window.log = [];
  stage.innerHTML = markup;
  const name = el => el.id || el.value || el.localName;
  const describe = e => `${e.type} ${name(e.target)} bubbles=${e.bubbles} composed=${e.composed}`
    + ` ${e.constructor.name}${e.detail?.reason ? ` reason=${JSON.stringify(e.detail.reason)}` : ''}`;
  for (const el of stage.querySelectorAll('md-filled-select, md-outlined-select')) {
    for (const type of ['input', 'change', 'opening', 'opened', 'closing', 'closed']) {
      el.addEventListener(type, e => window.log.push(`${describe(e)} value=${el.value}`));
    }
  }
  for (const el of stage.querySelectorAll('md-select-option')) {
    for (const type of ['close-menu', 'request-selection', 'request-deselection']) {
      el.addEventListener(type, e => e.target === el && window.log.push(describe(e)));
    }
  }
  await window.settle(stage);
}
const take = page => page.evaluate(() => window.log.splice(0));
const state = page => page.evaluate(() => {
  const select = document.querySelector('#select');
  return { value: select.value, selectedIndex: select.selectedIndex, displayText: select.displayText, open: select.open,
    selected: select.options.filter(o => o.selected).map(o => o.value) };
});
// The focused element: an option's value, a select's id, or another element's name.
const focused = page => page.evaluate(() => {
  let el = document.activeElement;
  if (!el || el === document.body) return null;
  if (el.localName === 'md-select-option') return `option ${el.value}`;
  const inner = el.shadowRoot?.activeElement;
  return `${el.id || el.localName}${inner ? ` > ${inner.localName}` : ''}`;
});
// Waits for the select's menu animations to end (an open or close takes up to 500 ms) and for the updates.
const rest = page => page.evaluate(async () => {
  for (let i = 0; i < 6; i++) {
    const menus = [...document.querySelectorAll('md-filled-select, md-outlined-select')].map(s => s.shadowRoot.querySelector('md-menu'));
    await Promise.all(menus.flatMap(m => [m.updateComplete, ...m.shadowRoot.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))]));
    await new Promise(resolve => setTimeout(resolve, 50));
  }
});

for (const [tag, name, i] of MODULES) {
  test(`${tag} is defined as the ${name} exported by ${entries.material[i].split('/lib/material/')[1]}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const results = [];
    for (const [page, url] of [[pages.reference, entries.material[i]], [pages.candidate, entries.substance[i]]]) {
      results.push(await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: El.formAssociated ?? null,
          delegatesFocus: El.shadowRootOptions.delegatesFocus ?? false, mode: El.shadowRootOptions.mode };
      }, { url, tag, name }));
    }
    const select = tag !== 'md-select-option';
    expect(results[0]).toEqual({ exports: [name], defined: true, instance: true, formAssociated: select ? true : null,
      delegatesFocus: true, mode: 'open' });
    expect(results[1]).toEqual(results[0]);
  });
}

test('md-filled-select, md-outlined-select and md-select-option render @material/web\'s shadow trees', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(),
        ...(node.shadowRoot && ['md-item', 'md-filled-field', 'md-outlined-field'].includes(node.localName)
          ? [['#shadow', ...[...node.shadowRoot.childNodes].map(shape).filter(Boolean)]] : []),
        ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    const opts = '<md-select-option value="a" selected><div slot="headline">A</div></md-select-option>'
      + '<md-select-option value="b" disabled>B</md-select-option>';
    for (const markup of [
      `<md-filled-select>${opts}</md-filled-select>`, `<md-outlined-select>${opts}</md-outlined-select>`,
      `<md-filled-select label="L" supporting-text="S" required error error-text="E" has-leading-icon><i slot="leading-icon"></i>${opts}</md-filled-select>`,
      `<md-outlined-select label="L" disabled no-asterisk required menu-positioning="fixed" clamp-menu-width>${opts}</md-outlined-select>`,
      '<md-select-option>A</md-select-option>', '<md-select-option selected value="v"><div slot="headline">A</div><i slot="end"></i></md-select-option>',
      '<md-select-option disabled>A</md-select-option>',
    ]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await window.settle(stage);
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort() });
    }
    return out;
  });
  expect(reference[0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

// Properties: defaults (of `props` and of the other public properties in `also`), reflection when set, and the value
// an attribute (set to '7', then removed) gives, read in the page.
async function properties(stage, { tag, props, also = [] }) {
  const make = async () => {
    stage.innerHTML = `<${tag}></${tag}>`;
    await stage.firstElementChild.updateComplete;
    return stage.firstElementChild;
  };
  const read = v => (v instanceof NodeList || Array.isArray(v) ? [...v].length : v ?? null);
  const el = await make();
  const defaults = {};
  for (const [p] of props) defaults[p] = read(el[p]);
  for (const p of also) defaults[p] = read(el[p]);
  const initialAttributes = el.getAttributeNames().sort();
  const reflected = {};
  const fromAttribute = {};
  for (const [p, value, attribute] of props) {
    const fresh = await make();
    fresh[p] = value;
    await fresh.updateComplete;
    const now = fresh.getAttributeNames();
    reflected[p] = now.filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`)
      .concat(initialAttributes.filter(a => !now.includes(a)).map(a => `-${a}`));
    if (!attribute) continue;
    const parsed = await make();
    parsed.setAttribute(attribute, '7');
    fromAttribute[attribute] = parsed[p];
    parsed.removeAttribute(attribute);
    fromAttribute[`${attribute} removed`] = parsed[p];
  }
  return { defaults, initialAttributes, reflected, fromAttribute };
}

for (const tag of SELECTS) {
  test(`${tag} properties have @material/web's defaults and reflect as it does`, async ({ openPair }) => {
    await same(openPair, properties, {
      defaults: { quick: false, required: false, noAsterisk: false, errorText: '', label: '', supportingText: '',
        error: false, menuPositioning: 'popover', clampMenuWidth: false, typeaheadDelay: 200, hasLeadingIcon: false,
        displayText: '', menuAlign: 'start', disabled: false, name: '', value: '', selectedIndex: -1, options: 0,
        selectedOptions: 0, form: null, labels: 0, validationMessage: '', willValidate: true },
      initialAttributes: [],
      // Quirk: required does not reflect (error and disabled do).
      reflected: { quick: [], required: [], noAsterisk: [], errorText: [], label: [], supportingText: [],
        error: ['error='], menuPositioning: [], clampMenuWidth: [], typeaheadDelay: [], hasLeadingIcon: [],
        displayText: [], menuAlign: [], disabled: ['disabled='], name: ['name=x'] },
      // Quirk: removing a string or number attribute sets its property to null, as with any Lit attribute; typeahead-delay
      // and display-text are read as given.
      fromAttribute: { quick: true, 'quick removed': false, required: true, 'required removed': false,
        'no-asterisk': true, 'no-asterisk removed': false, 'error-text': '7', 'error-text removed': null, label: '7',
        'label removed': null, 'supporting-text': '7', 'supporting-text removed': null, error: true, 'error removed': false,
        'menu-positioning': '7', 'menu-positioning removed': null, 'clamp-menu-width': true, 'clamp-menu-width removed': false,
        'typeahead-delay': 7, 'typeahead-delay removed': null, 'has-leading-icon': true, 'has-leading-icon removed': false,
        'display-text': '7', 'display-text removed': null, 'menu-align': '7', 'menu-align removed': null, disabled: true,
        'disabled removed': false, name: '7', 'name removed': '' },
    }, { tag, also: ['value', 'selectedIndex', 'options', 'selectedOptions', 'form', 'labels', 'validationMessage', 'willValidate'],
      props: [['quick', true, 'quick'], ['required', true, 'required'], ['noAsterisk', true, 'no-asterisk'],
        ['errorText', 'x', 'error-text'], ['label', 'x', 'label'], ['supportingText', 'x', 'supporting-text'],
        ['error', true, 'error'], ['menuPositioning', 'fixed', 'menu-positioning'], ['clampMenuWidth', true, 'clamp-menu-width'],
        ['typeaheadDelay', 3, 'typeahead-delay'], ['hasLeadingIcon', true, 'has-leading-icon'],
        ['displayText', 'x', 'display-text'], ['menuAlign', 'end', 'menu-align'], ['disabled', true, 'disabled'],
        ['name', 'x', 'name']] });
  });
}

test('md-select-option properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, properties, {
    defaults: { disabled: false, selected: false, value: '', typeaheadText: '', displayText: '', isMenuItem: true,
      type: 'option' },
    // The md-menu-item attribute (isMenuItem), which a menu finds its items by, is written on the first update.
    initialAttributes: ['md-menu-item'],
    // selected does not reflect as an attribute; it is written to data-aria-selected for the item's aria-selected.
    reflected: { disabled: ['disabled='], selected: ['data-aria-selected=true'], value: [], typeaheadText: [], displayText: [], isMenuItem: ['-md-menu-item'] },
    fromAttribute: { disabled: true, 'disabled removed': false, selected: true, 'selected removed': false, value: '7',
      'value removed': null, 'typeahead-text': '7', 'typeahead-text removed': '', 'display-text': '7',
      'display-text removed': '', 'md-menu-item': true, 'md-menu-item removed': false },
  }, { tag: 'md-select-option', also: ['type'], props: [['disabled', true, 'disabled'], ['selected', true, 'selected'],
    ['value', 'x', 'value'], ['typeaheadText', 'x', 'typeahead-text'], ['displayText', 'x', 'display-text'],
    ['isMenuItem', false, 'md-menu-item']] });
});

for (const tag of SELECTS) {
  test(`${tag}: the selected option sets value, selectedIndex and displayText; select(), selectIndex() and value select another`, async ({ openPair }) => {
    await same(openPair, async (stage, markup) => {
      stage.innerHTML = markup;
      await window.settle(stage);
      const select = stage.firstElementChild;
      const read = () => ({ value: select.value, selectedIndex: select.selectedIndex, displayText: select.displayText,
        selected: select.selectedOptions.map(o => o.value), label: select.shadowRoot.querySelector('#label').textContent.trim() });
      const out = [read()];
      select.select('banana');
      await window.settle(stage);
      out.push(read());
      select.selectIndex(0);
      await window.settle(stage);
      out.push(read());
      select.value = 'apple';
      await window.settle(stage);
      out.push(read());
      // Quirk: a value no option has changes nothing (the selection and the value stay).
      select.value = 'cherry';
      await window.settle(stage);
      out.push(read());
      select.selectedIndex = 3;
      await window.settle(stage);
      out.push(read());
      // Quirk: an index out of range changes nothing either.
      select.selectedIndex = 9;
      await window.settle(stage);
      out.push(read());
      return out;
    }, [
      { value: 'apricot', selectedIndex: 2, displayText: 'Apricot', selected: ['apricot'], label: 'Apricot' },
      { value: 'banana', selectedIndex: 3, displayText: 'Banana', selected: ['banana'], label: 'Banana' },
      { value: '', selectedIndex: 0, displayText: '', selected: [''], label: '' },
      { value: 'apple', selectedIndex: 1, displayText: 'Apple', selected: ['apple'], label: 'Apple' },
      { value: 'apple', selectedIndex: 1, displayText: 'Apple', selected: ['apple'], label: 'Apple' },
      { value: 'banana', selectedIndex: 3, displayText: 'Banana', selected: ['banana'], label: 'Banana' },
      { value: 'banana', selectedIndex: 3, displayText: 'Banana', selected: ['banana'], label: 'Banana' },
    ], SELECT(tag, '', 'apricot'));
  });
}

test('clicking the select opens its menu, dispatching opening and opened; clicking an option dispatches input and change, then closes it', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-outlined-select'), async page => {
    const seen = [];
    await page.locator('#select').click();
    await rest(page);
    seen.push(await take(page), await state(page), await focused(page));
    await page.locator('md-select-option[value=apricot]').click();
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await rest(page);
    seen.push(await take(page), await state(page), await focused(page));
    return seen;
  }, [
    ['opening select bubbles=false composed=false Event value=', 'opened select bubbles=false composed=false Event value='],
    // Quirk: with no option marked selected, none is selected (selectedIndex -1), unlike a native <select>, which selects
    // its first option; opening then focuses the first option.
    { value: '', selectedIndex: -1, displayText: '', open: true, selected: [] },
    'option ',
    [
      'close-menu apricot bubbles=true composed=true CustomEvent reason={"kind":"click-selection"}',
      // Quirk: input is a plain Event (the manifest and docs type it InputEvent, as @material/web's do).
      'input select bubbles=true composed=true Event value=apricot',
      'change select bubbles=true composed=false Event value=apricot',
      'closing select bubbles=false composed=false Event value=apricot',
      // The option asks to be selected only once the select, which already selected it, starts closing.
      'request-selection apricot bubbles=true composed=true Event',
      'closed select bubbles=false composed=false Event value=apricot',
    ],
    { value: 'apricot', selectedIndex: 2, displayText: 'Apricot', open: false, selected: ['apricot'] },
    // Focus returns to the field.
    'select > md-outlined-field',
  ]);
});

test('clicking the selected option again dispatches neither input nor change', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-filled-select', ' quick', 'apple'), async page => {
    await page.locator('#select').click();
    await rest(page);
    await take(page);
    await page.locator('md-select-option[value=apple]').click();
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await rest(page);
    return [await take(page), await state(page)];
  }, [[
    'close-menu apple bubbles=true composed=true CustomEvent reason={"kind":"click-selection"}',
    'closing select bubbles=false composed=false Event value=apple',
    'closed select bubbles=false composed=false Event value=apple',
  ], { value: 'apple', selectedIndex: 1, displayText: 'Apple', open: false, selected: ['apple'] }]);
});

test('an option dispatches request-selection and request-deselection when selected changes, and the select follows', async ({ openPair }) => {
  await same(openPair, async (stage, markup) => {
    window.log = [];
    stage.innerHTML = markup;
    await window.settle(stage);
    const select = stage.firstElementChild;
    const [, apple, apricot] = select.options;
    for (const o of select.options) {
      for (const type of ['request-selection', 'request-deselection']) {
        o.addEventListener(type, e => window.log.push(`${type} ${o.value} bubbles=${e.bubbles} composed=${e.composed}`));
      }
    }
    select.addEventListener('change', () => window.log.push('change'));
    select.addEventListener('input', () => window.log.push('input'));
    const read = () => [select.value, select.options.filter(o => o.selected).map(o => o.value)];
    apricot.selected = true;
    await window.settle(stage);
    const a = read();
    apple.selected = true;
    await window.settle(stage);
    const b = read();
    apple.selected = false;
    await window.settle(stage);
    return { log: window.log, states: [a, b, read()] };
  }, {
    // Selecting an option programmatically makes the select deselect the previous one, which then asks to be deselected.
    log: ['request-selection apricot bubbles=true composed=true', 'request-selection apple bubbles=true composed=true',
      'request-deselection apricot bubbles=true composed=true', 'request-deselection apple bubbles=true composed=true'],
    // Neither input nor change is dispatched; deselecting the selected option leaves none selected.
    states: [['apricot', ['apricot']], ['apple', ['apple']], ['', []]],
  }, SELECT('md-filled-select'));
});

test('keyboard: Space, Enter or ArrowDown opens on the selected option; arrows move without wrapping; Enter selects and closes', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-filled-select', ' quick', 'apricot'), async page => {
    const seen = [];
    await page.keyboard.press('Tab');
    await expect.poll(() => focused(page)).toBe('select > md-filled-field');
    seen.push(await focused(page));
    for (const key of ['ArrowDown', 'Enter', 'Space']) {
      await page.keyboard.press(key);
      await expect.poll(() => focused(page)).toBe('option apricot');
      await rest(page);
      seen.push(`${key}: ${await focused(page)} open=${(await state(page)).open}`);
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).open).toBe(false);
      await rest(page);
      seen.push(`Escape: ${await focused(page)} open=${(await state(page)).open}`);
    }
    await take(page);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('option apricot');
    await rest(page);
    for (const [key, want] of [['ArrowDown', 'option banana'], ['ArrowDown', 'option banana'], ['ArrowUp', 'option apricot']]) {
      await page.keyboard.press(key);
      await expect.poll(() => focused(page)).toBe(want);
      seen.push(`${key}: ${await focused(page)}`);
    }
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await rest(page);
    seen.push(await take(page), await state(page), await focused(page));
    return seen;
  }, [
    'select > md-filled-field',
    'ArrowDown: option apricot open=true', 'Escape: select > md-filled-field open=false',
    'Enter: option apricot open=true', 'Escape: select > md-filled-field open=false',
    'Space: option apricot open=true', 'Escape: select > md-filled-field open=false',
    // The menu does not wrap (no-navigation-wrap): ArrowDown on the last option stays there.
    'ArrowDown: option banana', 'ArrowDown: option banana', 'ArrowUp: option apricot',
    [
      'opening select bubbles=false composed=false Event value=apricot',
      'opened select bubbles=false composed=false Event value=apricot',
      // Enter on the option already selected selects nothing new: no input or change.
      'close-menu apricot bubbles=true composed=true CustomEvent reason={"kind":"keydown","key":"Enter"}',
      'closing select bubbles=false composed=false Event value=apricot',
      'closed select bubbles=false composed=false Event value=apricot',
    ],
    { value: 'apricot', selectedIndex: 2, displayText: 'Apricot', open: false, selected: ['apricot'] },
    'select > md-filled-field',
  ]);
});

test('keyboard: Home and ArrowUp open on the first option, End on the last', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-outlined-select', ' quick', 'apricot'), async page => {
    const seen = [];
    await page.keyboard.press('Tab');
    await expect.poll(() => focused(page)).toBe('select > md-outlined-field');
    for (const [key, want] of [['Home', 'option '], ['ArrowUp', 'option '], ['End', 'option banana']]) {
      await page.keyboard.press(key);
      await expect.poll(() => focused(page)).toBe(want);
      await rest(page);
      seen.push(`${key}: ${await focused(page)} open=${(await state(page)).open}`);
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).open).toBe(false);
      await rest(page);
    }
    return seen;
  }, ['Home: option  open=true', 'ArrowUp: option  open=true', 'End: option banana open=true']);
});

test('keyboard: typing on the closed select selects the matching option and dispatches input and change', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-filled-select', ' quick'), async page => {
    const seen = [];
    await page.keyboard.press('Tab');
    await expect.poll(() => focused(page)).toBe('select > md-filled-field');
    await page.keyboard.type('b');
    await expect.poll(async () => (await state(page)).value).toBe('banana');
    seen.push(await take(page), await state(page));
    // Past the typeahead delay (200 ms), typing "a" twice cycles through the options starting with it.
    await page.waitForTimeout(400);
    await page.keyboard.type('a');
    await expect.poll(async () => (await state(page)).value).toBe('apple');
    await page.waitForTimeout(400);
    await page.keyboard.type('a');
    await expect.poll(async () => (await state(page)).value).toBe('apricot');
    seen.push(await take(page), await state(page));
    return seen;
  }, [
    ['input select bubbles=true composed=true Event value=banana', 'change select bubbles=true composed=false Event value=banana',
      'request-selection banana bubbles=true composed=true Event'],
    { value: 'banana', selectedIndex: 3, displayText: 'Banana', open: false, selected: ['banana'] },
    [
      'input select bubbles=true composed=true Event value=apple', 'change select bubbles=true composed=false Event value=apple',
      'request-deselection banana bubbles=true composed=true Event', 'request-selection apple bubbles=true composed=true Event',
      'input select bubbles=true composed=true Event value=apricot', 'change select bubbles=true composed=false Event value=apricot',
      'request-deselection apple bubbles=true composed=true Event', 'request-selection apricot bubbles=true composed=true Event',
    ],
    { value: 'apricot', selectedIndex: 2, displayText: 'Apricot', open: false, selected: ['apricot'] },
  ]);
});

test('quirk: a disabled select ignores clicks and leaves the tab order, but opens its menu when open is set', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-filled-select', ' quick disabled'), async page => {
    const seen = [];
    await page.locator('#select').click({ force: true });
    await rest(page);
    seen.push((await state(page)).open, await page.evaluate(() => document.querySelector('#select').shadowRoot.querySelector('.field').tabIndex));
    await page.evaluate(() => { document.querySelector('#select').open = true; });
    await rest(page);
    seen.push(await take(page), await page.evaluate(() => document.querySelector('#select').shadowRoot.querySelector('md-menu').open));
    return seen;
  }, [false, -1, ['opening select bubbles=false composed=false Event value=', 'opened select bubbles=false composed=false Event value='], true]);
});

test('showPicker() opens the menu; reset() restores the options\' selected attributes', async ({ openPair }) => {
  await same(openPair, async (stage, markup) => {
    stage.innerHTML = markup;
    await window.settle(stage);
    const select = stage.firstElementChild;
    select.showPicker();
    await window.settle(stage);
    const opened = select.open;
    select.open = false;
    select.select('banana');
    await window.settle(stage);
    const before = select.value;
    select.reset();
    await window.settle(stage);
    return { opened, before, after: select.value, error: select.error };
  }, { opened: true, before: 'banana', after: 'apricot', error: false }, SELECT('md-filled-select', ' quick', 'apricot'));
});

test('forms: the value is submitted under the name; a disabled or unnamed select submits nothing; form reset restores the selection', async ({ openPair }) => {
  await same(openPair, async stage => {
    const opts = '<md-select-option value="a"><div slot="headline">A</div></md-select-option>'
      + '<md-select-option value="b" selected><div slot="headline">B</div></md-select-option>';
    stage.innerHTML = `<form><md-filled-select name="one">${opts}</md-filled-select>`
      + `<md-outlined-select name="two" disabled>${opts}</md-outlined-select><md-outlined-select>${opts}</md-outlined-select></form>`;
    await window.settle(stage);
    const form = stage.querySelector('form');
    const [one] = form.querySelectorAll('md-filled-select');
    const entries = () => [...new FormData(form)].map(([k, v]) => `${k}=${v}`);
    const out = [entries(), one.form === form];
    one.select('a');
    await window.settle(stage);
    out.push(entries());
    form.reset();
    await window.settle(stage);
    out.push(entries(), one.value);
    return out;
  }, [['one=b'], true, ['one=a'], ['one=b'], 'b']);
});

test('validation: a required select with an empty value is invalid; reportValidity() shows the message as error text', async ({ openPair }) => {
  await same(openPair, async (stage, markup) => {
    stage.innerHTML = markup;
    await window.settle(stage);
    const select = stage.firstElementChild;
    const read = () => ({ valid: select.checkValidity(), valueMissing: select.validity.valueMissing,
      message: select.validationMessage !== '', error: select.error,
      shownError: select.shadowRoot.querySelector('.field').error,
      errorText: select.shadowRoot.querySelector('.field').errorText === select.validationMessage });
    const out = [read()];
    select.reportValidity();
    await window.settle(stage);
    out.push(read());
    select.select('apple');
    await window.settle(stage);
    out.push(read());
    select.setCustomValidity('Custom');
    select.reportValidity();
    await window.settle(stage);
    out.push({ ...read(), text: select.shadowRoot.querySelector('.field').errorText });
    return out;
  }, [
    { valid: false, valueMissing: true, message: true, error: false, shownError: false, errorText: false },
    // reportValidity() shows the native message on the field, without setting the error property.
    { valid: false, valueMissing: true, message: true, error: false, shownError: true, errorText: true },
    // Selecting a value does not clear the shown error until validity is reported again.
    { valid: true, valueMissing: false, message: false, error: false, shownError: true, errorText: false },
    { valid: false, valueMissing: false, message: true, error: false, shownError: true, errorText: true, text: 'Custom' },
  ], SELECT('md-outlined-select', ' required'));
});

// The state the attribute test reads from a select.
const rd = (value, selectedIndex, displayText, attributes) => ({ value, selectedIndex, displayText, attributes, selected: [value] });
// Four options (blank, apple, apricot, banana), none selected.
const OPTIONS = '<md-select-option></md-select-option>'
  + ['apple', 'apricot', 'banana'].map(v => option(v, v[0].toUpperCase() + v.slice(1))).join('');

test('reporting validity focuses the reported select: alone, or the first invalid one of a form; a blocked submission shows the errors and a valid one clears them; a canceled invalid event shows none', async ({ openPair }) => {
  await same(openPair, async (stage, opts) => {
    stage.innerHTML = `<button id="other">other</button>
      <md-outlined-select id="lone" required>${opts}</md-outlined-select>
      <form id="submitted"><md-filled-select id="a" name="a" required>${opts}</md-filled-select>
      <md-outlined-select id="b" name="b" required>${opts}</md-outlined-select></form>
      <form id="reported"><md-outlined-select id="c" required>${opts}</md-outlined-select>
      <md-filled-select id="d" required>${opts}</md-filled-select></form>
      <md-filled-select id="quiet" required>${opts}</md-filled-select>`;
    await window.settle(stage);
    const tick = async () => {
      await window.settle(stage);
      await new Promise(resolve => setTimeout(resolve));
      await window.settle(stage);
    };
    const el = id => stage.querySelector(`#${id}`);
    const focus = () => [document.activeElement?.id || document.activeElement?.localName || null,
      document.activeElement?.shadowRoot?.activeElement?.localName ?? null];
    const shown = (...ids) => ids.map(id => el(id).shadowRoot.querySelector('.field').error);
    let submits = 0;
    el('submitted').addEventListener('submit', e => { submits++; e.preventDefault(); });
    const out = {};
    // A lone select that is not focused: its own reportValidity() focuses it.
    el('other').focus();
    out.lone = [el('lone').reportValidity()];
    await tick();
    out.lone.push(...focus(), ...shown('lone'));
    // A blocked submission focuses the first invalid select and shows the errors of both.
    el('other').focus();
    el('submitted').requestSubmit();
    await tick();
    out.blocked = [submits, ...focus(), ...shown('a', 'b')];
    // Both valid: the submission goes through and clears the shown errors.
    el('a').select('apple');
    el('b').select('banana');
    await tick();
    el('submitted').requestSubmit();
    await tick();
    out.fixed = [submits, ...shown('a', 'b')];
    // form.reportValidity() focuses only the first invalid select, and both show their errors.
    el('other').focus();
    out.formReport = [el('reported').reportValidity()];
    await tick();
    out.formReport.push(...focus(), ...shown('c', 'd'));
    // A listener that cancels the invalid event suppresses the error, and the focus stays put.
    el('quiet').addEventListener('invalid', e => e.preventDefault());
    el('other').focus();
    out.canceled = [el('quiet').reportValidity()];
    await tick();
    out.canceled.push(...focus(), ...shown('quiet'));
    return out;
  }, {
    // Each focuses the select's host, which delegates to its inner field.
    lone: [false, 'lone', 'md-outlined-field', true],
    blocked: [0, 'a', 'md-filled-field', true, true],
    fixed: [1, false, false],
    formReport: [false, 'c', 'md-outlined-field', true, true],
    canceled: [false, 'other', null, false],
  }, OPTIONS);
});

test('a label lists the select in labels whether it wraps it or names it with for; clicking the label focuses the select without opening it', async ({ openPair }) => {
  await drivenSame(openPair, async (stage, opts) => {
    stage.innerHTML = `<label id="wrap"><span id="wrap-text">Wrapped</span> <md-filled-select id="one" quick>${opts}</md-filled-select></label>
      <label id="named" for="two">Named</label><md-outlined-select id="two" quick>${opts}</md-outlined-select>
      <button id="other">other</button>`;
    await window.settle(stage);
  }, OPTIONS, async page => {
    const seen = [await page.evaluate(() => ['one', 'two'].map(id => [...document.getElementById(id).labels].map(l => l.id)))];
    const read = id => page.evaluate(id => [document.getElementById(id).open, document.activeElement?.id ?? null,
      document.activeElement?.shadowRoot?.activeElement?.localName ?? null], id);
    for (const [label, id] of [['#wrap-text', 'one'], ['#named', 'two']]) {
      await page.evaluate(() => document.getElementById('other').focus());
      await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('other');
      await page.locator(label).click();
      await rest(page);
      seen.push(await read(id));
      await page.keyboard.press('Escape');
      await rest(page);
    }
    return seen;
  }, [[['wrap'], ['named']], [false, 'one', 'md-filled-field'], [false, 'two', 'md-outlined-field']]);
});

test('the value and selected-index attributes select an option and do not reflect; a value or index set before the first update or before upgrade selects it', async ({ openPair }) => {
  await same(openPair, async (stage, opts) => {
    stage.innerHTML = `<md-outlined-select id="v" value="apricot">${opts}</md-outlined-select>
      <md-filled-select id="i" selected-index="3">${opts}</md-filled-select>`;
    await window.settle(stage);
    const read = el => ({ value: el.value, selectedIndex: el.selectedIndex, displayText: el.displayText,
      attributes: ['value', 'selected-index'].map(a => el.getAttribute(a)), selected: el.options.filter(o => o.selected).map(o => o.value) });
    const [v, i] = [stage.querySelector('#v'), stage.querySelector('#i')];
    const out = { attributes: [read(v), read(i)] };
    v.value = 'banana';
    i.selectedIndex = 1;
    await window.settle(stage);
    out.properties = [read(v), read(i)];
    v.setAttribute('value', 'apple');
    i.setAttribute('selected-index', '2');
    await window.settle(stage);
    out.changed = [read(v), read(i)];
    // Created and set before it is connected, so before its first update.
    const early = document.createElement('md-filled-select');
    early.value = 'banana';
    early.innerHTML = opts;
    const earlyIndex = document.createElement('md-outlined-select');
    earlyIndex.selectedIndex = 2;
    earlyIndex.innerHTML = opts;
    stage.append(early, earlyIndex);
    await window.settle(stage);
    out.beforeFirstUpdate = [read(early), read(earlyIndex)];
    // Set on an element that is not upgraded yet (in a template's inert content), then connected.
    const template = document.createElement('template');
    template.innerHTML = `<md-filled-select>${opts}</md-filled-select><md-outlined-select>${opts}</md-outlined-select>`;
    const [raw, rawIndex] = template.content.children;
    raw.value = 'apricot';
    rawIndex.selectedIndex = 3;
    stage.append(raw, rawIndex);
    await window.settle(stage);
    out.beforeUpgrade = [raw instanceof customElements.get('md-filled-select'), read(raw), read(rawIndex)];
    return out;
  }, {
    // Neither attribute reflects: setting value or selectedIndex leaves the attribute as written.
    attributes: [rd('apricot', 2, 'Apricot', ['apricot', null]), rd('banana', 3, 'Banana', [null, '3'])],
    properties: [rd('banana', 3, 'Banana', ['apricot', null]), rd('apple', 1, 'Apple', [null, '3'])],
    changed: [rd('apple', 1, 'Apple', ['apple', null]), rd('apricot', 2, 'Apricot', [null, '2'])],
    beforeFirstUpdate: [rd('banana', 3, 'Banana', [null, null]), rd('apricot', 2, 'Apricot', [null, null])],
    beforeUpgrade: [true, rd('apricot', 2, 'Apricot', [null, null]), rd('banana', 3, 'Banana', [null, null])],
  }, OPTIONS);
});

// The open menu's surface, measured against the select: its computed position, its box relative to the select's box,
// and its width, for each positioning mode, both alignments and with and without clamping, with an option wider than
// the select. Substance must give exactly @material/web's pixels; @material/web's own result is stated as relationships,
// since how much wider the long option makes the menu depends on the engine's fonts.
test('the open menu is positioned by menu-positioning and menu-align, and clamp-menu-width keeps it to the select\'s width', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async () => {
    const opts = '<md-select-option value="a" selected><div slot="headline">A</div></md-select-option>'
      + '<md-select-option value="long"><div slot="headline">An option label much wider than the select itself is</div></md-select-option>';
    const out = [];
    for (const positioning of ['popover', 'fixed', 'absolute']) {
      for (const align of ['start', 'end']) {
        for (const clamp of [false, true]) {
          const stage = document.querySelector('#stage');
          stage.innerHTML = `<md-outlined-select quick menu-positioning="${positioning}" menu-align="${align}"${clamp ? ' clamp-menu-width' : ''}
            style="width: 160px; margin-left: 400px">${opts}</md-outlined-select>`;
          await window.settle(stage);
          const select = stage.firstElementChild;
          select.open = true;
          await new Promise(resolve => select.addEventListener('opened', resolve, { once: true }));
          await window.settle(stage);
          const surface = select.shadowRoot.querySelector('md-menu').shadowRoot.querySelector('.menu');
          const s = select.getBoundingClientRect();
          const m = surface.getBoundingClientRect();
          out.push([positioning, align, clamp, getComputedStyle(surface).position, Math.round(m.left - s.left),
            Math.round(m.right - s.right), Math.round(m.top - s.bottom), Math.round(m.width), Math.round(s.width)]);
          select.open = false;
          await new Promise(resolve => select.addEventListener('closed', resolve, { once: true }));
        }
      }
    }
    return out;
  });
  expect(candidate, 'Substance').toEqual(reference);
  // The growth is the menu's width past the select's. An offset equal to it (or to its negative) is stated as 'grow'
  // ('-grow'), and only when the menu is wider.
  const relation = (offset, grow) => (offset === 0 ? 0 : grow > 0 && offset === grow ? 'grow' : grow > 0 && offset === -grow ? '-grow' : offset);
  const shape = reference.map(([positioning, align, clamp, position, left, right, top, menuWidth, selectWidth]) => {
    const grow = menuWidth - selectWidth;
    return [positioning, align, clamp, position, relation(left, grow), relation(right, grow), top,
      grow > 0 ? 'wider' : grow === 0 ? 'equal' : 'narrower'];
  });
  expect(shape, '@material/web').toEqual([
    // [positioning, align, clamp, computed position, left - select left, right - select right, top - select bottom, width]
    // Popover and fixed menus grow past the select to fit the long option, from its start or, aligned to the end,
    // towards its start; clamped, they keep the select's width.
    ['popover', 'start', false, 'absolute', 0, 'grow', 0, 'wider'], ['popover', 'start', true, 'absolute', 0, 0, 0, 'equal'],
    ['popover', 'end', false, 'absolute', '-grow', 0, 0, 'wider'], ['popover', 'end', true, 'absolute', 0, 0, 0, 'equal'],
    ['fixed', 'start', false, 'fixed', 0, 'grow', 0, 'wider'], ['fixed', 'start', true, 'fixed', 0, 0, 0, 'equal'],
    ['fixed', 'end', false, 'fixed', '-grow', 0, 0, 'wider'], ['fixed', 'end', true, 'fixed', 0, 0, 0, 'equal'],
    // An absolute menu's containing block is the select, so its shrink-to-fit width stops at the select's width.
    ['absolute', 'start', false, 'absolute', 0, 0, 0, 'equal'], ['absolute', 'start', true, 'absolute', 0, 0, 0, 'equal'],
    ['absolute', 'end', false, 'absolute', 0, 0, 0, 'equal'], ['absolute', 'end', true, 'absolute', 0, 0, 0, 'equal'],
  ]);
});

test('keyboard: typing with the menu open moves focus to the matching option without selecting it; Enter selects it', async ({ openPair }) => {
  await drivenSame(openPair, logged, SELECT('md-filled-select', ' quick', 'apple'), async page => {
    const seen = [];
    await page.keyboard.press('Tab');
    await expect.poll(() => focused(page)).toBe('select > md-filled-field');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('option apple');
    await rest(page);
    await take(page);
    await page.keyboard.type('b');
    await expect.poll(() => focused(page)).toBe('option banana');
    seen.push(await take(page), await state(page));
    await page.waitForTimeout(400);
    await page.keyboard.type('a');
    await expect.poll(() => focused(page)).toBe('option apple');
    await page.waitForTimeout(400);
    await page.keyboard.type('a');
    await expect.poll(() => focused(page)).toBe('option apricot');
    seen.push(await take(page), await state(page));
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await rest(page);
    seen.push(await take(page), await state(page), await focused(page));
    return seen;
  }, [
    [], { value: 'apple', selectedIndex: 1, displayText: 'Apple', open: true, selected: ['apple'] },
    [], { value: 'apple', selectedIndex: 1, displayText: 'Apple', open: true, selected: ['apple'] },
    [
      'close-menu apricot bubbles=true composed=true CustomEvent reason={"kind":"keydown","key":"Enter"}',
      'input select bubbles=true composed=true Event value=apricot', 'change select bubbles=true composed=false Event value=apricot',
      'request-deselection apple bubbles=true composed=true Event', 'request-selection apricot bubbles=true composed=true Event',
      'closing select bubbles=false composed=false Event value=apricot', 'closed select bubbles=false composed=false Event value=apricot',
    ],
    { value: 'apricot', selectedIndex: 2, displayText: 'Apricot', open: false, selected: ['apricot'] },
    'select > md-filled-field',
  ]);
});

// What else the Tab does in @material/web differs between engines (in Chromium and WebKit the menu stays open and no
// event fires), so @material/web's result is stated by what holds in every engine, and Substance must match its whole
// result, events and open state included, exactly.
test('quirk: Tab in the open menu moves focus back to the select\'s field and selects nothing; the rest matches @material/web in each engine', async ({ openPair }) => {
  const pages = await openPair(pair);
  const out = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, logged, `${SELECT('md-outlined-select', ' quick', 'apple')}<button id="after">after</button>`);
    await page.keyboard.press('Tab');
    await expect.poll(() => focused(page)).toBe('select > md-outlined-field');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('option apple');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('option apricot');
    await rest(page);
    await take(page);
    await page.keyboard.press('Tab');
    await expect.poll(() => focused(page)).toBe('select > md-outlined-field');
    await rest(page);
    out.push([await take(page), await state(page), await focused(page)]);
  }
  const [[log, { value, selectedIndex, displayText, selected }, focus]] = out;
  const selection = { value, selectedIndex, displayText, selected };
  expect({ selecting: log.filter(e => /^(input|change|request-)/.test(e)), selection, focus }, '@material/web').toEqual({
    selecting: [], selection: { value: 'apple', selectedIndex: 1, displayText: 'Apple', selected: ['apple'] },
    focus: 'select > md-outlined-field' });
  expect(out[1], 'Substance').toEqual(out[0]);
});

test('quick opens and closes the menu without animating it; without quick the menu animates before opened and closed', async ({ openPair }) => {
  await same(openPair, async (stage, opts) => {
    // Every wait below is on the menu's own events and Animation objects, never on the clock. Each is bounded by a
    // number of animation frames (on a loaded machine frames come slower, so the bound only grows in time), and past it
    // fails, naming what it waited for.
    const within = (promise, what) => new Promise((resolve, reject) => {
      let settled = false;
      promise.then(value => { settled = true; resolve(value); }, error => { settled = true; reject(error); });
      let frames = 0;
      const tick = () => {
        if (settled) return;
        if (++frames > 600) reject(new Error(`${typeof what === 'function' ? what() : what}: not reached within 600 animation frames`));
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const out = {};
    for (const quick of [true, false]) {
      stage.innerHTML = `<md-outlined-select${quick ? ' quick' : ''}>${opts}</md-outlined-select>`;
      await window.settle(stage);
      const select = stage.firstElementChild;
      const menu = select.shadowRoot.querySelector('md-menu');
      // The menu's scripted animations (element.animate(), not CSS animations or transitions): on its shadow tree
      // (surface and slot) and on its items, including their shadow trees.
      const deep = el => [el, ...[...el.shadowRoot?.querySelectorAll('*') ?? []].flatMap(deep)];
      const animations = () => [...new Set([menu, ...menu.items].flatMap(deep).flatMap(el => el.getAnimations()))]
        .filter(animation => animation.constructor === Animation);
      const phase = async (open, start, done) => {
        const name = `${quick ? 'quick' : 'default'} ${done}`;
        // The menu starts its animations in the same task as its `start` event (opening or closing), so a microtask
        // after it sees all of them, before any frame can advance one.
        let started;
        let finished = false;
        let ended;
        const begun = new Promise(resolve => select.addEventListener(start, () => queueMicrotask(() => {
          started ??= animations();
          resolve();
        }), { once: true }));
        const closed = new Promise(resolve => select.addEventListener(done, () => {
          // A quick close fires closing and closed in one task, before the microtask above.
          started ??= animations();
          finished = true;
          // The state of each animation the menu started, as `done` fires.
          ended = [...new Set(started.map(animation => animation.playState))];
          resolve();
        }, { once: true }));
        select.open = open;
        await within(begun, `${name}: the ${start} event`);
        const running = started.filter(animation => animation.playState === 'running');
        // How long the menu animates, read from its Animation objects (0 when it starts none).
        const duration = Math.round(Math.max(0, ...running.map(animation => animation.effect.getComputedTiming().endTime)));
        // The state one frame in: whether an animation runs and whether the menu already finished.
        await new Promise(resolve => requestAnimationFrame(resolve));
        const early = { animating: running.length > 0, finished };
        await within(Promise.all(started.map(animation => animation.finished.catch(() => {
          throw new Error(`${name}: a menu animation was cancelled`);
        }))), () => `${name}: the menu animations to finish (play states ${started.map(animation => animation.playState)})`);
        await within(closed, `${name}: the ${done} event`);
        return { ...early, duration, ended };
      };
      out[quick ? 'quick' : 'normal'] = { open: await phase(true, 'opening', 'opened'), close: await phase(false, 'closing', 'closed') };
    }
    return out;
  }, {
    // A quick menu starts no animation and is open (or closed) within the frame; otherwise it runs the animations of
    // @material/web's menu.ts (500ms open, 150ms close), and they have all finished when opened or closed fires.
    quick: { open: { animating: false, finished: true, duration: 0, ended: [] },
      close: { animating: false, finished: true, duration: 0, ended: [] } },
    normal: { open: { animating: true, finished: false, duration: 500, ended: ['finished'] },
      close: { animating: true, finished: false, duration: 150, ended: ['finished'] } },
  }, OPTIONS);
});

test('quirk: the select exports its menu\'s focus-ring part as menu-focus-ring, but md-menu has none, so it matches no element; ::part(menu) matches the menu', async ({ openPair }) => {
  await same(openPair, async (stage, opts) => {
    stage.innerHTML = `<style>
      md-filled-select::part(menu-focus-ring), md-outlined-select::part(menu-focus-ring) { scale: 0.5; }
      md-filled-select::part(menu), md-outlined-select::part(menu) { rotate: 1deg; }
      </style><md-filled-select quick>${opts}</md-filled-select><md-outlined-select quick>${opts}</md-outlined-select>`;
    await window.settle(stage);
    const selects = [...stage.querySelectorAll('md-filled-select, md-outlined-select')];
    for (const select of selects) select.open = true;
    await window.settle(stage);
    await new Promise(resolve => setTimeout(resolve, 100));
    const deep = root => [...root.querySelectorAll('*')].flatMap(el => [el, ...(el.shadowRoot ? deep(el.shadowRoot) : [])]);
    return selects.map(select => ({
      exportparts: select.shadowRoot.querySelector('md-menu').getAttribute('exportparts'),
      menuFocusRing: deep(select.shadowRoot).filter(el => getComputedStyle(el).scale === '0.5').map(el => el.localName),
      menu: deep(select.shadowRoot).filter(el => getComputedStyle(el).rotate === '1deg').map(el => el.localName),
    }));
  }, Array(2).fill({ exportparts: 'focus-ring: menu-focus-ring', menuFocusRing: [], menu: ['md-menu'] }), OPTIONS);
});

test('md-filled-select, md-outlined-select and md-select-option expose @material/web\'s accessibility tree', async ({ openPair }) => {
  const pages = await openPair(pair);
  const markup = SELECT('md-filled-select', ' supporting-text="Pick one" quick', 'apple')
    + SELECT('md-outlined-select', ' disabled required').replace('id="select"', 'id="other"');
  const snapshots = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, async (stage, markup) => {
      stage.innerHTML = markup;
      await window.settle(stage);
    }, markup);
    const closed = await page.locator('#stage').ariaSnapshot();
    await page.locator('#select').click();
    await rest(page);
    snapshots.push([closed, await page.locator('#stage').ariaSnapshot()]);
  }
  expect(snapshots[0][0]).toContain('combobox');
  expect(snapshots[0][1]).toContain('listbox');
  expect(snapshots[1]).toEqual(snapshots[0]);
});

test('the select classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => ['md-filled-select', 'md-outlined-select', 'md-select-option']
    .map(tag => customElements.get(tag).styles.map(s => {
      const sheet = s.styleSheet ?? s;
      return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
    })));
  expect(reference.map(s => s.length)).toEqual([2, 2, 1]);
  expect(candidate).toEqual(reference);
});

test('Substance: importing a select module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async urls => {
    const out = [];
    for (const [url, tag, name] of urls) {
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: module[name] !== before });
    }
    return out;
  }, entries.substance.map((url, i) => [url, MODULES[i][0], MODULES[i][1]]));
  expect(result).toEqual([{ kept: true, differs: true }, { kept: true, differs: true }, { kept: true, differs: true }]);
});

test('Substance: select/class.js exports MdFilledSelect, MdOutlinedSelect and MdSelectOption and defines none of their tags', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(),
      defined: ['md-filled-select', 'md-outlined-select', 'md-select-option'].filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, substanceUrl('select/class'));
  expect(result).toEqual({ exports: ['MdFilledSelect', 'MdOutlinedSelect', 'MdSelectOption'], defined: [],
    named: [true, true, true] });
});
