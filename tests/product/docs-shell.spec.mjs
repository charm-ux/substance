// The documentation site's shell, as material-web.dev's: the app bar, the navigation drawer (persistent from 1501px wide,
// modal below), the "On this page" outline, the component header, and the colour scheme with its theme controls. Runs on
// the built prefixed site (packages/docs/dist/static-prefixed; build it first with
// `pnpm --filter @substance/docs run build:prefixed`), served from its files on a reserved origin under /substance/;
// every other request is refused and recorded, so nothing reaches the network and nothing depends on material-web.dev.
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from './support/fixtures.mjs';
import { ROOT } from './support/serve.mjs';

const SITE = path.join(ROOT, 'packages/docs/dist/static-prefixed');
const DOCS = 'https://substance-docs.test';
const BASE = '/substance/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8' };
const KEY = 'substance-docs-theme';
const COMPONENTS = ['button', 'checkbox', 'chip', 'dialog', 'divider', 'fab', 'field', 'icon', 'icon-button', 'list', 'menu',
  'progress', 'radio', 'select', 'slider', 'switch', 'tabs', 'text-field'];

// The default scheme, read from the site's own stylesheet (tests/site/docs-scheme.test.mjs pins its source file to a
// fresh generation from the colour library): the light block, then the dark block under prefers-color-scheme. Read when a
// test first needs it, not when the spec loads: CI lists the tests before it builds the site.
let blocks;
const scheme = () => {
  if (!blocks) {
    const css = readFileSync(path.join(SITE, '_litro/substance.css'), 'utf8');
    const split = css.search(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{\s*--md-sys-color-/);
    blocks = { light: css.slice(0, split), dark: css.slice(split) };
  }
  return blocks;
};
const declared = (block, name) => new RegExp(`--md-sys-color-${name}:(#[0-9a-f]{6})`).exec(block)?.[1];
const declarations = block => [...block.matchAll(/--md-sys-color-[a-z-]+:#[0-9a-f]{6};/g)].map(m => m[0]).join('');

async function serveSite(context) {
  const outside = [];
  await context.route(url => new URL(url).origin !== DOCS && !String(url).startsWith('data:'), route => {
    outside.push(route.request().url());
    return route.abort();
  });
  await context.route(`${DOCS}/**`, route => {
    const pathname = new URL(route.request().url()).pathname;
    if (!pathname.startsWith(BASE)) return route.fulfill({ status: 404, body: 'not found\n' });
    let rel = decodeURIComponent(pathname.slice(BASE.length));
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    let file = path.join(SITE, rel);
    try {
      if (statSync(file).isDirectory()) file = path.join(file, 'index.html');
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] ?? 'application/octet-stream',
        body: readFileSync(file), headers: { 'cache-control': 'no-store' } });
    } catch { return route.fulfill({ status: 404, body: 'not found\n' }); }
  });
  return outside;
}

// Opens a page and waits until the router has rendered it and Substance's list (the drawer) is upgraded.
async function open(page, url, width = 1280, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto(`${DOCS}${url}`, { waitUntil: 'load' });
  await expect.poll(() => page.evaluate(() => document.querySelector('litro-outlet')?.hasAttribute('data-litro-settled') === true
    && !!customElements.get('md-list-item'))).toBe(true);
}

// In a document: a system colour as its root computes it.
const rootColor = name => getComputedStyle(document.documentElement).getPropertyValue(`--md-sys-color-${name}`).trim();
// In a frame (by its locator): a system colour as its root computes it.
const frameColor = (frame, name) => frame.contentFrame().locator('html')
  .evaluate((root, n) => getComputedStyle(root).getPropertyValue(`--md-sys-color-${n}`).trim(), name);
const firstFrame = page => page.frames().find(f => f.parentFrame() === page.mainFrame() && !f.isDetached());

test('the drawer is persistent from 1501px wide, with the current page selected, and every page is listed', async ({ context }) => {
  const outside = await serveSite(context);
  const page = await context.newPage();
  await open(page, `${BASE}components/checkbox/`, 1600);
  const host = page.locator('page-components-checkbox');
  await expect(host.locator('aside')).toBeVisible();
  await expect(host.locator('.menu-button')).toBeHidden();
  const items = host.locator('md-list.nav md-list-item');
  await expect(items).toHaveCount(1 + COMPONENTS.length);
  expect(await items.evaluateAll(els => els.map(e => e.getAttribute('href'))))
    .toEqual([BASE, ...COMPONENTS.map(c => `${BASE}components/${c}`)]);
  const selected = host.locator('md-list.nav md-list-item[selected]');
  await expect(selected).toHaveCount(1);
  await expect(selected).toHaveAttribute('href', `${BASE}components/checkbox`);
  await expect(host.locator('md-list.nav > md-item')).toHaveText(['About', 'Components']);
  expect(outside).toEqual([]);
});

test('below 1501px the drawer is modal: the menu button opens it, focus moves to the current page, Escape and the scrim close it', async ({ context }) => {
  await serveSite(context);
  const page = await context.newPage();
  for (const width of [390, 1280]) {
    await open(page, `${BASE}components/radio/`, width);
    const host = page.locator('page-components-radio');
    const button = host.locator('.menu-button');
    await expect(host.locator('aside')).toBeHidden();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();
    await expect(host.locator('aside')).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(host.locator('.scrim')).toBeVisible();
    await expect(host.locator('.content-pane')).toHaveAttribute('inert', '');
    await expect.poll(() => page.evaluate(() => document.querySelector('page-components-radio').shadowRoot.activeElement
      ?.getAttribute('href'))).toBe(`${BASE}components/radio`);
    await page.keyboard.press('Escape');
    await expect(host.locator('aside')).toBeHidden();
    await expect(host.locator('.content-pane')).not.toHaveAttribute('inert', '');
    await expect(button).toBeFocused();
    // Escape also closes it from the app bar, which stays available while the drawer is open.
    await button.click();
    await expect(host.locator('aside')).toBeVisible();
    await host.locator('#theme-button').focus();
    await page.keyboard.press('Escape');
    await expect(host.locator('aside')).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await expect(host.locator('aside')).toBeVisible();
    await host.locator('.scrim').click({ position: { x: width - 10, y: 600 } });
    await expect(host.locator('aside')).toBeHidden();
  }
});

test('every page: the outline lists its h2, h3 and h4 headings in order, ids are unique, and a link scrolls its heading into view', async ({ context }) => {
  test.setTimeout(120000);
  await serveSite(context);
  const page = await context.newPage();
  for (const name of COMPONENTS) {
    await open(page, `${BASE}components/${name}/`, 1280);
    const state = await page.evaluate(tag => {
      const root = document.querySelector(tag).shadowRoot;
      const main = root.querySelector('main');
      const ids = [...root.querySelectorAll('[id]')].map(e => e.id);
      return { headings: [...main.querySelectorAll('h2, h3, h4')].map(h => h.id), unique: new Set(ids).size === ids.length,
        links: [...root.querySelectorAll('.toc nav a')].map(a => a.getAttribute('href').slice(1)),
        title: root.querySelector('.toc h2')?.textContent, h1: main.querySelector('h1')?.textContent };
    }, `page-components-${name}`);
    expect(state.unique, `${name}: unique ids`).toBe(true);
    expect(state.headings.every(Boolean), `${name}: every heading has an id`).toBe(true);
    expect(state.links, `${name}: the outline is the headings, in order`).toEqual(state.headings);
    expect(state.title, `${name}: the pane names the page`).toBe(state.h1);
  }
  // A link scrolls its heading to the top of the content pane and records the fragment.
  await open(page, `${BASE}components/checkbox/`, 1280);
  await page.locator('page-components-checkbox .toc nav a[href="#api"]').click();
  await expect.poll(() => page.evaluate(() => {
    const root = document.querySelector('page-components-checkbox').shadowRoot;
    const pane = root.querySelector('.content-pane .scroll-wrapper').getBoundingClientRect();
    return Math.abs(Math.round(root.querySelector('#api').getBoundingClientRect().top - pane.top)) < 48;
  })).toBe(true);
  expect(new URL(page.url()).hash).toBe('#api');
});

test('a component page opens with the catalog header: its title, lead and a live example, no photograph', async ({ context }) => {
  await serveSite(context);
  const page = await context.newPage();
  await open(page, `${BASE}components/switch/`, 1280);
  const header = page.locator('page-components-switch .component-header');
  await expect(header.locator('h1')).toHaveText('Switch');
  await expect(header.locator('.header-title p').first()).not.toBeEmpty();
  await expect(header.locator('iframe')).toHaveCount(1);
  await expect(header.locator('iframe').contentFrame().locator('md-switch').first()).toBeVisible();
  expect(await header.locator('img').count()).toBe(0);
  // Every card is on screen at 1280x900, and each card's example sits in its vertical middle.
  for (const name of ['button', 'checkbox', 'switch']) {
    await open(page, `${BASE}components/${name}/`, 1280);
    const card = page.locator(`page-components-${name} .header-image`);
    const box = await card.boundingBox();
    expect(box.y + box.height, `${name}: the card fits the viewport`).toBeLessThanOrEqual(900);
    const frame = card.locator('iframe').contentFrame();
    await expect(frame.locator('body > :not(style, script)').first()).toBeVisible();
    const [top, bottom] = await frame.locator('body').evaluate(body => {
      const boxes = [...body.children].filter(e => !['STYLE', 'SCRIPT'].includes(e.tagName)).map(e => e.getBoundingClientRect());
      return [Math.min(...boxes.map(b => b.top)), innerHeight - Math.max(...boxes.map(b => b.bottom))];
    });
    expect(Math.abs(top - bottom), `${name}: centred (${top} above, ${bottom} below)`).toBeLessThanOrEqual(2);
  }
});

// Each scheme is the browser context's own (a fresh context per test, as every product spec has; no context of its own).
for (const colorScheme of ['light', 'dark']) {
  test.describe(`a ${colorScheme} system`, () => {
    test.use({ colorScheme });

    test(`the default scheme follows the system: ${colorScheme}, on the page and in its example frames`, async ({ context }) => {
      await serveSite(context);
      const page = await context.newPage();
      await open(page, `${BASE}components/checkbox/`, 1280);
      const block = colorScheme === 'dark' ? scheme().dark : scheme().light;
      for (const name of ['primary', 'surface', 'surface-container', 'on-surface']) {
        expect(await page.evaluate(rootColor, name), `${colorScheme} ${name}`).toBe(declared(block, name));
      }
      await expect.poll(() => firstFrame(page).evaluate(rootColor, 'primary')).toBe(declared(block, 'primary'));
      // The page's background is the scheme's surface-container, as material-web.dev's.
      const [background, expected] = await page.evaluate(() => {
        const probe = document.createElement('div');
        probe.style.color = 'var(--md-sys-color-surface-container)';
        document.body.append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return [getComputedStyle(document.documentElement).backgroundColor, value];
      });
      expect(background).toBe(expected);
    });
  });
}

test('the theme controls: a mode and a source colour apply to the page and its frames, persist, and follow the system in auto', async ({ context }) => {
  test.setTimeout(90000);
  const outside = await serveSite(context);
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, `${BASE}components/button/`, 1280);
  const host = page.locator('page-components-button');
  await host.locator('#theme-button').click();
  const changer = host.locator('docs-theme-changer');
  await expect(changer).toBeVisible();
  await expect(changer.locator('h2')).toHaveText('Theme Controls');
  await expect(changer.locator('#color-input')).toHaveValue('#ecaa2e');
  await expect(changer.locator('input[type=radio][value=auto]')).toBeChecked();

  // Dark mode: the page and its example frames take the default source colour's dark scheme.
  await changer.locator('input[type=radio][value=dark]').check();
  await expect.poll(() => page.evaluate(rootColor, 'surface')).toBe(declared(scheme().dark, 'surface'));
  await expect.poll(() => firstFrame(page).evaluate(rootColor, 'surface')).toBe(declared(scheme().dark, 'surface'));

  // A new source colour regenerates the scheme everywhere, and the sliders move with it.
  await changer.locator('#color-input').evaluate(input => {
    input.value = '#3366cc';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  expect(saved.seed).toBe('#3366cc');
  expect(saved.mode).toBe('dark');
  const primary = declared(saved.dark, 'primary');
  expect(primary).not.toBe(declared(scheme().dark, 'primary'));
  await expect.poll(() => page.evaluate(rootColor, 'primary')).toBe(primary);
  await expect.poll(() => firstFrame(page).evaluate(rootColor, 'primary')).toBe(primary);
  expect(Number(await changer.locator('#hue-slider').inputValue())).toBeGreaterThan(200);

  // In a frame the choice is a default, not an override: a theming example keeps the system colour it demonstrates.
  await open(page, `${BASE}components/radio/`, 1280);
  const radio = page.locator('page-components-radio');
  const usage = radio.locator('iframe[title="usage example"]');
  await usage.scrollIntoViewIfNeeded();
  await expect.poll(() => frameColor(usage, 'primary')).toBe(primary);
  const theming = radio.locator('iframe[title="theming example"]');
  await theming.scrollIntoViewIfNeeded();
  await expect.poll(() => frameColor(theming, 'primary')).toBe('#006A6A');
  expect(await frameColor(theming, 'surface')).toBe(declared(saved.dark, 'surface'));

  // Persisted: on a new page load the head script applies it before the page renders, frames included.
  await open(page, `${BASE}components/button/`, 1280);
  expect(await page.evaluate(rootColor, 'primary')).toBe(primary);
  await expect.poll(() => firstFrame(page).evaluate(rootColor, 'primary')).toBe(primary);

  // Auto follows the system as it changes.
  await page.evaluate(state => window.__substanceDocsTheme.set({ ...state, mode: 'auto' }), saved);
  expect(await page.evaluate(rootColor, 'primary')).toBe(declared(saved.light, 'primary'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => page.evaluate(rootColor, 'primary')).toBe(primary);
  await expect.poll(() => firstFrame(page).evaluate(rootColor, 'primary')).toBe(primary);
  expect(outside).toEqual([]);
});

// The mode radios carry a roving tabindex (the checked one 0, the others -1) so that a click focuses them in WebKit, as
// material-web.dev's segmented buttons; it must not change the keyboard: the mode group is one Tab stop, at its checked
// mode, in both directions, and the arrow keys move the selection, which applies like a click. While the menu is open the
// rest of the page is inert, so the group is the last stop of the document: where the Tab after it goes is the engine's
// (Chromium and WebKit leave the document, which closes the menu; Firefox need not), so the menu's close path is tested
// with Escape, as material-web.dev's menus close.
test('the theme controls\' mode group is one Tab stop, and the arrow keys move its selection', async ({ context }) => {
  const outside = await serveSite(context);
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, `${BASE}components/button/`, 1280);
  const host = page.locator('page-components-button');
  const changer = host.locator('docs-theme-changer');
  const focused = () => page.evaluate(() => {
    let a = document.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    return a?.matches('input[type=radio]') ? `radio:${a.value}` : a?.id || a?.tagName.toLowerCase();
  });
  // The focused element, deep through shadow roots, for the failure messages: each element of the chain as
  // tag#id.class[role][tabindex], and the last one's scroll extent.
  const focus = () => page.evaluate(() => {
    const chain = [];
    for (let a = document.activeElement; a; a = a.shadowRoot?.activeElement) chain.push(a);
    const name = e => `${e.localName}${e.id ? `#${e.id}` : ''}${[...e.classList].map(c => `.${c}`).join('')}`
      + `${e.getAttribute('role') ? `[role=${e.getAttribute('role')}]` : ''}${e.hasAttribute('tabindex') ? `[tabindex=${e.getAttribute('tabindex')}]` : ''}`;
    return `${chain.map(name).join(' > ')} (scroll ${chain.at(-1)?.scrollHeight}/${chain.at(-1)?.clientHeight})`;
  });
  // Opened from the keyboard, so that the menu has a focused element to give focus back to in every engine.
  const openMenu = async () => {
    await host.locator('#theme-button').focus();
    await page.keyboard.press('Enter');
    await expect(changer).toBeVisible();
  };
  // From the hex field, Tab passes the three sliders, then reaches the mode group at its checked mode.
  const tabToModes = async mode => {
    await changer.locator('#color-input').focus();
    for (const stop of ['hue-slider', 'chroma-slider', 'tone-slider', `radio:${mode}`]) {
      await page.keyboard.press('Tab');
      await expect.poll(focused, { message: `Tab from the hex field reaches ${stop}` }).toBe(stop);
    }
  };

  // Shift+Tab from the checked mode leaves the group back to the tone slider: no mode before it is a stop.
  await openMenu();
  await expect(changer.locator('input[type=radio][value=auto]')).toBeChecked();
  await tabToModes('auto');
  await page.keyboard.press('Shift+Tab');
  await expect.poll(focused, { message: 'Shift+Tab from the checked mode returns to the tone slider' }).toBe('tone-slider');
  await page.keyboard.press('Tab');
  await expect.poll(focused).toBe('radio:auto');

  // The arrow keys move the selection and focus, and the choice is saved and applied.
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.mode, KEY);
  await page.keyboard.press('ArrowRight');
  await expect(changer.locator('input[type=radio][value=light]')).toBeChecked();
  expect(await focused()).toBe('radio:light');
  expect(await saved()).toBe('light');
  await page.keyboard.press('ArrowLeft');
  await expect(changer.locator('input[type=radio][value=auto]')).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(changer.locator('input[type=radio][value=dark]')).toBeChecked();
  expect(await focused()).toBe('radio:dark');
  expect(await saved()).toBe('dark');
  await expect.poll(() => page.evaluate(rootColor, 'surface')).toBe(declared(scheme().dark, 'surface'));

  // Escape closes the menu and gives focus back to its button.
  await page.keyboard.press('Escape');
  await expect(changer).toHaveCount(0);
  await expect.poll(focused, { message: 'Escape gives focus back to the theme button' }).toBe('theme-button');

  // With the first mode checked, on a new page load, the group is still one stop: Tab reaches it at dark, and the Tab
  // after it lands on no other mode (both follow dark), wherever the engine then puts focus.
  await open(page, `${BASE}components/button/`, 1280);
  await openMenu();
  await expect(changer.locator('input[type=radio][value=dark]')).toBeChecked();
  await tabToModes('dark');
  await page.keyboard.press('Tab');
  await expect.poll(focused, { message: 'the Tab after the mode group lands on no other mode' }).not.toMatch(/^radio:(?:auto|light)$/);
  const after = await focused();
  expect(after, `the Tab after the mode group lands on no other mode: ${await focus()}`).not.toMatch(/^radio:(?:auto|light)$/);
  expect(outside).toEqual([]);
});

// The theme menu pressed again while it closes. md-menu, as @material/web 2.5.0's, stays open with its surface not displayed
// (and never dispatches closed) when it is reopened during its close animation (menu.api.spec.mjs, "quirk: reopening a menu
// during its close animation"), so the shell holds such a press until closed and then reopens the menu, and keeps the rest
// of the page inert from the menu's opening to its closed. Each close is held at its start (its animations paused in the
// turn that dispatches closing) while the theme button is pressed, so that the press lands during the close in every
// engine, then the close resumes.
const THEME_PAGE = 'page-components-button';

// Logs the theme menu's four events and each press of the theme button (whether the menu was then closing: closed, its
// close animation held), and holds the next close; window.held resolves to the number of animations held.
const armReopen = page => page.evaluate(tag => {
  const root = document.querySelector(tag).shadowRoot;
  const menu = root.querySelector('md-menu');
  const animations = () => [...menu.shadowRoot.getAnimations(), ...menu.getAnimations({ subtree: true })];
  window.menuLog = [];
  for (const type of ['opening', 'opened', 'closing', 'closed']) menu.addEventListener(type, () => window.menuLog.push(type));
  root.querySelector('#theme-button').addEventListener('click', () => window.menuLog.push(
    `press open=${menu.open} closing=${animations().some(a => a.playState === 'paused')}`), { capture: true });
  window.held = new Promise(resolve => menu.addEventListener('closing', () => queueMicrotask(() => {
    window.heldAnimations = animations().filter(a => a.playState === 'running');
    window.heldAnimations.forEach(a => a.pause());
    resolve(window.heldAnimations.length);
  }), { once: true }));
}, THEME_PAGE);

const releaseClose = page => page.evaluate(() => window.heldAnimations.forEach(a => a.playState === 'paused' && a.play()));

// The theme menu as it is displayed, and which panes of the page are inert.
const themeMenuState = page => page.evaluate(tag => {
  const root = document.querySelector(tag).shadowRoot;
  const menu = root.querySelector('md-menu');
  return { open: menu.open, displayed: getComputedStyle(menu.shadowRoot.querySelector('.menu')).display !== 'none',
    inert: ['.spacer', '.content-pane', '.toc'].filter(s => root.querySelector(s).inert) };
}, THEME_PAGE);

const OPENED = ['press open=false closing=false', 'opening', 'opened'];
const REOPENED = [...OPENED, 'closing', 'press open=false closing=true', 'closed', 'opening', 'opened'];

test('the theme menu pressed again from the keyboard while it closes reopens once closed, displayed, and closes again', async ({ context }) => {
  const outside = await serveSite(context);
  const page = await context.newPage();
  await open(page, `${BASE}components/button/`, 1280);
  const host = page.locator(THEME_PAGE);
  const button = host.locator('#theme-button');
  const changer = host.locator('docs-theme-changer');
  const log = () => page.evaluate(() => window.menuLog);
  await armReopen(page);
  await button.focus();
  await page.keyboard.press('Enter');
  await expect.poll(log).toEqual(OPENED);
  await expect(changer).toBeVisible();
  await expect.poll(() => themeMenuState(page)).toEqual({ open: true, displayed: true, inert: ['.spacer', '.content-pane', '.toc'] });

  // Escape closes the menu and gives focus back to the theme button; Enter there presses it during the close.
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.held), { message: 'the close is held' }).toBeGreaterThan(0);
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(log).toEqual([...OPENED, 'closing', 'press open=false closing=true']);
  expect(await themeMenuState(page), 'inert until closed').toEqual({ open: false, displayed: true, inert: ['.spacer', '.content-pane', '.toc'] });
  await releaseClose(page);
  await expect.poll(log, { message: 'the menu closes, then opens' }).toEqual(REOPENED);
  await expect(changer).toBeVisible();
  expect(await themeMenuState(page)).toEqual({ open: true, displayed: true, inert: ['.spacer', '.content-pane', '.toc'] });

  // A second Escape closes it: the page is no longer inert and focus is back on the theme button.
  await page.keyboard.press('Escape');
  await expect.poll(log).toEqual([...REOPENED, 'closing', 'closed']);
  await expect(changer).toHaveCount(0);
  expect(await themeMenuState(page)).toEqual({ open: false, displayed: false, inert: [] });
  await expect(button).toBeFocused();
  expect(outside).toEqual([]);
});

// The menu closes itself on a press outside it (the shell's open state follows from its events); the theme button pressed
// again with the pointer during that close reopens it once closed, too.
test('the theme menu closed by a press outside it and pressed again while it closes reopens once closed, displayed', async ({ context }) => {
  const outside = await serveSite(context);
  const page = await context.newPage();
  await open(page, `${BASE}components/button/`, 1280);
  const host = page.locator(THEME_PAGE);
  const button = host.locator('#theme-button');
  const changer = host.locator('docs-theme-changer');
  const log = () => page.evaluate(() => window.menuLog);
  await armReopen(page);
  await button.click();
  await expect.poll(log).toEqual(OPENED);
  await expect(changer).toBeVisible();
  await expect.poll(() => themeMenuState(page)).toEqual({ open: true, displayed: true, inert: ['.spacer', '.content-pane', '.toc'] });

  // A press on the (inert) content closes the menu; the theme button is pressed during the close.
  await page.mouse.click(300, 600);
  await expect.poll(() => page.evaluate(() => window.held), { message: 'the close is held' }).toBeGreaterThan(0);
  await button.click();
  await expect.poll(log).toEqual([...OPENED, 'closing', 'press open=false closing=true']);
  expect(await themeMenuState(page), 'inert until closed').toEqual({ open: false, displayed: true, inert: ['.spacer', '.content-pane', '.toc'] });
  await releaseClose(page);
  await expect.poll(log, { message: 'the menu closes, then opens' }).toEqual(REOPENED);
  await expect(changer).toBeVisible();
  expect(await themeMenuState(page)).toEqual({ open: true, displayed: true, inert: ['.spacer', '.content-pane', '.toc'] });

  // Escape closes it: the page is no longer inert and focus is on the theme button, although a press does not focus a
  // button in WebKit (where the menu gives focus back to the element focused when it opened, the page's outlet).
  await page.keyboard.press('Escape');
  await expect.poll(log).toEqual([...REOPENED, 'closing', 'closed']);
  await expect(changer).toHaveCount(0);
  expect(await themeMenuState(page)).toEqual({ open: false, displayed: false, inert: [] });
  await expect(button).toBeFocused();
  expect(outside).toEqual([]);
});

test('the theme script fails safe: tampered storage is ignored, and blocked storage keeps a choice for the page', async ({ context }) => {
  await serveSite(context);
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(key => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(key, JSON.stringify({ seed: '#000000', mode: 'dark', light: 'x}body{display:none', dark: 'x' }));
  }, KEY);
  await open(page, `${BASE}components/switch/`, 1280);
  expect(await page.evaluate(rootColor, 'primary')).toBe(declared(scheme().light, 'primary'));
  expect(await page.evaluate(() => document.getElementById('substance-docs-theme')?.textContent ?? '')).toBe('');
  // A write that throws (site data blocked) still applies the choice to this page.
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); }; });
  await page.evaluate(state => window.__substanceDocsTheme.set(state),
    { seed: '#ECAA2E', mode: 'dark', light: declarations(scheme().light), dark: declarations(scheme().dark) });
  expect(await page.evaluate(rootColor, 'surface')).toBe(declared(scheme().dark, 'surface'));
});

test('the app bar: the site name links home, GitHub links Substance\'s repository, one skip link goes to the main content', async ({ context }) => {
  await serveSite(context);
  const page = await context.newPage();
  await open(page, `${BASE}components/menu/`, 1600);
  const host = page.locator('page-components-menu');
  await expect(host.locator('#home-link')).toHaveText('Substance');
  await expect(host.locator('#home-link')).toHaveAttribute('href', BASE);
  const github = host.getByRole('link', { name: 'GitHub repository', exact: true });
  await expect(github).toHaveAttribute('href', 'https://github.com/charm-ux/substance');
  // GitHub's mark, unmodified: black on the light scheme (tests/site/github-mark.test.mjs pins its bytes).
  await expect(github.locator('svg path')).toHaveCSS('fill', 'rgb(0, 0, 0)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(github.locator('svg path')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  const skip = page.locator('.skip-link');
  await expect(skip).toHaveCount(1);
  await expect(skip).toHaveAttribute('href', '#main-content');
  await expect(skip).not.toHaveAttribute('hidden', '');
  await skip.focus();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.querySelector('page-components-menu').shadowRoot.activeElement?.id))
    .toBe('main-content');
});

test('the home page as material-web.dev\'s: a centred title, code in the description as plain text, the note in primary at the text\'s weight', async ({ context }) => {
  await serveSite(context);
  const page = await context.newPage();
  await open(page, BASE, 1280);
  const host = page.locator('page-home');
  await expect(host.locator('h1')).toHaveText('Substance');
  await expect(host.locator('h1')).toHaveCSS('text-align', 'center');
  const code = host.locator('.subtitle code').first();
  await expect(code).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(code).toHaveCSS('padding-top', '0px');
  const note = host.locator('.note');
  await expect(note).toHaveCSS('font-weight', '400');
  expect(await note.evaluate(el => getComputedStyle(el).color)).toBe(await host.locator('h1').evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--md-sys-color-primary)';
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }));
});
