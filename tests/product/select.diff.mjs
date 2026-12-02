// md-filled-select, md-outlined-select and md-select-option as the differential specs see them: their entry modules in
// each library, the parts whose computed styles the token diff compares, the states they are rendered in, their public
// tokens, and the examples of their docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/select.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same modules.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'select';

export const VARIANTS = ['filled', 'outlined'];

// The filled select, the outlined select and the option, in that order.
export const entries = {
  material: [`${MATERIAL}select/filled-select.js`, `${MATERIAL}select/outlined-select.js`, `${MATERIAL}select/select-option.js`],
  substance: [substanceUrl('select/filled-select'), substanceUrl('select/outlined-select'),
    substanceUrl('select/select-option')],
};

// A leading icon (any element works; the docs page uses <md-icon>).
const LEADING = '<span slot="leading-icon">L</span>';
const option = (attributes, headline) => `<md-select-option${attributes}><div slot="headline">${headline}</div></md-select-option>`;
const OPTIONS = '<md-select-option aria-label="blank"></md-select-option>' + option(' value="apple"', 'Apple')
  + option(' value="apricot"', 'Apricot');
const SELECTED = '<md-select-option aria-label="blank"></md-select-option>' + option(' selected value="apple"', 'Apple')
  + option(' value="apricot"', 'Apricot');

// A 256px select with a label and supporting text; `populated` selects an option, `icon` adds a leading icon. Each sits
// 8px from the stage's corner so the pointer the harness parks at (0, 0) between states never hovers it. The menu stays
// closed in every state (the token diff reads the select's own rendering; the menu and its options are md-menu's and
// md-select-option's).
const select = (tag, { attributes = '', populated = false, icon = false, label = true } = {}) =>
  `<div style="padding: 8px"><${tag} style="width: 256px"${label ? ' label="Label"' : ''} supporting-text="Supporting"`
  + `${icon ? ' has-leading-icon' : ''}${attributes}>${icon ? LEADING : ''}${populated ? SELECTED : OPTIONS}</${tag}></div>`;

// Every state the select styles distinguish: resting (the resting label shows), populated (the floating label and the
// selected option's text show), keyboard-focused, with a leading icon in both directions, hovered, disabled (empty and
// populated), in error (at rest, hovered and focused) and without a label. The interaction and error states carry a
// leading icon, so its colours are seen too; the trailing icon (the arrow) is in every state.
const states = tag => ({
  default: { markup: select(tag) },
  populated: { markup: select(tag, { populated: true }) },
  focused: { markup: select(tag, { icon: true }), interact: 'focus' },
  icon: { markup: select(tag, { icon: true }) },
  'icon rtl': { markup: select(tag, { icon: true }), dir: 'rtl' },
  hover: { markup: select(tag, { icon: true }), interact: 'hover' },
  disabled: { markup: select(tag, { attributes: ' disabled', icon: true }) },
  'disabled populated': { markup: select(tag, { attributes: ' disabled', populated: true }) },
  error: { markup: select(tag, { attributes: ' error error-text="Error"', icon: true }) },
  'error hover': { markup: select(tag, { attributes: ' error error-text="Error"', icon: true }), interact: 'hover' },
  'error focused': { markup: select(tag, { attributes: ' error error-text="Error"', icon: true }), interact: 'focus' },
  'no label': { markup: select(tag, { label: false, populated: true }) },
});

// The parts whose computed styles are compared: the host and its wrapper, the field it renders (its host and, in its
// shadow root, its boxes, both labels, the content and the supporting text, and per variant the filled background,
// state layer and active indicator or the outlined outline pieces), the selected text, the icon wrappers, the arrow and
// the slotted icon. Without a label the outline's notch is not displayed, so its label holder is compared only with one.
const OUTLINE_PIECES = ['outline-start', 'outline-end', 'outline-panel-inactive', 'outline-panel-active'];
const inField = selector => ({ shadow: ['.field', selector] });
const selectParts = variant => ({
  host: {},
  select: { shadow: '.select' },
  field: { shadow: '.field' },
  container: inField('.container'),
  'label-wrapper': inField('.label-wrapper'),
  'resting label': inField('.label.resting'),
  'floating label': inField('.label.floating'),
  content: inField('.content'),
  start: inField('.start'),
  end: inField('.end'),
  'supporting-text': inField('.supporting-text'),
  label: { shadow: '#label' },
  'leading icon': { shadow: '.icon.leading' },
  'trailing icon': { shadow: '.icon.trailing' },
  arrow: { shadow: '.icon.trailing svg' },
  'arrow down': { shadow: '.icon.trailing .down' },
  'leading content': { light: '[slot=leading-icon]' },
  ...(variant === 'filled'
    ? {
      background: inField('.background'),
      'state-layer': inField('.state-layer'),
      indicator: inField('.active-indicator'),
      'indicator before': { ...inField('.active-indicator'), pseudo: '::before' },
      'indicator after': { ...inField('.active-indicator'), pseudo: '::after' },
    }
    : {
      outline: inField('.outline'),
      'outline-label': inField('.field:not(.no-label) .outline-label'),
      ...Object.fromEntries(OUTLINE_PIECES.flatMap(p => [
        [p, inField(`.${p}`)],
        [`${p} before`, { ...inField(`.${p}`), pseudo: '::before' }],
        [`${p} after`, { ...inField(`.${p}`), pseudo: '::after' }],
      ])),
    }),
});

// An icon for the option's start and end slots.
const svg = slot => `<svg slot="${slot}" width="24" height="24" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>`;
// Every slot an option has: overline, headline, supporting text, trailing supporting text, and leading and trailing icons.
const FULL = '<div slot="overline">Overline</div><div slot="headline">Headline</div>'
  + '<div slot="supporting-text">Supporting text</div><div slot="trailing-supporting-text">100+</div>'
  + `${svg('start')}${svg('end')}`;
const item = (attributes = '', content = FULL) => `<md-select-option${attributes}>${content}</md-select-option>`;

export const components = {
  ...Object.fromEntries(VARIANTS.map((v, i) => {
    const tag = `md-${v}-select`;
    return [`${v}-select`, {
      tag,
      entries: { reference: entries.material[i], candidate: entries.substance[i] },
      parts: selectParts(v),
      states: states(tag),
    }];
  })),
  'select-option': {
    tag: 'md-select-option',
    entries: { reference: entries.material[2], candidate: entries.substance[2] },
    // The host, the root li, the md-item layout element (the labs element the option renders) and its own slots, the
    // option's text slots, each slotted line and icon, the focus ring and the ripple's hover and pressed layers.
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
    // Every state the option styles distinguish: a one-line option; an option with every slot (multiline), in both
    // directions; selected; disabled; and an option hovered, keyboard-focused and pressed.
    states: {
      'one-line': { markup: item('', 'Label') },
      full: { markup: item() },
      'full rtl': { markup: item(), dir: 'rtl' },
      selected: { markup: item(' selected') },
      disabled: { markup: item(' disabled') },
      hover: { markup: item(), interact: 'hover' },
      focus: { markup: item(), interact: 'focus' },
      press: { markup: item(), interact: 'press' },
    },
  },
};

export const KEYS = Object.keys(components);

// The public tokens each tag reads, with their fallbacks, from the token inventory (inventory/tokens.json).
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

// Quirks: the select forwards its focus and error-focus supporting-text colours to the field it renders, whose styles read
// them under a `.focus` class the field never renders (its class is `focused`), and it forwards its disabled input-text
// opacity to the field, whose styles never read it (the selected text is the select's own `#label`, not the field's
// input), so these tokens change nothing in any state, in @material/web as in Substance. The token diff proves both:
// equal to @material/web, and no effect anywhere.
export const NEVER_SHOWN = new Set(VARIANTS.flatMap(v => [
  `--md-${v}-select-text-field-focus-supporting-text-color`,
  `--md-${v}-select-text-field-error-focus-supporting-text-color`,
  `--md-${v}-select-text-field-disabled-input-text-opacity`,
]));

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance); a token no rule names shows in every state. Every other state is listed in `noEffect` with
// the first state that shows the token, and the token diff proves both: that the token changes nothing in a listed state
// and something in every other one.
const ALL = Object.keys(states('x'));
const not = (...out) => ALL.filter(s => !out.includes(s));
const DISABLED = ['disabled', 'disabled populated'];
const ERROR = ['error', 'error hover', 'error focused'];
// The states with a leading icon.
const ICON = ['focused', 'icon', 'icon rtl', 'hover', 'disabled', ...ERROR];
// At rest: neither focused, hovered, disabled nor in error (each has its own colours).
const REST = not('focused', 'hover', ...DISABLED, ...ERROR);
const SELECT_SHOWN_IN = [
  // System colours, by what they colour by default (before the rules below, which their names would match too).
  [/^--md-sys-color-error$/, ERROR],
  [/^--md-sys-color-on-error-container$/, ['error hover']],
  [/^--md-sys-color-on-surface-variant$/, not(...DISABLED)],
  [/^--md-sys-color-surface-container-highest$/, not(...DISABLED)],
  [/^--md-sys-color-outline$/, REST],
  // Quirk (see NEVER_SHOWN): the focus supporting-text colours show nowhere, so the focused select keeps the resting
  // supporting-text colour, and the focused select in error the error one.
  [/-select-text-field-supporting-text-color$/, [...REST, 'focused']],
  [/-select-text-field-error-supporting-text-color$/, ['error', 'error focused']],
  // Disabled colours and opacities.
  [/-disabled-/, DISABLED],
  // The filled error active indicator: its focus line (drawn but transparent at rest) takes the error focus colour in
  // every error state; its resting line is replaced while hovered.
  [/-error-focus-active-indicator-color$/, ERROR],
  [/-error-active-indicator-color$/, ['error', 'error focused']],
  // Error, hover and focus colours, each in its own state; the hover active indicator and outline width also in error.
  [/-error-hover-/, ['error hover']],
  [/-error-focus-/, ['error focused']],
  [/-error-/, ['error']],
  [/-hover-active-indicator-height$|-hover-outline-width$/, ['hover', 'error hover']],
  [/-hover-/, ['hover']],
  // The focus line's thickness: the filled focus line and the outlined outline's focus borders are laid out in every
  // state (transparent unless focused); the filled focus line takes the focus colour everywhere but in error.
  [/-focus-active-indicator-height$|-focus-outline-width$/, ALL],
  [/-focus-active-indicator-color$/, not(...ERROR)],
  [/-focus-/, ['focused']],
  // The resting active indicator or outline: its colour is replaced while focused only by the (filled) focus line drawn
  // over it, and its thickness while hovered and disabled.
  [/-text-field-active-indicator-color$/, [...REST, 'focused']],
  [/-text-field-active-indicator-height$|-text-field-outline-width$/, not('hover', 'error hover', ...DISABLED)],
  // The filled container is replaced while disabled.
  [/-text-field-container-color$/, not(...DISABLED)],
  // Resting colours: the label's only where there is one.
  [/-text-field-label-text-color$/, REST.filter(s => s !== 'no label')],
  [/-text-field-(?:input-text|leading-icon|trailing-icon|outline)-color$/, REST],
  // The label's typography shows wherever there is a label.
  [/-label-text-/, not('no label')],
  // The leading icon's size, wherever there is one.
  [/-leading-icon-size$/, ICON],
];
// What differs between the variants: the filled select's focus line takes the primary colour in every state but in
// error; the outlined select draws its focus outline only while focused.
const SELECT_BY_VARIANT = {
  filled: [[/^--md-sys-color-primary$/, not(...ERROR)]],
  outlined: [[/^--md-sys-color-primary$/, ['focused']]],
};

const OPTION_STATES = Object.keys(components['select-option'].states);
const OPTION_SHOWN_IN = [
  [/-disabled-opacity$/, ['disabled']],
  // The hover layer's opacity shows while hovered, and a pressed option is hovered too; the pressed layer's while pressed.
  [/-hover-state-layer-opacity$/, ['hover', 'press']],
  [/-pressed-state-layer-opacity$/, ['press']],
  // The selected colours apply to a selected option only; a selected option's background is the selected colour, so the
  // unselected container colour shows in every other state.
  [/-selected-(?:container|label-text)-color$|secondary-container$/, ['selected']],
  [/-item-container-color$/, OPTION_STATES.filter(s => s !== 'selected')],
  [/-one-line-container-height$/, ['one-line']],
  [/-two-line-container-height$/, OPTION_STATES.filter(s => s !== 'one-line')],
];

export function shownIn(key, token) {
  if (NEVER_SHOWN.has(token)) return null;
  const rules = key === 'select-option' ? OPTION_SHOWN_IN : [...SELECT_BY_VARIANT[key.replace('-select', '')], ...SELECT_SHOWN_IN];
  return rules.find(([pattern]) => pattern.test(token))?.[1] ?? null;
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/select.ts).
export { examples } from '../../packages/docs/src/examples/select.ts';
