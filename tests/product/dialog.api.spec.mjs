// md-dialog, public API and quirks: every check runs the same page code against @material/web 2.5.0 and Substance in the
// same engine and run, and expects the same, stated result from both. The registration checks at the end cover the
// Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './dialog.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };

// In the page: helpers every check below installs first (page.evaluate cannot share closures).
const HELPERS = `
  window.frames2 = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  // Resolves once the dialog has fired 'opened' (or 'closed'), then waits for the scroll observer and the update it
  // causes.
  window.until = (el, type) => new Promise(resolve => el.addEventListener(type, resolve, { once: true }))
    .then(() => window.frames2()).then(() => el.updateComplete);
  window.native = el => el.shadowRoot.querySelector('dialog');
`;

// Runs `fn(stage, arg)` in a fresh stage in both pages and returns [reference, candidate]; a page that fails is named in
// the error.
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  const run = page => page.evaluate(async ({ source, arg, helpers }) => {
    await window.harnessReady;
    new Function(helpers)();
    const stage = document.createElement('div');
    document.body.replaceChildren(stage);
    return new Function('stage', 'arg', `return (${source})(stage, arg);`)(stage, arg);
  }, { source: fn.toString(), arg, helpers: HELPERS });
  const named = (name, promise) => promise.catch(error => { throw new Error(`${name}: ${error.message}`); });
  return [await named('@material/web', run(pages.reference)), await named('Substance', run(pages.candidate))];
}

async function same(openPair, fn, expected, arg) {
  const [reference, candidate] = await both(openPair, fn, arg);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

// For the checks that use real input: renders `markup` in a fresh stage of `page`, records the dialog's events (with
// what they carry and the dialog's state as each fires) in window.seen, and runs `setup(el)` in the page.
async function prepare(page, markup, setup = '') {
  await page.evaluate(async ({ markup, setup, helpers }) => {
    await window.harnessReady;
    new Function(helpers)();
    const stage = document.createElement('div');
    document.body.replaceChildren(stage);
    stage.innerHTML = markup;
    const el = stage.querySelector('md-dialog');
    window.seen = [];
    for (const type of ['open', 'opened', 'close', 'closed', 'cancel']) {
      el.addEventListener(type, e => window.seen.push({ type, bubbles: e.bubbles, composed: e.composed,
        cancelable: e.cancelable, open: el.open, returnValue: el.returnValue }));
    }
    new Function('el', setup)(el);
    await window.until(el, 'opened');
    window.seen.length = 0;
  }, { markup, setup, helpers: HELPERS });
}

const state = page => page.evaluate(() => {
  const el = document.querySelector('md-dialog');
  return { seen: window.seen, open: el.open, native: window.native(el).open, returnValue: el.returnValue,
    attribute: el.hasAttribute('open') };
});

test('md-dialog is defined as the MdDialog exported by dialog/dialog.js', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, entries.material[0]], [pages.candidate, entries.substance[0]]]) {
    const result = await page.evaluate(async url => {
      const module = await import(url);
      const El = module.MdDialog;
      return { exports: Object.keys(module).sort(), defined: customElements.get('md-dialog') === El,
        instance: document.createElement('md-dialog') instanceof El, formAssociated: El.formAssociated ?? false,
        delegatesFocus: El.shadowRootOptions.delegatesFocus ?? false, mode: El.shadowRootOptions.mode,
        divider: Boolean(customElements.get('md-divider')) };
    }, url);
    // Like @material/web's, the dialog module registers the md-divider it renders.
    expect(result).toEqual({ exports: ['MdDialog'], defined: true, instance: true, formAssociated: false, delegatesFocus: false,
      mode: 'open', divider: true });
  }
});

test('md-dialog renders @material/web\'s shadow tree, closed and open', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const FULL = '<span slot="icon">i</span><div slot="headline">Title</div><form slot="content" id="f" method="dialog">'
      + 'Text</form><div slot="actions"><button form="f">Ok</button></div>';
    const out = [];
    for (const [markup, opens] of [
      ['<md-dialog></md-dialog>', false],
      [`<md-dialog>${FULL}</md-dialog>`, false],
      [`<md-dialog open quick>${FULL}</md-dialog>`, true],
      ['<md-dialog open quick aria-label="Error message"><div slot="content">Text</div></md-dialog>', true],
      [`<md-dialog open quick type="alert">${FULL}</md-dialog>`, true],
      [`<md-dialog open quick no-focus-trap>${FULL}</md-dialog>`, true],
      ['<md-dialog open quick><div slot="content"><div style="height: 2000px">Long</div></div></md-dialog>', true],
    ]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      if (opens) await window.until(el, 'opened');
      await el.updateComplete;
      await window.frames2();
      await el.updateComplete;
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort(),
        native: [window.native(el).open, window.native(el).returnValue] });
    }
    return out;
  });
  expect(reference[0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('md-dialog properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async (markup = '<md-dialog></md-dialog>') => {
      stage.innerHTML = markup;
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    const el = await make();
    const defaults = {};
    for (const p of ['open', 'quick', 'returnValue', 'type', 'noFocusTrap']) defaults[p] = el[p] ?? null;
    defaults.animations = [typeof el.getOpenAnimation, typeof el.getCloseAnimation,
      Object.keys(el.getOpenAnimation()).sort(), Object.keys(el.getCloseAnimation()).sort()];
    const reflected = {};
    for (const [p, v] of [['quick', true], ['returnValue', 'x'], ['type', 'alert'], ['noFocusTrap', true]]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      reflected[p] = fresh.getAttributeNames();
    }
    // Setting open writes the attribute at once (and opens the dialog), and clearing it removes the attribute.
    const opened = await make('<md-dialog quick></md-dialog>');
    opened.open = true;
    const openAttribute = opened.getAttribute('open');
    await window.until(opened, 'opened');
    opened.open = false;
    const closedAttribute = opened.hasAttribute('open');
    await window.until(opened, 'closed');
    const fromAttribute = {};
    for (const [a, p, v] of [['quick', 'quick', ''], ['type', 'type', 'alert'], ['no-focus-trap', 'noFocusTrap', ''],
      ['return-value', 'returnValue', 'x'], ['returnvalue', 'returnValue', 'x']]) {
      const fresh = await make();
      fresh.setAttribute(a, v);
      fromAttribute[a] = fresh[p];
    }
    return { defaults, reflected, openAttribute, closedAttribute, fromAttribute };
  }, {
    // Quirk: the docs list open's default as undefined; the property reads false until the dialog opens.
    defaults: { open: false, quick: false, returnValue: '', type: null, noFocusTrap: false,
      animations: ['function', 'function', ['actions', 'container', 'content', 'dialog', 'headline', 'scrim'],
        ['actions', 'container', 'content', 'dialog', 'headline', 'scrim']] },
    // Nothing reflects through lit; only open writes its attribute (in its setter).
    reflected: { quick: [], returnValue: [], type: [], noFocusTrap: [] },
    openAttribute: '',
    closedAttribute: false,
    // returnValue has no attribute.
    fromAttribute: { quick: true, type: 'alert', 'no-focus-trap': true, 'return-value': '', returnvalue: '' },
  });
});

// Backs the open, opened, close and closed events in tests/product/events.json.
test('md-dialog dispatches open and opened when shown, close and closed when closed', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-dialog quick><form slot="content" method="dialog">Text</form></md-dialog>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    for (const type of ['open', 'opened', 'close', 'closed', 'cancel']) {
      // Listened on the document too, so whether each one bubbles out of the stage and composes is seen.
      document.addEventListener(type, e => { if (e.target === el) seen.push(`${type} reached the document`); });
      el.addEventListener(type, e => seen.push({ type, constructor: e.constructor.name, bubbles: e.bubbles,
        composed: e.composed, cancelable: e.cancelable, open: el.open, native: window.native(el).open,
        returnValue: el.returnValue }));
    }
    const shown = await el.show();
    await el.updateComplete;
    seen.push(`shown: ${shown}`);
    const closed = await el.close('done');
    seen.push(`closed: ${closed}`);
    return { seen, open: el.open, attribute: el.hasAttribute('open'), returnValue: el.returnValue,
      native: window.native(el).returnValue };
  }, {
    seen: [
      { type: 'open', constructor: 'Event', bubbles: false, composed: false, cancelable: true, open: false, native: false, returnValue: '' },
      { type: 'opened', constructor: 'Event', bubbles: false, composed: false, cancelable: false, open: true, native: true, returnValue: '' },
      'shown: undefined',
      // returnValue is set before close fires.
      { type: 'close', constructor: 'Event', bubbles: false, composed: false, cancelable: true, open: true, native: true, returnValue: 'done' },
      { type: 'closed', constructor: 'Event', bubbles: false, composed: false, cancelable: false, open: false, native: false, returnValue: 'done' },
      'closed: undefined',
    ],
    open: false,
    attribute: false,
    returnValue: 'done',
    native: 'done',
  });
});

test('canceling open keeps the dialog closed; canceling close keeps it open and restores returnValue', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-dialog quick><div slot="content">Text</div></md-dialog>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [];
    for (const type of ['open', 'opened', 'close', 'closed']) el.addEventListener(type, () => seen.push(type));
    const preventOpen = e => e.preventDefault();
    el.addEventListener('open', preventOpen);
    el.open = true;
    const during = [el.open, el.hasAttribute('open')];
    await new Promise(resolve => setTimeout(resolve, 50));
    const prevented = [el.open, el.hasAttribute('open'), window.native(el).open];
    el.removeEventListener('open', preventOpen);
    await el.show();
    el.returnValue = 'before';
    const preventClose = e => e.preventDefault();
    el.addEventListener('close', preventClose);
    await el.close('after');
    const kept = [el.open, el.hasAttribute('open'), window.native(el).open, el.returnValue];
    el.removeEventListener('close', preventClose);
    await el.close();
    return { seen, during, prevented, kept, end: [el.open, el.returnValue] };
  }, {
    seen: ['open', 'open', 'opened', 'close', 'close', 'closed'],
    during: [true, true],
    prevented: [false, false, false],
    // Quirk: a canceled close leaves the dialog open, but close() resolves all the same.
    kept: [true, true, true, 'before'],
    end: [false, 'before'],
  });
});

test('opened before it is connected, the dialog opens on connection; closed again first, it does not', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const closeFirst of [false, true]) {
      const el = document.createElement('md-dialog');
      el.quick = true;
      const seen = [];
      for (const type of ['open', 'opened', 'close', 'closed']) el.addEventListener(type, () => seen.push(type));
      el.show();
      const before = [el.open, el.hasAttribute('open')];
      if (closeFirst) el.close();
      stage.replaceChildren(el);
      await new Promise(resolve => setTimeout(resolve, 50));
      await el.updateComplete;
      out[closeFirst ? 'closed first' : 'opened'] = { before, seen, after: [el.open, window.native(el).open] };
      stage.replaceChildren();
    }
    return out;
  }, {
    // Quirk: show() does not set open; open becomes true only when the dialog actually opens.
    opened: { before: [false, false], seen: ['open', 'opened'], after: [true, true] },
    // A disconnected dialog closes without events.
    'closed first': { before: [false, false], seen: [], after: [false, false] },
  });
});

test('a dialog form submission closes the dialog with the submitter\'s value, or keeps returnValue without one', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const button of ['<button value="ok">Ok</button>', '<button>Plain</button>', '<button value="">Empty</button>']) {
      stage.innerHTML = `<md-dialog quick><form slot="content" method="dialog"><input name="x">${button}</form></md-dialog>`;
      const el = stage.firstElementChild;
      el.returnValue = 'kept';
      await el.show();
      const seen = [];
      el.addEventListener('close', () => seen.push(`close:${el.returnValue}`));
      el.addEventListener('closed', () => seen.push(`closed:${el.returnValue}`));
      const done = new Promise(resolve => el.addEventListener('closed', resolve, { once: true }));
      el.querySelector('button').click();
      await done;
      out.push({ seen, open: el.open, native: window.native(el).returnValue });
    }
    // A form that is not method="dialog" does not close the dialog.
    stage.innerHTML = '<md-dialog quick><form slot="content" onsubmit="event.preventDefault()"><button value="ok">Ok</button></form></md-dialog>';
    const plain = stage.firstElementChild;
    await plain.show();
    plain.querySelector('button').click();
    await new Promise(resolve => setTimeout(resolve, 50));
    out.push({ open: plain.open, returnValue: plain.returnValue });
    return out;
  }, [
    { seen: ['close:ok', 'closed:ok'], open: false, native: 'ok' },
    { seen: ['close:kept', 'closed:kept'], open: false, native: 'kept' },
    // An empty value attribute sets an empty returnValue.
    { seen: ['close:', 'closed:'], open: false, native: '' },
    { open: true, returnValue: '' },
  ]);
});

// Backs the cancel event in tests/product/events.json.
test('Escape cancels the dialog: cancel, then close and closed, with returnValue unchanged; canceling cancel keeps it open', async ({ openPair }) => {
  const pages = await openPair(pair);
  const results = [];
  for (const page of [pages.reference, pages.candidate]) {
    const markup = '<md-dialog quick><form slot="content" method="dialog"><input autofocus></form></md-dialog>';
    await prepare(page, markup, 'el.returnValue = "kept"; el.show();');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).seen.length).toBe(3);
    const escaped = await state(page);
    await prepare(page, markup, 'el.show(); el.addEventListener("cancel", e => e.preventDefault());');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).seen.length).toBe(1);
    // Nothing follows the canceled cancel.
    await page.waitForTimeout(100);
    const prevented = await state(page);
    results.push({ escaped, prevented });
  }
  expect(results[0], '@material/web').toEqual({
    escaped: {
      seen: [
        { type: 'cancel', bubbles: false, composed: false, cancelable: true, open: true, returnValue: 'kept' },
        { type: 'close', bubbles: false, composed: false, cancelable: true, open: true, returnValue: 'kept' },
        { type: 'closed', bubbles: false, composed: false, cancelable: false, open: false, returnValue: 'kept' },
      ],
      open: false, native: false, returnValue: 'kept', attribute: false,
    },
    prevented: {
      seen: [{ type: 'cancel', bubbles: false, composed: false, cancelable: true, open: true, returnValue: '' }],
      open: true, native: true, returnValue: '', attribute: true,
    },
  });
  expect(results[1], 'Substance').toEqual(results[0]);
});

test('a click outside the dialog cancels and closes it; a click on its content does not; canceling cancel keeps it open', async ({ openPair }) => {
  const pages = await openPair(pair);
  const results = [];
  for (const page of [pages.reference, pages.candidate]) {
    const markup = '<md-dialog quick><div slot="headline">Title</div><div slot="content" id="content">Text</div></md-dialog>';
    await prepare(page, markup, 'el.show();');
    const box = await page.locator('#content').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(100);
    const inside = await state(page);
    // Outside: the backdrop, at the corner of the viewport.
    await page.mouse.click(4, 4);
    await expect.poll(async () => (await state(page)).seen.length).toBe(3);
    const outside = await state(page);
    await prepare(page, markup, 'el.show(); el.addEventListener("cancel", e => e.preventDefault());');
    await page.mouse.click(4, 4);
    await expect.poll(async () => (await state(page)).seen.length).toBe(1);
    // Nothing follows the canceled cancel.
    await page.waitForTimeout(100);
    const prevented = await state(page);
    results.push({ inside, outside, prevented });
  }
  const cancel = { type: 'cancel', bubbles: false, composed: false, cancelable: true, open: true, returnValue: '' };
  expect(results[0], '@material/web').toEqual({
    inside: { seen: [], open: true, native: true, returnValue: '', attribute: true },
    outside: {
      seen: [cancel, { type: 'close', bubbles: false, composed: false, cancelable: true, open: true, returnValue: '' },
        { type: 'closed', bubbles: false, composed: false, cancelable: false, open: false, returnValue: '' }],
      open: false, native: false, returnValue: '', attribute: false,
    },
    prevented: { seen: [cancel], open: true, native: true, returnValue: '', attribute: true },
  });
  expect(results[1], 'Substance').toEqual(results[0]);
});

test('opening focuses the autofocus child (else where showModal puts it); closing restores the previous focus', async ({ openPair }) => {
  // The autofocus child is focused by the dialog's own code (show() focuses it after showModal(), as Material's docs
  // state), and with no focusable child every engine focuses the native dialog; closing restores the previous focus. With
  // focusable children but no autofocus one, the engine's showModal() decides: Chromium focuses the first child, Firefox
  // and WebKit the native dialog itself. That one is checked to be one of those two, and Substance must do exactly what
  // @material/web does in the same engine.
  const [reference, candidate] = await both(openPair, async stage => {
    const out = {};
    for (const [name, content] of [
      // Inputs, not buttons: WebKit does not focus buttons by default.
      ['autofocus', '<input id="a"><input id="b" autofocus>'],
      ['first', '<input id="a"><input id="b">'],
      ['none', '<span id="a">Text</span>'],
    ]) {
      stage.innerHTML = `<button id="outside">Outside</button><md-dialog quick><div slot="content">${content}</div></md-dialog>`;
      const el = stage.querySelector('md-dialog');
      stage.querySelector('#outside').focus();
      await el.show();
      const opened = document.activeElement?.id || document.activeElement?.localName || null;
      const inner = el.shadowRoot.activeElement?.localName ?? null;
      await el.close();
      out[name] = [opened, inner, document.activeElement?.id ?? null];
    }
    return out;
  });
  expect(reference.autofocus, '@material/web: the autofocus child').toEqual(['b', null, 'outside']);
  expect(reference.none, '@material/web: the native dialog').toEqual(['md-dialog', 'dialog', 'outside']);
  expect([['a', null, 'outside'], ['md-dialog', 'dialog', 'outside']], '@material/web: the first child or the native dialog')
    .toContainEqual(reference.first);
  expect(candidate, 'Substance').toEqual(reference);
});

test('Tab is trapped in the dialog, Shift+Tab too; no-focus-trap lets focus leave the dialog', async ({ openPair }) => {
  const pages = await openPair(pair);
  const results = [];
  const focused = page => page.evaluate(() => {
    const el = document.querySelector('md-dialog');
    return document.activeElement === el ? `dialog:${el.shadowRoot.activeElement?.className || el.shadowRoot.activeElement?.localName || ''}`
      : document.activeElement?.id || document.activeElement?.localName || null;
  });
  // Each key is followed by a wait for the focus it moves: with the trap, Tab from the last child wraps to the first and
  // Shift+Tab from the first wraps to the last; without it, Tab from the last child leaves the dialog's children.
  const steps = [['Tab', 'last'], ['Tab', 'first'], ['Shift+Tab', 'last'], ['Shift+Tab', 'first']];
  for (const page of [pages.reference, pages.candidate]) {
    for (const attrs of ['', ' no-focus-trap']) {
      // Inputs, not buttons: WebKit does not move focus to buttons with Tab by default.
      const markup = `<input id="before"><md-dialog quick${attrs}><div slot="content"><input id="first">`
        + '<input id="last"></div></md-dialog><input id="after">';
      // Starts on the first child (where opening leaves focus, apart from WebKit, which focuses the native dialog).
      await prepare(page, markup, 'el.show();');
      await page.evaluate(() => document.querySelector('#first').focus());
      await expect.poll(() => focused(page)).toBe('first');
      if (!attrs) {
        for (const [key, want] of steps) {
          await page.keyboard.press(key);
          await expect.poll(() => focused(page), `${key} to ${want}`).toBe(want);
        }
        continue;
      }
      await page.keyboard.press('Tab');
      await expect.poll(() => focused(page)).toBe('last');
      // Tab from the last child goes past the end of the page, which Material's docs describe as releasing focus from the
      // window to the browser. Chromium and WebKit do that (no element focused, the document without focus); headless
      // Firefox has no browser UI to release it to, so focus stays on the last child of a focused document. So the press
      // is awaited by the page receiving it (its default action, the focus move, follows the keydown before the press
      // resolves), and the outcome is checked below to be one of those two.
      await page.evaluate(() => {
        window.keydowns = 0;
        document.addEventListener('keydown', () => { window.keydowns += 1; }, true);
      });
      await page.keyboard.press('Tab');
      await expect.poll(() => page.evaluate(() => window.keydowns), 'the Tab is received').toBe(1);
      results.push([await focused(page), await page.evaluate(() => document.hasFocus())]);
    }
  }
  // Without the trap, focus does not wrap to the first child: it leaves the window, or (with nowhere to go) stays on the
  // last child; Substance's goes where @material/web's goes in the same engine.
  expect([['body', false], ['last', true]], '@material/web').toContainEqual(results[0]);
  expect(results[1], 'Substance').toEqual(results[0]);
});

test('ARIA: the headline labels the native dialog, aria-label on the host is forwarded, type="alert" makes it an alertdialog', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const [name, markup] of [
      ['headline', '<md-dialog><div slot="headline">Title</div><div slot="content">Text</div></md-dialog>'],
      ['aria-label', '<md-dialog aria-label="Error message"><div slot="content">Text</div></md-dialog>'],
      ['alert', '<md-dialog type="alert"><div slot="headline">Confirm</div></md-dialog>'],
      ['none', '<md-dialog><div slot="content">Text</div></md-dialog>'],
    ]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => setTimeout(resolve));
      await el.updateComplete;
      const dialog = window.native(el);
      const h2 = el.shadowRoot.querySelector('h2');
      out[name] = { host: el.getAttributeNames().sort(), role: el.getAttribute('role'), ariaLabel: el.ariaLabel,
        native: ['role', 'aria-label', 'aria-labelledby'].map(a => dialog.getAttribute(a)),
        headline: [h2.id, h2.getAttribute('aria-hidden')],
        icon: el.shadowRoot.querySelector('.icon').getAttribute('aria-hidden') };
    }
    return out;
  }, {
    headline: { host: [], role: null, ariaLabel: null, native: [null, null, 'headline'], headline: ['headline', null], icon: 'true' },
    // Quirk: the host keeps aria-label as data-aria-label, and the native dialog gets aria-label.
    'aria-label': { host: ['data-aria-label'], role: null, ariaLabel: 'Error message', native: [null, 'Error message', null],
      headline: ['headline', 'true'], icon: 'true' },
    alert: { host: ['type'], role: null, ariaLabel: null, native: ['alertdialog', null, 'headline'], headline: ['headline', null], icon: 'true' },
    none: { host: [], role: null, ariaLabel: null, native: [null, null, null], headline: ['headline', 'true'], icon: 'true' },
  });
});

test('the section classes follow the slots, and the dividers show only while the content scrolls', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    const classes = el => [...window.native(el).classList].sort();
    for (const [name, markup] of [
      ['closed', '<md-dialog><span slot="icon">i</span><div slot="headline">T</div><div slot="actions">A</div></md-dialog>'],
      ['short', '<md-dialog open quick><div slot="headline">T</div><div slot="content">Text</div><div slot="actions">A</div></md-dialog>'],
      ['long', '<md-dialog open quick><div slot="headline">T</div><div slot="content"><div style="height: 2000px">Text</div></div>'
        + '<div slot="actions">A</div></md-dialog>'],
    ]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      if (el.hasAttribute('open')) await window.until(el, 'opened');
      await el.updateComplete;
      await new Promise(resolve => setTimeout(resolve, 50));
      await el.updateComplete;
      out[name] = [classes(el)];
      if (name === 'long') {
        const scroller = el.shadowRoot.querySelector('.scroller');
        scroller.scrollTop = 500;
        await new Promise(resolve => setTimeout(resolve, 100));
        await el.updateComplete;
        out[name].push(classes(el));
        scroller.scrollTop = scroller.scrollHeight;
        await new Promise(resolve => setTimeout(resolve, 100));
        await el.updateComplete;
        out[name].push(classes(el));
        // Reopening scrolls back to the top.
        await el.close();
        await el.show();
        out[name].push(scroller.scrollTop);
      }
      // Removing a section's last slotted element updates its class.
      if (name === 'closed') {
        el.querySelector('[slot=icon]').remove();
        await new Promise(resolve => setTimeout(resolve));
        await el.updateComplete;
        out[name].push(classes(el));
      }
    }
    return out;
  }, {
    closed: [['has-actions', 'has-headline', 'has-icon'], ['has-actions', 'has-headline']],
    short: [['has-actions', 'has-headline']],
    long: [
      ['has-actions', 'has-headline', 'scrollable', 'show-bottom-divider'],
      ['has-actions', 'has-headline', 'scrollable', 'show-bottom-divider', 'show-top-divider'],
      ['has-actions', 'has-headline', 'scrollable', 'show-top-divider'],
      0,
    ],
  });
});

test('the default animations run unless quick; custom animations replace them', async ({ openPair }) => {
  await same(openPair, async stage => {
    // Every wait below is on the dialog's own events, promises and Animation objects, never on the clock. Each is bounded
    // by a number of animation frames and past it fails, naming what it waited for.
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
    // Each running animation as [target, pseudo-element, duration], the target named by its first class (or its tag).
    const describe = animations => animations.filter(a => a.playState === 'running').map(a => [a.effect.target.classList[0]
      && a.effect.target.localName !== 'dialog' ? a.effect.target.classList[0] : a.effect.target.localName,
    a.effect.pseudoElement ?? '', a.effect.getTiming().duration])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    // The dialog starts its animations in the same task as its open or close event, so a microtask after the event sees
    // all of them, before any frame can advance one (the shortest lasts 7ms). Reads them then, runs `act`, and waits for
    // the animations to finish and for the promise `act` returned.
    const phase = async (el, type, act, name) => {
      const begun = new Promise(resolve => el.addEventListener(type, () => queueMicrotask(() =>
        resolve(el.shadowRoot.getAnimations())), { once: true }));
      const done = act();
      const animations = await within(begun, `${name}: the ${type} event`);
      const described = describe(animations);
      await within(Promise.all(animations.map(animation => animation.finished.catch(() => {
        throw new Error(`${name}: a dialog animation was cancelled`);
      }))), () => `${name}: the dialog animations to finish (play states ${animations.map(a => a.playState)})`);
      await within(done, `${name}: ${type === 'open' ? 'show()' : 'close()'} to resolve`);
      return described;
    };
    const out = {};
    for (const quick of [false, true]) {
      stage.innerHTML = `<md-dialog${quick ? ' quick' : ''}><div slot="headline">T</div><div slot="content">Text</div></md-dialog>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const name = quick ? 'quick' : 'default';
      const opening = await phase(el, 'open', () => el.show(), `${name} open`);
      out[name] = { opening, closing: await phase(el, 'close', () => el.close(), `${name} close`) };
    }
    stage.innerHTML = '<md-dialog><div slot="content">Text</div></md-dialog>';
    const el = stage.firstElementChild;
    el.getOpenAnimation = () => ({ container: [[[{ opacity: 0 }, { opacity: 1 }], { duration: 7 }]] });
    el.getCloseAnimation = () => ({ scrim: [[[{ opacity: 1 }, { opacity: 0 }], { duration: 9 }]] });
    await el.updateComplete;
    const opening = await phase(el, 'open', () => el.show(), 'custom open');
    out.custom = { opening, closing: await phase(el, 'close', () => el.close(), 'custom close') };
    return out;
  }, {
    // The animations of @material/web's animations.ts: the open ones (500ms) and the close ones (150ms).
    default: {
      opening: [['actions', '', 300], ['container', '::before', 50], ['container', '::before', 500], ['content', '', 250],
        ['dialog', '', 500], ['headline', '', 250], ['scrim', '', 500]],
      closing: [['actions', '', 100], ['container', '::before', 150], ['container', '::before', 50], ['content', '', 100],
        ['dialog', '', 150], ['headline', '', 100], ['scrim', '', 150]],
    },
    quick: { opening: [], closing: [] },
    custom: { opening: [['container', '', 7]], closing: [['scrim', '', 9]] },
  });
});

test('quirk: the close animations keep their fill, and reopening the same dialog with quick clears it', async ({ openPair }) => {
  // dialog.ts animateDialog: the default close animations end with fill: 'forwards' (headline, content and actions faded
  // out), and they stay in effect after closing. Opening again cancels them before the quick early return, so a dialog
  // opened and closed with its animations, then reopened with quick on the same instance, shows its sections.
  await same(openPair, async stage => {
    stage.innerHTML = '<md-dialog><div slot="headline">T</div><div slot="content">Text</div>'
      + '<div slot="actions"><button>OK</button></div></md-dialog>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const sections = () => Object.fromEntries(['headline', 'content', 'actions']
      .map(name => [name, getComputedStyle(el.shadowRoot.querySelector(`.${name}`)).opacity]));
    // The finished animations still in effect, as [target, fill, final opacity], the target named by its first class (or
    // its tag). Read from the animations, not the closed dialog's styles: WebKit computes no animated style for the
    // sections of a closed (display: none) dialog, Chromium does.
    const retained = () => [...el.shadowRoot.getAnimations()].filter(a => a.playState === 'finished')
      .map(a => [a.effect.target.classList[0] && a.effect.target.localName !== 'dialog' ? a.effect.target.classList[0]
        : a.effect.target.localName, a.effect.getTiming().fill, a.effect.getKeyframes().at(-1).opacity])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    await el.show();
    await el.close();
    const closed = { retained: retained() };
    el.quick = true;
    await el.updateComplete;
    await el.show();
    const reopened = { sections: sections(), retained: retained(), open: el.open };
    await el.close();
    return { closed, reopened };
  }, {
    closed: { retained: [['actions', 'forwards', '0'], ['content', 'forwards', '0'], ['headline', 'forwards', '0']] },
    reopened: { sections: { headline: '1', content: '1', actions: '1' }, retained: [], open: true },
  });
});

test('negative control: a dialog that returns for quick before canceling the old animations reopens with its sections hidden', async ({ openPair }) => {
  // The regression the quirk test above guards against, made on the instance: animateDialog returns early for quick
  // without canceling the previous animations, so the close fill stays in effect.
  await same(openPair, async stage => {
    stage.innerHTML = '<md-dialog><div slot="headline">T</div><div slot="content">Text</div>'
      + '<div slot="actions"><button>OK</button></div></md-dialog>';
    const el = stage.firstElementChild;
    const animate = el.animateDialog;
    el.animateDialog = function (animation) { return this.quick ? Promise.resolve() : animate.call(this, animation); };
    await el.updateComplete;
    await el.show();
    await el.close();
    el.quick = true;
    await el.updateComplete;
    await el.show();
    const opacity = Object.fromEntries(['headline', 'content', 'actions']
      .map(name => [name, getComputedStyle(el.shadowRoot.querySelector(`.${name}`)).opacity]));
    await el.close();
    return opacity;
  }, { headline: '0', content: '0', actions: '0' });
});

test('DialogHarness: the interactive element is the child with autocomplete, else the dialog', async ({ openPair }) => {
  const pages = await openPair(pair);
  const out = [];
  for (const [page, url] of [[pages.reference, '/lib/material/dialog/harness.js'], [pages.candidate, substanceUrl('dialog/harness')]]) {
    out.push(await page.evaluate(async url => {
      const { DialogHarness } = await import(url);
      const stage = document.createElement('div');
      document.body.replaceChildren(stage);
      stage.innerHTML = '<md-dialog><input slot="content" autocomplete="off"></md-dialog><md-dialog></md-dialog>';
      const [a, b] = stage.children;
      return [(await new DialogHarness(a).getInteractiveElement()).localName, (await new DialogHarness(b).getInteractiveElement()) === b];
    }, url));
  }
  expect(out[0]).toEqual(['input', true]);
  expect(out[1]).toEqual(out[0]);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the dialog draws an outline, as @material/web\'s does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-dialog open quick><div slot="content">Text</div></md-dialog>';
      const el = stage.firstElementChild;
      await window.until(el, 'opened');
      const cs = getComputedStyle(window.native(el));
      return { matches: matchMedia('(forced-colors: active)').matches, outline: [cs.outlineStyle, cs.outlineWidth] };
    });
    expect(reference).toEqual({ matches: true, outline: ['solid', '2px'] });
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and dialog/class.js defines no dialog.
test('Substance: importing dialog/dialog.js when md-dialog is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async url => {
    const before = customElements.get('md-dialog');
    const module = await import(url);
    return { kept: customElements.get('md-dialog') === before, differs: module.MdDialog !== before };
  }, entries.substance[0]);
  expect(result).toEqual({ kept: true, differs: true });
});

test('Substance: dialog/class.js exports MdDialog and defines no dialog', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module), defined: Boolean(customElements.get('md-dialog')), named: module.MdDialog.name };
  }, substanceUrl('dialog/class'));
  expect(result).toEqual({ exports: ['MdDialog'], defined: false, named: 'MdDialog' });
});
