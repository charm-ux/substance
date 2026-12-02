// The two field tags as the differential specs see them: their entry modules in each library, the parts whose computed
// styles the token diff compares, the states they are rendered in, their public tokens, and the examples of the field
// docs page.
//
// @material/web 2.5.0 (Apache-2.0, Copyright Google LLC) has no docs page for the field; the examples follow its catalog
// stories (field/demo/stories.ts), and the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'field';

export const VARIANTS = ['filled', 'outlined'];

export const entries = {
  material: VARIANTS.map(v => `${MATERIAL}field/${v}-field.js`),
  substance: substanceUrl(['field/filled-field', 'field/outlined-field']),
};

// Leading and trailing content (any element works; the catalog uses <md-icon>).
const START = '<span slot="start">S</span>';
const END = '<span slot="end">E</span>';

// A field with a label, supporting text and a counter around an <input>; `icons` adds leading and trailing content.
const field = (tag, { attributes = '', icons = false, label = true, content = '<input value="Value">' } = {}) =>
  `<${tag}${label ? ' label="Label"' : ''} supporting-text="Supporting" count="3" max="10"${icons ? ' has-start has-end' : ''}${attributes}>`
  + `${icons ? START : ''}${content}${icons ? END : ''}</${tag}>`;

// Every state the field styles distinguish: resting (the resting label shows), populated and focused (the floating label
// shows; focused also draws the active indicator or the thick outline), with leading and trailing content in both
// directions, hovered, disabled, in error (at rest, hovered and focused), without a label, and resizable around a
// <textarea>. The interaction and error states carry leading and trailing content, so their colours are seen too.
const states = tag => ({
  default: { markup: field(tag) },
  populated: { markup: field(tag, { attributes: ' populated' }) },
  focused: { markup: field(tag, { attributes: ' focused', icons: true }) },
  icons: { markup: field(tag, { icons: true }) },
  'icons rtl': { markup: field(tag, { icons: true }), dir: 'rtl' },
  hover: { markup: field(tag, { icons: true }), interact: 'hover' },
  disabled: { markup: field(tag, { attributes: ' disabled', icons: true }) },
  'disabled populated': { markup: field(tag, { attributes: ' disabled populated' }) },
  error: { markup: field(tag, { attributes: ' error error-text="Error"', icons: true }) },
  'error hover': { markup: field(tag, { attributes: ' error error-text="Error"', icons: true }), interact: 'hover' },
  'error focused': { markup: field(tag, { attributes: ' error error-text="Error" focused', icons: true }) },
  'no label': { markup: field(tag, { label: false }) },
  resizable: { markup: field(tag, { attributes: ' resizable', content: '<textarea rows="1"></textarea>' }) },
});

// The parts whose computed styles are compared: the host, the field's boxes, both labels, the content wrapper, the
// supporting text and counter, the slotted content and, per variant, the filled background, state layer and active
// indicator (with its two lines) or the outlined outline pieces (each with its two borders). Without a label the outline's
// notch is not displayed, and the label holder inside it has no box: its resolved transform is then 'none' in Chromium and
// WebKit but a matrix against an empty box in Firefox, which shows nothing either way, so it is compared only with a label.
const OUTLINE_PIECES = ['outline-start', 'outline-end', 'outline-panel-inactive', 'outline-panel-active'];
const parts = variant => ({
  host: {},
  field: { shadow: '.field' },
  'container-overflow': { shadow: '.container-overflow' },
  container: { shadow: '.container' },
  start: { shadow: '.start' },
  middle: { shadow: '.middle' },
  end: { shadow: '.end' },
  'label-wrapper': { shadow: '.label-wrapper' },
  'resting label': { shadow: '.label.resting' },
  'floating label': { shadow: '.label.floating' },
  content: { shadow: '.content' },
  'supporting-text': { shadow: '.supporting-text' },
  counter: { shadow: '.counter' },
  input: { light: 'input, textarea' },
  'start content': { light: '[slot=start]' },
  'end content': { light: '[slot=end]' },
  ...(variant === 'filled'
    ? {
      background: { shadow: '.background' },
      'state-layer': { shadow: '.state-layer' },
      indicator: { shadow: '.active-indicator' },
      'indicator before': { shadow: '.active-indicator', pseudo: '::before' },
      'indicator after': { shadow: '.active-indicator', pseudo: '::after' },
    }
    : {
      outline: { shadow: '.outline' },
      'outline-notch': { shadow: '.outline-notch' },
      'outline-label': { shadow: '.field:not(.no-label) .outline-label' },
      ...Object.fromEntries(OUTLINE_PIECES.flatMap(p => [
        [p, { shadow: `.${p}` }],
        [`${p} before`, { shadow: `.${p}`, pseudo: '::before' }],
        [`${p} after`, { shadow: `.${p}`, pseudo: '::after' }],
      ])),
    }),
});

export const components = Object.fromEntries(VARIANTS.map((v, i) => {
  const tag = `md-${v}-field`;
  return [v, {
    tag,
    entries: { reference: entries.material[i], candidate: entries.substance[i] },
    parts: parts(v),
    states: states(tag),
  }];
}));

// The public tokens each field reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(VARIANTS.map(v => [v, tokensFromInventory(`${v}-field`)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-regular$/.test(token)) return '700';
  return null;
}

// Quirk: @material/web's field styles read the focus supporting-text colours under a `.focus` class, which the field never
// renders (its class is `focused`), so these tokens change nothing in any state, in @material/web as in Substance. The
// token diff proves both: equal to @material/web, and no effect anywhere.
export const NEVER_SHOWN = new Set(VARIANTS.flatMap(v => [
  `--md-${v}-field-focus-supporting-text-color`,
  `--md-${v}-field-error-focus-supporting-text-color`,
]));

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance); a token no rule names shows in every state. Every other state is listed in `noEffect` with
// the first state that shows the token, and the token diff proves both: that the token changes nothing in a listed state
// and something in every other one.
const ALL = Object.keys(states('x'));
const not = (...out) => ALL.filter(s => !out.includes(s));
const DISABLED = ['disabled', 'disabled populated'];
const ERROR = ['error', 'error hover', 'error focused'];
// The states with leading and trailing content, and those without.
const ICONS = ['focused', 'icons', 'icons rtl', 'hover', 'disabled', ...ERROR];
const NO_ICONS = not(...ICONS);
// At rest: neither focused, hovered, disabled nor in error (each has its own colours).
const REST = not('focused', 'hover', ...DISABLED, ...ERROR);
const SHOWN_IN = [
  // System colours, by what they colour by default (before the rules below, which their names would match too).
  [/^--md-sys-color-error$/, ERROR],
  [/^--md-sys-color-on-error-container$/, ['error hover']],
  [/^--md-sys-color-on-surface-variant$/, not(...DISABLED)],
  // The focus line's thickness: the filled focus line and the outlined outline's focus borders are laid out in every
  // state (transparent unless focused).
  [/-focus-active-indicator-height$|-focus-outline-width$/, ALL],
  // Quirk (see NEVER_SHOWN): the focus supporting-text colours show nowhere, so the focused field keeps the resting
  // supporting-text colour, and the focused error field the error one.
  [/-field-supporting-text-color$/, [...REST, 'focused']],
  [/-field-error-supporting-text-color$/, ['error', 'error focused']],
  // The filled active indicator: its resting line is replaced while hovered and disabled; its focus line (drawn but
  // transparent at rest) takes the focus colour everywhere but in error, which has its own.
  [/^--md-filled-field-active-indicator-color$/, [...REST, 'focused']],
  [/^--md-filled-field-active-indicator-height$|^--md-outlined-field-outline-width$/, not('hover', 'error hover', ...DISABLED)],
  [/^--md-filled-field-focus-active-indicator-color$/, not(...ERROR)],
  [/^--md-filled-field-error-focus-active-indicator-color$/, ERROR],
  [/^--md-filled-field-error-active-indicator-color$/, ['error', 'error focused']],
  // The filled container is replaced while disabled; its bottom space applies only without a label.
  [/^--md-filled-field-container-color$|^--md-sys-color-surface-container-highest$/, not(...DISABLED)],
  [/^--md-filled-field-bottom-space$/, ['no label']],
  // Disabled colours and opacities; the content's opacity only shows once populated (without a value it is hidden behind
  // the resting label).
  [/-disabled-content-opacity$/, ['disabled populated']],
  [/-disabled-/, DISABLED],
  // Error, hover and focus colours, each in its own state; the hover active indicator and outline width also in error.
  [/-error-hover-/, ['error hover']],
  [/-error-focus-/, ['error focused']],
  [/-error-/, ['error']],
  [/-hover-active-indicator-height$|-hover-outline-width$/, ['hover', 'error hover']],
  [/-hover-/, ['hover']],
  [/-focus-/, ['focused']],
  // Resting colours.
  [/-field-label-text-color$/, REST.filter(s => s !== 'no label')],
  [/-field-(?:content|leading-content|trailing-content|outline)-color$|^--md-sys-color-outline$/, REST],
  // The label's typography and spaces show wherever there is a label.
  [/-label-text-|-with-label-/, not('no label')],
  // The spaces next to leading and trailing content, and the space between them and the content.
  [/-with-(?:leading|trailing)-content-|-content-space$/, ICONS],
];
// What differs between the variants: primary colours the filled field's (always drawn) focus line but only the outlined
// field's focus outline; on-surface colours every filled state but the focused error one; the filled field's own leading
// and trailing spaces apply only without leading and trailing content (the outlined field's also size its outline).
const BY_VARIANT = {
  filled: [[/^--md-sys-color-primary$/, not(...ERROR)], [/^--md-sys-color-on-surface$/, not('error focused')],
    [/-field-(?:leading|trailing)-space$/, NO_ICONS]],
  outlined: [[/^--md-sys-color-primary$/, ['focused']]],
};

export function shownIn(variant, token) {
  if (NEVER_SHOWN.has(token)) return null;
  return [...BY_VARIANT[variant], ...SHOWN_IN].find(([pattern]) => pattern.test(token))?.[1] ?? null;
}

// Tokens with no visible effect in a state, each with the state that shows it (see `shownIn`).
export const noEffect = Object.fromEntries(VARIANTS.map(v => {
  const out = {};
  for (const token of tokens[v].keys()) {
    const shows = shownIn(v, token);
    if (!shows) continue;
    for (const state of Object.keys(components[v].states)) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return [v, out];
}));

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/field.ts).
export { examples } from '../../packages/docs/src/examples/field.ts';
