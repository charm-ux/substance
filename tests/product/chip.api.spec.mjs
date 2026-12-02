// The chips (md-assist-chip, md-chip-set, md-filter-chip, md-input-chip, md-suggestion-chip), public API and quirks:
// every check runs the same page code against @material/web 2.5.0 and Substance in the same engine and run, and expects
// the same, stated result from both. The registration checks at the end cover the Substance rules (idempotent
// registration, the class-only entry), which differ from @material/web on purpose.
import { entries, MODULES } from './chip.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const CLASSES = { 'assist-chip': 'MdAssistChip', 'chip-set': 'MdChipSet', 'filter-chip': 'MdFilterChip',
  'input-chip': 'MdInputChip', 'suggestion-chip': 'MdSuggestionChip' };
const CHIPS = ['md-assist-chip', 'md-filter-chip', 'md-input-chip', 'md-suggestion-chip'];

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

// In the page: where focus is, as `<tag>[index] <inner element's class or id>`, or `body`.
function focusedSource() {
  return `() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    const all = [...document.querySelectorAll(el.localName)];
    const inner = el.shadowRoot?.activeElement;
    const name = inner ? (inner.id || inner.className) : '';
    return \`\${el.localName}[\${all.indexOf(el)}]\${name ? ' ' + name : ''}\`;
  }`;
}

// Renders `markup` in a fresh stage in a page, runs `setup` in it, then presses each key with real input, recording
// where focus is before the first key and after each one.
async function keys(page, markup, setup, list) {
  await page.evaluate(async ({ markup, setup, focused }) => {
    await window.harnessReady;
    const stage = document.createElement('div');
    stage.id = 'stage';
    document.body.replaceChildren(stage);
    stage.innerHTML = markup;
    await Promise.all([...stage.querySelectorAll('*')].map(el => el.updateComplete));
    window.focusedNow = new Function(`return (${focused})();`);
    await new Function('stage', `return (${setup})(stage);`)(stage);
    await Promise.all([...stage.querySelectorAll('*')].map(el => el.updateComplete));
  }, { markup, setup: setup.toString(), focused: focusedSource() });
  const seen = [await page.evaluate(() => window.focusedNow())];
  for (const key of list) {
    await page.keyboard.press(key);
    await page.evaluate(() => Promise.all([...document.querySelectorAll('#stage *')].map(el => el.updateComplete)));
    seen.push(`${key}: ${await page.evaluate(() => window.focusedNow())}`);
  }
  return seen;
}

async function sameKeys(openPair, markup, setup, list, expected) {
  const pages = await openPair(pair);
  const reference = await keys(pages.reference, markup, setup, list);
  expect(reference, '@material/web').toEqual(expected);
  expect(await keys(pages.candidate, markup, setup, list), 'Substance').toEqual(reference);
}

test('each chip module defines its tag as the class it exports', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, urls] of [[pages.reference, entries.material], [pages.candidate, entries.substance]]) {
    const result = await page.evaluate(async ({ urls, modules, classes }) => {
      const out = {};
      for (const [i, url] of urls.entries()) {
        const module = await import(url);
        const name = classes[modules[i]];
        const El = module[name];
        const tag = `md-${modules[i]}`;
        out[tag] = { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: El.formAssociated ?? null,
          delegatesFocus: El.shadowRootOptions.delegatesFocus ?? null, mode: El.shadowRootOptions.mode };
      }
      return out;
    }, { urls, modules: MODULES, classes: CLASSES });
    const chip = name => ({ exports: [name], defined: true, instance: true, formAssociated: null, delegatesFocus: true, mode: 'open' });
    expect(result).toEqual({
      'md-assist-chip': chip('MdAssistChip'),
      'md-chip-set': { exports: ['MdChipSet'], defined: true, instance: true, formAssociated: null, delegatesFocus: null, mode: 'open' },
      'md-filter-chip': chip('MdFilterChip'),
      'md-input-chip': chip('MdInputChip'),
      'md-suggestion-chip': chip('MdSuggestionChip'),
    });
  }
});

test('the chips render @material/web\'s shadow tree', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const icon = '<svg slot="icon"></svg>';
    const out = [];
    const markups = ['<md-chip-set><md-assist-chip label="A"></md-assist-chip></md-chip-set>'];
    for (const tag of ['md-assist-chip', 'md-suggestion-chip']) {
      markups.push(`<${tag}></${tag}>`, `<${tag} label="Label"></${tag}>`, `<${tag}>Slotted</${tag}>`,
        `<${tag} label="Label">${icon}</${tag}>`, `<${tag} label="L" elevated></${tag}>`, `<${tag} label="L" disabled></${tag}>`,
        `<${tag} label="L" soft-disabled></${tag}>`, `<${tag} label="L" disabled always-focusable></${tag}>`,
        `<${tag} label="L" href="#x" target="_blank" download="f.txt"></${tag}>`, `<${tag} label="L" href="#x" disabled></${tag}>`,
        `<${tag} label="L" aria-label="Described"></${tag}>`);
    }
    const f = 'md-filter-chip';
    markups.push(`<${f}></${f}>`, `<${f} label="F"></${f}>`, `<${f} label="F" selected></${f}>`, `<${f} label="F">${icon}</${f}>`,
      `<${f} label="F" selected>${icon}<svg slot="selected-icon"></svg></${f}>`, `<${f} label="F" removable></${f}>`,
      `<${f} label="F" removable selected disabled></${f}>`, `<${f} label="F" removable soft-disabled></${f}>`,
      `<${f} label="F" elevated selected></${f}>`, `<${f} label="F" removable aria-label-remove="Drop"></${f}>`,
      `<${f} label="F" removable aria-label="Fancy"></${f}>`, `<${f} removable></${f}>`,
      `<${f} label="F" removable><b slot="remove-trailing-icon">x</b></${f}>`);
    const i = 'md-input-chip';
    markups.push(`<${i}></${i}>`, `<${i} label="I"></${i}>`, `<${i} label="I" avatar>${icon}</${i}>`, `<${i} label="I" selected></${i}>`,
      `<${i} label="I" remove-only></${i}>`, `<${i} label="I" href="#x" target="_self"></${i}>`,
      `<${i} label="I" href="#x" disabled></${i}>`, `<${i} label="I" disabled></${i}>`, `<${i} label="I" soft-disabled></${i}>`,
      `<${i} label="I" aria-label-remove="Drop"></${i}>`, `<${i} label="I" aria-label="Fancy"></${i}>`);
    for (const markup of markups) {
      stage.innerHTML = markup;
      const els = [stage.firstElementChild, ...stage.firstElementChild.querySelectorAll('*')].filter(el => el.shadowRoot);
      for (const el of els) await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      for (const el of els) await el.updateComplete;
      out.push(els.map(el => ({ tag: el.localName, host: [...el.attributes].map(a => `${a.name}=${a.value}`).sort(),
        shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean) })));
    }
    return out;
  });
  expect(reference.length).toBe(47);
  expect(candidate).toEqual(reference);
});

test('the chips\' properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  const common = ['disabled', 'softDisabled', 'alwaysFocusable', 'label', 'hasIcon'];
  const props = {
    'md-assist-chip': [...common, 'elevated', 'href', 'download', 'target'],
    'md-filter-chip': [...common, 'elevated', 'removable', 'selected', 'hasSelectedIcon', 'ariaLabelRemove'],
    'md-input-chip': [...common, 'avatar', 'href', 'target', 'removeOnly', 'selected', 'ariaLabelRemove'],
    'md-suggestion-chip': [...common, 'elevated', 'href', 'download', 'target'],
  };
  const attribute = p => p.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
  await same(openPair, async (stage, { props, attributes }) => {
    const out = {};
    for (const [tag, list] of Object.entries(props)) {
      const make = async () => {
        stage.innerHTML = `<${tag}></${tag}>`;
        await stage.firstElementChild.updateComplete;
        return stage.firstElementChild;
      };
      const el = await make();
      const defaults = Object.fromEntries(list.map(p => [p, el[p] ?? null]));
      const reflected = {};
      const fromAttribute = {};
      for (const p of list) {
        const fresh = await make();
        fresh[p] = typeof defaults[p] === 'boolean' ? true : '_self';
        await fresh.updateComplete;
        reflected[p] = fresh.getAttributeNames().map(a => `${a}=${fresh.getAttribute(a)}`);
        const other = await make();
        other.setAttribute(attributes[p], '_blank');
        fromAttribute[p] = other[p];
        other.removeAttribute(attributes[p]);
        fromAttribute[`${p} removed`] = other[p];
      }
      out[tag] = { defaults, initial: el.getAttributeNames(), reflected, fromAttribute };
    }
    stage.innerHTML = '<md-chip-set><md-assist-chip></md-assist-chip>text<md-filter-chip></md-filter-chip><button></button></md-chip-set>';
    await stage.firstElementChild.updateComplete;
    out['md-chip-set'] = { chips: stage.firstElementChild.chips.map(c => c.localName), initial: stage.firstElementChild.getAttributeNames() };
    return out;
  }, (() => {
    const commonDefaults = { disabled: false, softDisabled: false, alwaysFocusable: false, label: '', hasIcon: false };
    // Quirk: disabled, soft-disabled and has-icon reflect; always-focusable and label do not.
    const commonReflected = { disabled: ['disabled='], softDisabled: ['soft-disabled='], alwaysFocusable: [], label: [], hasIcon: ['has-icon='] };
    const commonFrom = { disabled: true, 'disabled removed': false, softDisabled: true, 'softDisabled removed': false,
      alwaysFocusable: true, 'alwaysFocusable removed': false, label: '_blank', 'label removed': null, hasIcon: true, 'hasIcon removed': false };
    const link = {
      defaults: { href: '', download: '', target: '' },
      reflected: { href: [], download: [], target: [] },
      // Quirk: removing href, download or target sets the property to null rather than back to ''.
      fromAttribute: { href: '_blank', 'href removed': null, download: '_blank', 'download removed': null, target: '_blank', 'target removed': null },
    };
    const assist = {
      defaults: { ...commonDefaults, elevated: false, ...link.defaults },
      initial: [],
      // Quirk: elevated does not reflect.
      reflected: { ...commonReflected, elevated: [], ...link.reflected },
      fromAttribute: { ...commonFrom, elevated: true, 'elevated removed': false, ...link.fromAttribute },
    };
    return {
      'md-assist-chip': assist,
      'md-suggestion-chip': assist,
      'md-filter-chip': {
        defaults: { ...commonDefaults, elevated: false, removable: false, selected: false, hasSelectedIcon: false, ariaLabelRemove: null },
        initial: [],
        // Quirk: selected and has-selected-icon reflect, elevated and removable do not; setting ariaLabelRemove writes the
        // aria-label-remove attribute, which it reads back.
        reflected: { ...commonReflected, elevated: [], removable: [], selected: ['selected='], hasSelectedIcon: ['has-selected-icon='],
          ariaLabelRemove: ['aria-label-remove=_self'] },
        fromAttribute: { ...commonFrom, elevated: true, 'elevated removed': false, removable: true, 'removable removed': false,
          selected: true, 'selected removed': false, hasSelectedIcon: true, 'hasSelectedIcon removed': false,
          ariaLabelRemove: '_blank', 'ariaLabelRemove removed': null },
      },
      'md-input-chip': {
        defaults: { ...commonDefaults, avatar: false, href: '', target: '', removeOnly: false, selected: false, ariaLabelRemove: null },
        initial: [],
        // Quirk: only selected reflects of the input chip's own properties.
        reflected: { ...commonReflected, avatar: [], href: [], target: [], removeOnly: [], selected: ['selected='],
          ariaLabelRemove: ['aria-label-remove=_self'] },
        fromAttribute: { ...commonFrom, avatar: true, 'avatar removed': false, href: '_blank', 'href removed': null, target: '_blank',
          'target removed': null, removeOnly: true, 'removeOnly removed': false, selected: true, 'selected removed': false,
          ariaLabelRemove: '_blank', 'ariaLabelRemove removed': null },
      },
      'md-chip-set': { chips: ['md-assist-chip', 'md-filter-chip'], initial: [] },
    };
  })(), { props, attributes: Object.fromEntries(Object.values(props).flat().map(p => [p, attribute(p)])) });
});

// Backs every chip's update-focus in tests/product/events.json.
test('the chips dispatch update-focus, bubbling and not composed, when disabled is toggled after the first render', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = {};
    for (const tag of tags) {
      const seen = [];
      // Listened on the document, so whether it bubbles out of the stage and composes is seen.
      const listener = e => seen.push({ type: e.type, constructor: e.constructor.name, bubbles: e.bubbles, composed: e.composed,
        cancelable: e.cancelable, target: e.target.localName, disabled: e.target.disabled });
      document.addEventListener('update-focus', listener);
      // Quirk: a chip rendered disabled dispatches nothing, and soft-disabled never dispatches it.
      stage.innerHTML = `<${tag} label="C" disabled></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      el.softDisabled = true;
      await el.updateComplete;
      el.disabled = false;
      await el.updateComplete;
      el.disabled = true;
      await el.updateComplete;
      document.removeEventListener('update-focus', listener);
      out[tag] = seen;
    }
    return out;
  }, Object.fromEntries(CHIPS.map(tag => [tag, [false, true].map(disabled => ({
    type: 'update-focus', constructor: 'Event', bubbles: true, composed: false, cancelable: false, target: tag, disabled,
  }))])), CHIPS);
});

// Backs md-filter-chip's and md-input-chip's remove in tests/product/events.json.
test('md-filter-chip and md-input-chip dispatch remove, neither bubbling nor composed, when the remove button is clicked, and leave the DOM', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const markup of ['<md-filter-chip label="F" removable></md-filter-chip>', '<md-input-chip label="I"></md-input-chip>',
      '<md-input-chip label="I" remove-only></md-input-chip>', '<md-input-chip label="I" href="#x" disabled></md-input-chip>']) {
      const run = async ({ cancel = false, attribute = null } = {}) => {
        stage.innerHTML = markup;
        const el = stage.firstElementChild;
        if (attribute) el.setAttribute(attribute, '');
        await el.updateComplete;
        const seen = [];
        el.addEventListener('remove', e => {
          seen.push({ type: e.type, constructor: e.constructor.name, bubbles: e.bubbles, composed: e.composed,
            cancelable: e.cancelable, connected: el.isConnected });
          if (cancel) e.preventDefault();
        });
        // The click on the remove button stops there: the host sees no click.
        el.addEventListener('click', () => seen.push('click'));
        el.shadowRoot.querySelector('.trailing.action').click();
        return { seen, connected: el.isConnected };
      };
      out[markup] = { plain: await run(), canceled: await run({ cancel: true }), disabled: await run({ attribute: 'disabled' }),
        softDisabled: await run({ attribute: 'soft-disabled' }) };
    }
    return out;
  }, (() => {
    const event = { type: 'remove', constructor: 'Event', bubbles: false, composed: false, cancelable: true, connected: true };
    // Quirk: in a disabled chip the remove button is not disabled; its click dispatches no remove but, unstopped, reaches the
    // host. In a soft-disabled chip the host's own click listener stops it.
    const removes = { plain: { seen: [event], connected: false }, canceled: { seen: [event], connected: true },
      disabled: { seen: ['click'], connected: true }, softDisabled: { seen: [], connected: true } };
    return {
      '<md-filter-chip label="F" removable></md-filter-chip>': removes,
      '<md-input-chip label="I"></md-input-chip>': removes,
      '<md-input-chip label="I" remove-only></md-input-chip>': removes,
      // Quirk: a link input chip ignores disabled for its classes and ripple, but the remove button still checks it.
      '<md-input-chip label="I" href="#x" disabled></md-input-chip>': { plain: { seen: ['click'], connected: true },
        canceled: { seen: ['click'], connected: true }, disabled: { seen: ['click'], connected: true },
        softDisabled: { seen: [], connected: true } },
    };
  })());
});

test('a filter chip toggles selected on click, which the host redispatches; canceling the click restores it', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const attrs of ['', ' disabled', ' soft-disabled', ' disabled always-focusable', ' selected']) {
      stage.innerHTML = `<md-filter-chip label="F"${attrs}></md-filter-chip>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const seen = [];
      let cancel = false;
      document.addEventListener('click', e => {
        if (e.target !== el) return;
        seen.push({ type: e.type, constructor: e.constructor.name, bubbles: e.bubbles, composed: e.composed, selected: el.selected });
        if (cancel) e.preventDefault();
      });
      for (const c of [false, true]) {
        cancel = c;
        el.shadowRoot.querySelector('.primary.action').click();
        await el.updateComplete;
        seen.push(`selected ${el.selected}, aria-pressed ${el.shadowRoot.querySelector('.primary.action').getAttribute('aria-pressed')}`);
      }
      out[attrs.trim() || 'enabled'] = seen;
    }
    return out;
  }, {
    enabled: [
      { type: 'click', constructor: 'PointerEvent', bubbles: true, composed: true, selected: true },
      'selected true, aria-pressed true',
      { type: 'click', constructor: 'PointerEvent', bubbles: true, composed: true, selected: false },
      'selected true, aria-pressed true',
    ],
    // A disabled button gets no click.
    disabled: ['selected false, aria-pressed false', 'selected false, aria-pressed false'],
    // Quirk: soft-disabled (or disabled with always-focusable) keeps the button clickable, does not toggle, and the host's
    // click listener stops the click before the document sees it.
    'soft-disabled': ['selected false, aria-pressed false', 'selected false, aria-pressed false'],
    'disabled always-focusable': ['selected false, aria-pressed false', 'selected false, aria-pressed false'],
    selected: [
      { type: 'click', constructor: 'PointerEvent', bubbles: true, composed: true, selected: false },
      'selected false, aria-pressed false',
      { type: 'click', constructor: 'PointerEvent', bubbles: true, composed: true, selected: true },
      'selected false, aria-pressed false',
    ],
  });
});

test('a soft-disabled or always-focusable disabled chip swallows clicks; a disabled link chip still follows its link', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = {};
    for (const tag of tags) {
      for (const attrs of ['', ' soft-disabled', ' disabled always-focusable', ' href="#chip" disabled']) {
        stage.innerHTML = `<${tag} label="C"${attrs}></${tag}>`;
        const el = stage.firstElementChild;
        await el.updateComplete;
        const seen = [];
        const listener = e => { if (e.target === el) seen.push(e.defaultPrevented ? 'prevented' : 'click'); };
        document.addEventListener('click', listener);
        location.hash = '';
        el.shadowRoot.querySelector('.primary.action')?.click();
        await new Promise(resolve => setTimeout(resolve));
        document.removeEventListener('click', listener);
        if (attrs.includes('href') && tag === 'md-filter-chip') continue;
        out[`${tag}${attrs}`] = [...seen, location.hash];
      }
    }
    location.hash = '';
    return out;
  }, {
    'md-assist-chip': ['click', ''],
    'md-assist-chip soft-disabled': [''],
    'md-assist-chip disabled always-focusable': [''],
    'md-assist-chip href="#chip" disabled': ['click', '#chip'],
    'md-filter-chip': ['click', ''],
    'md-filter-chip soft-disabled': [''],
    'md-filter-chip disabled always-focusable': [''],
    'md-input-chip': ['click', ''],
    'md-input-chip soft-disabled': [''],
    'md-input-chip disabled always-focusable': [''],
    'md-input-chip href="#chip" disabled': ['click', '#chip'],
    'md-suggestion-chip': ['click', ''],
    'md-suggestion-chip soft-disabled': [''],
    'md-suggestion-chip disabled always-focusable': [''],
    'md-suggestion-chip href="#chip" disabled': ['click', '#chip'],
  }, CHIPS);
});

test('focus() focuses the primary action, focus({trailing: true}) the remove button; a disabled chip is not focusable unless always-focusable or soft-disabled', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const markup of ['<md-assist-chip label="A"></md-assist-chip>', '<md-assist-chip label="A" href="#x"></md-assist-chip>',
      '<md-assist-chip label="A" disabled></md-assist-chip>', '<md-assist-chip label="A" disabled always-focusable></md-assist-chip>',
      '<md-assist-chip label="A" soft-disabled></md-assist-chip>', '<md-filter-chip label="F"></md-filter-chip>',
      '<md-filter-chip label="F" removable></md-filter-chip>', '<md-filter-chip label="F" removable disabled></md-filter-chip>',
      '<md-input-chip label="I"></md-input-chip>', '<md-input-chip label="I" remove-only></md-input-chip>',
      '<md-input-chip label="I" disabled></md-input-chip>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const where = () => (document.activeElement === el ? (el.shadowRoot.activeElement?.className ?? 'host') : 'elsewhere');
      el.focus();
      const plain = where();
      el.blur();
      el.focus({ trailing: true });
      out[markup] = [plain, where()];
      el.blur();
    }
    return out;
  }, {
    '<md-assist-chip label="A"></md-assist-chip>': ['primary action', 'primary action'],
    '<md-assist-chip label="A" href="#x"></md-assist-chip>': ['primary action', 'primary action'],
    '<md-assist-chip label="A" disabled></md-assist-chip>': ['elsewhere', 'elsewhere'],
    '<md-assist-chip label="A" disabled always-focusable></md-assist-chip>': ['primary action', 'primary action'],
    '<md-assist-chip label="A" soft-disabled></md-assist-chip>': ['primary action', 'primary action'],
    '<md-filter-chip label="F"></md-filter-chip>': ['primary action', 'primary action'],
    '<md-filter-chip label="F" removable></md-filter-chip>': ['primary action', 'trailing action'],
    '<md-filter-chip label="F" removable disabled></md-filter-chip>': ['elsewhere', 'elsewhere'],
    '<md-input-chip label="I"></md-input-chip>': ['primary action', 'trailing action'],
    // A remove-only chip has no focusable primary action: focus() delegates to its (tabbable) remove button.
    '<md-input-chip label="I" remove-only></md-input-chip>': ['trailing action', 'trailing action'],
    '<md-input-chip label="I" disabled></md-input-chip>': ['elsewhere', 'elsewhere'],
  });
});

test('a chip set is one tab stop: the arrow keys, Home and End move focus between chips and their remove buttons, skipping disabled chips', async ({ openPair }) => {
  const markup = '<md-chip-set>'
    + '<md-assist-chip label="A"></md-assist-chip>'
    + '<md-filter-chip label="F" removable></md-filter-chip>'
    + '<md-suggestion-chip label="S" disabled></md-suggestion-chip>'
    + '<md-assist-chip label="Soft" soft-disabled></md-assist-chip>'
    + '<md-input-chip label="I"></md-input-chip>'
    + '</md-chip-set><button id="after">after</button>';
  await sameKeys(openPair, markup, stage => {
    stage.querySelector('md-assist-chip').focus();
  }, ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End',
    'ArrowLeft', 'Tab'], [
    'md-assist-chip[0] button',
    'ArrowRight: md-filter-chip[0] button',
    'ArrowRight: md-filter-chip[0] trailing action',
    // The disabled chip is skipped; the soft-disabled one is not.
    'ArrowRight: md-assist-chip[1] button',
    'ArrowRight: md-input-chip[0] button',
    'ArrowRight: md-input-chip[0] trailing action',
    // From the last action, ArrowRight wraps to the first chip.
    'ArrowRight: md-assist-chip[0] button',
    'ArrowRight: md-filter-chip[0] button',
    // Back into a multi-action chip from the next one lands on its remove button.
    'ArrowLeft: md-assist-chip[0] button',
    'Home: md-assist-chip[0] button',
    'End: md-input-chip[0] trailing action',
    'ArrowLeft: md-input-chip[0] button',
    'Tab: button[0]',
  ]);
});

test('in a right-to-left chip set the arrow keys are reversed', async ({ openPair }) => {
  const markup = '<md-chip-set dir="rtl"><md-filter-chip label="F" removable></md-filter-chip><md-assist-chip label="A"></md-assist-chip></md-chip-set>';
  await sameKeys(openPair, markup, stage => {
    stage.querySelector('md-filter-chip').focus();
  }, ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight'], [
    'md-filter-chip[0] button',
    'ArrowLeft: md-filter-chip[0] trailing action',
    'ArrowLeft: md-assist-chip[0] button',
    'ArrowRight: md-filter-chip[0] trailing action',
    'ArrowRight: md-filter-chip[0] button',
  ]);
});

test('a chip set keeps one chip in the tab order: the focused one, else the first focusable; update-focus refreshes it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-chip-set><md-assist-chip label="A" disabled></md-assist-chip><md-filter-chip label="F"></md-filter-chip>'
      + '<md-input-chip label="I"></md-input-chip></md-chip-set>';
    const set = stage.firstElementChild;
    const chips = [...set.children];
    await Promise.all([set, ...chips].map(el => el.updateComplete));
    await new Promise(resolve => setTimeout(resolve));
    const tabs = () => chips.map(c => c.tabIndex);
    const out = [tabs()];
    chips[2].focus();
    out.push(tabs());
    chips[2].blur();
    chips[0].disabled = false;
    await chips[0].updateComplete;
    out.push(tabs());
    chips[0].disabled = true;
    chips[1].disabled = true;
    await Promise.all(chips.map(c => c.updateComplete));
    out.push(tabs());
    return out;
  }, [[-1, 0, -1], [-1, -1, 0], [0, -1, -1], [-1, -1, 0]]);
});

test('ARIA: the chip set has the toolbar role; chips are buttons or links named by their label or aria-label; the remove button is named Remove <label>', async ({ openPair }) => {
  const markup = '<md-chip-set aria-label="Actions">'
    + '<md-assist-chip label="Assist"></md-assist-chip>'
    + '<md-assist-chip label="Link" href="#x"></md-assist-chip>'
    + '<md-filter-chip label="Filter" selected removable></md-filter-chip>'
    + '<md-filter-chip label="Mon" aria-label="Monday" removable></md-filter-chip>'
    + '<md-input-chip label="Input"></md-input-chip>'
    + '<md-input-chip label="Only" remove-only aria-label-remove="Drop it"></md-input-chip>'
    + '<md-suggestion-chip label="Soft" soft-disabled></md-suggestion-chip>'
    + '<md-suggestion-chip label="Off" disabled></md-suggestion-chip>'
    + '</md-chip-set>';
  const pages = await openPair(pair);
  const snapshots = [];
  for (const page of [pages.reference, pages.candidate]) {
    await page.evaluate(async markup => {
      await window.harnessReady;
      document.body.innerHTML = `<div id="stage">${markup}</div>`;
      await Promise.all([...document.querySelectorAll('#stage *')].map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
    }, markup);
    snapshots.push(await page.locator('#stage').ariaSnapshot());
  }
  expect(snapshots[0]).toContain('button "Remove Filter"');
  expect(snapshots[0]).toContain('button "Drop it"');
  expect(snapshots[1]).toEqual(snapshots[0]);
  await same(openPair, async (stage, markup) => {
    stage.innerHTML = markup;
    await Promise.all([...stage.querySelectorAll('*')].map(el => el.updateComplete));
    await new Promise(resolve => setTimeout(resolve));
    // The set's role is on its ElementInternals, which neither the DOM nor Playwright's snapshot shows: a chip set created
    // while attachInternals is observed shows it.
    const attach = HTMLElement.prototype.attachInternals;
    let internals = null;
    HTMLElement.prototype.attachInternals = function () {
      const result = attach.call(this);
      if (this.localName === 'md-chip-set') internals = result;
      return result;
    };
    document.createElement('md-chip-set');
    HTMLElement.prototype.attachInternals = attach;
    return [internals?.role, ...[...stage.querySelectorAll('md-chip-set *')].map(el => {
      const primary = el.shadowRoot.querySelector('.primary.action');
      const trailing = el.shadowRoot.querySelector('.trailing.action');
      const attrs = node => node && ['aria-label', 'aria-labelledby', 'aria-pressed', 'aria-disabled', 'role', 'tabindex', 'disabled']
        .filter(a => node.hasAttribute(a)).map(a => `${a}=${node.getAttribute(a)}`);
      return [el.localName, el.getAttribute('role'), attrs(primary), attrs(trailing)];
    })];
  }, [
    'toolbar',
    ['md-assist-chip', null, [], null],
    ['md-assist-chip', null, [], null],
    ['md-filter-chip', null, ['aria-pressed=true'], ['aria-label=Remove Filter', 'tabindex=-1']],
    ['md-filter-chip', null, ['aria-label=Monday', 'aria-pressed=false'], ['aria-label=Remove Monday', 'tabindex=-1']],
    ['md-input-chip', null, [], ['aria-label=Remove Input', 'tabindex=-1']],
    ['md-input-chip', null, [], ['aria-label=Drop it']],
    ['md-suggestion-chip', null, ['aria-disabled=true'], null],
    ['md-suggestion-chip', null, ['disabled='], null],
  ], markup);
});

test('a link chip renders an anchor with href, target and download; the input chip has no download', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const tag of ['md-assist-chip', 'md-suggestion-chip', 'md-input-chip']) {
      stage.innerHTML = `<${tag} label="L" href="/x" target="_blank" download="f.txt"></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const a = el.shadowRoot.querySelector('.primary.action');
      out[tag] = [a.localName, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('download'),
        el.shadowRoot.querySelector('md-focus-ring').getAttribute('for')];
    }
    return out;
  }, {
    'md-assist-chip': ['a', '/x', '_blank', 'f.txt', 'link'],
    'md-suggestion-chip': ['a', '/x', '_blank', 'f.txt', 'link'],
    'md-input-chip': ['a', '/x', '_blank', null, 'link'],
  });
});

test('Space and Enter activate a focused filter chip; ArrowLeft and ArrowRight move between its actions', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await page.evaluate(async () => {
      await window.harnessReady;
      document.body.innerHTML = '<md-filter-chip label="F" removable></md-filter-chip>';
      const el = document.body.firstElementChild;
      await el.updateComplete;
      window.seen = [];
      el.addEventListener('click', () => window.seen.push(`click ${el.selected}`));
      el.addEventListener('remove', e => { e.preventDefault(); window.seen.push('remove'); });
      el.focus();
    });
    const seen = () => page.evaluate(() => window.seen);
    await page.keyboard.press('Enter');
    await expect.poll(seen, { message: `${label}: Enter` }).toEqual(['click true']);
    await page.keyboard.press('Space');
    await expect.poll(seen, { message: `${label}: Space` }).toEqual(['click true', 'click false']);
    // Where focus is in the chip, and the primary action's tabIndex: it leaves the tab order while the remove button has focus.
    const focus = () => page.evaluate(() => {
      const root = document.body.firstElementChild.shadowRoot;
      return [root.activeElement?.className, root.querySelector('.primary.action').tabIndex];
    });
    await page.keyboard.press('ArrowRight');
    await expect.poll(focus, { message: `${label}: ArrowRight` }).toEqual(['trailing action', -1]);
    await page.keyboard.press('Enter');
    await expect.poll(seen, { message: `${label}: Enter on the remove button` }).toEqual(['click true', 'click false', 'remove']);
    await page.keyboard.press('ArrowLeft');
    await expect.poll(focus, { message: `${label}: ArrowLeft` }).toEqual(['primary action', 0]);
  }
});

// Quirk: @material/web has no Delete or Backspace handling (the chips handle ArrowLeft and ArrowRight only): neither key
// removes a chip, dispatches remove, moves focus or is canceled, on the primary action or on the remove button.
test('quirk: Delete and Backspace neither remove a chip nor move focus, on its primary action or its remove button', async ({ openPair }) => {
  const markup = '<md-chip-set><md-filter-chip label="F" removable></md-filter-chip><md-input-chip label="I"></md-input-chip>'
    + '<md-input-chip label="R" remove-only></md-input-chip></md-chip-set>';
  const setup = stage => {
    window.removes = [];
    window.prevented = [];
    for (const chip of stage.querySelectorAll('md-chip-set > *')) chip.addEventListener('remove', () => window.removes.push(chip.label));
    // Seen on the document, after the chips: whether a chip canceled the key. Then canceled here, so that WebKit's
    // Backspace (history back) does not navigate away from the page.
    document.addEventListener('keydown', e => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (e.defaultPrevented) window.prevented.push(e.key);
      e.preventDefault();
    });
    stage.querySelector('md-filter-chip').focus();
  };
  const both = ['Delete', 'Backspace'];
  const list = [...both, 'ArrowRight', ...both, 'ArrowRight', ...both, 'ArrowRight', ...both, 'ArrowRight', ...both];
  const pages = await openPair(pair);
  const results = [];
  for (const page of [pages.reference, pages.candidate]) {
    const focus = await keys(page, markup, setup, list);
    const after = await page.evaluate(() => ({ removes: window.removes, prevented: window.prevented,
      inSet: document.querySelectorAll('#stage md-chip-set > *').length }));
    results.push({ focus, ...after });
  }
  expect(results[0], '@material/web').toEqual({
    focus: [
      'md-filter-chip[0] button',
      'Delete: md-filter-chip[0] button',
      'Backspace: md-filter-chip[0] button',
      'ArrowRight: md-filter-chip[0] trailing action',
      'Delete: md-filter-chip[0] trailing action',
      'Backspace: md-filter-chip[0] trailing action',
      'ArrowRight: md-input-chip[0] button',
      'Delete: md-input-chip[0] button',
      'Backspace: md-input-chip[0] button',
      'ArrowRight: md-input-chip[0] trailing action',
      'Delete: md-input-chip[0] trailing action',
      'Backspace: md-input-chip[0] trailing action',
      'ArrowRight: md-input-chip[1] trailing action',
      'Delete: md-input-chip[1] trailing action',
      'Backspace: md-input-chip[1] trailing action',
    ],
    removes: [],
    prevented: [],
    inSet: 3,
  });
  expect(results[1], 'Substance').toEqual(results[0]);
});

// Removing a chip moves no focus (the remove button's click handler only calls remove()): the focus that was in the
// removed chip falls to the body. The chip set then gives the tab stop to its first focusable chip when its slot changes,
// so Tab from before the set lands there. A canceled remove leaves focus, the chip and the tab stop as they were.
for (const [name, cancel, expected] of [
  ['uncanceled', false, {
    removed: ['I'], focus: 'body', connected: [true, false, true], tabIndex: { A: 0, J: -1 }, tab: 'md-assist-chip[0] button',
  }],
  ['canceled', true, {
    removed: ['I'], focus: 'md-input-chip[0] trailing action', connected: [true, true, true], tabIndex: { A: -1, I: 0, J: -1 },
    tab: 'md-input-chip[0] button',
  }],
]) {
  test(`a chip removed from its keyboard-focused remove button in a chip set, ${name}: where focus goes, the tab stop and where Tab lands`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const results = [];
    for (const page of [pages.reference, pages.candidate]) {
      await page.evaluate(async ({ cancel, focused }) => {
        await window.harnessReady;
        document.body.innerHTML = '<div id="stage"><button id="before">before</button><md-chip-set><md-assist-chip label="A"></md-assist-chip>'
          + '<md-input-chip label="I"></md-input-chip><md-input-chip label="J"></md-input-chip></md-chip-set></div>';
        const chips = [...document.querySelectorAll('md-chip-set > *')];
        await Promise.all([document.querySelector('md-chip-set'), ...chips].map(el => el.updateComplete));
        window.focusedNow = new Function(`return (${focused})();`);
        window.chips = chips;
        window.removed = [];
        for (const chip of chips) {
          chip.addEventListener('remove', e => {
            window.removed.push(chip.label);
            if (cancel) e.preventDefault();
          });
        }
      }, { cancel, focused: focusedSource() });
      // Keyboard focus on the middle chip's remove button: a key press, then focus({trailing: true}).
      await page.keyboard.press('Shift');
      await page.evaluate(() => window.chips[1].focus({ trailing: true }));
      await expect.poll(() => page.evaluate(() => window.focusedNow())).toBe('md-input-chip[0] trailing action');
      await page.keyboard.press('Enter');
      const state = () => page.evaluate(async () => {
        await new Promise(resolve => setTimeout(resolve));
        return { removed: window.removed, focus: window.focusedNow(), connected: window.chips.map(c => c.isConnected),
          tabIndex: Object.fromEntries(window.chips.filter(c => c.isConnected).map(c => [c.label, c.tabIndex])) };
      });
      await expect.poll(async () => (await state()).removed).toEqual(['I']);
      const after = await state();
      await page.evaluate(() => document.querySelector('#before').focus());
      await page.keyboard.press('Tab');
      await expect.poll(() => page.evaluate(() => window.focusedNow())).not.toBe('button[0]');
      results.push({ ...after, tab: await page.evaluate(() => window.focusedNow()) });
    }
    expect(results[0], '@material/web').toEqual(expected);
    expect(results[1], 'Substance').toEqual(results[0]);
  });
}

test('the label property replaces the default slot; slotting an icon sets has-icon, removing it clears it', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const tag of ['md-assist-chip', 'md-filter-chip', 'md-input-chip', 'md-suggestion-chip']) {
      stage.innerHTML = `<${tag}>Slotted</${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const text = () => el.shadowRoot.querySelector('.label-text').innerText.trim()
        || el.shadowRoot.querySelector('.label-text slot')?.assignedNodes().map(n => n.textContent).join('');
      const seen = [text()];
      el.label = 'Label';
      await el.updateComplete;
      seen.push(text());
      const icon = document.createElement('span');
      icon.slot = 'icon';
      el.append(icon);
      await new Promise(resolve => setTimeout(resolve));
      await el.updateComplete;
      seen.push(el.hasIcon, el.hasAttribute('has-icon'));
      icon.remove();
      await new Promise(resolve => setTimeout(resolve));
      await el.updateComplete;
      seen.push(el.hasIcon, el.hasAttribute('has-icon'));
      out[tag] = seen;
    }
    return out;
  }, Object.fromEntries(CHIPS.map(tag => [tag, ['Slotted', 'Label', true, true, false, false]])));
});

test('quirk: the touch-target attribute, which no property backs, sets the margin or removes the touch target', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = {};
    for (const tag of tags) {
      for (const value of [null, 'wrapper', 'none']) {
        stage.innerHTML = `<${tag} label="C"></${tag}>`;
        const el = stage.firstElementChild;
        if (value) el.setAttribute('touch-target', value);
        await el.updateComplete;
        const cs = getComputedStyle(el);
        out[`${tag} ${value ?? 'default'}`] = [cs.marginTop, cs.marginLeft, getComputedStyle(el.shadowRoot.querySelector('.touch')).display,
          el.touchTarget ?? null];
      }
    }
    return out;
  }, Object.fromEntries(CHIPS.flatMap(tag => [
    [`${tag} default`, ['0px', '0px', 'block', null]],
    [`${tag} wrapper`, ['8px', '0px', 'block', null]],
    [`${tag} none`, ['0px', '0px', 'none', null]],
  ])), CHIPS);
});

test('the chips dispatch no event of their own when they connect and first render', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['update-focus', 'remove', 'click', 'change', 'input', 'connected', 'updated']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-chip-set><md-assist-chip label="A"></md-assist-chip><md-filter-chip label="F" selected removable></md-filter-chip>'
      + '<md-input-chip label="I" disabled></md-input-chip><md-suggestion-chip label="S" elevated></md-suggestion-chip></md-chip-set>';
    await Promise.all([...stage.querySelectorAll('*')].map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

test('the chip classes have @material/web\'s styles', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, (stage, tags) => tags.map(tag => customElements.get(tag).styles.flat(Infinity).map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })), ['md-assist-chip', 'md-chip-set', 'md-filter-chip', 'md-input-chip', 'md-suggestion-chip']);
  expect(reference.map(s => s.length)).toEqual([3, 1, 5, 4, 3]);
  expect(candidate).toEqual(reference);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the chips draw with system colours, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-assist-chip label="A"></md-assist-chip><md-assist-chip label="A" disabled></md-assist-chip>'
        + '<md-assist-chip label="A" elevated></md-assist-chip><md-assist-chip label="A" href="#x"></md-assist-chip>'
        + '<md-filter-chip label="F" selected removable></md-filter-chip><md-filter-chip label="F" disabled selected></md-filter-chip>'
        + '<md-input-chip label="I" avatar disabled><span slot="icon"></span></md-input-chip>';
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const root = el.shadowRoot;
        const style = (selector, pseudo) => {
          const node = root.querySelector(selector);
          if (!node) return null;
          const cs = getComputedStyle(node, pseudo);
          return [cs.color, cs.borderTopColor, cs.borderTopWidth, cs.opacity];
        };
        return [style('.container', '::before'), style('.outline'), style('.label'), style('.leading.icon'), style('.trailing.icon'),
          style('md-elevation'), style('.checkmark')];
      }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and chips/class.js defines no chip.
test('Substance: importing a chip module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async ({ urls, modules, classes }) => {
    const out = {};
    for (const [i, url] of urls.entries()) {
      const tag = `md-${modules[i]}`;
      const before = customElements.get(tag);
      const module = await import(url);
      out[tag] = { kept: customElements.get(tag) === before, differs: module[classes[modules[i]]] !== before };
    }
    return out;
  }, { urls: entries.substance, modules: MODULES, classes: CLASSES });
  expect(result).toEqual(Object.fromEntries(MODULES.map(m => [`md-${m}`, { kept: true, differs: true }])));
});

test('Substance: chips/class.js exports the five chip classes and defines no chip', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async ({ url, modules }) => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: modules.filter(m => customElements.get(`md-${m}`)),
      named: Object.values(module).map(c => c.name).sort() };
  }, { url: substanceUrl('chips/class'), modules: MODULES });
  const names = Object.values(CLASSES).sort();
  expect(result).toEqual({ exports: names, defined: [], named: names });
});
