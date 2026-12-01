// md-filled-select, md-outlined-select and md-select-option, public API and quirks: every check runs the same page code
// against @material/web 2.5.0 and Substance in the same engine and run, and expects the same, stated result from both.
// Pointer selection, keyboard navigation, typeahead and focus use real input. The registration checks at the end cover
// the Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './select.diff.mjs';
import { expect, test } from './support/fixtures.mjs';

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

// Runs `fn(stage, arg)` in both pages and returns [reference, candidate].
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  return [await run(pages.reference, fn, arg), await run(pages.candidate, fn, arg)];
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
  const result = await pages.candidate.evaluate(async () => {
    const module = await import('/lib/substance/select/class.js');
    return { exports: Object.keys(module).sort(),
      defined: ['md-filled-select', 'md-outlined-select', 'md-select-option'].filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  });
  expect(result).toEqual({ exports: ['MdFilledSelect', 'MdOutlinedSelect', 'MdSelectOption'], defined: [],
    named: [true, true, true] });
});
