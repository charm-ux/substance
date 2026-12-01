// md-list and md-list-item as the differential specs see them: their entry modules in each library, the parts whose
// computed styles the token diff compares, the states they are rendered in, their public tokens, and the examples of their
// docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/list.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, SUBSTANCE } from './support/fixtures.mjs';

export const PAGE = 'list';

export const entries = {
  material: [`${MATERIAL}list/list.js`, `${MATERIAL}list/list-item.js`],
  substance: [`${SUBSTANCE}list/list.js`, `${SUBSTANCE}list/list-item.js`],
};

// The examples also use <md-divider>, which both libraries have, and <md-icon>, which Substance does not have yet: the
// visual diff loads @material/web's md-icon in both pages, so the icons render the same and only the list differs.
export const exampleEntries = {
  material: [...entries.material, `${MATERIAL}divider/divider.js`, `${MATERIAL}icon/icon.js`],
  substance: [...entries.substance, `${SUBSTANCE}divider/divider.js`, `${MATERIAL}icon/icon.js`],
};

// An icon for the start and end slots (any element works; the docs use <md-icon>, <svg> and <img>).
const svg = slot => `<svg slot="${slot}" width="24" height="24" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>`;
// Every slot an item has: overline, headline, supporting text, trailing supporting text, and leading and trailing icons.
const FULL = '<div slot="overline">Overline</div><div slot="headline">Headline</div>'
  + '<div slot="supporting-text">Supporting text</div><div slot="trailing-supporting-text">100+</div>'
  + `${svg('start')}${svg('end')}`;
const item = (attributes = '', content = FULL) => `<md-list-item${attributes}>${content}</md-list-item>`;

export const components = {
  list: {
    tag: 'md-list',
    entries: { reference: entries.material[0], candidate: entries.substance[0] },
    // The host is the whole list: its colour, padding and layout.
    parts: { host: {} },
    states: {
      empty: { markup: '<md-list></md-list>' },
      items: { markup: `<md-list>${item()}${item(' type="button"')}</md-list>` },
    },
  },
  'list-item': {
    tag: 'md-list-item',
    entries: { reference: entries.material[1], candidate: entries.substance[1] },
    // The host (shape, gap), the root element (#item: an li, button or a), the md-item layout element (the labs element
    // the item renders: its host carries the label typography, height and padding; its own sheet lays out its container,
    // icon and text slots), the item's text slots, each slotted line and icon, the focus ring and the ripple's hover and
    // pressed layers.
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
    // Every state the item styles distinguish: a one-line text item; an item with every slot (multiline), in both
    // directions; the button and link types; disabled as a button, a text item and a link (quirk: a disabled link is not
    // dimmed, its root not disabled); and a button item hovered, keyboard-focused and pressed.
    states: {
      'one-line': { markup: item('', 'Label') },
      full: { markup: item() },
      'full rtl': { markup: item(), dir: 'rtl' },
      button: { markup: item(' type="button"') },
      link: { markup: item(' type="link" href="#"') },
      disabled: { markup: item(' type="button" disabled') },
      'disabled text': { markup: item(' disabled') },
      'disabled link': { markup: item(' type="link" href="#" disabled') },
      hover: { markup: item(' type="button"'), interact: 'hover' },
      focus: { markup: item(' type="button"'), interact: 'focus' },
      press: { markup: item(' type="button"'), interact: 'press' },
    },
  },
};

export const KEYS = Object.keys(components);

// The public tokens each tag reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(KEYS.map(k => [k, tokensFromInventory(k)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-(?:medium|regular)$/.test(token)) return '700';
  return null;
}

// The states in which a list item token has a visible effect, by what it styles; a token no rule names shows in every
// state (the colours and typography of the text and icon slots, which the shadow root always has, and the spacing).
// Every other state is listed in `noEffect` with the first state that shows the token, and the token diff proves both:
// that the token changes nothing in a listed state and something in every other one.
const ITEM_STATES = Object.keys(components['list-item'].states);
const FULL_STATES = ITEM_STATES.filter(s => s !== 'one-line');
// The states that render a ripple: the interactive types.
const INTERACTIVE = ['button', 'link', 'disabled', 'disabled link', 'hover', 'focus', 'press'];
const SHOWN_IN = [
  // A disabled item is dimmed, unless it is a link.
  [/-disabled-opacity$/, ['disabled', 'disabled text']],
  // The hover layer's opacity shows while hovered, and a pressed item is hovered too; the pressed layer's while pressed.
  [/-hover-state-layer-opacity$/, ['hover', 'press']],
  [/-pressed-state-layer-opacity$/, ['press']],
  // The layer colours paint the ripple, which only the interactive types render.
  [/-(?:hover|pressed)-state-layer-color$/, INTERACTIVE],
  // A one-line item's minimum height; an item with more than one line of text takes the two-line height.
  [/-one-line-container-height$/, ['one-line']],
  [/-two-line-container-height$/, FULL_STATES],
];

export function shownIn(key, token) {
  if (key === 'list') return null;
  return SHOWN_IN.find(([pattern]) => pattern.test(token))?.[1] ?? null;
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/list.ts).
export { examples } from '../../packages/docs/src/examples/list.ts';
