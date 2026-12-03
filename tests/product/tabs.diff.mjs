// md-tabs, md-primary-tab and md-secondary-tab as the differential specs see them: their entry modules in each library,
// the parts whose computed styles the token diff compares, the states they are rendered in, their public tokens, and the
// examples of their docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/tabs.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'tabs';

export const entries = {
  material: [`${MATERIAL}tabs/tabs.js`, `${MATERIAL}tabs/primary-tab.js`, `${MATERIAL}tabs/secondary-tab.js`],
  substance: substanceUrl(['tabs/tabs', 'tabs/primary-tab', 'tabs/secondary-tab']),
};

// The examples also use <md-icon>, which both libraries have: each page loads its own library's.
export const exampleEntries = {
  material: [...entries.material, `${MATERIAL}icon/icon.js`],
  substance: [...entries.substance, substanceUrl('icon/icon')],
};

// An icon for the icon slot (any element works; the docs use <md-icon>).
export const ICON = '<svg slot="icon" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

// The parts of a tab: the host (typography, label colour, padding), the .button wrapper and its ::before (the container
// colour and shape), the .content box (height, stacking), the indicator, both shadow slots, the slotted icon, the focus
// ring, the elevation's two shadows and the ripple's hover and pressed layers.
const TAB_PARTS = {
  host: {},
  button: { shadow: '.button' },
  container: { shadow: '.button', pseudo: '::before' },
  content: { shadow: '.content' },
  indicator: { shadow: '.indicator' },
  'icon slot': { shadow: 'slot[name=icon]' },
  'default slot': { shadow: 'slot:not([name])' },
  icon: { light: '[slot=icon]' },
  'focus-ring': { shadow: 'md-focus-ring' },
  'shadow key': { shadow: ['md-elevation', '.shadow'], pseudo: '::before' },
  'shadow ambient': { shadow: ['md-elevation', '.shadow'], pseudo: '::after' },
  'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
  'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
};

// Every state the tab styles distinguish: a label, an icon with a label (stacked in a primary tab), an icon alone (with
// white space around it, as the docs write it: a tab with no default-slot node at all is not icon-only, a quirk the API
// spec covers), each at rest and active; a primary tab's inline icon; an active icon with a label in a right-to-left tab; and an icon with a
// label hovered, keyboard-focused and pressed, inactive and active.
function tabStates(tag, { inline = false } = {}) {
  const tab = (attributes = '', content = `${ICON}Video`) => `<${tag}${attributes}>${content}</${tag}>`;
  return {
    label: { markup: tab('', 'Video') },
    'label active': { markup: tab(' active', 'Video') },
    icon: { markup: tab() },
    'icon active': { markup: tab(' active') },
    'icon only': { markup: tab('', ` ${ICON} `) },
    'icon only active': { markup: tab(' active', ` ${ICON} `) },
    ...(inline ? { 'inline icon': { markup: tab(' inline-icon') } } : {}),
    'icon active rtl': { markup: tab(' active'), dir: 'rtl' },
    hover: { markup: tab(), interact: 'hover' },
    focus: { markup: tab(), interact: 'focus' },
    press: { markup: tab(), interact: 'press' },
    'active hover': { markup: tab(' active'), interact: 'hover' },
    'active focus': { markup: tab(' active'), interact: 'focus' },
    'active press': { markup: tab(' active'), interact: 'press' },
  };
}

export const components = {
  'primary-tab': {
    tag: 'md-primary-tab',
    entries: { reference: entries.material[1], candidate: entries.substance[1] },
    parts: TAB_PARTS,
    states: tabStates('md-primary-tab', { inline: true }),
  },
  'secondary-tab': {
    tag: 'md-secondary-tab',
    entries: { reference: entries.material[2], candidate: entries.substance[2] },
    parts: TAB_PARTS,
    states: tabStates('md-secondary-tab'),
  },
  // md-tabs reads no token of its own: its styles are compared with none set. The host (the scroller), the .tabs row,
  // its slot and the divider under the tabs; a bar of primary tabs, one of secondary tabs, and a bar too narrow for its
  // tabs (it scrolls).
  tabs: {
    tag: 'md-tabs',
    entries: { reference: entries.material[0], candidate: entries.substance[0] },
    parts: {
      host: {},
      row: { shadow: '.tabs' },
      slot: { shadow: 'slot' },
      divider: { shadow: 'md-divider' },
    },
    states: {
      primary: { markup: '<md-tabs><md-primary-tab>Video</md-primary-tab><md-primary-tab active>Photos</md-primary-tab></md-tabs>' },
      secondary: { markup: '<md-tabs><md-secondary-tab>Birds</md-secondary-tab><md-secondary-tab>Cats</md-secondary-tab></md-tabs>' },
      overflow: { markup: `<md-tabs style="width: 120px">${['One', 'Two', 'Three', 'Four'].map(l => `<md-primary-tab>${l}</md-primary-tab>`).join('')}</md-tabs>` },
    },
  },
};

// The tabs with tokens; md-tabs reads none.
export const TAB_KEYS = ['primary-tab', 'secondary-tab'];

// The public tokens each tab reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(TAB_KEYS.map(k => [k, tokensFromInventory(k)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family, a
// list of radii, a secondary tab's empty active icon colours) or whose numeric probe would be invalid for the property
// (a font weight, a unitless radius).
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-medium$/.test(token)) return '700';
  if (/-active-indicator-shape$/.test(token)) return '5px';
  if (/^--md-secondary-tab-active-(?:focus|hover|pressed)-icon-color$/.test(token)) return 'rgb(1, 2, 3)';
  return null;
}

// The states in which a tab token has a visible effect, by what it styles; a token no rule names shows in every state
// (the container, shape, indicator, elevation and typography tokens: those parts are always rendered, the indicator
// hidden by its opacity on an inactive tab). Every other state is listed in `noEffect` with the first state that shows
// the token, and the token diff proves both: that the token changes nothing in a listed state and something in every
// other one.
const REST = ['label', 'icon', 'icon only', 'inline icon'];
const ACTIVE_REST = ['label active', 'icon active', 'icon only active', 'icon active rtl'];
const ICON_STATES = s => s !== 'label' && s !== 'label active';
const INACTIVE = [...REST, 'hover', 'focus', 'press'];
const ACTIVE = [...ACTIVE_REST, 'active hover', 'active focus', 'active press'];
// A primary tab with an icon and a label stacks them in the taller container.
const STACKED = ['icon', 'icon active', 'icon active rtl', 'hover', 'focus', 'press', 'active hover', 'active focus', 'active press'];

function shownRules(key) {
  const primary = key === 'primary-tab';
  const states = Object.keys(components[key].states);
  const icon = states.filter(ICON_STATES);
  return [
    // The label colour: :hover, :focus and :active (in that order, each winning over the one before) replace the colour
    // at rest, and an active tab has its own four.
    [/-tab-label-text-color$/, REST],
    [/-tab-hover-label-text-color$/, ['hover']],
    [/-tab-focus-label-text-color$/, ['focus']],
    [/-tab-pressed-label-text-color$/, ['press']],
    [/-tab-active-label-text-color$/, ACTIVE_REST],
    [/-tab-active-hover-label-text-color$/, ['active hover']],
    [/-tab-active-focus-label-text-color$/, ['active focus']],
    [/-tab-active-pressed-label-text-color$/, ['active press']],
    // The icon colours, likewise, where there is an icon.
    [/-tab-icon-color$/, REST.filter(ICON_STATES)],
    [/-tab-hover-icon-color$/, ['hover']],
    [/-tab-focus-icon-color$/, ['focus']],
    [/-tab-pressed-icon-color$/, ['press']],
    [/-tab-active-icon-color$/, ACTIVE_REST.filter(ICON_STATES)],
    [/-tab-active-hover-icon-color$/, ['active hover']],
    [/-tab-active-focus-icon-color$/, ['active focus']],
    [/-tab-active-pressed-icon-color$/, ['active press']],
    [/-tab-icon-size$/, icon],
    // The ripple's layer colours are always painted, an active tab's from the active tokens; a layer's opacity shows
    // while hovered (a pressed tab is hovered too) or pressed.
    [/-tab-(?:hover|pressed)-state-layer-color$/, INACTIVE],
    [/-tab-active-(?:hover|pressed)-state-layer-color$/, ACTIVE],
    [/-tab-hover-state-layer-opacity$/, ['hover', 'press']],
    [/-tab-pressed-state-layer-opacity$/, ['press']],
    [/-tab-active-hover-state-layer-opacity$/, ['active hover', 'active press']],
    [/-tab-active-pressed-state-layer-opacity$/, ['active press']],
    // A primary tab's stacked icon and label take their own container height.
    ...(primary ? [
      [/-tab-container-height$/, states.filter(s => !STACKED.includes(s))],
      [/-with-icon-and-label-text-container-height$/, STACKED],
    ] : []),
    // The system colours, through the tokens above: on-surface-variant is the colour at rest; on-surface the hover,
    // focus and pressed colours and the layers of an inactive tab (and of an active secondary tab, whose active colours
    // are on-surface too); primary the indicator, always rendered.
    [/^--md-sys-color-on-surface-variant$/, REST],
    ...(primary ? [[/^--md-sys-color-on-surface$/, INACTIVE]] : []),
  ].map(([pattern, shows]) => [pattern, shows.filter(s => states.includes(s))]);
}

export function shownIn(key, token) {
  if (!TAB_KEYS.includes(key)) return null;
  return shownRules(key).find(([pattern]) => pattern.test(token))?.[1] ?? null;
}

// Tokens with no visible effect in a state, each with the state that shows it (see `shownIn`).
export const noEffect = Object.fromEntries(TAB_KEYS.map(k => {
  const out = {};
  for (const token of tokens[k].keys()) {
    const shows = shownIn(k, token);
    if (!shows) continue;
    for (const state of Object.keys(components[k].states)) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return [k, out];
}));

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/tabs.ts).
export { examples } from '../../packages/docs/src/examples/tabs.ts';
