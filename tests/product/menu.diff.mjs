// md-menu, md-menu-item and md-sub-menu as the differential specs see them: their entry modules in each library, the
// parts whose computed styles the token diff compares, the states they are rendered in, their public tokens, and the
// examples of their docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/menu.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, SUBSTANCE } from './support/fixtures.mjs';

export const PAGE = 'menu';

export const entries = {
  material: [`${MATERIAL}menu/menu.js`, `${MATERIAL}menu/menu-item.js`, `${MATERIAL}menu/sub-menu.js`],
  substance: [`${SUBSTANCE}menu/menu.js`, `${SUBSTANCE}menu/menu-item.js`, `${SUBSTANCE}menu/sub-menu.js`],
};

// The examples also use <md-filled-button>, <md-divider> and <md-icon>, which both libraries have (each page loads its
// own library's), and <md-filled-text-field>, which Substance does not have yet: the visual diff loads @material/web's
// md-filled-text-field in both pages, so it renders the same and only the menu differs. (Substance's field modules are
// not loaded, so @material/web's text field defines its own md-filled-field in both pages.)
export const exampleEntries = {
  material: [...entries.material, `${MATERIAL}button/filled-button.js`, `${MATERIAL}divider/divider.js`,
    `${MATERIAL}icon/icon.js`, `${MATERIAL}textfield/filled-text-field.js`],
  substance: [...entries.substance, `${SUBSTANCE}button/filled-button.js`, `${SUBSTANCE}divider/divider.js`,
    `${SUBSTANCE}icon/icon.js`, `${MATERIAL}textfield/filled-text-field.js`],
};

// An icon for the start and end slots.
const svg = slot => `<svg slot="${slot}" width="24" height="24" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>`;
// Every slot an item has: overline, headline, supporting text, trailing supporting text, and leading and trailing icons.
const FULL = '<div slot="overline">Overline</div><div slot="headline">Headline</div>'
  + '<div slot="supporting-text">Supporting text</div><div slot="trailing-supporting-text">100+</div>'
  + `${svg('start')}${svg('end')}`;
const item = (attributes = '', content = FULL) => `<md-menu-item${attributes}>${content}</md-menu-item>`;
const ITEMS = `${item('', '<div slot="headline">Apple</div>')}${item(' selected', '<div slot="headline">Banana</div>')}`
  + item(' disabled', '<div slot="headline">Cucumber</div>');
const ANCHOR = '<button id="anchor">Anchor</button>';
const OPEN = 'open quick default-focus="none"';

export const components = {
  menu: {
    tag: 'md-menu',
    entries: { reference: entries.material[0], candidate: entries.substance[0] },
    // The host (display: contents), the positioned surface, the elevation and its shadow layers, the scrolling items
    // container and its padding, and the slot.
    parts: {
      host: {},
      surface: { shadow: '.menu' },
      elevation: { shadow: 'md-elevation' },
      'elevation shadow before': { shadow: ['md-elevation', '.shadow'], pseudo: '::before' },
      'elevation shadow after': { shadow: ['md-elevation', '.shadow'], pseudo: '::after' },
      items: { shadow: '.items' },
      'item padding': { shadow: '.item-padding' },
      slot: { shadow: 'slot' },
    },
    // Closed (the surface is not displayed) and open below its anchor (a menu without one is not displayed), absolutely
    // positioned (the default), in both directions, and fixed. Opened without its animation (`quick`) and without
    // moving focus (`default-focus="none"`), so the styles are read at rest.
    states: {
      closed: { markup: `${ANCHOR}<md-menu anchor="anchor">${ITEMS}</md-menu>` },
      open: { markup: `${ANCHOR}<md-menu anchor="anchor" ${OPEN}>${ITEMS}</md-menu>` },
      'open rtl': { markup: `${ANCHOR}<md-menu anchor="anchor" ${OPEN}>${ITEMS}</md-menu>`, dir: 'rtl' },
      'open fixed': { markup: `${ANCHOR}<md-menu anchor="anchor" ${OPEN} positioning="fixed">${ITEMS}</md-menu>` },
    },
  },
  'menu-item': {
    tag: 'md-menu-item',
    entries: { reference: entries.material[1], candidate: entries.substance[1] },
    // The host, the root element (#item: an li, a button or an a), the md-item layout element (the labs element the
    // item renders) and its own slots, the item's text slots, each slotted line and icon, the focus ring and the
    // ripple's hover and pressed layers.
    parts: {
      host: {},
      item: { shadow: '#item' },
      layout: { shadow: 'md-item' },
      'layout container slot': { shadow: ['md-item', 'slot[name=container]'] },
      'layout start slot': { shadow: ['md-item', 'slot[name=start]'] },
      'layout text': { shadow: ['md-item', '.text'] },
      'layout default slot': { shadow: ['md-item', '.default-slot'] },
      'layout headline slot': { shadow: ['md-item', 'slot[name=headline]'] },
      'layout trailing-supporting-text slot': { shadow: ['md-item', 'slot[name=trailing-supporting-text]'] },
      'layout end slot': { shadow: ['md-item', 'slot[name=end]'] },
      'headline slot': { shadow: 'slot[name=headline]' },
      'supporting-text slot': { shadow: 'slot[name=supporting-text]' },
      'trailing-supporting-text slot': { shadow: 'slot[name=trailing-supporting-text]' },
      'start slot': { shadow: 'slot[name=start]' },
      'end slot': { shadow: 'slot[name=end]' },
      overline: { light: '[slot=overline]' },
      headline: { light: '[slot=headline]' },
      'supporting-text': { light: '[slot=supporting-text]' },
      'trailing-supporting-text': { light: '[slot=trailing-supporting-text]' },
      start: { light: '[slot=start]' },
      end: { light: '[slot=end]' },
      'focus-ring': { shadow: 'md-focus-ring' },
      'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
      'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
    },
    // Every state the item styles distinguish: a one-line item; an item with every slot (multiline), in both
    // directions; the link and option types; selected; disabled; and an item hovered, keyboard-focused and pressed.
    states: {
      'one-line': { markup: item('', 'Label') },
      full: { markup: item() },
      'full rtl': { markup: item(), dir: 'rtl' },
      link: { markup: item(' type="link" href="#"') },
      option: { markup: item(' type="option"') },
      selected: { markup: item(' selected') },
      disabled: { markup: item(' disabled') },
      hover: { markup: item(), interact: 'hover' },
      focus: { markup: item(), interact: 'focus' },
      press: { markup: item(), interact: 'press' },
    },
  },
};

export const KEYS = Object.keys(components);

// The public tokens each tag reads, with their fallbacks, from the token inventory (inventory/tokens.json). md-sub-menu
// reads none (the inventory lists no token for it).
export const tokens = Object.fromEntries(KEYS.map(k => [k, tokensFromInventory(k)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  // Its fallback is transparent.
  if (token === '--md-menu-item-container-color') return 'rgb(1, 2, 3)';
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-(?:medium|regular)$/.test(token)) return '700';
  return null;
}

// The states in which a token has a visible effect, by what it styles; a token no rule names shows in every state.
// Every other state is listed in `noEffect` with the first state that shows the token, and the token diff proves both:
// that the token changes nothing in a listed state and something in every other one.
const ITEM_STATES = Object.keys(components['menu-item'].states);
const FULL_STATES = ITEM_STATES.filter(s => s !== 'one-line');
const SHOWN_IN = {
  menu: [],
  'menu-item': [
    [/-disabled-opacity$/, ['disabled']],
    // The hover layer's opacity shows while hovered, and a pressed item is hovered too; the pressed layer's while pressed.
    [/-hover-state-layer-opacity$/, ['hover', 'press']],
    [/-pressed-state-layer-opacity$/, ['press']],
    // The selected colours apply to a selected item only; a selected item's background is the selected colour, so the
    // unselected container colour shows in every other state.
    [/-selected-(?:container|label-text)-color$|secondary-container$/, ['selected']],
    [/-item-container-color$/, ITEM_STATES.filter(s => s !== 'selected')],
    [/-one-line-container-height$/, ['one-line']],
    [/-two-line-container-height$/, FULL_STATES],
  ],
};

export function shownIn(key, token) {
  return SHOWN_IN[key].find(([pattern]) => pattern.test(token))?.[1] ?? null;
}

// Tokens with no visible effect in a state, each with the state that shows it (see `shownIn`).
export const noEffect = Object.fromEntries(KEYS.map(k => {
  const out = {};
  for (const token of tokens[k].keys()) {
    const shows = shownIn(k, token);
    if (!shows) continue;
    for (const state of Object.keys(components[k].states)) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return [k, out];
}));

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/menu.ts).
export { examples } from '../../packages/docs/src/examples/menu.ts';
