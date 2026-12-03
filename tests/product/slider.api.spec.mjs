// md-slider, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in the
// same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './slider.diff.mjs';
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

// Runs `setup(stage)` in both pages in turn, then `act(page, label)` with real input, then `read()`; returns both reads.
async function interactive(openPair, setup, act, read) {
  const pages = await openPair(pair);
  const out = [];
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.mouse.move(0, 0);
    await page.evaluate(async source => {
      await window.harnessReady;
      document.activeElement?.blur?.();
      const stage = document.createElement('div');
      stage.style.padding = '48px';
      document.body.replaceChildren(stage);
      window.seen = [];
      window.keyups = 0;
      // Modifier releases are not counted, so a chord (Shift+Tab) counts once.
      document.onkeyup = e => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) window.keyups++; };
      await new Function('stage', `return (${source})(stage);`)(stage);
    }, setup.toString());
    await act(page, label);
    out.push(await page.evaluate(source => new Function(`return (${source})();`)(), read.toString()));
  }
  return out;
}

// Presses `key` and waits until the page has seen it released, so the input and change it causes (dispatched on the key
// press) are in before the next key or read.
async function pressReceived(page, key) {
  const before = await page.evaluate(() => window.keyups);
  await page.keyboard.press(key);
  await expect.poll(() => page.evaluate(() => window.keyups), { message: key }).toBe(before + 1);
}

// The point at `fraction` of the width of the first slider in the page, at its vertical centre. The native input under
// it, which spans the host, sets the value from where its thumb would be, and its thumb's size differs by engine (the
// handle's width in Chromium and WebKit, the state layer's in Firefox), so the value a point gives is read, not assumed.
async function trackPoint(page, fraction) {
  const box = await page.locator('md-slider').first().boundingBox();
  return [box.x + box.width * fraction, box.y + box.height / 2];
}

test('md-slider is defined as the MdSlider exported by slider/slider.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      const El = module.MdSlider;
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-slider') === El,
        instance: document.createElement('md-slider') instanceof El, formAssociated: El.formAssociated,
        delegatesFocus: El.shadowRootOptions.delegatesFocus, mode: El.shadowRootOptions.mode };
    }, url);
    expect(result).toEqual({ exports: ['MdSlider'], defined: true, instance: true, formAssociated: true, delegatesFocus: true, mode: 'open' });
  }
});

test('md-slider renders @material/web\'s shadow tree', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    for (const markup of ['<md-slider></md-slider>', '<md-slider value="30" ticks step="10"></md-slider>',
      '<md-slider labeled value-label="Thirty" value="30" aria-label="Volume"></md-slider>',
      '<md-slider range></md-slider>', '<md-slider range labeled value-start="20" value-end="20"></md-slider>',
      '<md-slider range value-start="10" value-end="90" aria-label="Price" value-label-start="$10" value-label-end="$90" labeled></md-slider>',
      '<md-slider disabled range value-start="40" value-end="40"></md-slider>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await el.updateComplete;
      const inputs = [...el.shadowRoot.querySelectorAll('input')].map(i => [i.className, i.min, i.max, i.step, i.value, i.disabled, i.tabIndex]);
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort(), inputs });
    }
    return out;
  });
  expect(reference[0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('md-slider properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async (markup = '<md-slider></md-slider>') => {
      stage.innerHTML = markup;
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    // Read before the first update: value is filled in from the native input once the slider has rendered.
    stage.innerHTML = '<md-slider></md-slider>';
    const fresh = stage.firstElementChild;
    const before = { value: fresh.value ?? null, valueStart: fresh.valueStart ?? null, valueEnd: fresh.valueEnd ?? null };
    const el = await make();
    const defaults = {};
    for (const p of ['min', 'max', 'value', 'valueStart', 'valueEnd', 'valueLabel', 'valueLabelStart', 'valueLabelEnd',
      'ariaLabelStart', 'ariaValueTextStart', 'ariaLabelEnd', 'ariaValueTextEnd', 'step', 'ticks', 'labeled', 'range',
      'name', 'nameStart', 'nameEnd', 'disabled', 'form']) {
      defaults[p] = el[p] ?? null;
    }
    defaults.labels = el.labels.length;
    // Quirk: no constraint validation (no required, validity or checkValidity), unlike the other form controls.
    defaults.absent = ['required', 'validity', 'checkValidity', 'validationMessage', 'willValidate', 'type'].filter(p => !(p in el));
    const initialAttributes = el.getAttributeNames();
    const reflected = {};
    for (const [p, v] of [['min', 10], ['max', 90], ['value', 40], ['valueStart', 20], ['valueEnd', 60], ['valueLabel', 'l'],
      ['valueLabelStart', 's'], ['valueLabelEnd', 'e'], ['ariaLabelStart', 'as'], ['ariaValueTextStart', 'vs'],
      ['ariaLabelEnd', 'ae'], ['ariaValueTextEnd', 've'], ['step', 5], ['ticks', true], ['labeled', true], ['range', true],
      ['name', 'n'], ['nameStart', 'ns'], ['nameEnd', 'ne'], ['disabled', true]]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      reflected[p] = fresh.getAttributeNames().filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`);
    }
    const fromAttribute = {};
    for (const [a, p, v] of [['min', 'min', '10'], ['max', 'max', '90'], ['value', 'value', '40'], ['value-start', 'valueStart', '20'],
      ['value-end', 'valueEnd', '60'], ['value-label', 'valueLabel', 'l'], ['aria-label-start', 'ariaLabelStart', 'as'],
      ['aria-valuetext-end', 'ariaValueTextEnd', 've'], ['step', 'step', '5'], ['ticks', 'ticks', ''], ['range', 'range', ''],
      ['name-start', 'nameStart', 'ns'], ['name-end', 'nameEnd', 'ne']]) {
      const fresh = await make();
      fresh.setAttribute(a, v);
      fromAttribute[a] = fresh[p];
    }
    // Quirk: nameStart falls back to name, and nameEnd to nameStart.
    const names = await make('<md-slider name="n"></md-slider>');
    const fallbacks = [names.nameStart, names.nameEnd];
    names.nameStart = 's';
    fallbacks.push(names.nameStart, names.nameEnd);
    return { before, defaults, initialAttributes, reflected, fromAttribute, fallbacks };
  }, {
    before: { value: null, valueStart: null, valueEnd: null },
    // Quirk: value is filled in with the native input's default, the middle of the range, after the first render.
    defaults: { min: 0, max: 100, value: 50, valueStart: null, valueEnd: null, valueLabel: '', valueLabelStart: '',
      valueLabelEnd: '', ariaLabelStart: '', ariaValueTextStart: '', ariaLabelEnd: '', ariaValueTextEnd: '', step: 1,
      ticks: false, labeled: false, range: false, name: '', nameStart: '', nameEnd: '', disabled: false, form: null, labels: 0,
      absent: ['required', 'validity', 'checkValidity', 'validationMessage', 'willValidate', 'type'] },
    initialAttributes: [],
    // Only name and disabled reflect; quirk: nameStart and nameEnd are attribute-backed, so setting them writes it.
    reflected: { min: [], max: [], value: [], valueStart: [], valueEnd: [], valueLabel: [], valueLabelStart: [], valueLabelEnd: [],
      ariaLabelStart: [], ariaValueTextStart: [], ariaLabelEnd: [], ariaValueTextEnd: [], step: [], ticks: [], labeled: [],
      range: [], name: ['name=n'], nameStart: ['name-start=ns'], nameEnd: ['name-end=ne'], disabled: ['disabled='] },
    fromAttribute: { min: 10, max: 90, value: 40, 'value-start': 20, 'value-end': 60, 'value-label': 'l', 'aria-label-start': 'as',
      'aria-valuetext-end': 've', step: 5, ticks: true, range: true, 'name-start': 'ns', 'name-end': 'ne' },
    fallbacks: ['n', 'n', 's', 's'],
  });
});

test('quirk: an unset range takes thirds of the range; a value off the step or outside the range is kept as set', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const [name, markup] of [
      ['range', '<md-slider range></md-slider>'],
      ['range 0-10', '<md-slider range min="0" max="10"></md-slider>'],
      ['off step', '<md-slider value="33" step="10"></md-slider>'],
      ['over max', '<md-slider value="150"></md-slider>'],
      ['start over end', '<md-slider range value-start="80" value-end="20"></md-slider>'],
    ]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await el.updateComplete;
      out[name] = { value: el.value ?? null, valueStart: el.valueStart ?? null, valueEnd: el.valueEnd ?? null,
        inputs: [...el.shadowRoot.querySelectorAll('input')].map(i => i.value),
        fractions: ['--_start-fraction', '--_end-fraction'].map(p => el.shadowRoot.querySelector('.container').style.getPropertyValue(p)) };
    }
    return out;
  }, {
    range: { value: null, valueStart: 33, valueEnd: 67, inputs: ['33', '67'], fractions: ['0.33', '0.67'] },
    'range 0-10': { value: null, valueStart: 3, valueEnd: 7, inputs: ['3', '7'], fractions: ['0.3', '0.7'] },
    // The native inputs snap and clamp; the properties keep what was set, the handles show the inputs' values.
    'off step': { value: 33, valueStart: null, valueEnd: null, inputs: ['30'], fractions: ['0', '0.3'] },
    'over max': { value: 150, valueStart: null, valueEnd: null, inputs: ['100'], fractions: ['0', '1'] },
    // Quirk: the start may be set past the end; nothing reorders them.
    'start over end': { value: null, valueStart: 80, valueEnd: 20, inputs: ['80', '20'], fractions: ['0.8', '0.2'] },
  });
});

// Backs both documented events in tests/product/events.json.
test('md-slider dispatches input and change when the user changes its value', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<md-slider></md-slider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    for (const type of ['input', 'change']) {
      // Listened on the document, so whether each one bubbles out of the stage and composes is seen.
      document.addEventListener(type, e => {
        if (e.target !== el) return;
        window.seen.push({ type: e.type, bubbles: e.bubbles, composed: e.composed, cancelable: e.cancelable, value: el.value });
      });
    }
    el.focus();
  }, async page => {
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowLeft']) await pressReceived(page, key);
  }, () => window.seen);
  expect(reference).toEqual([
    { type: 'input', bubbles: true, composed: true, cancelable: false, value: 51 },
    { type: 'change', bubbles: true, composed: false, cancelable: false, value: 51 },
    { type: 'input', bubbles: true, composed: true, cancelable: false, value: 50 },
    { type: 'change', bubbles: true, composed: false, cancelable: false, value: 50 },
    { type: 'input', bubbles: true, composed: true, cancelable: false, value: 49 },
    { type: 'change', bubbles: true, composed: false, cancelable: false, value: 49 },
  ]);
  expect(candidate).toEqual(reference);
});

test('the keyboard steps the value: arrows by step, Home and End to the bounds; a disabled slider is not focusable', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<md-slider min="10" max="60" step="5" value="30"></md-slider><md-slider disabled></md-slider>';
    const [el, disabled] = stage.children;
    await Promise.all([el.updateComplete, disabled.updateComplete]);
    el.addEventListener('change', () => window.seen.push(el.value));
    disabled.focus();
    window.disabledFocus = document.activeElement === disabled;
    el.focus();
  }, async page => {
    for (const key of ['ArrowRight', 'ArrowUp', 'ArrowDown', 'End', 'ArrowRight', 'Home', 'ArrowLeft']) await pressReceived(page, key);
  }, () => ({ changes: window.seen, disabledFocus: window.disabledFocus }));
  // At a bound, a further step changes nothing and dispatches no change.
  expect(reference).toEqual({ changes: [35, 40, 35, 60, 10], disabledFocus: false });
  expect(candidate).toEqual(reference);
});

// Where focus is: the focused element in the document, and for a slider the class of its focused handle input.
function focusedAt(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (active?.localName !== 'md-slider') return active?.id || active?.localName || null;
    return `${active.id}:${active.shadowRoot.activeElement?.classList.value.trim() ?? null}`;
  });
}

// The page step of a native range input differs by engine, so the values are Material's in the same engine, with only
// their direction and the bounds asserted.
test('PageUp and PageDown step the value as in @material/web, and a press at a bound changes nothing', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<md-slider value="50"></md-slider><md-slider range value-start="40" value-end="60"></md-slider>';
    const [el, range] = stage.children;
    await Promise.all([el.updateComplete, range.updateComplete]);
    for (const type of ['input', 'change']) {
      el.addEventListener(type, () => window.seen.push(`${type}:${el.value}`));
      range.addEventListener(type, () => window.seen.push(`range ${type}:${range.valueStart}-${range.valueEnd}`));
    }
    el.focus();
  }, async page => {
    for (const key of ['PageUp', 'PageDown', 'PageDown', 'Home', 'PageDown', 'End', 'PageUp']) await pressReceived(page, key);
    // The range's start handle: PageUp stops at the end handle, and a further press changes nothing.
    await page.evaluate(() => document.querySelectorAll('md-slider')[1].shadowRoot.querySelector('input.start').focus());
    for (const key of ['PageUp', 'PageUp', 'PageUp', 'PageDown']) await pressReceived(page, key);
  }, () => window.seen);
  const single = reference.filter(e => e.startsWith('change:')).map(e => Number(e.slice(7)));
  // Up, down, down, Home (0), PageDown at 0 (nothing), End (100), PageUp at 100 (nothing).
  expect(single.length).toBe(5);
  expect(single[0]).toBeGreaterThan(50);
  expect(single[1]).toBe(50);
  expect(single[2]).toBeLessThan(50);
  expect(single.slice(3)).toEqual([0, 100]);
  const range = reference.filter(e => e.startsWith('range change:'));
  expect(range.at(-2)).toBe('range change:60-60');
  expect(range.at(-1)).not.toBe('range change:60-60');
  expect(reference.filter(e => e.startsWith('input:')).length).toBe(single.length);
  expect(candidate).toEqual(reference);
});

// In RTL the native inputs take the host's direction: the keys' effect on each handle is Material's in the same engine.
test('in RTL the arrows, Home and End move the single and range handles as in @material/web', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-slider id="single" value="50"></md-slider>'
      + '<md-slider id="range" range value-start="40" value-end="60"></md-slider><input id="after">';
    const [el, range] = stage.querySelectorAll('md-slider');
    await Promise.all([el.updateComplete, range.updateComplete]);
    el.addEventListener('change', () => window.seen.push(`single:${el.value}`));
    range.addEventListener('change', () => window.seen.push(`range:${range.valueStart}-${range.valueEnd}`));
    el.focus();
  }, async page => {
    const steps = [];
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'Home', 'End']) {
      await pressReceived(page, key);
      steps.push(`${key} ${await focusedAt(page)}`);
    }
    // The range's start handle, then (Tab) its end handle.
    await page.evaluate(() => document.querySelector('#range').shadowRoot.querySelector('input.start').focus());
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Tab', 'ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      await pressReceived(page, key);
      steps.push(`${key} ${await focusedAt(page)}`);
    }
    await page.evaluate(steps => { window.steps = steps; }, steps);
  }, () => ({ changes: window.seen, steps: window.steps }));
  // Home and End go to the bounds whatever the direction; the single slider's arrows move one step each way.
  expect(reference.changes.slice(0, 5).map(c => c.startsWith('single:'))).toEqual([true, true, true, true, true]);
  expect(reference.changes.slice(3, 5)).toEqual(['single:0', 'single:100']);
  expect(reference.steps).toEqual([
    'ArrowRight single:end', 'ArrowLeft single:end', 'ArrowLeft single:end', 'Home single:end', 'End single:end',
    'ArrowRight range:start', 'ArrowLeft range:start', 'Home range:start', 'End range:start', 'Tab range:end',
    'ArrowRight range:end', 'ArrowLeft range:end', 'Home range:end', 'End range:end',
  ]);
  expect(candidate).toEqual(reference);
});

test('Tab and Shift+Tab visit a range slider\'s start handle, then its end handle; also after a coincident-handle drag', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<input id="before"><md-slider id="range" range value-start="20" value-end="70"></md-slider>'
      + '<md-slider id="coincident" range value-start="50" value-end="50"></md-slider><input id="after">';
    await Promise.all([...stage.querySelectorAll('md-slider')].map(el => el.updateComplete));
    stage.querySelector('#coincident').shadowRoot.addEventListener('pointerdown', e => { window.downOn = e.target.classList.value.trim(); });
    stage.querySelector('#before').focus();
  }, async page => {
    const steps = [];
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await pressReceived(page, key);
      steps.push(`${key} ${await focusedAt(page)}`);
    }
    // Drag the coincident handles to the right from just left of their centre, on the start handle's input: the drag
    // flips to the end handle, which moves and is focused once the slider has handled the release (a frame later); then
    // the same traversal around it.
    const box = await page.locator('#coincident').boundingBox();
    await page.mouse.move(box.x + box.width / 2 - 3, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => focusedAt(page)).toBe('coincident:end');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    steps.push(`drag ${await focusedAt(page)}`);
    for (const key of ['Shift+Tab', 'Shift+Tab', 'Tab', 'Tab', 'Tab']) {
      await pressReceived(page, key);
      steps.push(`${key} ${await focusedAt(page)}`);
    }
    await page.evaluate(steps => { window.steps = steps; }, steps);
  }, () => ({ steps: window.steps, downOn: window.downOn,
    values: [...document.querySelectorAll('md-slider')].map(el => [el.valueStart, el.valueEnd]) }));
  expect(reference.steps).toEqual([
    'Tab range:start', 'Tab range:end', 'Tab coincident:start', 'Tab coincident:end', 'Tab after',
    'Shift+Tab coincident:end', 'Shift+Tab coincident:start', 'Shift+Tab range:end', 'Shift+Tab range:start', 'Shift+Tab before',
    'drag coincident:end', 'Shift+Tab coincident:start', 'Shift+Tab range:end', 'Tab coincident:start', 'Tab coincident:end',
    'Tab after',
  ]);
  // The press landed on the start handle's input, and the drag moved the end handle.
  expect(reference.downOn).toBe('start');
  expect(reference.values[0]).toEqual([20, 70]);
  expect(reference.values[1][0]).toBe(50);
  expect(reference.values[1][1]).toBeGreaterThan(65);
  expect(candidate).toEqual(reference);
});

test('a click on the track moves the handle there and dispatches input and change', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<md-slider></md-slider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    for (const type of ['input', 'change']) el.addEventListener(type, () => window.seen.push(`${type}:${el.value}`));
  }, async page => {
    await page.mouse.click(...await trackPoint(page, 0.25));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }, () => ({ seen: window.seen, value: document.querySelector('md-slider').value,
    focused: document.activeElement?.localName ?? null }));
  // A quarter of the way along, give or take the thumb's inset.
  expect(reference.value).toBeGreaterThan(15);
  expect(reference.value).toBeLessThan(25);
  expect(reference).toEqual({ seen: [`input:${reference.value}`, `change:${reference.value}`], value: reference.value, focused: 'md-slider' });
  expect(candidate).toEqual(reference);
});

test('setting the value by property dispatches no event and moves the handle', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-slider></md-slider><md-slider range></md-slider>';
    const [el, range] = stage.children;
    await Promise.all([el.updateComplete, range.updateComplete]);
    const seen = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, e => seen.push(e.type));
    el.value = 20;
    range.valueStart = 10;
    range.valueEnd = 90;
    await Promise.all([el.updateComplete, range.updateComplete]);
    return { seen, inputs: [el, range].map(s => [...s.shadowRoot.querySelectorAll('input')].map(i => i.value)) };
  }, { seen: [], inputs: [['20'], ['10', '90']] });
});

test('range: the start handle cannot pass the end handle; quirk: a clamped key press dispatches neither input nor change', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<md-slider range value-start="40" value-end="42"></md-slider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    for (const type of ['input', 'change']) {
      el.addEventListener(type, () => window.seen.push(`${type}:${el.valueStart}-${el.valueEnd}`));
    }
    el.shadowRoot.querySelector('input.start').focus();
  }, async page => {
    for (let i = 0; i < 4; i++) await pressReceived(page, 'ArrowRight');
  }, () => window.seen);
  expect(reference).toEqual(['input:41-42', 'change:41-42', 'input:42-42', 'change:42-42']);
  expect(candidate).toEqual(reference);
});

test('quirk: dragging one of two coincident handles past the other moves the other one instead', async ({ openPair }) => {
  const [reference, candidate] = await interactive(openPair, async stage => {
    stage.innerHTML = '<md-slider range value-start="50" value-end="50"></md-slider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    for (const type of ['input', 'change']) {
      el.addEventListener(type, () => window.seen.push(`${type}:${el.valueStart}-${el.valueEnd}`));
    }
  }, async page => {
    await page.mouse.move(...await trackPoint(page, 0.5));
    await page.mouse.down();
    await page.mouse.move(...await trackPoint(page, 0.75), { steps: 5 });
    await page.mouse.up();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }, () => {
    const el = document.querySelector('md-slider');
    const last = window.seen.filter(s => s.startsWith('change'));
    return { values: [el.valueStart, el.valueEnd], changes: last,
      focused: el.shadowRoot.activeElement?.classList.value.trim() ?? null };
  });
  // The end handle moved (the start one stayed), and is the one focused after the drag.
  const end = reference.values[1];
  expect(end).toBeGreaterThan(65);
  expect(reference).toEqual({ values: [50, end], changes: [`change:50-${end}`], focused: 'end' });
  expect(candidate).toEqual(reference);
});

test('focus() focuses the end handle\'s input; the label shows the value or value-label while focused', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-slider labeled value="30"></md-slider><md-slider labeled range value-label-start="Low" value-label-end="High"></md-slider>';
    const [el, range] = stage.children;
    await Promise.all([el.updateComplete, range.updateComplete]);
    const labels = s => [...s.shadowRoot.querySelectorAll('.label')].map(l => l.textContent.trim());
    const out = { labels: [labels(el), labels(range)] };
    el.focus();
    out.focused = [document.activeElement === el, el.shadowRoot.activeElement?.classList.value.trim()];
    range.focus();
    out.range = range.shadowRoot.activeElement?.classList.value.trim();
    el.blur();
    out.blurred = document.activeElement === range;
    return out;
  }, { labels: [['30'], ['Low', 'High']], focused: [true, 'end'], range: 'end', blurred: true });
});

test('ARIA: each native input carries the label, value text and bounds @material/web computes', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-slider value="30"></md-slider>'
      + '<md-slider aria-label="Volume" value-label="Thirty" value="30"></md-slider>'
      + '<md-slider aria-label="Volume" aria-valuetext="Loud" value="30"></md-slider>'
      + '<md-slider range value-start="20" value-end="70"></md-slider>'
      + '<md-slider range aria-label="Price" value-start="20" value-end="70"></md-slider>'
      + '<md-slider range aria-label-start="From" aria-valuetext-start="20 dollars" aria-label-end="To" aria-valuetext-end="70 dollars" value-start="20" value-end="70"></md-slider>'
      + '<md-slider range value-label-start="Low" value-label-end="High" value-start="20" value-end="70"></md-slider>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => setTimeout(resolve));
    await Promise.all([...stage.children].map(el => el.updateComplete));
    return [...stage.children].map(el => ({ host: el.getAttributeNames().sort(), role: el.getAttribute('role'),
      inputs: [...el.shadowRoot.querySelectorAll('input')].map(i => [i.classList.value.trim(), i.type, i.getAttribute('aria-label'),
        i.getAttribute('aria-valuetext'), i.getAttribute('aria-valuemin'), i.getAttribute('aria-valuemax')]) }));
  }, [
    { host: ['value'], role: null, inputs: [['end', 'range', '30', '30', '0', '100']] },
    { host: ['data-aria-label', 'value', 'value-label'], role: null, inputs: [['end', 'range', 'Volume', 'Thirty', '0', '100']] },
    { host: ['data-aria-label', 'data-aria-valuetext', 'value'], role: null, inputs: [['end', 'range', 'Volume', 'Loud', '0', '100']] },
    // Each handle's bounds stop at the other handle's value.
    { host: ['range', 'value-end', 'value-start'], role: null,
      inputs: [['start', 'range', '20', '20', '0', '70'], ['end', 'range', '70', '70', '20', '100']] },
    { host: ['data-aria-label', 'range', 'value-end', 'value-start'], role: null,
      inputs: [['start', 'range', 'Price start', '20', '0', '70'], ['end', 'range', 'Price end', '70', '20', '100']] },
    { host: ['aria-label-end', 'aria-label-start', 'aria-valuetext-end', 'aria-valuetext-start', 'range', 'value-end', 'value-start'], role: null,
      inputs: [['start', 'range', 'From', '20 dollars', '0', '70'], ['end', 'range', 'To', '70 dollars', '20', '100']] },
    { host: ['range', 'value-end', 'value-label-end', 'value-label-start', 'value-start'], role: null,
      inputs: [['start', 'range', 'Low', 'Low', '0', '70'], ['end', 'range', 'High', 'High', '20', '100']] },
  ]);
});

test('a slider submits its value under its name; a range submits both under name, name-start and name-end', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const attrs of [' name="s"', ' name="s" value="30"', ' value="30"', ' name="s" value="30" disabled',
      ' name="r" range value-start="20" value-end="70"', ' name-start="lo" name-end="hi" range value-start="20" value-end="70"',
      ' name="r" name-start="lo" range value-start="20" value-end="70"']) {
      stage.innerHTML = `<form><md-slider${attrs}></md-slider></form>`;
      const form = stage.firstElementChild;
      const el = form.firstElementChild;
      await el.updateComplete;
      out.push([...new FormData(form)].map(p => p.join('=')));
    }
    return out;
  }, [['s=50'], ['s=30'], [], [], ['r=20', 'r=70'], ['lo=20', 'hi=70'], ['lo=20', 'lo=70']]);
});

test('a form reset restores the values from their attributes, or unsets them when there is none', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><md-slider name="a" value="30"></md-slider><md-slider name="b"></md-slider>'
      + '<md-slider name="r" range value-start="20"></md-slider></form>';
    const form = stage.firstElementChild;
    const [a, b, r] = form.children;
    await Promise.all([a, b, r].map(el => el.updateComplete));
    a.value = 80;
    b.value = 80;
    r.valueStart = 10;
    r.valueEnd = 90;
    await Promise.all([a, b, r].map(el => el.updateComplete));
    form.reset();
    const sync = [a.value, b.value ?? null, r.valueStart, r.valueEnd ?? null];
    await Promise.all([a, b, r].map(el => el.updateComplete));
    await Promise.all([a, b, r].map(el => el.updateComplete));
    return { sync, after: [a.value, b.value, r.valueStart, r.valueEnd], data: [...new FormData(form)].map(p => p.join('=')) };
  }, {
    // Unset values are filled in again on the next update: the middle of the range for a single slider, two thirds for
    // a range end.
    sync: [30, null, 20, null],
    after: [30, 50, 20, 67],
    data: ['a=30', 'b=50', 'r=20', 'r=67'],
  });
});

test('quirk: formStateRestoreCallback with entries makes the slider a range, with a string a single slider', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-slider></md-slider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    el.formStateRestoreCallback([['a', '15'], ['b', '85']]);
    seen.push([el.range, el.valueStart, el.valueEnd]);
    el.formStateRestoreCallback('40');
    seen.push([el.range, el.value]);
    await el.updateComplete;
    return seen;
  }, [[true, 15, 85], [false, 40]]);
});

test('quirk: a disabled fieldset disables the slider, which stays disabled when the fieldset is enabled again', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<form><fieldset disabled><md-slider name="s"></md-slider></fieldset></form>';
    const form = stage.firstElementChild;
    const el = stage.querySelector('md-slider');
    await el.updateComplete;
    const inner = el.shadowRoot.querySelector('input');
    const seen = [el.disabled, el.hasAttribute('disabled'), inner.disabled, el.matches(':disabled'), [...new FormData(form)].length];
    stage.querySelector('fieldset').disabled = false;
    await el.updateComplete;
    seen.push(el.disabled, inner.disabled, el.matches(':disabled'), [...new FormData(form)].length);
    return seen;
  }, [true, true, true, true, 0, true, true, true, 0]);
});

test('a label focuses the slider and lists in labels, whether it wraps it or names it with for', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<label id="wrap">Volume <md-slider></md-slider></label><label for="two">Bass</label><md-slider id="two"></md-slider>';
    const [one, two] = stage.querySelectorAll('md-slider');
    await Promise.all([one.updateComplete, two.updateComplete]);
    const seen = [];
    for (const el of [one, two]) {
      for (const type of ['input', 'change']) el.addEventListener(type, () => seen.push(`${type}:${el === one ? 'one' : 'two'}`));
    }
    const focused = [];
    stage.querySelector('#wrap').click();
    await new Promise(resolve => setTimeout(resolve));
    focused.push(document.activeElement === one);
    stage.querySelector('label[for=two]').click();
    await new Promise(resolve => setTimeout(resolve));
    focused.push(document.activeElement === two);
    return { seen, focused, values: [one.value, two.value], labels: [one, two].map(el => [...el.labels].map(l => l.textContent.trim())) };
  }, { seen: [], focused: [true, true], values: [50, 50], labels: [['Volume'], ['Bass']] });
});

test('the tick marks, the overlap outline and the handle on top follow ticks, the values and the focused handle', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-slider ticks step="25"></md-slider><md-slider range value-start="40" value-end="40"></md-slider>'
      + '<md-slider range value-start="10" value-end="90"></md-slider><md-slider range disabled value-start="40" value-end="40"></md-slider>';
    const sliders = [...stage.children];
    await Promise.all(sliders.map(el => el.updateComplete));
    await Promise.all(sliders.map(el => el.updateComplete));
    const read = el => ({ ticks: Boolean(el.shadowRoot.querySelector('.tickmarks')),
      tickCount: el.shadowRoot.querySelector('.container').style.getPropertyValue('--_tick-count'),
      handles: [...el.shadowRoot.querySelectorAll('.handle')].map(h => [...h.classList].sort().join(' ')) });
    const out = { rest: sliders.map(read) };
    sliders[1].shadowRoot.querySelector('input.start').focus();
    await sliders[1].updateComplete;
    out.startFocused = read(sliders[1]);
    return out;
  }, {
    rest: [
      { ticks: true, tickCount: '4', handles: ['end handle onTop'] },
      { ticks: false, tickCount: '100', handles: ['handle isOverlapping start', 'end handle isOverlapping onTop'] },
      { ticks: false, tickCount: '100', handles: ['handle start', 'end handle onTop'] },
      // Disabled: no handle on top, none overlapping.
      { ticks: false, tickCount: '100', handles: ['handle start', 'end handle'] },
    ],
    startFocused: { ticks: false, tickCount: '100', handles: ['handle isOverlapping onTop start', 'end handle isOverlapping'] },
  });
});

test('md-slider dispatches no event of its own when it connects and first renders', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-slider></md-slider><md-slider range labeled ticks></md-slider>';
    await Promise.all([...stage.children].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

// The one difference is spacing: the tick marks' background-size divides by the tick count with a space on each side of
// the slash in Substance (see slider-styles.cssresult.ts), which the CSSOM keeps in the serialized var() value; it
// computes the same (the token diff compares the computed styles).
test('the slider class has @material/web\'s styles, but for the spacing of one division', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => customElements.get('md-slider').styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  }));
  expect(reference.length).toBe(2);
  const spaced = reference.map(text => text.replace(/\*2\)\/(?=var\(--_tick-count\))/, '*2) / '));
  expect(candidate).toEqual(spaced);
});

test('the slider dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-slider value="20"></md-slider>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const handle = () => el.shadowRoot.querySelector('.handle.end').getBoundingClientRect().x - el.getBoundingClientRect().x;
    const seen = [el.dir, el.getAttribute('dir'), Math.round(handle())];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), Math.round(handle()));
    return seen;
  }, ['', null, 128, 'ltr', 'ltr', 32]);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the slider draws with system colours, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-slider ticks step="10" labeled></md-slider><md-slider disabled ticks step="10"></md-slider>'
        + '<md-slider range labeled value-start="40" value-end="40"></md-slider>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const root = el.shadowRoot;
        const cs = (selector, pseudo = null) => getComputedStyle(root.querySelector(selector), pseudo);
        const track = [cs('.track', '::before'), cs('.track', '::after')].map(s => [s.backgroundColor, s.borderTopColor, s.borderTopWidth]);
        const ticks = root.querySelector('.tickmarks') ? [cs('.tickmarks', '::before').backgroundImage, cs('.tickmarks', '::after').backgroundImage] : null;
        const nubs = [...root.querySelectorAll('.handleNub')].map(n => [getComputedStyle(n).backgroundColor, getComputedStyle(n).borderTopColor]);
        const labels = [...root.querySelectorAll('.label')].map(l => [getComputedStyle(l).backgroundColor, getComputedStyle(l).color, getComputedStyle(l).borderTopStyle]);
        return { track, ticks, nubs, labels };
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and slider/class.js defines no slider.
test('Substance: importing slider/slider.js when md-slider is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-slider');
    const module = await import(url);
    return { kept: customElements.get('md-slider') === before, differs: module.MdSlider !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: slider/class.js exports MdSlider and defines no slider', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module), defined: Boolean(customElements.get('md-slider')), named: module.MdSlider.name };
  }, substanceUrl('slider/class'));
  expect(result).toEqual({ exports: ['MdSlider'], defined: false, named: 'MdSlider' });
});
