// md-tabs, md-primary-tab and md-secondary-tab, public API and quirks: every check runs the same page code (or the same
// real input) against @material/web 2.5.0 and Substance in the same engine and run, and expects the same, stated result
// from both. The registration checks at the end cover the Substance rules (idempotent registration, the class-only
// entry), which differ from @material/web on purpose.
import { entries, examples, exampleEntries, ICON } from './tabs.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const MODULES = [['tabs', 'md-tabs', 'MdTabs'], ['primary-tab', 'md-primary-tab', 'MdPrimaryTab'], ['secondary-tab', 'md-secondary-tab', 'MdSecondaryTab']];
const TAB_TAGS = ['md-primary-tab', 'md-secondary-tab'];
const bar = (tag, labels, attributes = '') => `<md-tabs${attributes}>${labels.map(l => `<${tag}>${l}</${tag}>`).join('')}</md-tabs>`;

// Runs `fn(stage, arg)` in a fresh stage in both pages and returns [reference, candidate].
async function both(openPair, fn, arg, libraries = pair) {
  const pages = await openPair(libraries);
  const run = page => page.evaluate(async ({ source, arg }) => {
    await window.harnessReady;
    const stage = document.createElement('div');
    stage.id = 'stage';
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

// Renders `markup` in a fresh stage of `page` and waits for it: records every change, click and keydown in window.seen and
// counts each keyup in window.keyups.
async function stageIn(page, markup) {
  await page.evaluate(async markup => {
    await window.harnessReady;
    const stage = document.createElement('div');
    stage.id = 'stage';
    stage.innerHTML = markup;
    document.body.replaceChildren(stage);
    window.seen = [];
    window.keyups = 0;
    for (const type of ['change', 'click', 'keydown']) {
      document.addEventListener(type, e => window.seen.push(`${e.type}:${e.target.localName}`), { capture: true });
    }
    document.addEventListener('keyup', () => window.keyups++, { capture: true });
    const els = [...stage.querySelectorAll('*')].filter(el => el.updateComplete);
    await Promise.all(els.map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
  }, markup);
}

// Runs `read(stage)` in the page, after any pending update.
function readIn(page, read) {
  return page.evaluate(async source => {
    await new Promise(resolve => setTimeout(resolve));
    const stage = document.querySelector('#stage');
    await Promise.all([...stage.querySelectorAll('*')].filter(el => el.updateComplete).map(el => el.updateComplete));
    return new Function('stage', `return (${source})(stage);`)(stage);
  }, read.toString());
}

// Renders `markup` in a fresh stage of each page, runs `drive(page)` (real input) and then `read(stage)` in the page;
// returns [reference, candidate].
async function driven(openPair, markup, drive, read, libraries = pair) {
  const pages = await openPair(libraries);
  const out = [];
  for (const page of [pages.reference, pages.candidate]) {
    await stageIn(page, markup);
    await drive(page);
    out.push(await readIn(page, read));
  }
  return out;
}

// Renders `markup` in each page, focuses `focus`, and presses each key of `steps` in turn: after each, it waits for the
// key's keyup to arrive (so a key that changes nothing has been handled) and then for `read(stage)` to equal that step's
// expected state, the same in both libraries.
async function keySteps(openPair, markup, focus, steps, read) {
  const pages = await openPair(pair);
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await stageIn(page, markup);
    await page.locator(focus).first().focus();
    for (const [i, [key, want]] of steps.entries()) {
      await page.keyboard.press(key);
      await expect.poll(() => page.evaluate(() => window.keyups), `${label}: keyup ${i}`).toBe(i + 1);
      await expect.poll(() => readIn(page, read), `${label}: after ${key} (step ${i})`).toEqual(want);
    }
  }
}

// The state of a tab bar: the active index, each tab's active flag and tabindex, and the focused tab's index.
const barState = stage => {
  const tabs = stage.querySelector('md-tabs');
  const list = [...tabs.tabs];
  return { index: tabs.activeTabIndex, active: list.map(t => t.active), tabIndex: list.map(t => t.tabIndex),
    focused: list.findIndex(t => t.matches(':focus')), seen: window.seen.filter(s => s.startsWith('change')) };
};

for (const [module, tag, name] of MODULES) {
  test(`${tag} is defined as the ${name} exported by tabs/${module}.js`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const urls = { tabs: substanceUrl('tabs/tabs'), 'primary-tab': substanceUrl('tabs/primary-tab'), 'secondary-tab': substanceUrl('tabs/secondary-tab') };
    for (const [page, url] of [[pages.reference, `/lib/material/tabs/${module}.js`], [pages.candidate, urls[module]]]) {
      const result = await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: El.formAssociated ?? null,
          delegatesFocus: El.shadowRootOptions.delegatesFocus ?? null, mode: El.shadowRootOptions.mode };
      }, { url, tag, name });
      expect(result).toEqual({ exports: [name], defined: true, instance: true, formAssociated: null, delegatesFocus: null, mode: 'open' });
    }
  });
}

test('tabs/harness.js exports TabHarness and TabsHarness, and they read a tab bar as @material/web\'s do', async ({ openPair }) => {
  const pages = await openPair(pair);
  const out = [];
  for (const [page, url] of [[pages.reference, '/lib/material/tabs/harness.js'], [pages.candidate, substanceUrl('tabs/harness')]]) {
    out.push(await page.evaluate(async ({ url, markup }) => {
      const module = await import(url);
      document.body.innerHTML = markup;
      const tabs = document.body.firstElementChild;
      await tabs.updateComplete;
      const harness = new module.TabsHarness(tabs);
      const interactive = await harness.getInteractiveElement();
      const showing = [];
      for (const item of harness.harnessedItems) showing.push(await item.isIndicatorShowing());
      return { exports: Object.keys(module).sort(), interactive: interactive === tabs.activeTab, showing };
    }, { url, markup: '<md-tabs><md-primary-tab>A</md-primary-tab><md-primary-tab active>B</md-primary-tab></md-tabs>' }));
  }
  expect(out[0]).toEqual({ exports: ['TabHarness', 'TabsHarness'], interactive: true, showing: [false, true] });
  expect(out[1]).toEqual(out[0]);
});

test('the tabs render @material/web\'s shadow trees and host attributes', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, icon) => {
    const shape = node => node.nodeType === 1
      ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
      : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
    const out = [];
    for (const markup of [
      '<md-tabs><md-primary-tab>A</md-primary-tab><md-primary-tab active>B</md-primary-tab></md-tabs>',
      '<md-tabs auto-activate><md-secondary-tab>A</md-secondary-tab><md-secondary-tab>B</md-secondary-tab></md-tabs>',
      `<md-primary-tab>${icon}Label</md-primary-tab>`, `<md-primary-tab inline-icon active>${icon}Label</md-primary-tab>`,
      `<md-primary-tab> ${icon} </md-primary-tab>`, `<md-secondary-tab>${icon}Label</md-secondary-tab>`,
      `<md-secondary-tab active> ${icon} </md-secondary-tab>`, '<md-tabs></md-tabs>']) {
      stage.innerHTML = markup;
      const els = [stage.firstElementChild, ...stage.firstElementChild.children].filter(el => el.updateComplete);
      for (const el of els) await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      for (const el of els) await el.updateComplete;
      out.push(els.map(el => ({ shadow: [...el.shadowRoot.childNodes].map(shape).filter(Boolean),
        host: el.getAttributeNames().sort().map(n => `${n}=${el.getAttribute(n)}`) })));
    }
    return out;
  }, ICON);
  expect(reference[0][0].shadow.length).toBeGreaterThan(0);
  expect(candidate).toEqual(reference);
});

test('the tab properties have @material/web\'s defaults and reflect as it does', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      const el = document.createElement(tag);
      stage.replaceChildren(el);
      await el.updateComplete;
      const read = () => ({ isTab: el.isTab, active: el.active, selected: el.selected, hasIcon: el.hasIcon, iconOnly: el.iconOnly,
        inlineIcon: el.inlineIcon, tabIndex: el.tabIndex, attributes: el.getAttributeNames().sort() });
      const seen = [read()];
      el.selected = true;
      await el.updateComplete;
      seen.push(read());
      el.removeAttribute('active');
      await el.updateComplete;
      seen.push(read());
      for (const attribute of ['has-icon', 'icon-only', 'inline-icon', 'selected']) el.setAttribute(attribute, '');
      await el.updateComplete;
      seen.push(read());
      out.push(seen);
    }
    return out;
  }, [[
    { isTab: true, active: false, selected: false, hasIcon: false, iconOnly: false, inlineIcon: false, tabIndex: 0, attributes: ['md-tab', 'tabindex'] },
    { isTab: true, active: true, selected: true, hasIcon: false, iconOnly: false, inlineIcon: false, tabIndex: 0, attributes: ['active', 'md-tab', 'tabindex'] },
    { isTab: true, active: false, selected: false, hasIcon: false, iconOnly: false, inlineIcon: false, tabIndex: 0, attributes: ['md-tab', 'tabindex'] },
    { isTab: true, active: true, selected: true, hasIcon: true, iconOnly: true, inlineIcon: true, tabIndex: 0,
      attributes: ['active', 'has-icon', 'icon-only', 'inline-icon', 'md-tab', 'selected', 'tabindex'] },
  ], [
    { isTab: true, active: false, selected: false, hasIcon: false, iconOnly: false, inlineIcon: undefined, tabIndex: 0, attributes: ['md-tab', 'tabindex'] },
    { isTab: true, active: true, selected: true, hasIcon: false, iconOnly: false, inlineIcon: undefined, tabIndex: 0, attributes: ['active', 'md-tab', 'tabindex'] },
    { isTab: true, active: false, selected: false, hasIcon: false, iconOnly: false, inlineIcon: undefined, tabIndex: 0, attributes: ['md-tab', 'tabindex'] },
    { isTab: true, active: true, selected: true, hasIcon: true, iconOnly: true, inlineIcon: undefined, tabIndex: 0,
      attributes: ['active', 'has-icon', 'icon-only', 'inline-icon', 'md-tab', 'selected', 'tabindex'] },
  ]], TAB_TAGS);
});

test('a tab detects its icon and an icon-only label from its slots; quirk: with no default-slot node at all it is not icon-only', async ({ openPair }) => {
  await same(openPair, async (stage, icon) => {
    const out = [];
    for (const markup of [`<md-primary-tab>${icon}Label</md-primary-tab>`, `<md-primary-tab> ${icon} </md-primary-tab>`,
      `<md-primary-tab>${icon}</md-primary-tab>`, '<md-primary-tab>Label</md-primary-tab>', `<md-primary-tab>${icon}<b>x</b></md-primary-tab>`]) {
      stage.innerHTML = markup;
      const el = stage.firstElementChild;
      await el.updateComplete;
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await el.updateComplete;
      out.push([el.hasIcon, el.iconOnly, el.shadowRoot.querySelector('.content').className.trim().split(/\s+/).sort().join(' ')]);
    }
    return out;
  }, [
    [true, false, 'content has-icon has-label stacked'],
    [true, true, 'content has-icon stacked'],
    [true, false, 'content has-icon has-label stacked'],
    [false, false, 'content has-label stacked'],
    [true, false, 'content has-icon has-label stacked'],
  ], ICON);
});

test('md-tabs properties: tabs, activeTab and activeTabIndex, with @material/web\'s defaults and setters', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-tabs><md-primary-tab>A</md-primary-tab><md-primary-tab>B</md-primary-tab><md-primary-tab>C</md-primary-tab><span>x</span></md-tabs>';
    const tabs = stage.firstElementChild;
    await tabs.updateComplete;
    const read = () => [tabs.tabs.length, tabs.activeTabIndex, tabs.tabs.indexOf(tabs.activeTab), tabs.autoActivate,
      tabs.getAttributeNames().sort().join(' '), tabs.tabs.map(t => t.tabIndex).join(',')];
    const seen = [read()];
    tabs.activeTabIndex = 2;
    seen.push(read());
    tabs.activeTabIndex = 7;
    seen.push(read());
    tabs.activeTab = null;
    seen.push(read());
    tabs.activeTab = tabs.tabs[1];
    seen.push(read());
    tabs.activeTab = document.createElement('md-primary-tab');
    seen.push(read());
    tabs.setAttribute('active-tab-index', '0');
    await tabs.updateComplete;
    seen.push(read());
    tabs.setAttribute('auto-activate', '');
    await tabs.updateComplete;
    seen.push(read());
    const empty = document.createElement('md-tabs');
    stage.append(empty);
    await empty.updateComplete;
    seen.push([empty.tabs.length, empty.activeTabIndex, empty.activeTab]);
    return seen;
  }, [
    [3, 0, 0, false, '', '0,-1,-1'],
    [3, 2, 2, false, '', '-1,-1,0'],
    [3, 2, 2, false, '', '-1,-1,0'],
    [3, 2, 2, false, '', '-1,-1,0'],
    [3, 1, 1, false, '', '-1,0,-1'],
    [3, 1, 1, false, '', '-1,0,-1'],
    [3, 0, 0, false, 'active-tab-index', '0,-1,-1'],
    [3, 0, 0, true, 'active-tab-index auto-activate', '0,-1,-1'],
    [0, -1, null],
  ]);
});

test('md-tabs activeTabIndex set before the first render activates that tab once it renders, dispatching change', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    const tabs = document.createElement('md-tabs');
    tabs.addEventListener('change', () => seen.push('change'));
    tabs.innerHTML = '<md-primary-tab>A</md-primary-tab><md-primary-tab>B</md-primary-tab>';
    tabs.activeTabIndex = 1;
    stage.append(tabs);
    await tabs.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    return [tabs.activeTabIndex, tabs.tabs.map(t => t.active), seen];
  }, [1, [false, true], ['change']]);
});

test('md-tabs selects its first tab when none is active and when the active tab is removed, with no change event (a set index has one)', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    stage.innerHTML = '<md-tabs><md-primary-tab>A</md-primary-tab><md-primary-tab>B</md-primary-tab><md-primary-tab>C</md-primary-tab></md-tabs>';
    const tabs = stage.firstElementChild;
    tabs.addEventListener('change', () => seen.push('change'));
    await tabs.updateComplete;
    const out = [tabs.activeTabIndex];
    tabs.activeTabIndex = 2;
    tabs.tabs[2].remove();
    await new Promise(resolve => setTimeout(resolve));
    out.push(tabs.activeTabIndex, tabs.tabs.map(t => t.active));
    const extra = document.createElement('md-primary-tab');
    extra.active = true;
    tabs.prepend(extra);
    await new Promise(resolve => setTimeout(resolve));
    out.push(tabs.tabs.map(t => t.active));
    return [out, seen];
  }, [[0, 0, [true, false], [true, true, false]], ['change']]);
});

test('md-tabs dispatches change (bubbling, cancelable, not composed) when a click selects a tab, and not when the active tab is clicked', async ({ openPair }) => {
  const markup = bar('md-primary-tab', ['A', 'B', 'C']);
  const [reference, candidate] = await driven(openPair, markup, async page => {
    await page.evaluate(() => {
      window.events = [];
      document.querySelector('md-tabs').addEventListener('change', e => window.events.push({
        type: e.type, bubbles: e.bubbles, cancelable: e.cancelable, composed: e.composed, constructor: e.constructor.name,
        target: e.target.localName, index: e.target.activeTabIndex,
      }));
    });
    await page.locator('md-primary-tab').nth(1).click();
    await page.locator('md-primary-tab').nth(1).click();
    await page.locator('md-primary-tab').nth(2).click();
  }, stage => ({ ...(({ index, active }) => ({ index, active }))(
    { index: stage.querySelector('md-tabs').activeTabIndex, active: [...stage.querySelector('md-tabs').tabs].map(t => t.active) }),
  events: window.events }));
  const change = index => ({ type: 'change', bubbles: true, cancelable: true, composed: false, constructor: 'Event', target: 'md-tabs', index });
  expect(reference).toEqual({ index: 2, active: [false, false, true], events: [change(1), change(2)] });
  expect(candidate).toEqual(reference);
});

test('md-tabs selection is cancelled by preventDefault on the change event or on the triggering click', async ({ openPair }) => {
  const markup = bar('md-secondary-tab', ['A', 'B', 'C']);
  const [reference, candidate] = await driven(openPair, markup, async page => {
    await page.evaluate(() => {
      const tabs = document.querySelector('md-tabs');
      tabs.addEventListener('change', e => { if (tabs.activeTabIndex === 1) e.preventDefault(); });
      tabs.tabs[2].addEventListener('click', e => e.preventDefault());
    });
    await page.locator('md-secondary-tab').nth(1).click();
    await page.locator('md-secondary-tab').nth(2).click();
  }, barState);
  expect(reference).toEqual({ index: 0, active: [true, false, false], tabIndex: [0, -1, -1], focused: 2, seen: ['change:md-tabs'] });
  expect(candidate).toEqual(reference);
});

test('md-tabs keyboard: arrows move focus and wrap, Home and End jump, Enter and Space select, and focus leaving restores the tab stop', async ({ openPair }) => {
  const state = (index, focused, changes) => ({
    index, active: [0, 1, 2, 3].map(i => i === index), tabIndex: [0, 1, 2, 3].map(i => (i === focused ? 0 : -1)), focused,
    seen: Array(changes).fill('change:md-tabs'),
  });
  await keySteps(openPair, `${bar('md-primary-tab', ['A', 'B', 'C', 'D'])}<button id="after">y</button>`, 'md-primary-tab', [
    ['ArrowRight', state(0, 1, 0)], ['ArrowRight', state(0, 2, 0)], ['ArrowLeft', state(0, 1, 0)], ['ArrowLeft', state(0, 0, 0)],
    ['ArrowLeft', state(0, 3, 0)], ['Home', state(0, 0, 0)], ['End', state(0, 3, 0)], ['ArrowRight', state(0, 0, 0)],
    ['ArrowRight', state(0, 1, 0)], ['Enter', state(1, 1, 1)], ['ArrowRight', state(1, 2, 1)], ['Space', state(2, 2, 2)],
    ['ArrowRight', state(2, 3, 2)],
    // Tab leaves the bar (to the button) and puts the tab stop back on the active tab.
    ['Tab', { ...state(2, -1, 2), tabIndex: [-1, -1, 0, -1] }],
  ], barState);
});

test('md-tabs auto-activate selects each tab the arrow keys focus, dispatching change each time', async ({ openPair }) => {
  const state = (index, changes) => ({ index, active: [0, 1, 2].map(i => i === index), tabIndex: [0, 1, 2].map(i => (i === index ? 0 : -1)),
    focused: index, seen: Array(changes).fill('change:md-tabs') });
  await keySteps(openPair, bar('md-secondary-tab', ['A', 'B', 'C'], ' auto-activate'), 'md-secondary-tab', [
    ['ArrowRight', state(1, 1)], ['ArrowRight', state(2, 2)], ['ArrowRight', state(0, 3)], ['End', state(2, 4)],
  ], barState);
});

test('md-tabs arrow keys follow the direction: in a right-to-left bar ArrowLeft moves forward, and Home and End do not', async ({ openPair }) => {
  await keySteps(openPair, bar('md-primary-tab', ['A', 'B', 'C'], ' dir="rtl"'), 'md-primary-tab', [
    ['ArrowLeft', { index: 0, active: [true, false, false], tabIndex: [-1, 0, -1], focused: 1, seen: [] }],
    ['ArrowRight', { index: 0, active: [true, false, false], tabIndex: [0, -1, -1], focused: 0, seen: [] }],
    // Home and End do not depend on the direction.
    ['End', { index: 0, active: [true, false, false], tabIndex: [-1, -1, 0], focused: 2, seen: [] }],
    ['Home', { index: 0, active: [true, false, false], tabIndex: [0, -1, -1], focused: 0, seen: [] }],
  ], barState);
});

test('quirk: md-tabs with one tab ignores the arrow keys', async ({ openPair }) => {
  await keySteps(openPair, bar('md-primary-tab', ['A']), 'md-primary-tab', [
    ['ArrowRight', { index: 0, active: [true], tabIndex: [0], focused: 0, seen: [] }],
  ], barState);
});

// A listener that cancels the keydown must run before md-tabs's own (a capture listener here): md-tabs and each tab check
// defaultPrevented after a microtask, which for real input runs as soon as their own listener returns.
test('md-tabs moves and selects nothing on a keydown whose default is prevented', async ({ openPair }) => {
  const cancelled = `<div>${bar('md-primary-tab', ['A', 'B'])}</div>`;
  const pages = await openPair(pair);
  for (const page of [pages.reference, pages.candidate]) {
    await stageIn(page, cancelled);
    await page.evaluate(() => document.querySelector('#stage > div').addEventListener('keydown', e => e.preventDefault(), { capture: true }));
  }
  const unchanged = { index: 0, active: [true, false], tabIndex: [0, -1], focused: 0, seen: [] };
  const run = async page => {
    await page.locator('md-primary-tab').first().focus();
    for (const [i, key] of ['ArrowRight', 'End', 'Enter'].entries()) {
      await page.keyboard.press(key);
      await expect.poll(() => page.evaluate(() => window.keyups)).toBe(i + 1);
      await expect.poll(() => readIn(page, barState)).toEqual(unchanged);
    }
  };
  await run(pages.reference);
  await run(pages.candidate);
});

test('a tab without md-tabs selects nothing; quirk: a click on its content is stopped and clicked again on the host, and Enter and Space click it', async ({ openPair }) => {
  const pages = await openPair(pair);
  const clicks = stage => [stage.firstElementChild.active, window.seen.filter(s => s.startsWith('click')).length];
  for (const page of [pages.reference, pages.candidate]) {
    await stageIn(page, '<md-primary-tab>A</md-primary-tab>');
    await page.locator('md-primary-tab').click();
    await expect.poll(() => readIn(page, clicks)).toEqual([false, 2]);
    await page.keyboard.press('Enter');
    await expect.poll(() => readIn(page, clicks)).toEqual([false, 3]);
    await page.keyboard.press('Space');
    await expect.poll(() => readIn(page, clicks)).toEqual([false, 4]);
  }
});

test('the tabs set @material/web\'s ARIA on their internals: a tablist of tabs, aria-selected following active', async ({ openPair }) => {
  await same(openPair, async (stage, icon) => {
    stage.innerHTML = `<md-tabs aria-label="Content to view"><md-primary-tab aria-label="Photos"> ${icon} </md-primary-tab>`
      + '<md-primary-tab active>Videos</md-primary-tab><md-secondary-tab>Music</md-secondary-tab></md-tabs>';
    const tabs = stage.firstElementChild;
    await tabs.updateComplete;
    for (const tab of tabs.tabs) await tab.updateComplete;
    const read = () => [tabs.internals.role, tabs.getAttribute('role'), ...tabs.tabs.map(t => [t.internals.role, t.internals.ariaSelected,
      t.getAttribute('role'), t.getAttribute('aria-selected')])];
    const out = [read()];
    tabs.activeTabIndex = 2;
    for (const tab of tabs.tabs) await tab.updateComplete;
    out.push(read());
    return out;
  }, [
    ['tablist', null, ['tab', 'false', null, null], ['tab', 'true', null, null], ['tab', 'false', null, null]],
    ['tablist', null, ['tab', 'false', null, null], ['tab', 'false', null, null], ['tab', 'true', null, null]],
  ], ICON);
});

test('selecting a tab animates the indicator from the previous tab over 250ms, as @material/web does', async ({ openPair }) => {
  const markup = bar('md-primary-tab', ['Alpha', 'Beta']);
  const [reference, candidate] = await driven(openPair, markup, async page => {
    await page.locator('md-primary-tab').nth(1).click();
  }, stage => {
    const tabs = [...stage.querySelector('md-tabs').tabs];
    return tabs.map(t => t.shadowRoot.querySelector('.indicator').getAnimations().map(a => {
      const timing = a.effect.getTiming();
      const frames = a.effect.getKeyframes().map(f => Object.keys(f).filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)).sort());
      return { duration: timing.duration, easing: timing.easing, frames };
    }));
  });
  expect(reference).toEqual([[], [{ duration: 250, easing: 'cubic-bezier(0.3, 0, 0, 1)', frames: [['transform'], ['transform']] }]]);
  expect(candidate).toEqual(reference);
});

// Each step waits for the state it produces: md-tabs's own slotchange handler selects the first tab and scrolls to it
// after the first render, and scrollToTab with no focused tab scrolls instantly once the bar has updated.
test('md-tabs scrolls an overflowing bar to bring the selected tab into view, as @material/web does', async ({ openPair }) => {
  const pages = await openPair(pair);
  const markup = `<md-tabs style="width: 200px">${Array.from({ length: 8 }, (_, i) => `<md-primary-tab>Tab number ${i}</md-primary-tab>`).join('')}</md-tabs>`;
  const bar = () => {
    const tabs = document.querySelector('#stage md-tabs');
    const scroller = tabs.shadowRoot.querySelector('.tabs');
    return { overflows: scroller.scrollWidth > scroller.clientWidth, index: tabs.activeTabIndex, left: scroller.scrollLeft };
  };
  const ends = [];
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    await stageIn(page, markup);
    await expect.poll(() => page.evaluate(bar), `${label}: rendered`).toEqual({ overflows: true, index: 0, left: 0 });
    await page.evaluate(async () => {
      const tabs = document.querySelector('#stage md-tabs');
      tabs.activeTabIndex = 7;
      await tabs.scrollToTab();
    });
    await expect.poll(async () => {
      const { overflows, index, left } = await page.evaluate(bar);
      return { overflows, index, scrolled: left > 0 };
    }, `${label}: scrolled to the last tab`).toEqual({ overflows: true, index: 7, scrolled: true });
    ends.push(await page.evaluate(bar));
    await page.evaluate(() => document.querySelector('#stage md-tabs').scrollToTab(document.querySelector('#stage md-primary-tab')));
    await expect.poll(() => page.evaluate(bar), `${label}: scrolled back to the first tab`).toEqual({ overflows: true, index: 7, left: 0 });
    // A tab outside the bar: the awaited call scrolls nothing.
    const outside = await page.evaluate(async () => {
      const tabs = document.querySelector('#stage md-tabs');
      await tabs.scrollToTab(document.createElement('md-primary-tab'));
      return tabs.shadowRoot.querySelector('.tabs').scrollLeft;
    });
    expect(outside, `${label}: a tab outside the bar`).toBe(0);
  }
  expect(ends[1], 'Substance scrolls as far as @material/web').toEqual(ends[0]);
});

test('the tabs dispatch no event of their own when they connect and first render', async ({ openPair }) => {
  await same(openPair, async (stage, icon) => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'connected', 'updated', 'slotchange']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = `<md-tabs><md-primary-tab>${icon}A</md-primary-tab><md-primary-tab>B</md-primary-tab></md-tabs>`
      + '<md-tabs><md-secondary-tab active>A</md-secondary-tab></md-tabs>';
    await Promise.all([...stage.querySelectorAll('*')].filter(el => el.updateComplete).map(el => el.updateComplete));
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, [], ICON);
});

test('the tab classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, (stage, tags) => tags.map(tag => customElements.get(tag).styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })), ['md-tabs', ...TAB_TAGS]);
  expect(reference.map(s => s.length)).toEqual([1, 2, 2]);
  expect(candidate).toEqual(reference);
});

test('the tabs\' dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      const el = document.createElement(tag);
      stage.replaceChildren(el);
      await el.updateComplete;
      const seen = [el.dir, el.getAttribute('dir')];
      el.dir = 'rtl';
      await el.updateComplete;
      seen.push(el.dir, el.getAttribute('dir'));
      out.push(seen);
    }
    return out;
  }, [['', null, 'rtl', 'rtl'], ['', null, 'rtl', 'rtl'], ['', null, 'rtl', 'rtl']], ['md-tabs', ...TAB_TAGS]);
});

test('the docs page examples behave as with @material/web: the selection example opens on Photos, and a click selects', async ({ openPair }) => {
  const selection = examples.find(e => e.name === 'selection').markup;
  const libraries = { reference: exampleEntries.material, candidate: exampleEntries.substance };
  const [reference, candidate] = await driven(openPair, selection, async page => {
    await page.evaluate(() => { window.before = document.querySelector('md-tabs').activeTabIndex; });
    await page.locator('md-primary-tab').nth(2).click();
  }, stage => [window.before, stage.querySelector('md-tabs').activeTabIndex, window.seen.filter(s => s.startsWith('change'))], libraries);
  expect(reference).toEqual([1, 2, ['change:md-tabs']]);
  expect(candidate).toEqual(reference);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the active indicator draws in CanvasText, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async stage => {
      stage.innerHTML = '<md-tabs><md-primary-tab>A</md-primary-tab><md-primary-tab>B</md-primary-tab></md-tabs>'
        + '<md-tabs><md-secondary-tab>A</md-secondary-tab><md-secondary-tab>B</md-secondary-tab></md-tabs>';
      await Promise.all([...stage.querySelectorAll('*')].filter(el => el.updateComplete).map(el => el.updateComplete));
      const probe = document.createElement('div');
      probe.style.color = 'CanvasText';
      stage.append(probe);
      return { matches: matchMedia('(forced-colors: active)').matches, canvasText: getComputedStyle(probe).color,
        indicators: [...stage.querySelectorAll('[md-tab]')].map(t => {
          const style = getComputedStyle(t.shadowRoot.querySelector('.indicator'));
          return [style.backgroundColor, style.opacity];
        }) };
    });
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(reference.indicators[0][0]).toBe(reference.canvasText);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and tabs/class.js defines no tab.
test('Substance: importing a tabs module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async ({ urls, tags }) => {
    const out = [];
    for (const [i, url] of urls.entries()) {
      const before = customElements.get(tags[i]);
      const module = await import(url);
      out.push({ kept: customElements.get(tags[i]) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, { urls: entries.substance, tags: MODULES.map(([, tag]) => tag) });
  expect(result).toEqual(MODULES.map(() => ({ kept: true, differs: true })));
});

test('Substance: tabs/class.js exports the three classes and defines no tab', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async ({ url, tags }) => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: tags.filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, { url: substanceUrl('tabs/class'), tags: MODULES.map(([, tag]) => tag) });
  expect(result).toEqual({ exports: ['MdPrimaryTab', 'MdSecondaryTab', 'MdTabs'], defined: [], named: [true, true, true] });
});
