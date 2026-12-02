// md-list and md-list-item, public API and quirks: every check runs the same page code against @material/web 2.5.0 and
// Substance in the same engine and run, and expects the same, stated result from both. Keyboard navigation and focus use
// real input. The registration checks at the end cover the Substance rules (idempotent registration, the class-only
// entry), which differ from @material/web on purpose.
import { entries } from './list.diff.mjs';
import { expect, MATERIAL, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const MODULES = [['md-list', 'MdList', 0], ['md-list-item', 'MdListItem', 1]];

// Runs `fn(stage, arg)` in a fresh stage in a page.
const run = (page, fn, arg) => page.evaluate(async ({ source, arg }) => {
  await window.harnessReady;
  const stage = document.createElement('div');
  document.body.replaceChildren(stage);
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

// Renders `markup` into the stage and waits until every list and item in it has rendered (and md-item has seen its
// slotted text).
async function settle(stage) {
  const els = [...stage.querySelectorAll('md-list, md-list-item')];
  await Promise.all(els.map(el => el.updateComplete));
  await new Promise(resolve => requestAnimationFrame(() => resolve()));
  await Promise.all(els.map(el => el.updateComplete));
}

for (const [tag, name, i] of MODULES) {
  test(`${tag} is defined as the ${name} exported by ${entries.material[i].split('/lib/material/')[1]}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const [page, url] of [[pages.reference, entries.material[i]], [pages.candidate, entries.substance[i]]]) {
      const result = await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: El.formAssociated ?? null,
          delegatesFocus: El.shadowRootOptions.delegatesFocus ?? false, mode: El.shadowRootOptions.mode };
      }, { url, tag, name });
      expect(result).toEqual({ exports: [name], defined: true, instance: true, formAssociated: null,
        delegatesFocus: tag === 'md-list-item', mode: 'open' });
    }
  });
}

test('md-list and md-list-item render @material/web\'s shadow trees', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(),
        ...(node.shadowRoot && node.localName === 'md-item' ? [['#shadow', ...[...node.shadowRoot.childNodes].map(shape).filter(Boolean)]] : []),
        ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const full = '<div slot="overline">O</div><div slot="headline">H</div><div slot="supporting-text">S</div>'
      + '<div slot="trailing-supporting-text">T</div><i slot="start"></i><i slot="end"></i>';
    const out = [];
    for (const markup of ['<md-list></md-list>', '<md-list-item>A</md-list-item>', `<md-list-item type="button">${full}</md-list-item>`,
      '<md-list-item type="link" href="https://example.test/" target="_blank">A</md-list-item>',
      '<md-list-item type="button" disabled aria-selected="true">A</md-list-item>', '<md-list-item type="link" disabled>A</md-list-item>',
      '<md-list-item href="https://example.test/">A</md-list-item>']) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await el.updateComplete;
      out.push({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean), host: el.getAttributeNames().sort() });
    }
    return out;
  });
  expect(reference[1].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('md-list-item properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async stage => {
    const make = async () => {
      stage.innerHTML = '<md-list-item></md-list-item>';
      await stage.firstElementChild.updateComplete;
      return stage.firstElementChild;
    };
    const el = await make();
    const defaults = {};
    for (const p of ['disabled', 'type', 'isListItem', 'href', 'target']) defaults[p] = el[p] ?? null;
    const initialAttributes = el.getAttributeNames().sort();
    const reflected = {};
    for (const [p, v] of [['disabled', true], ['type', 'button'], ['href', 'x'], ['target', '_blank'], ['isListItem', false]]) {
      const fresh = await make();
      fresh[p] = v;
      await fresh.updateComplete;
      const now = fresh.getAttributeNames();
      reflected[p] = { added: now.filter(a => !initialAttributes.includes(a)).map(a => `${a}=${fresh.getAttribute(a)}`),
        removed: initialAttributes.filter(a => !now.includes(a)) };
    }
    const fromAttribute = {};
    for (const [a, p] of [['disabled', 'disabled'], ['type', 'type'], ['href', 'href'], ['target', 'target']]) {
      const fresh = await make();
      fresh.setAttribute(a, 'false');
      fromAttribute[a] = fresh[p];
      fresh.removeAttribute(a);
      fromAttribute[`${a} removed`] = fresh[p];
    }
    return { defaults, initialAttributes, reflected, fromAttribute };
  }, {
    defaults: { disabled: false, type: 'text', isListItem: true, href: '', target: '' },
    // The md-list-item attribute (isListItem), which md-list finds its items by, and the type are written on connect.
    initialAttributes: ['md-list-item', 'type'],
    reflected: {
      disabled: { added: ['disabled='], removed: [] },
      // Quirk: an href turns any item into a link (type is set to 'link' before the update).
      type: { added: [], removed: [] }, href: { added: [], removed: [] }, target: { added: [], removed: [] },
      isListItem: { added: [], removed: ['md-list-item'] },
    },
    // Quirks: type takes any string unchecked, and removing the type, href or target attribute sets the property to null.
    fromAttribute: { disabled: true, 'disabled removed': false, type: 'false', 'type removed': null, href: 'false',
      'href removed': null, target: 'false', 'target removed': null },
  });
});

test('quirk: setting href makes an item a link, and type does not go back when href is cleared', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-list-item type="button">A</md-list-item>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [[el.type, el.shadowRoot.querySelector('#item').localName]];
    el.href = 'https://example.test/';
    await el.updateComplete;
    seen.push([el.type, el.getAttribute('type'), el.shadowRoot.querySelector('#item').localName]);
    el.href = '';
    await el.updateComplete;
    seen.push([el.type, el.shadowRoot.querySelector('#item').localName]);
    return seen;
  }, [['button', 'button'], ['link', 'link', 'a'], ['link', 'a']]);
});

test('the item root is an li, a button or an anchor by type, with its tabindex, disabled state and role', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const [name, attrs] of [['text', ''], ['button', ' type="button"'], ['link', ' type="link" href="https://example.test/"'],
      ['text disabled', ' disabled'], ['button disabled', ' type="button" disabled'],
      ['link disabled', ' type="link" href="https://example.test/" target="_blank" disabled'], ['unknown type', ' type="menuitem"']]) {
      stage.innerHTML = `<md-list-item${attrs}>A</md-list-item>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const root = el.shadowRoot.querySelector('#item');
      out[name] = [root.localName, root.getAttribute('tabindex'), root.hasAttribute('disabled'), root.getAttribute('role'),
        root.className.trim().split(/\s+/).sort().join(' '), root.getAttribute('target'), !!el.shadowRoot.querySelector('md-ripple'),
        !!el.shadowRoot.querySelector('md-focus-ring')];
    }
    return out;
  }, {
    text: ['li', '-1', false, 'listitem', 'list-item', null, false, false],
    button: ['button', '0', false, 'listitem', 'list-item', null, true, true],
    link: ['a', '0', false, 'listitem', 'list-item', null, true, true],
    'text disabled': ['li', '-1', true, 'listitem', 'disabled list-item', null, false, false],
    'button disabled': ['button', '-1', true, 'listitem', 'disabled list-item', null, true, true],
    // Quirk: a disabled link is not disabled: it stays in the tab order, undimmed.
    'link disabled': ['a', '0', false, 'listitem', 'list-item', '_blank', true, true],
    // Quirk: an unknown type renders an li, but is interactive (a ripple, a focus ring and tabindex 0).
    'unknown type': ['li', '0', false, 'listitem', 'list-item', null, true, true],
  });
});

test('md-item reflects multiline when more than one text slot has content', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const content of ['A', '<div slot="headline">H</div>', ' <div slot="headline">H</div> ', 'A<div slot="supporting-text">S</div>',
      '<div slot="overline">O</div><div slot="headline">H</div>', '<div slot="trailing-supporting-text">T</div>A']) {
      stage.innerHTML = `<md-list-item>${content}</md-list-item>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const item = el.shadowRoot.querySelector('md-item');
      await item.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await item.updateComplete;
      out.push(item.hasAttribute('multiline'));
    }
    return out;
  }, [false, false, false, true, true, false]);
});

test('md-list has role list, finds its items by the md-list-item attribute, and lists them in items', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-list><md-list-item>A</md-list-item><md-divider></md-divider><div md-list-item>B</div>'
      + '<md-list-item type="button">C</md-list-item><span>D</span></md-list>';
    const list = stage.firstElementChild;
    await list.updateComplete;
    const text = el => el.textContent.trim();
    const seen = { items: list.items.map(text), tabindex: list.getAttribute('tabindex') };
    const added = document.createElement('md-list-item');
    added.textContent = 'E';
    list.append(added);
    await new Promise(resolve => setTimeout(resolve));
    seen.after = list.items.map(text);
    return seen;
  }, { items: ['A', 'B', 'C'], tabindex: null, after: ['A', 'B', 'C', 'E'] });
});

test('md-list and md-list-item expose @material/web\'s accessibility tree', async ({ openPair }) => {
  const pages = await openPair(pair);
  const markup = '<md-list aria-label="Fruits"><md-list-item>Apple</md-list-item><md-list-item type="button">Banana</md-list-item>'
    + '<md-list-item type="link" href="https://example.test/">Cherry</md-list-item>'
    + '<md-list-item type="button" disabled>Date</md-list-item></md-list>';
  const snapshots = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, async (stage, markup) => {
      stage.id = 'stage';
      stage.innerHTML = markup;
      await Promise.all([...stage.querySelectorAll('md-list, md-list-item')].map(el => el.updateComplete));
    }, markup);
    snapshots.push(await page.locator('#stage').ariaSnapshot());
  }
  expect(snapshots[0]).toContain('list');
  expect(snapshots[1]).toBe(snapshots[0]);
});

test('on first render the first activatable item gets tabindex 0 and the rest -1; a disabled or text item is skipped; quirk: an item with tabindex 0 wins', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = [];
    for (const markup of [
      '<md-list-item>A</md-list-item><md-list-item type="button">B</md-list-item><md-list-item type="button">C</md-list-item>',
      '<md-list-item type="button" disabled>A</md-list-item><md-list-item type="link" href="#">B</md-list-item>',
      '<md-list-item type="button">A</md-list-item><md-list-item type="button" tabindex="0">B</md-list-item>',
      '<md-list-item>A</md-list-item><md-list-item disabled>B</md-list-item>',
    ]) {
      stage.innerHTML = `<md-list>${markup}</md-list>`;
      const list = stage.firstElementChild;
      await list.updateComplete;
      await new Promise(resolve => setTimeout(resolve));
      out.push(list.items.map(el => el.getAttribute('tabindex')));
    }
    return out;
  }, [['-1', '0', '-1'], ['-1', '0'], ['-1', '0'], ['-1', '-1']]);
});

// Real key presses on the focused item, in both pages: after each key, the item that has focus and every item's tabindex
// (awaited: the expected state is polled for after each key, never read once).
async function navigate(openPair, markup, steps, dir = 'ltr') {
  const pages = await openPair(pair);
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, async (stage, { markup, dir }) => {
      stage.dir = dir;
      stage.innerHTML = markup;
      await Promise.all([...stage.querySelectorAll('md-list, md-list-item')].map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      stage.querySelector('md-list-item[tabindex="0"]').focus();
    }, { markup, dir });
    const state = () => page.evaluate(() => {
      const list = document.querySelector('md-list');
      const active = document.activeElement;
      return [active?.localName === 'md-list-item' ? active.textContent.trim() : active?.localName ?? null,
        list.items.map(el => el.getAttribute('tabindex')).join(' ')];
    });
    for (const [key, expected] of steps) {
      await page.keyboard.press(key);
      await expect.poll(state, `${page === pages.reference ? '@material/web' : 'Substance'}, after ${key}`).toEqual(expected);
    }
  }
}

const NAV = '<md-list><md-list-item type="button">A</md-list-item><md-list-item>B</md-list-item>'
  + '<md-list-item type="button" disabled>C</md-list-item><md-list-item type="link" href="#">D</md-list-item>'
  + '<md-list-item type="button">E</md-list-item></md-list>';

test('arrow keys, Home and End move focus between activatable items and wrap around', async ({ openPair }) => {
  await navigate(openPair, NAV, [
    ['ArrowDown', ['D', '-1 -1 -1 0 -1']], ['ArrowDown', ['E', '-1 -1 -1 -1 0']], ['ArrowDown', ['A', '0 -1 -1 -1 -1']],
    ['ArrowUp', ['E', '-1 -1 -1 -1 0']], ['ArrowUp', ['D', '-1 -1 -1 0 -1']], ['End', ['E', '-1 -1 -1 -1 0']],
    ['Home', ['A', '0 -1 -1 -1 -1']], ['ArrowRight', ['D', '-1 -1 -1 0 -1']], ['ArrowLeft', ['A', '0 -1 -1 -1 -1']],
  ]);
});

// Where Tab goes from the active item is the engine's sequential focus navigation (whether it enters the shadow roots of
// hosts with tabindex -1 differs), so the stated result is only that focus leaves the item and no tabindex changes; the
// rest must equal @material/web's in the same engine.
test('Tab moves focus off the active item without changing any tabindex, as with @material/web', async ({ openPair }) => {
  const pages = await openPair(pair);
  const seen = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, async (stage, markup) => {
      stage.innerHTML = `${markup}<button>after</button>`;
      await Promise.all([...stage.querySelectorAll('md-list, md-list-item')].map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      stage.querySelector('md-list-item[tabindex="0"]').focus();
    }, NAV);
    const state = () => page.evaluate(() => {
      const active = document.activeElement;
      return [active?.localName === 'md-list-item' ? active.textContent.trim() : active?.localName ?? null,
        document.querySelector('md-list').items.map(el => el.getAttribute('tabindex')).join(' ')];
    });
    await page.keyboard.press('Tab');
    await expect.poll(state).not.toEqual(['A', '0 -1 -1 -1 -1']);
    seen.push(await state());
  }
  expect(seen[0][1], '@material/web').toBe('0 -1 -1 -1 -1');
  expect(seen[0][0], '@material/web').not.toBe('A');
  expect(seen[1], 'Substance').toEqual(seen[0]);
});

test('in a right-to-left list ArrowLeft moves to the next item and ArrowRight to the previous one', async ({ openPair }) => {
  await navigate(openPair, NAV, [
    ['ArrowLeft', ['D', '-1 -1 -1 0 -1']], ['ArrowLeft', ['E', '-1 -1 -1 -1 0']], ['ArrowRight', ['D', '-1 -1 -1 0 -1']],
  ], 'rtl');
});

test('activateNextItem() and activatePreviousItem() move the active item and return it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-list><md-list-item type="button">A</md-list-item><md-list-item>B</md-list-item>'
      + '<md-list-item type="button">C</md-list-item></md-list>';
    const list = stage.firstElementChild;
    await list.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    const state = item => [item?.textContent.trim() ?? null, list.items.map(el => el.getAttribute('tabindex')).join(' '),
      document.activeElement?.textContent?.trim() ?? null];
    return [state(list.activateNextItem()), state(list.activateNextItem()), state(list.activatePreviousItem())];
  }, [['C', '-1 -1 0', 'C'], ['A', '0 -1 -1', 'A'], ['C', '-1 -1 0', 'C']]);
});

test('md-list-item dispatches request-activation when it is focused while inactive, and the list activates it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-list><md-list-item type="button">A</md-list-item><md-list-item type="button">B</md-list-item></md-list>';
    const list = stage.firstElementChild;
    await list.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    const [a, b] = list.items;
    const seen = [];
    document.addEventListener('request-activation', e => {
      seen.push({ type: e.type, plain: e.constructor === Event, bubbles: e.bubbles, composed: e.composed,
        cancelable: e.cancelable, target: e.target.textContent.trim(), tabindex: e.target.getAttribute('tabindex') });
    });
    // Focusing the active item (tabindex 0) dispatches nothing; focusing an inactive one (tabindex -1) does. The list
    // handles it inside its shadow root, so by the time it reaches the document the item is already active.
    a.focus();
    b.focus();
    const after = list.items.map(el => el.getAttribute('tabindex')).join(' ');
    return { seen, after, active: document.activeElement.textContent.trim() };
  }, {
    seen: [{ type: 'request-activation', plain: true, bubbles: true, composed: true, cancelable: false, target: 'B', tabindex: '0' }],
    after: '-1 0', active: 'B',
  });
});

test('clicking an inactive item with the pointer activates it', async ({ openPair }) => {
  const pages = await openPair(pair);
  const out = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, async stage => {
      stage.id = 'stage';
      stage.innerHTML = '<md-list><md-list-item type="button">A</md-list-item><md-list-item type="button">B</md-list-item></md-list>';
      await Promise.all([...stage.querySelectorAll('md-list, md-list-item')].map(el => el.updateComplete));
      await new Promise(resolve => setTimeout(resolve));
      window.seen = [];
      document.addEventListener('request-activation', e => window.seen.push(e.target.textContent.trim()));
    });
    await page.locator('#stage md-list-item').nth(1).click();
    out.push(await page.evaluate(() => ({ seen: window.seen, tabindex: [...document.querySelectorAll('md-list-item')].map(el => el.getAttribute('tabindex')),
      active: document.activeElement.textContent.trim() })));
  }
  expect(out[0]).toEqual({ seen: ['B'], tabindex: ['-1', '0'], active: 'B' });
  expect(out[1]).toEqual(out[0]);
});

test('click() and focus() on the host reach the item root; a link item navigates, a disabled link too', async ({ openPair }) => {
  await same(openPair, async stage => {
    const out = {};
    for (const [name, attrs] of [['text', ''], ['button', ' type="button"'], ['button disabled', ' type="button" disabled'],
      ['link', ' href="#first"'], ['link disabled', ' href="#second" disabled']]) {
      // Reset without a navigation (setting location.hash would queue a hashchange of its own).
      history.replaceState(null, '', location.pathname + location.search);
      stage.innerHTML = `<md-list-item${attrs}>A</md-list-item>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const clicks = [];
      el.addEventListener('click', e => clicks.push(e.composedPath()[0].localName));
      // A fragment navigation is awaited (its hashchange), or 200 ms pass without one.
      const navigated = new Promise(resolve => {
        const timer = setTimeout(resolve, 200);
        addEventListener('hashchange', () => { clearTimeout(timer); resolve(); }, { once: true });
      });
      el.click();
      await navigated;
      el.focus();
      out[name] = { clicks, hash: location.hash, focused: el.shadowRoot.activeElement?.id ?? null, active: document.activeElement === el };
    }
    history.replaceState(null, '', location.pathname + location.search);
    return out;
  }, {
    // A text item's root (tabindex -1) takes programmatic focus too.
    text: { clicks: ['li'], hash: '', focused: 'item', active: true },
    button: { clicks: ['button'], hash: '', focused: 'item', active: true },
    'button disabled': { clicks: [], hash: '', focused: null, active: false },
    link: { clicks: ['a'], hash: '#first', focused: 'item', active: true },
    'link disabled': { clicks: ['a'], hash: '#second', focused: 'item', active: true },
  });
});

test('ARIA on the item host is delegated to the item root and moved to data-aria-* attributes on the host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-list-item type="button" aria-selected="true" aria-checked="false" aria-expanded="true" aria-haspopup="menu"'
      + ' aria-label="x">A</md-list-item>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    await el.updateComplete;
    const root = el.shadowRoot.querySelector('#item');
    return { host: el.getAttributeNames().sort(), root: root.getAttributeNames().filter(a => a.startsWith('aria-')).sort()
      .map(a => `${a}=${root.getAttribute(a)}`) };
  }, {
    host: ['data-aria-checked', 'data-aria-expanded', 'data-aria-haspopup', 'data-aria-label', 'data-aria-selected', 'md-list-item', 'type'],
    // Quirk: aria-label is moved off the host but not rendered on the root.
    root: ['aria-checked=false', 'aria-expanded=true', 'aria-haspopup=menu', 'aria-selected=true'],
  });
});

test('md-list and md-list-item dispatch no event of their own when they connect and first render', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'request-activation', 'deactivate-items', 'slotchange']) {
      stage.addEventListener(type, () => seen.push(type), { capture: true });
    }
    stage.innerHTML = '<md-list><md-list-item type="button">A</md-list-item><md-list-item>B</md-list-item></md-list>';
    await Promise.all([...stage.querySelectorAll('md-list, md-list-item')].map(el => el.updateComplete));
    await new Promise(resolve => setTimeout(resolve));
    return seen;
  }, []);
});

// md-item is the labs layout element @material/web's list item renders (labs/item/item.js); Substance ships it for that
// alone. Importing list/list-item.js defines it, list/list.js alone does not, and the item's shadow tree holds it with
// @material/web's structure (its own shadow tree included; its styles are compared below and by the token and visual
// diffs).
test('importing list/list-item.js defines md-item, which the item renders with @material/web\'s structure', async ({ openPair }) => {
  const read = async (page, urls) => page.evaluate(async ({ urls }) => {
    await window.harnessReady;
    const before = !!customElements.get('md-item');
    const list = await import(urls[0]);
    const afterList = !!customElements.get('md-item');
    await import(urls[1]);
    const MdItem = customElements.get('md-item');
    const labs = await import(urls[2]);
    document.body.innerHTML = '<md-list-item type="button"><div slot="headline">H</div><div slot="supporting-text">S</div>'
      + '<i slot="start"></i><i slot="end"></i></md-list-item>';
    const el = document.body.firstElementChild;
    await el.updateComplete;
    const item = el.shadowRoot.querySelector('md-item');
    await item.updateComplete;
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : null;
    return { before, afterList, list: Object.keys(list), defined: typeof MdItem === 'function',
      exported: Object.keys(labs), same: labs.MdItem === MdItem, instance: item instanceof MdItem, parent: item.parentNode === el.shadowRoot.querySelector('#item'),
      light: shape(item), shadow: [...item.shadowRoot.childNodes].map(shape).filter(Boolean), multiline: item.hasAttribute('multiline'),
      shadowRootOptions: { mode: MdItem.shadowRootOptions.mode, delegatesFocus: !!MdItem.shadowRootOptions.delegatesFocus } };
  }, { urls });
  const pages = await openPair({ reference: ['/fixtures/empty.js'], candidate: ['/fixtures/empty.js'] });
  const reference = await read(pages.reference, [`${MATERIAL}list/list.js`, `${MATERIAL}list/list-item.js`, `${MATERIAL}labs/item/item.js`]);
  const candidate = await read(pages.candidate, substanceUrl(['list/list', 'list/list-item', 'labs/item/item']));
  expect(reference).toMatchObject({ before: false, afterList: false, defined: true, exported: ['MdItem'], same: true, instance: true,
    parent: true, multiline: true });
  expect(reference.shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('the list classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => ['md-list', 'md-list-item', 'md-item'].map(tag => customElements.get(tag).styles
    .map(s => {
      const sheet = s.styleSheet ?? s;
      return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
    })));
  expect(reference.map(s => s.length)).toEqual([1, 1, 1]);
  expect(candidate).toEqual(reference);
});

test('the list dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-list><md-list-item>A</md-list-item></md-list>';
    const list = stage.firstElementChild;
    const item = list.firstElementChild;
    await item.updateComplete;
    const seen = [list.dir, item.dir, item.getAttribute('dir')];
    item.dir = 'ltr';
    await item.updateComplete;
    seen.push(item.dir, item.getAttribute('dir'));
    return seen;
  }, ['', '', null, 'ltr', 'ltr']);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode a disabled item is drawn in GrayText at full opacity, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-list-item type="button" disabled><div slot="headline">A</div></md-list-item>';
      const el = stage.firstElementChild;
      await el.updateComplete;
      const root = getComputedStyle(el.shadowRoot.querySelector('#item'));
      const slot = getComputedStyle(el.shadowRoot.querySelector('slot[name=headline]'));
      return { matches: matchMedia('(forced-colors: active)').matches, root: [root.color, root.opacity], slot: slot.color };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and list/class.js defines no list tag.
test('Substance: importing a list module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async urls => {
    const out = [];
    for (const [url, tag] of urls) {
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, entries.substance.map((url, i) => [url, MODULES[i][0]]));
  expect(result).toEqual([{ kept: true, differs: true }, { kept: true, differs: true }]);
});

test('Substance: list/class.js exports MdList and MdListItem and defines neither tag', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: ['md-list', 'md-list-item'].filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, substanceUrl('list/class'));
  expect(result).toEqual({ exports: ['MdList', 'MdListItem'], defined: [], named: [true, true] });
});
