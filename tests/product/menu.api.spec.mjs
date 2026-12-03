// md-menu, md-menu-item and md-sub-menu, public API and quirks: every check runs the same page code against
// @material/web 2.5.0 and Substance in the same engine and run, and expects the same, stated result from both. Keyboard
// navigation, pointer selection and focus use real input. The registration checks at the end cover the Substance rules
// (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries } from './menu.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const MODULES = [['md-menu', 'MdMenu', 0], ['md-menu-item', 'MdMenuItem', 1], ['md-sub-menu', 'MdSubMenu', 2]];

// Runs `fn(stage, arg)` in a fresh stage in a page.
const run = (page, fn, arg) => page.evaluate(async ({ source, arg }) => {
  await window.harnessReady;
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.position = 'relative';
  document.body.replaceChildren(stage);
  window.settle = async root => {
    const els = [...root.querySelectorAll('md-menu, md-menu-item, md-sub-menu')];
    await Promise.all(els.map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(els.map(el => el.updateComplete));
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

// A menu anchored to a button, with three items; `attrs` go on the menu.
const MENU = (attrs = '') => '<button id="anchor">Anchor</button>'
  + `<md-menu anchor="anchor"${attrs}><md-menu-item><div slot="headline">Apple</div></md-menu-item>`
  + '<md-menu-item><div slot="headline">Banana</div></md-menu-item>'
  + '<md-menu-item><div slot="headline">Cherry</div></md-menu-item></md-menu>';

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
          delegatesFocus: El.shadowRootOptions.delegatesFocus ?? false, mode: El.shadowRootOptions.mode,
          values: Object.fromEntries(Object.entries(module).filter(([k]) => k !== name)) };
      }, { url, tag, name }));
    }
    const runtime = { 'md-menu': ['CloseReason', 'Corner', 'FocusState', 'MdMenu'], 'md-menu-item': ['MdMenuItem'],
      'md-sub-menu': ['MdSubMenu'] }[tag];
    expect(results[0]).toEqual({ exports: runtime, defined: true, instance: true, formAssociated: null,
      delegatesFocus: tag === 'md-menu-item', mode: 'open', values: results[0].values });
    expect(results[1]).toEqual(results[0]);
  });
}

test('the menu enums have @material/web\'s values', async ({ openPair }) => {
  const pages = await openPair(pair);
  const read = (page, url) => page.evaluate(async url => {
    const { CloseReason, Corner, FocusState } = await import(url);
    return { CloseReason, Corner, FocusState };
  }, url);
  const reference = await read(pages.reference, entries.material[0]);
  expect(reference).toEqual({
    CloseReason: { CLICK_SELECTION: 'click-selection', KEYDOWN: 'keydown' },
    Corner: { END_START: 'end-start', END_END: 'end-end', START_START: 'start-start', START_END: 'start-end' },
    FocusState: { NONE: 'none', LIST_ROOT: 'list-root', FIRST_ITEM: 'first-item', LAST_ITEM: 'last-item' },
  });
  expect(await read(pages.candidate, entries.substance[0])).toEqual(reference);
});

test('md-menu, md-menu-item and md-sub-menu render @material/web\'s shadow trees', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async stage => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(),
        ...(node.shadowRoot && node.localName === 'md-item' ? [['#shadow', ...[...node.shadowRoot.childNodes].map(shape).filter(Boolean)]] : []),
        ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    const anchor = '<button id="anchor">Anchor</button>';
    for (const markup of [
      `${anchor}<md-menu anchor="anchor"></md-menu>`, `${anchor}<md-menu anchor="anchor" open quick></md-menu>`,
      `${anchor}<md-menu anchor="anchor" positioning="popover" has-overflow></md-menu>`,
      `${anchor}<md-menu anchor="anchor" positioning="fixed" open quick></md-menu>`,
      '<md-menu-item>A</md-menu-item>', '<md-menu-item selected><div slot="headline">A</div><i slot="end"></i></md-menu-item>',
      '<md-menu-item disabled type="option">A</md-menu-item>',
      '<md-menu-item type="link" href="https://example.test/" target="_blank">A</md-menu-item>',
      '<md-menu-item type="button" disabled>A</md-menu-item>', '<md-menu-item type="link" disabled>A</md-menu-item>',
      '<md-sub-menu><md-menu-item slot="item">A</md-menu-item><md-menu slot="menu"></md-menu></md-sub-menu>',
    ]) {
      stage.innerHTML = markup;
      const el = stage.lastElementChild;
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
  const el = await make();
  const defaults = {};
  for (const [p] of props) defaults[p] = el[p] ?? null;
  for (const p of also) defaults[p] = el[p] ?? null;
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
    const parsed = await make();
    parsed.setAttribute(attribute, '7');
    fromAttribute[attribute] = parsed[p];
    parsed.removeAttribute(attribute);
    fromAttribute[`${attribute} removed`] = parsed[p];
  }
  return { defaults, initialAttributes, reflected, fromAttribute };
}

test('md-menu properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, properties, {
    defaults: { anchor: '', positioning: 'absolute', quick: false, hasOverflow: false, open: false, xOffset: 0, yOffset: 0,
      noHorizontalFlip: false, noVerticalFlip: false, typeaheadDelay: 200, anchorCorner: 'end-start',
      menuCorner: 'start-start', stayOpenOnOutsideClick: false, stayOpenOnFocusout: false, skipRestoreFocus: false,
      defaultFocus: 'first-item', noNavigationWrap: false, isSubmenu: false, anchorElement: null, items: [] },
    // A closed menu hides itself from assistive technology.
    initialAttributes: ['aria-hidden'],
    // Only open reflects; an open menu drops aria-hidden.
    reflected: { anchor: [], positioning: [], quick: [], hasOverflow: [], open: ['open=', '-aria-hidden'], xOffset: [], yOffset: [],
      noHorizontalFlip: [], noVerticalFlip: [], typeaheadDelay: [], anchorCorner: [], menuCorner: [],
      stayOpenOnOutsideClick: [], stayOpenOnFocusout: [], skipRestoreFocus: [], defaultFocus: [], noNavigationWrap: [] },
    // Quirks: the string attributes take any value unchecked, and removing one (or a number one) sets the property to null.
    fromAttribute: { anchor: '7', 'anchor removed': null, positioning: '7', 'positioning removed': null, quick: true,
      'quick removed': false, 'has-overflow': true, 'has-overflow removed': false, open: true, 'open removed': false,
      'x-offset': 7, 'x-offset removed': null, 'y-offset': 7, 'y-offset removed': null, 'no-horizontal-flip': true,
      'no-horizontal-flip removed': false, 'no-vertical-flip': true, 'no-vertical-flip removed': false,
      'typeahead-delay': 7, 'typeahead-delay removed': null, 'anchor-corner': '7', 'anchor-corner removed': null,
      'menu-corner': '7', 'menu-corner removed': null, 'stay-open-on-outside-click': true,
      'stay-open-on-outside-click removed': false, 'stay-open-on-focusout': true, 'stay-open-on-focusout removed': false,
      'skip-restore-focus': true, 'skip-restore-focus removed': false, 'default-focus': '7', 'default-focus removed': null,
      'no-navigation-wrap': true, 'no-navigation-wrap removed': false },
  }, { tag: 'md-menu', also: ['isSubmenu', 'anchorElement', 'items'], props: [['anchor', 'x', 'anchor'],
    ['positioning', 'fixed', 'positioning'], ['quick', true, 'quick'], ['hasOverflow', true, 'has-overflow'],
    ['open', true, 'open'], ['xOffset', 3, 'x-offset'], ['yOffset', 3, 'y-offset'],
    ['noHorizontalFlip', true, 'no-horizontal-flip'], ['noVerticalFlip', true, 'no-vertical-flip'],
    ['typeaheadDelay', 3, 'typeahead-delay'], ['anchorCorner', 'start-end', 'anchor-corner'],
    ['menuCorner', 'end-end', 'menu-corner'], ['stayOpenOnOutsideClick', true, 'stay-open-on-outside-click'],
    ['stayOpenOnFocusout', true, 'stay-open-on-focusout'], ['skipRestoreFocus', true, 'skip-restore-focus'],
    ['defaultFocus', 'none', 'default-focus'], ['noNavigationWrap', true, 'no-navigation-wrap']] });
});

test('md-menu-item properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, properties, {
    defaults: { disabled: false, type: 'menuitem', href: '', target: '', keepOpen: false, selected: false,
      typeaheadText: '', isMenuItem: null },
    // The md-menu-item attribute, which a menu finds its items by, is written on connect; there is no isMenuItem property.
    initialAttributes: ['md-menu-item'],
    reflected: { disabled: ['disabled='], type: [], href: [], target: [], keepOpen: [], selected: [], typeaheadText: [] },
    fromAttribute: { disabled: true, 'disabled removed': false, type: '7', 'type removed': null, href: '7',
      'href removed': null, target: '7', 'target removed': null, 'keep-open': true, 'keep-open removed': false,
      selected: true, 'selected removed': false, 'typeahead-text': '7', 'typeahead-text removed': '' },
  }, { tag: 'md-menu-item', also: ['isMenuItem'], props: [['disabled', true, 'disabled'], ['type', 'option', 'type'],
    ['href', 'x', 'href'], ['target', '_blank', 'target'], ['keepOpen', true, 'keep-open'], ['selected', true, 'selected'],
    ['typeaheadText', 'x', 'typeahead-text']] });
});

test('md-sub-menu properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, properties, {
    defaults: { anchorCorner: 'start-end', menuCorner: 'start-start', hoverOpenDelay: 400, hoverCloseDelay: 400,
      isSubMenu: true, item: null, menu: null },
    // The md-sub-menu attribute (isSubMenu), which a menu finds its sub-menus by, is written on the first update.
    initialAttributes: ['md-sub-menu'],
    reflected: { anchorCorner: [], menuCorner: [], hoverOpenDelay: [], hoverCloseDelay: [], isSubMenu: ['-md-sub-menu'] },
    fromAttribute: { 'anchor-corner': '7', 'anchor-corner removed': null, 'menu-corner': '7', 'menu-corner removed': null,
      'hover-open-delay': 7, 'hover-open-delay removed': null, 'hover-close-delay': 7, 'hover-close-delay removed': null,
      'md-sub-menu': true, 'md-sub-menu removed': false },
  }, { tag: 'md-sub-menu', also: ['item', 'menu'], props: [['anchorCorner', 'end-end', 'anchor-corner'],
    ['menuCorner', 'end-end', 'menu-corner'], ['hoverOpenDelay', 3, 'hover-open-delay'],
    ['hoverCloseDelay', 3, 'hover-close-delay'], ['isSubMenu', false, 'md-sub-menu']] });
});

// Runs `script(page)` (Playwright input and page reads) on both pages, each after `setup` ran in a fresh stage, and
// returns [reference, candidate].
async function driven(openPair, setup, arg, script) {
  const pages = await openPair(pair);
  const out = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, setup, arg);
    out.push(await script(page));
  }
  return out;
}

async function drivenSame(openPair, setup, arg, script, expected) {
  const [reference, candidate] = await driven(openPair, setup, arg, script);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

// Installs a log of the menu events on the document and on each menu (window.log), and renders `markup`.
async function logged(stage, markup) {
  window.log = [];
  const name = el => el.id || el.localName;
  stage.innerHTML = markup;
  for (const type of ['opening', 'opened', 'closing', 'closed']) {
    for (const menu of stage.querySelectorAll('md-menu')) {
      menu.addEventListener(type, e => window.log.push(`${type} ${name(e.target)} open=${menu.open}`
        + ` bubbles=${e.bubbles} composed=${e.composed} plain=${e.constructor === Event}`));
    }
  }
  // Each item and sub-menu logs the events it dispatches itself (a menu handles them in its shadow root, and stops some).
  const types = ['close-menu', 'deactivate-items', 'request-activation', 'deactivate-typeahead', 'activate-typeahead'];
  for (const [el, type] of [...stage.querySelectorAll('md-menu-item, md-sub-menu')].flatMap(el => types.map(t => [el, t]))) {
    el.addEventListener(type, e => e.target === el && window.log.push(`${type} ${el.localName === 'md-menu-item' ? el.textContent.trim() : name(el)}`
      + (e.detail ? ` initiator=${e.detail.initiator.textContent.trim()} reason=${JSON.stringify(e.detail.reason)}`
        + ` path=${e.detail.itemPath.map(i => i.textContent.trim()).join('/')}` : '')
      + ` bubbles=${e.bubbles} composed=${e.composed}`));
  }
  await window.settle(stage);
}
const take = page => page.evaluate(() => window.log.splice(0));
// The focused element: an item's or a button's text, another element's name (with the host it is in), or null.
const focused = page => page.evaluate(() => {
  let el = document.activeElement;
  if (!el || el === document.body) return null;
  while (el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  const host = el.getRootNode().host ?? el;
  if (host.localName === 'md-menu-item' || host.localName === 'button') return host.textContent.trim();
  return host === el ? el.localName : `${host.localName} ${el.localName}.${el.className}`;
});
const menuState = page => page.evaluate(() => [...document.querySelectorAll('md-menu')].map(m => m.open));
// Waits for the menus' animations to end (an open or close takes up to 500 ms) and for their updates.
const rest = page => page.evaluate(async () => {
  for (let i = 0; i < 5; i++) {
    const menus = [...document.querySelectorAll('md-menu')];
    await Promise.all(menus.flatMap(m => [m.updateComplete, ...m.shadowRoot.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))]));
    await Promise.all([...document.querySelectorAll('md-menu')].flatMap(m => m.getAnimations?.({ subtree: true }) ?? []).map(a => a.finished.catch(() => {})));
    await new Promise(resolve => setTimeout(resolve, 50));
  }
});

test('show() and close() dispatch opening, opened, closing and closed, which do not bubble, around the animations', async ({ openPair }) => {
  await drivenSame(openPair, logged, MENU(), async page => {
    const seen = [];
    await page.evaluate(() => document.querySelector('md-menu').show());
    seen.push(await take(page));
    await rest(page);
    seen.push(await take(page));
    await page.evaluate(() => document.querySelector('md-menu').close());
    seen.push(await take(page));
    await rest(page);
    seen.push(await take(page), await menuState(page));
    return seen;
  }, [
    // opening is dispatched as the open animation starts, opened once it ends; closing and closed likewise.
    ['opening md-menu open=true bubbles=false composed=false plain=true'],
    ['opened md-menu open=true bubbles=false composed=false plain=true'],
    ['closing md-menu open=false bubbles=false composed=false plain=true'],
    ['closed md-menu open=false bubbles=false composed=false plain=true'],
    [false],
  ]);
});

// Waits, on observable state only, until every menu is at rest: no update pending and no animation left, in its shadow
// tree or on its items, after two frames.
const quiet = page => page.evaluate(async () => {
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  for (;;) {
    const menus = [...document.querySelectorAll('md-menu')];
    await Promise.all(menus.map(m => m.updateComplete));
    const animations = menus.flatMap(m => [...m.shadowRoot.getAnimations({ subtree: true }), ...m.getAnimations({ subtree: true })]);
    await Promise.all(animations.map(a => a.finished.catch(() => {})));
    await frames();
    const busy = menus.some(m => m.isUpdatePending)
      || menus.some(m => [...m.shadowRoot.getAnimations({ subtree: true }), ...m.getAnimations({ subtree: true })].length);
    if (animations.length === 0 && !busy) return;
  }
});

// The surface of the first menu: its open state, its class and whether it is displayed.
const surfaceState = page => page.evaluate(() => {
  const menu = document.querySelector('md-menu');
  const surface = menu.shadowRoot.querySelector('.menu');
  return { open: menu.open, surface: surface.className, display: getComputedStyle(surface).display };
});

// A menu driven as the docs site drives its theme menu: the anchor opens it (open = true), the opened menu focuses the
// control inside it, and Escape there closes it (open = false); the menu does not move focus itself.
// It runs in the page, so it logs the four menu events itself, as logged() does.
async function shellMenu(stage) {
  window.log = [];
  stage.innerHTML = '<button id="anchor">Anchor</button><md-menu anchor="anchor" default-focus="none">'
    + '<button id="inside">Inside</button></md-menu>';
  const menu = stage.querySelector('md-menu');
  for (const type of ['opening', 'opened', 'closing', 'closed']) {
    menu.addEventListener(type, e => window.log.push(`${type} ${e.target.localName} open=${menu.open}`
      + ` bubbles=${e.bubbles} composed=${e.composed} plain=${e.constructor === Event}`));
  }
  await window.settle(stage);
  const anchor = stage.querySelector('#anchor');
  // Whether the close animation was running when the anchor reopened the menu.
  window.reopened = [];
  anchor.addEventListener('click', () => {
    if (menu.open === false && window.log.at(-1)?.startsWith('closing')) {
      window.reopened.push(menu.shadowRoot.querySelector('.menu').getAnimations().some(a => a.playState === 'running'));
    }
    menu.open = true;
  });
  menu.addEventListener('opened', () => stage.querySelector('#inside').focus());
  menu.addEventListener('keydown', e => {
    if (!e.defaultPrevented && e.key === 'Escape') {
      e.preventDefault();
      menu.open = false;
    }
  });
}

test('quirk: reopening a menu during its close animation leaves it open with its surface not displayed', async ({ openPair }) => {
  // As the docs site's theme menu (Escape, then the anchor again while the menu closes): the reopen's open animation
  // aborts the close animation, which ends the close, and the surface position controller then hides the surface
  // (display: none) within microtasks of the reopen. The open animation still runs on the undisplayed surface and
  // dispatches opened about 500 ms later, leaving an open menu that is not displayed; nothing shows it until the menu
  // closes and opens again, and closed is never dispatched for the aborted close.
  await drivenSame(openPair, shellMenu, undefined, async page => {
    const opened = page.evaluate(() => new Promise(resolve => document.querySelector('md-menu').addEventListener('opened', resolve, { once: true })));
    // The anchor is focused and opens the menu with Enter, so close restores focus to it in every engine (a click does
    // not focus a button in WebKit).
    await page.focus('#anchor');
    await page.keyboard.press('Enter');
    await opened;
    await quiet(page);
    const opening = await take(page);
    await page.evaluate(() => {
      window.closing = new Promise(resolve => document.querySelector('md-menu').addEventListener('closing', resolve, { once: true }));
    });
    await page.keyboard.press('Escape');
    // closing is dispatched with the Escape, so this reopen comes one round trip later; the anchor's click handler
    // records that the close animation was still running then (reopened: [true]), so a late reopen fails the test.
    await page.evaluate(async () => {
      await window.closing;
      document.querySelector('#anchor').click();
    });
    await quiet(page);
    return { opening, reopened: await page.evaluate(() => window.reopened), events: await take(page), ...await surfaceState(page) };
  }, {
    opening: ['opening md-menu open=true bubbles=false composed=false plain=true',
      'opened md-menu open=true bubbles=false composed=false plain=true'],
    reopened: [true],
    events: ['closing md-menu open=false bubbles=false composed=false plain=true',
      'opening md-menu open=true bubbles=false composed=false plain=true',
      'opened md-menu open=true bubbles=false composed=false plain=true'],
    open: true,
    surface: 'menu open',
    display: 'none',
  });
});

test('reopening a menu with show() during its close animation, its first item still focused from the first opening: the hidden item\'s focusout closes it again', async ({ openPair }) => {
  // The same race, with focus left inside the menu: the first opening focused its first item (the default focus), and
  // Escape restores focus to the element focused before that opening, the body, which does not move focus, so the item
  // keeps it through the close. The reopen aborts the close and the surface is hidden within microtasks; that blurs the
  // item, and the focusout closes the menu again, aborting the open animation before opened (and before the reopened
  // menu's own default focus). It ends closed, its surface not displayed. In the test above, Escape restores focus to
  // the anchor instead, nothing in the menu is focused, and the menu stays open.
  await drivenSame(openPair, logged, MENU(), async page => {
    await page.evaluate(() => {
      const menu = document.querySelector('md-menu');
      const opened = new Promise(resolve => menu.addEventListener('opened', resolve, { once: true }));
      menu.show();
      return opened;
    });
    await quiet(page);
    const opening = await take(page);
    await page.evaluate(() => {
      window.closing = new Promise(resolve => document.querySelector('md-menu').addEventListener('closing', resolve, { once: true }));
    });
    await page.keyboard.press('Escape');
    // closing is dispatched with the Escape, so this reopen comes one round trip later; whether the close animation was
    // still running then is recorded (during: true), so a late reopen fails the test.
    await page.evaluate(async () => {
      await window.closing;
      const menu = document.querySelector('md-menu');
      window.during = menu.shadowRoot.querySelector('.menu').getAnimations().some(a => a.playState === 'running');
      menu.show();
    });
    await quiet(page);
    return { opening, during: await page.evaluate(() => window.during), events: await take(page), ...await surfaceState(page) };
  }, {
    opening: ['opening md-menu open=true bubbles=false composed=false plain=true',
      'opened md-menu open=true bubbles=false composed=false plain=true'],
    during: true,
    events: [
      'close-menu Apple initiator=Apple reason={"kind":"keydown","key":"Escape"} path=Apple bubbles=true composed=true',
      'closing md-menu open=false bubbles=false composed=false plain=true',
      'opening md-menu open=true bubbles=false composed=false plain=true',
      'closing md-menu open=false bubbles=false composed=false plain=true',
      'closed md-menu open=false bubbles=false composed=false plain=true',
    ],
    open: false,
    surface: 'menu',
    display: 'none',
  });
});

test('quick: a quick menu dispatches its four events without animating', async ({ openPair }) => {
  await drivenSame(openPair, logged, MENU(' quick'), async page => {
    const seen = [];
    await page.evaluate(async () => {
      const menu = document.querySelector('md-menu');
      menu.open = true;
      await menu.updateComplete;
    });
    seen.push(await take(page));
    await page.evaluate(async () => {
      const menu = document.querySelector('md-menu');
      menu.open = false;
      await menu.updateComplete;
    });
    seen.push(await take(page));
    return seen;
  }, [
    ['opening md-menu open=true bubbles=false composed=false plain=true', 'opened md-menu open=true bubbles=false composed=false plain=true'],
    // Quirk: a quick close dispatches closing and closed together.
    ['closing md-menu open=false bubbles=false composed=false plain=true', 'closed md-menu open=false bubbles=false composed=false plain=true'],
  ]);
});

test('opening a menu focuses its first item by default, or the item, the list or nothing default-focus names', async ({ openPair }) => {
  await drivenSame(openPair, logged, MENU(' quick'), async page => {
    const seen = {};
    for (const focus of ['first-item', 'last-item', 'list-root', 'none']) {
      await page.evaluate(async focus => {
        document.activeElement?.blur?.();
        const menu = document.querySelector('md-menu');
        menu.defaultFocus = focus;
        menu.open = true;
        await menu.updateComplete;
        await new Promise(resolve => setTimeout(resolve, 20));
      }, focus);
      seen[focus] = [await focused(page), await page.evaluate(() => document.querySelector('md-menu').items
        .map(i => i.shadowRoot.querySelector('#item').getAttribute('tabindex')).join(' '))];
      await page.evaluate(async () => {
        const menu = document.querySelector('md-menu');
        menu.open = false;
        await menu.updateComplete;
      });
    }
    return seen;
  // Quirk: list-root focuses nothing unless the page gives the menu a tabindex (as Material's docs note).
  }, { 'first-item': ['Apple', '0 0 0'], 'last-item': ['Cherry', '0 0 0'], 'list-root': [null, '0 0 0'], none: [null, '0 0 0'] });
});

test('arrow keys, Home and End move focus between items, skip a disabled one and wrap; no-navigation-wrap stops at the ends', async ({ openPair }) => {
  const markup = MENU(' quick').replace('<md-menu-item><div slot="headline">Banana', '<md-menu-item disabled><div slot="headline">Banana');
  await drivenSame(openPair, logged, markup, async page => {
    const seen = [];
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    seen.push(await focused(page));
    // Each key's outcome is awaited before the next key (a key that changes nothing is awaited as a full press).
    for (const [key, want] of [['ArrowDown', 'Cherry'], ['ArrowDown', 'Apple'], ['ArrowUp', 'Cherry'], ['End', 'Cherry'],
      ['Home', 'Apple'], ['ArrowUp', 'Cherry']]) {
      await page.keyboard.press(key);
      await expect.poll(() => focused(page)).toBe(want);
      seen.push(`${key} ${want}`);
    }
    await page.evaluate(() => { document.querySelector('md-menu').noNavigationWrap = true; });
    for (const [key, want] of [['Home', 'Apple'], ['ArrowUp', 'Apple'], ['End', 'Cherry'], ['ArrowDown', 'Cherry']]) {
      await page.keyboard.press(key);
      await expect.poll(() => focused(page)).toBe(want);
      seen.push(`${key} ${want}`);
    }
    return seen;
  }, ['Apple', 'ArrowDown Cherry', 'ArrowDown Apple', 'ArrowUp Cherry', 'End Cherry', 'Home Apple', 'ArrowUp Cherry',
    'Home Apple', 'ArrowUp Apple', 'End Cherry', 'ArrowDown Cherry']);
});

// A menu whose items share initial letters.
const FRUIT = '<button id="anchor">Anchor</button><md-menu anchor="anchor" quick>'
  + ['Olive', 'Orange', 'Banana', 'Blueberry', 'Red apple', 'Red cherry'].map(t => `<md-menu-item><div slot="headline">${t}</div></md-menu-item>`).join('')
  + '</md-menu>';

// Opens the menu (focus on its first item), sets typeahead-delay, then for each step presses the key, awaits the item it
// should focus, and sleeps the step's pause; then closes the menu and waits past the delay.
async function typeahead(page, delay, steps) {
  await page.evaluate(delay => {
    const menu = document.querySelector('md-menu');
    menu.typeaheadDelay = delay;
    menu.show();
  }, delay);
  await rest(page);
  const seen = [];
  for (const [key, want, pause] of steps) {
    await page.keyboard.press(key);
    await expect.poll(() => focused(page)).toBe(want);
    seen.push(`${key} ${want}`);
    if (pause) await page.waitForTimeout(pause);
  }
  await page.evaluate(() => document.querySelector('md-menu').close());
  await rest(page);
  // The search outlives the menu closing: wait it out, so the next round starts a new one.
  await page.waitForTimeout(delay + 200);
  return seen;
}

test('typeahead: typing the start of an item\'s text focuses it; a repeated first letter cycles through the items', async ({ openPair }) => {
  // Each key past the default typeahead-delay (200 ms), so each is a new search.
  await drivenSame(openPair, logged, FRUIT, page => typeahead(page, 200, [
    ['b', 'Banana', 300], ['o', 'Olive', 300], ['o', 'Orange', 300], ['o', 'Olive', 300], ['r', 'Red apple', 300],
    ['r', 'Red cherry', 300],
  ]), ['b Banana', 'o Olive', 'o Orange', 'o Olive', 'r Red apple', 'r Red cherry']);
});

test('typeahead: keys within typeahead-delay extend the search, which tells apart items sharing an initial letter', async ({ openPair }) => {
  await drivenSame(openPair, logged, FRUIT, async page => [
    // Within the delay: 'b' then 'l' finds Blueberry ('bl'), past Banana.
    ...await typeahead(page, 1000, [['b', 'Banana'], ['l', 'Blueberry']]),
    // The configured delay counts: 400 ms between keys is past the default 200 ms but within a 1000 ms delay...
    ...await typeahead(page, 1000, [['b', 'Banana', 400], ['l', 'Blueberry']]),
    // ...and 150 ms is within the default delay but past a 100 ms one, so 'l' starts a new search, which matches nothing:
    // focus stays on Banana.
    ...await typeahead(page, 100, [['b', 'Banana', 150], ['l', 'Banana']]),
  ], ['b Banana', 'l Blueberry', 'b Banana', 'l Blueberry', 'b Banana', 'l Banana']);
});

test('quirk: a Space within a typeahead search is part of it, and neither selects the item nor closes the menu', async ({ openPair }) => {
  await drivenSame(openPair, logged, FRUIT, async page => {
    await page.evaluate(() => {
      const menu = document.querySelector('md-menu');
      menu.typeaheadDelay = 1000;
      menu.show();
    });
    await rest(page);
    await take(page);
    const seen = [];
    for (const [key, want] of [['r', 'Red apple'], ['e', 'Red apple'], ['d', 'Red apple'], ['Space', 'Red apple'], ['c', 'Red cherry']]) {
      await page.keyboard.press(key);
      await expect.poll(() => focused(page)).toBe(want);
      seen.push(`${key} ${want}`);
    }
    await rest(page);
    seen.push(await take(page), await menuState(page));
    // Past the delay, Space alone is a selection key: it selects the focused item and closes the menu.
    await page.waitForTimeout(1200);
    await page.keyboard.press('Space');
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    seen.push(await take(page), await menuState(page));
    return seen;
  }, ['r Red apple', 'e Red apple', 'd Red apple', 'Space Red apple', 'c Red cherry', [], [true], [
    'close-menu Red cherry initiator=Red cherry reason={"kind":"keydown","key":"Space"} path=Red cherry bubbles=true composed=true',
    'closing md-menu open=false bubbles=false composed=false plain=true',
    'closed md-menu open=false bubbles=false composed=false plain=true',
  ], [false]]);
});

test('clicking an item dispatches close-menu with its reason and path, closes the menu and restores focus to the anchor', async ({ openPair }) => {
  await drivenSame(openPair, logged, MENU(' quick'), async page => {
    await page.locator('#anchor').focus();
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    await take(page);
    await page.locator('md-menu-item', { hasText: 'Banana' }).click();
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    return [await take(page), await menuState(page), await focused(page)];
  }, [[
    'close-menu Banana initiator=Banana reason={"kind":"click-selection"} path=Banana bubbles=true composed=true',
    'closing md-menu open=false bubbles=false composed=false plain=true',
    'closed md-menu open=false bubbles=false composed=false plain=true',
  ], [false], 'Anchor']);
});

test('keep-open: clicking a keep-open item dispatches nothing and the menu stays open; skip-restore-focus keeps focus where it is', async ({ openPair }) => {
  const markup = MENU(' quick skip-restore-focus').replace('<md-menu-item><div slot="headline">Banana', '<md-menu-item keep-open><div slot="headline">Banana');
  await drivenSame(openPair, logged, markup, async page => {
    await page.locator('#anchor').focus();
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    await take(page);
    await page.locator('md-menu-item', { hasText: 'Banana' }).click();
    await rest(page);
    const seen = [await take(page), await menuState(page)];
    await page.locator('md-menu-item', { hasText: 'Cherry' }).click();
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    return [...seen, await take(page), await menuState(page), await focused(page)];
  }, [[], [true], [
    'close-menu Cherry initiator=Cherry reason={"kind":"click-selection"} path=Cherry bubbles=true composed=true',
    'closing md-menu open=false bubbles=false composed=false plain=true',
    'closed md-menu open=false bubbles=false composed=false plain=true',
  ], [false], null]);
});

test('Escape on an item dispatches close-menu with a keydown reason and closes the menu; quirk: Tab closes it without close-menu', async ({ openPair }) => {
  await drivenSame(openPair, logged, `${MENU(' quick')}<button>after</button>`, async page => {
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    await take(page);
    await page.keyboard.press('Escape');
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    const seen = [await take(page), await menuState(page)];
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    await take(page);
    await page.keyboard.press('Tab');
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    return [...seen, await take(page), await menuState(page)];
  }, [[
    'close-menu Apple initiator=Apple reason={"kind":"keydown","key":"Escape"} path=Apple bubbles=true composed=true',
    'closing md-menu open=false bubbles=false composed=false plain=true',
    'closed md-menu open=false bubbles=false composed=false plain=true',
  ], [false], [
    'closing md-menu open=false bubbles=false composed=false plain=true',
    'closed md-menu open=false bubbles=false composed=false plain=true',
  ], [false]]);
});

test('a click outside closes the menu unless stay-open-on-outside-click; a click on the anchor does not close it', async ({ openPair }) => {
  await drivenSame(openPair, logged, `${MENU(' quick')}<p id="outside" style="margin-top: 300px">outside</p>`, async page => {
    const seen = [];
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    await page.locator('#anchor').click();
    await rest(page);
    seen.push(await menuState(page));
    await page.mouse.click(400, 500);
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    seen.push(await menuState(page));
    await page.evaluate(() => {
      const menu = document.querySelector('md-menu');
      menu.stayOpenOnOutsideClick = true;
      menu.stayOpenOnFocusout = true;
      menu.show();
    });
    await rest(page);
    await page.mouse.click(400, 500);
    await rest(page);
    seen.push(await menuState(page));
    await take(page);
    return seen;
  }, [[true], [false], [true]]);
});

test('focus leaving the menu closes it unless stay-open-on-focusout', async ({ openPair }) => {
  await drivenSame(openPair, logged, `${MENU(' quick')}<button id="other">other</button>`, async page => {
    const seen = [];
    for (const stay of [false, true]) {
      await page.evaluate(stay => {
        const menu = document.querySelector('md-menu');
        menu.stayOpenOnFocusout = stay;
        menu.show();
      }, stay);
      await rest(page);
      await page.evaluate(() => document.querySelector('#other').focus());
      await expect.poll(() => menuState(page)).toEqual([stay]);
      await rest(page);
      seen.push(await menuState(page));
    }
    return seen;
  }, [[false], [true]]);
});

test('activateNextItem() and activatePreviousItem() move the active item and return it', async ({ openPair }) => {
  await drivenSame(openPair, logged, MENU(' quick'), async page => {
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    return page.evaluate(() => {
      const menu = document.querySelector('md-menu');
      const name = i => i?.textContent.trim() ?? null;
      const empty = document.createElement('md-menu');
      return [name(menu.activateNextItem()), name(menu.activateNextItem()), name(menu.activatePreviousItem()),
        name(menu.activatePreviousItem()), name(menu.activatePreviousItem()), empty.activateNextItem(),
        empty.activatePreviousItem()];
    });
  }, ['Banana', 'Cherry', 'Banana', 'Apple', 'Cherry', null, null]);
});

// A menu with a sub-menu: Fruits opens a menu of two items.
const SUB = '<button id="anchor">Anchor</button><md-menu id="root" anchor="anchor" has-overflow quick>'
  + '<md-sub-menu id="sub" hover-open-delay="0" hover-close-delay="0"><md-menu-item slot="item"><div slot="headline">Fruits</div></md-menu-item>'
  + '<md-menu id="inner" slot="menu" quick><md-menu-item><div slot="headline">Fig</div></md-menu-item>'
  + '<md-menu-item><div slot="headline">Grape</div></md-menu-item></md-menu></md-sub-menu>'
  + '<md-menu-item><div slot="headline">Kiwi</div></md-menu-item></md-menu>';

test('md-sub-menu opens its menu on ArrowRight and closes it on ArrowLeft, dispatching deactivate-items, deactivate-typeahead and activate-typeahead', async ({ openPair }) => {
  await drivenSame(openPair, logged, SUB, async page => {
    const seen = [];
    await page.evaluate(() => document.querySelector('#root').show());
    await rest(page);
    await take(page);
    seen.push(await focused(page));
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focused(page)).toBe('Fig');
    await rest(page);
    seen.push(await take(page), await menuState(page), await focused(page));
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('Grape');
    seen.push(await focused(page));
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => focused(page)).toBe('Fruits');
    await rest(page);
    seen.push(await take(page), await menuState(page), await focused(page));
    return seen;
  }, ['Fruits', [
    'deactivate-items sub bubbles=true composed=true',
    'deactivate-typeahead sub bubbles=true composed=true',
    'opening inner open=true bubbles=false composed=false plain=true',
    'opened inner open=true bubbles=false composed=false plain=true',
  ], [true, true], 'Fig', 'Grape', [
    // ArrowLeft is handled by the sub-menu (no close-menu); quirk: activate-typeahead and deactivate-items are dispatched
    // again once the menu has closed.
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
    'closing inner open=false bubbles=false composed=false plain=true',
    'closed inner open=false bubbles=false composed=false plain=true',
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
  ], [true, false], 'Fruits']);
});

test('in a right-to-left menu ArrowLeft opens a sub-menu and ArrowRight closes it; ArrowRight does not open it', async ({ openPair }) => {
  await drivenSame(openPair, logged, `<div dir="rtl">${SUB}</div>`, async page => {
    const seen = [];
    await page.evaluate(() => document.querySelector('#root').show());
    await rest(page);
    await take(page);
    seen.push(await focused(page));
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => focused(page)).toBe('Fig');
    await rest(page);
    seen.push(await take(page), await menuState(page), await focused(page));
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focused(page)).toBe('Fruits');
    await rest(page);
    seen.push(await take(page), await menuState(page), await focused(page));
    // On the sub-menu's item ArrowRight opens nothing: the root menu takes it as a navigation key (in RTL, the previous
    // item, wrapping to the last).
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focused(page)).toBe('Kiwi');
    await rest(page);
    seen.push(await take(page), await menuState(page), await focused(page));
    return seen;
  }, ['Fruits', [
    'deactivate-items sub bubbles=true composed=true',
    'deactivate-typeahead sub bubbles=true composed=true',
    'opening inner open=true bubbles=false composed=false plain=true',
    'opened inner open=true bubbles=false composed=false plain=true',
  ], [true, true], 'Fig', [
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
    'closing inner open=false bubbles=false composed=false plain=true',
    'closed inner open=false bubbles=false composed=false plain=true',
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
  ], [true, false], 'Fruits', [], [true, false], 'Kiwi']);
});

test('md-sub-menu dispatches request-activation on its item when Escape closes its menu, which closes only that menu', async ({ openPair }) => {
  await drivenSame(openPair, logged, SUB, async page => {
    await page.evaluate(() => document.querySelector('#root').show());
    await rest(page);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focused(page)).toBe('Fig');
    await rest(page);
    await take(page);
    await page.keyboard.press('Escape');
    await expect.poll(() => focused(page)).toBe('Fruits');
    await rest(page);
    return [await take(page), await menuState(page), await focused(page)];
  }, [[
    'close-menu Fig initiator=Fig reason={"kind":"keydown","key":"Escape"} path=Fig bubbles=true composed=true',
    'activate-typeahead sub bubbles=true composed=true',
    'request-activation Fruits bubbles=true composed=true',
    'closing inner open=false bubbles=false composed=false plain=true',
    'closed inner open=false bubbles=false composed=false plain=true',
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
  ], [true, false], 'Fruits']);
});

test('md-sub-menu opens its menu when its item is hovered and closes it when the pointer leaves', async ({ openPair }) => {
  await drivenSame(openPair, logged, SUB, async page => {
    const seen = [];
    await page.evaluate(() => document.querySelector('#root').show());
    await rest(page);
    await take(page);
    await page.locator('md-menu-item', { hasText: 'Fruits' }).first().hover();
    await expect.poll(() => menuState(page)).toEqual([true, true]);
    await rest(page);
    seen.push(await take(page), await menuState(page));
    await page.locator('md-menu-item', { hasText: 'Kiwi' }).hover();
    await expect.poll(() => menuState(page)).toEqual([true, false]);
    await rest(page);
    seen.push(await take(page), await menuState(page));
    return seen;
  }, [[
    'deactivate-items sub bubbles=true composed=true',
    'deactivate-typeahead sub bubbles=true composed=true',
    'opening inner open=true bubbles=false composed=false plain=true',
    'opened inner open=true bubbles=false composed=false plain=true',
  ], [true, true], [
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
    'closing inner open=false bubbles=false composed=false plain=true',
    'closed inner open=false bubbles=false composed=false plain=true',
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
  ], [true, false]]);
});

test('clicking an item of a sub-menu closes every menu; close-menu\'s item path grows by each sub-menu\'s item', async ({ openPair }) => {
  await drivenSame(openPair, logged, SUB, async page => {
    await page.evaluate(() => document.querySelector('#root').show());
    await rest(page);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focused(page)).toBe('Fig');
    await rest(page);
    await take(page);
    await page.evaluate(() => document.addEventListener('close-menu', e => { window.path = e.detail.itemPath; }, { once: true }));
    await page.locator('md-menu-item', { hasText: 'Grape' }).click();
    await expect.poll(() => menuState(page)).toEqual([false, false]);
    await rest(page);
    return [await take(page), await menuState(page), await page.evaluate(() => window.path.map(i => i.textContent.trim()))];
  }, [[
    // At the item the path holds the item; the sub-menu adds its own item as the event passes it.
    'close-menu Grape initiator=Grape reason={"kind":"click-selection"} path=Grape bubbles=true composed=true',
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
    'closing inner open=false bubbles=false composed=false plain=true',
    'closed inner open=false bubbles=false composed=false plain=true',
    'activate-typeahead sub bubbles=true composed=true',
    'deactivate-items sub bubbles=true composed=true',
    'closing root open=false bubbles=false composed=false plain=true',
    'closed root open=false bubbles=false composed=false plain=true',
  ], [false, false], ['Grape', 'Fruits']]);
});

test('a link item renders an anchor and navigates on click; a disabled item ignores clicks', async ({ openPair }) => {
  const markup = '<button id="anchor">Anchor</button><md-menu anchor="anchor" quick>'
    + '<md-menu-item type="link" href="#target"><div slot="headline">Link</div></md-menu-item>'
    + '<md-menu-item disabled><div slot="headline">Off</div></md-menu-item></md-menu>';
  await drivenSame(openPair, logged, markup, async page => {
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); });
    await page.evaluate(() => document.querySelector('md-menu').show());
    await rest(page);
    await take(page);
    await page.locator('md-menu-item', { hasText: 'Off' }).click({ force: true });
    await rest(page);
    const seen = [await take(page), await menuState(page)];
    await page.locator('md-menu-item', { hasText: 'Link' }).click();
    await expect.poll(() => menuState(page)).toEqual([false]);
    await rest(page);
    return [...seen, await take(page), await menuState(page), await page.evaluate(() => location.hash)];
  }, [[], [true], [
    'close-menu Link initiator=Link reason={"kind":"click-selection"} path=Link bubbles=true composed=true',
    'closing md-menu open=false bubbles=false composed=false plain=true',
    'closed md-menu open=false bubbles=false composed=false plain=true',
  ], [false], '#target']);
});

test('md-menu and md-menu-item expose @material/web\'s accessibility tree', async ({ openPair }) => {
  const pages = await openPair(pair);
  const markup = `${MENU(' quick open default-focus="none" aria-label="Fruits"')}`.replace('<md-menu-item>', '<md-menu-item selected>')
    + '<md-menu anchor="anchor" quick open default-focus="none" role="listbox"><md-menu-item type="option">Opt</md-menu-item></md-menu>';
  const snapshots = [];
  for (const page of [pages.reference, pages.candidate]) {
    await run(page, async (stage, markup) => {
      stage.innerHTML = markup;
      await window.settle(stage);
    }, markup);
    snapshots.push(await page.locator('#stage').ariaSnapshot());
  }
  expect(snapshots[0]).toContain('menuitem');
  expect(snapshots[1]).toBe(snapshots[0]);
});

test('the menu classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, () => ['md-menu', 'md-menu-item', 'md-sub-menu'].map(tag => customElements.get(tag).styles
    .map(s => {
      const sheet = s.styleSheet ?? s;
      return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
    })));
  expect(reference.map(s => s.length)).toEqual([1, 1, 1]);
  expect(candidate).toEqual(reference);
});

test('a menu in a right-to-left context opens towards the start of the line, as with @material/web', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, markup) => {
    stage.dir = 'rtl';
    stage.style.width = '600px';
    stage.innerHTML = markup;
    await window.settle(stage);
    const surface = stage.querySelector('md-menu').shadowRoot.querySelector('.menu');
    const box = surface.getBoundingClientRect();
    return [Math.round(box.left), Math.round(box.top), Math.round(box.width), surface.getAttribute('style')];
  }, MENU(' quick open default-focus="none"'));
  expect(reference[2]).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

// Positioning. Each case renders a menu (and its anchor) in the stage, sets it up in the page, opens it without its
// animation and without moving focus, and reads every open menu's surface: its box (rounded to 0.01 px) and its style
// attribute, which carries the positioning controller's output (top/bottom/inset-inline offsets, display, position). The
// anchor's box is read too. Both libraries must give the same reading, and the reference's surfaces must be visible.
async function geometry(stage, { markup, dir = '', setup = '', open = true }) {
  stage.dir = dir;
  stage.innerHTML = markup;
  await window.settle(stage);
  if (setup) await new Function('stage', `return (async () => { ${setup} })();`)(stage);
  const root = stage.querySelector('md-menu');
  if (open) {
    root.quick = true;
    root.defaultFocus = 'none';
    root.open = true;
  }
  await window.settle(stage);
  const box = el => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map(n => Math.round(n * 100) / 100);
  };
  return {
    anchors: [...stage.querySelectorAll('button')].map(box),
    menus: [...stage.querySelectorAll('md-menu')].filter(m => m.open).map(m => {
      const surface = m.shadowRoot.querySelector('.menu');
      return { id: m.id, box: box(surface), style: surface.getAttribute('style'), popover: surface.matches(':popover-open') };
    }),
  };
}

async function sameGeometry(openPair, cases) {
  const pages = await openPair(pair);
  const out = { reference: {}, candidate: {} };
  for (const [name, c] of Object.entries(cases)) {
    out.reference[name] = await run(pages.reference, geometry, c);
    out.candidate[name] = await run(pages.candidate, geometry, c);
  }
  for (const [name, g] of Object.entries(out.reference)) {
    expect(g.menus.length, `${name}: an open menu`).toBeGreaterThan(0);
    for (const m of g.menus) {
      const [left, top, width, height] = m.box;
      expect(width > 0 && height > 0, `${name}: a visible surface`).toBe(true);
      expect(left >= 0 && top >= 0 && left + width <= 800 && top + height <= 600, `${name}: in the viewport`).toBe(true);
    }
  }
  expect(out.candidate).toEqual(out.reference);
  return out.reference;
}

// A menu of three items and its anchor in a box at `place`: the shared position: relative parent Material's docs ask for
// (the default absolute positioning places the surface relative to it).
const placed = place => `<div style="position: absolute; ${place}">`
  + MENU().replace('<button id="anchor">', '<button id="anchor" style="width: 120px; height: 40px">') + '</div>';
// In the middle of the viewport.
const CENTRED = placed('top: 250px; left: 300px');

test('anchor-corner and menu-corner align the surface to the anchor in both directions, as with @material/web', async ({ openPair }) => {
  const cases = {};
  for (const dir of ['ltr', 'rtl']) {
    for (const [anchorCorner, menuCorner] of [['end-start', 'start-start'], ['end-end', 'start-end'], ['start-start', 'end-start'],
      ['start-end', 'end-end'], ['start-start', 'start-start'], ['end-end', 'end-end']]) {
      cases[`${dir} ${anchorCorner} ${menuCorner}`] = { dir, markup: CENTRED
        .replace('<md-menu ', `<md-menu anchor-corner="${anchorCorner}" menu-corner="${menuCorner}" `) };
    }
  }
  const reference = await sameGeometry(openPair, cases);
  // The corners matter: the default pair and its mirror place the surface differently, and so do the directions.
  expect(reference['ltr end-start start-start'].menus[0].box).not.toEqual(reference['ltr start-end end-end'].menus[0].box);
  expect(reference['ltr end-end start-end'].menus[0].box).not.toEqual(reference['rtl end-end start-end'].menus[0].box);
});

test('x-offset and y-offset move the surface, the inline offset following the direction, as with @material/web', async ({ openPair }) => {
  const cases = {};
  for (const dir of ['ltr', 'rtl']) {
    for (const [x, y] of [[0, 0], [24, 12], [-24, -12]]) {
      cases[`${dir} ${x} ${y}`] = { dir, markup: CENTRED.replace('<md-menu ', `<md-menu x-offset="${x}" y-offset="${y}" `) };
    }
  }
  const reference = await sameGeometry(openPair, cases);
  for (const dir of ['ltr', 'rtl']) {
    expect(reference[`${dir} 24 12`].menus[0].box).not.toEqual(reference[`${dir} 0 0`].menus[0].box);
    expect(reference[`${dir} -24 -12`].menus[0].box).not.toEqual(reference[`${dir} 0 0`].menus[0].box);
  }
});

test('a surface that would overflow the viewport flips, unless no-horizontal-flip or no-vertical-flip, as with @material/web', async ({ openPair }) => {
  // The anchor sits near the bottom end corner, and the menu is aligned to the anchor's end (anchor-corner end-end): the
  // menu (112 px wide, 184 px tall) has no room below the anchor nor past its end.
  const corner = dir => placed(`top: 470px; ${dir === 'rtl' ? 'right' : 'left'}: 640px`)
    .replace('<md-menu ', '<md-menu anchor-corner="end-end" ');
  const cases = {};
  for (const dir of ['ltr', 'rtl']) {
    for (const flags of ['', ' no-horizontal-flip', ' no-vertical-flip', ' no-horizontal-flip no-vertical-flip']) {
      cases[`${dir}${flags || ' flips'}`] = { dir, markup: corner(dir).replace('<md-menu ', `<md-menu${flags} `) };
    }
    // With room on every side nothing flips.
    cases[`${dir} room`] = { dir, markup: CENTRED };
  }
  const pages = await openPair(pair);
  const reference = {};
  const candidate = {};
  for (const [name, c] of Object.entries(cases)) {
    reference[name] = await run(pages.reference, geometry, c);
    candidate[name] = await run(pages.candidate, geometry, c);
    const [, , width, height] = reference[name].menus[0].box;
    expect(width > 0 && height > 0, `${name}: a visible surface`).toBe(true);
  }
  expect(candidate).toEqual(reference);
  for (const dir of ['ltr', 'rtl']) {
    // Flipped, the surface fits in the viewport (800 x 600); each flip control changes where it goes.
    const [left, top, width, height] = reference[`${dir} flips`].menus[0].box;
    expect(left >= 0 && top >= 0 && left + width <= 800 && top + height <= 600, `${dir}: flipped into the viewport`).toBe(true);
    expect(reference[`${dir} flips`].menus[0].box).not.toEqual(reference[`${dir} no-vertical-flip`].menus[0].box);
    expect(reference[`${dir} flips`].menus[0].box).not.toEqual(reference[`${dir} no-horizontal-flip`].menus[0].box);
  }
});

test('an anchor set as an element reference (anchorElement) positions the menu as the same anchor by id does', async ({ openPair }) => {
  const byReference = CENTRED.replace(' anchor="anchor"', '');
  const reference = await sameGeometry(openPair, {
    id: { markup: CENTRED },
    element: { markup: byReference, setup: "stage.querySelector('md-menu').anchorElement = stage.querySelector('#anchor');" },
    'element rtl': { dir: 'rtl', markup: byReference, setup: "stage.querySelector('md-menu').anchorElement = stage.querySelector('#anchor');" },
  });
  expect(reference.element.menus[0].box).toEqual(reference.id.menus[0].box);
  // Without an anchor the menu does not open its surface, in either library.
  const [noAnchorReference, noAnchorCandidate] = await both(openPair, geometry, { markup: byReference });
  expect(noAnchorReference.menus.map(m => m.box[2] * m.box[3])).toEqual([0]);
  expect(noAnchorCandidate).toEqual(noAnchorReference);
});

test('after the anchor moves, reposition() moves the surface in every positioning mode, as with @material/web', async ({ openPair }) => {
  const cases = {};
  for (const positioning of ['absolute', 'fixed', 'document', 'popover']) {
    const markup = CENTRED.replace('<md-menu ', `<md-menu positioning="${positioning}" `);
    // The box holding the anchor (and the menu) moves near the bottom of the viewport, where the surface has no room
    // below the anchor: only a recomputed position flips it above. (An absolute surface moves with the box by CSS alone,
    // so the flip is what shows that reposition() recomputed it.)
    const move = "stage.firstElementChild.style.left = '420px'; stage.firstElementChild.style.top = '470px';";
    cases[`${positioning} before`] = { markup };
    // Opened, then the anchor moves: the surface stays until reposition() is called.
    cases[`${positioning} moved`] = { markup, setup: '' };
    cases[`${positioning} repositioned`] = { markup };
    cases[`${positioning} moved`].after = move;
    cases[`${positioning} repositioned`].after = `${move} stage.querySelector('md-menu').reposition();`;
  }
  const pages = await openPair(pair);
  const read = (page, c) => run(page, async (stage, c) => {
    stage.innerHTML = c.markup;
    await window.settle(stage);
    const menu = stage.querySelector('md-menu');
    menu.quick = true;
    menu.defaultFocus = 'none';
    menu.open = true;
    await window.settle(stage);
    if (c.after) new Function('stage', c.after)(stage);
    await window.settle(stage);
    const surface = menu.shadowRoot.querySelector('.menu');
    const r = surface.getBoundingClientRect();
    return { box: [r.left, r.top, r.width, r.height].map(n => Math.round(n * 100) / 100), style: surface.getAttribute('style') };
  }, c);
  const reference = {};
  const candidate = {};
  for (const [name, c] of Object.entries(cases)) {
    reference[name] = await read(pages.reference, c);
    candidate[name] = await read(pages.candidate, c);
    expect(reference[name].box[2] > 0 && reference[name].box[3] > 0, `${name}: a visible surface`).toBe(true);
  }
  expect(candidate).toEqual(reference);
  for (const positioning of ['absolute', 'fixed', 'document', 'popover']) {
    const { before, moved, repositioned } = Object.fromEntries(['before', 'moved', 'repositioned']
      .map(k => [k, reference[`${positioning} ${k}`]]));
    expect(repositioned.box, `${positioning}: repositioned differs from before`).not.toEqual(before.box);
    // reposition() recomputes: its result differs from the moved surface's, in its box and in the controller's style.
    expect(repositioned.box, `${positioning}: repositioned differs from moved`).not.toEqual(moved.box);
    expect(repositioned.style, `${positioning}: repositioned style differs from moved`).not.toEqual(moved.style);
    // Recomputed near the bottom, the surface flips above the anchor and fits in the viewport (600 px tall).
    const [, top, , height] = repositioned.box;
    expect(top + height <= 600, `${positioning}: repositioned into the viewport`).toBe(true);
  }
});

test('an open sub-menu\'s surface is placed at its item by the sub-menu\'s corners, in both directions, as with @material/web', async ({ openPair }) => {
  const box = place => `<div style="position: absolute; ${place}">${SUB}</div>`;
  const show = "await stage.querySelector('#root').show(); await stage.querySelector('#sub').show();";
  const reference = await sameGeometry(openPair, {
    ltr: { markup: box('top: 100px; left: 100px'), setup: show, open: false },
    rtl: { dir: 'rtl', markup: box('top: 100px; right: 100px'), setup: show, open: false },
    'ltr corners': { markup: box('top: 100px; left: 100px').replace('<md-sub-menu ', '<md-sub-menu anchor-corner="end-start" menu-corner="start-start" '),
      setup: show, open: false },
    // Near the end of the line the sub-menu flips to the other side of its item.
    'ltr flips': { markup: box('top: 100px; left: 600px'), setup: show, open: false },
  });
  for (const [name, g] of Object.entries(reference)) expect(g.menus.map(m => m.id), name).toEqual(['root', 'inner']);
  expect(reference.ltr.menus[1].box).not.toEqual(reference['ltr corners'].menus[1].box);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the menu has a border and a disabled item is drawn in GrayText, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, markup) => {
      stage.innerHTML = markup;
      await window.settle(stage);
      const menu = getComputedStyle(stage.querySelector('md-menu').shadowRoot.querySelector('.menu'));
      const item = stage.querySelector('md-menu-item[disabled]');
      return { matches: matchMedia('(forced-colors: active)').matches, menu: [menu.borderStyle, menu.borderWidth],
        item: [getComputedStyle(item).color, getComputedStyle(item).opacity] };
    }, MENU(' quick open default-focus="none"').replace('<md-menu-item>', '<md-menu-item disabled>'));
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and menu/class.js defines no menu tag.
test('Substance: importing a menu module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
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

test('Substance: menu/class.js exports MdMenu, MdMenuItem and MdSubMenu and defines none of their tags', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: ['md-menu', 'md-menu-item', 'md-sub-menu'].filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, substanceUrl('menu/class'));
  expect(result).toEqual({ exports: ['MdMenu', 'MdMenuItem', 'MdSubMenu'], defined: [], named: [true, true, true] });
});
