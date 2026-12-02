// The two text field tags as the differential specs see them: their entry modules in each library, the parts whose
// computed styles the token diff compares, the states they are rendered in, their public tokens, and the examples of the
// text field docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/text-field.md (Apache-2.0,
// Copyright Google LLC), in page order; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'text-field';

export const VARIANTS = ['filled', 'outlined'];

export const entries = {
  material: VARIANTS.map(v => `${MATERIAL}textfield/${v}-text-field.js`),
  substance: substanceUrl(['textfield/filled-text-field', 'textfield/outlined-text-field']),
};

// Leading and trailing icons (any element works; the docs page uses <md-icon>).
const LEADING = '<span slot="leading-icon">L</span>';
const TRAILING = '<span slot="trailing-icon">T</span>';

// A 256px text field with a label, a placeholder and supporting text; `icons` adds leading and trailing icons. Each sits
// 8px from the stage's corner so the pointer the harness parks at (0, 0) between states never hovers it. Every state has
// a placeholder because engines differ on the computed style of an input's ::placeholder without one (WebKit computes
// it, Chromium does not); the label covers it unless the text field is focused or populated.
const field = (tag, { attributes = '', icons = false, label = true } = {}) =>
  `<div style="padding: 8px"><${tag} style="width: 256px"${label ? ' label="Label"' : ''} placeholder="Placeholder"`
  + ` supporting-text="Supporting"${attributes}>${icons ? LEADING + TRAILING : ''}</${tag}></div>`;

// Every state the text field styles distinguish: resting (the resting label shows), populated (the floating label and
// the input show), keyboard-focused (the caret, the focus colours and the floating label), with leading and trailing
// icons in both directions, hovered, disabled (empty and populated), in error (at rest, hovered and focused), without a
// label, with a prefix and a suffix (populated, then disabled), with a counter, and as a textarea.
// The interaction and error states carry icons, so their icon colours are seen too.
const states = tag => ({
  default: { markup: field(tag) },
  populated: { markup: field(tag, { attributes: ' value="Value"' }) },
  focused: { markup: field(tag, { icons: true }), interact: 'focus' },
  icons: { markup: field(tag, { icons: true }) },
  'icons rtl': { markup: field(tag, { icons: true }), dir: 'rtl' },
  hover: { markup: field(tag, { icons: true }), interact: 'hover' },
  disabled: { markup: field(tag, { attributes: ' disabled', icons: true }) },
  'disabled populated': { markup: field(tag, { attributes: ' disabled value="Value" prefix-text="$" suffix-text="%"' }) },
  error: { markup: field(tag, { attributes: ' error error-text="Error"', icons: true }) },
  'error hover': { markup: field(tag, { attributes: ' error error-text="Error"', icons: true }), interact: 'hover' },
  'error focused': { markup: field(tag, { attributes: ' error error-text="Error"', icons: true }), interact: 'focus' },
  'no label': { markup: field(tag, { label: false }) },
  'prefix and suffix': { markup: field(tag, { attributes: ' value="0" prefix-text="$" suffix-text=".00"' }) },
  counter: { markup: field(tag, { attributes: ' value="Short" maxlength="10"' }) },
  textarea: { markup: field(tag, { attributes: ' type="textarea" value="Value"' }) },
});

// The parts whose computed styles are compared: the host and its wrapper, the field it renders (its host and, in its
// shadow root, its boxes, both labels, the content, the supporting text and counter, and per variant the filled
// background, state layer and active indicator or the outlined outline pieces), the input or textarea with its
// placeholder, the prefix and suffix, the icon wrappers and the slotted icons. Without a label the outline's notch is
// not displayed, and the label holder inside it has no box (its resolved transform differs between engines and shows
// nothing), so it is compared only with a label.
const OUTLINE_PIECES = ['outline-start', 'outline-end', 'outline-panel-inactive', 'outline-panel-active'];
const inField = selector => ({ shadow: ['.field', selector] });
const parts = variant => ({
  host: {},
  'text-field': { shadow: '.text-field' },
  field: { shadow: '.field' },
  container: inField('.container'),
  'label-wrapper': inField('.label-wrapper'),
  'resting label': inField('.label.resting'),
  'floating label': inField('.label.floating'),
  content: inField('.content'),
  start: inField('.start'),
  end: inField('.end'),
  'supporting-text': inField('.supporting-text'),
  counter: inField('.counter'),
  'input-wrapper': { shadow: '.input-wrapper' },
  input: { shadow: '.input' },
  placeholder: { shadow: '.input', pseudo: '::placeholder' },
  prefix: { shadow: '.prefix' },
  suffix: { shadow: '.suffix' },
  'leading icon': { shadow: '.icon.leading' },
  'trailing icon': { shadow: '.icon.trailing' },
  'leading content': { light: '[slot=leading-icon]' },
  'trailing content': { light: '[slot=trailing-icon]' },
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

export const components = Object.fromEntries(VARIANTS.map((v, i) => {
  const tag = `md-${v}-text-field`;
  return [v, {
    tag,
    entries: { reference: entries.material[i], candidate: entries.substance[i] },
    parts: parts(v),
    states: states(tag),
  }];
}));

// The public tokens each text field reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(VARIANTS.map(v => [v, tokensFromInventory(`${v}-text-field`)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-regular$/.test(token)) return '700';
  return null;
}

// Quirk: the text field forwards its focus supporting-text colours to the field it renders, whose styles read them under
// a `.focus` class the field never renders (its class is `focused`), so these tokens change nothing in any state, in
// @material/web as in Substance. The token diff proves both: equal to @material/web, and no effect anywhere.
export const NEVER_SHOWN = new Set(VARIANTS.flatMap(v => [
  `--md-${v}-text-field-focus-supporting-text-color`,
  `--md-${v}-text-field-error-focus-supporting-text-color`,
]));

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance); a token no rule names shows in every state. Every other state is listed in `noEffect` with
// the first state that shows the token, and the token diff proves both: that the token changes nothing in a listed state
// and something in every other one.
const ALL = Object.keys(states('x'));
const not = (...out) => ALL.filter(s => !out.includes(s));
const DISABLED = ['disabled', 'disabled populated'];
const ERROR = ['error', 'error hover', 'error focused'];
// The states with leading and trailing icons, and those without.
const ICONS = ['focused', 'icons', 'icons rtl', 'hover', 'disabled', ...ERROR];
const NO_ICONS = not(...ICONS);
// At rest: neither focused, hovered, disabled nor in error (each has its own colours).
const REST = not('focused', 'hover', ...DISABLED, ...ERROR);
// The states with a prefix and a suffix.
const AFFIXES = ['disabled populated', 'prefix and suffix'];
const SHOWN_IN = [
  // System colours, by what they colour by default (before the rules below, which their names would match too).
  [/^--md-sys-color-error$/, ERROR],
  [/^--md-sys-color-on-error-container$/, ['error hover']],
  [/^--md-sys-color-on-surface-variant$/, not(...DISABLED)],
  [/^--md-sys-color-surface-container-highest$/, not(...DISABLED)],
  [/^--md-sys-color-outline$/, REST],
  // Primary colours the caret (computed in every state, focused or not) and the focus line or outline; the focused error
  // text field draws neither in it.
  [/^--md-sys-color-primary$/, not('error focused')],
  // Quirk (see NEVER_SHOWN): the focus supporting-text colours show nowhere, so the focused text field keeps the resting
  // supporting-text colour, and the focused error text field the error one.
  [/-text-field-supporting-text-color$/, [...REST, 'focused']],
  [/-text-field-error-supporting-text-color$/, ['error', 'error focused']],
  // The caret: its resting colour is replaced while focused (by the focus or the error focus colour).
  [/-text-field-caret-color$/, not('focused', 'error focused')],
  // The placeholder colour is not applied while disabled; the prefix and suffix colours neither, and their spaces apply
  // wherever they are.
  [/-input-text-placeholder-color$/, not(...DISABLED)],
  [/-input-text-(?:prefix|suffix)-color$/, ['prefix and suffix']],
  [/-input-text-(?:prefix-trailing|suffix-leading)-space$/, AFFIXES],
  // Disabled colours and opacities; the input's opacity only shows once populated.
  [/-disabled-input-text-opacity$/, ['disabled populated']],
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
  // The filled container is replaced while disabled; its bottom space applies only without a label.
  [/-text-field-container-color$/, not(...DISABLED)],
  [/^--md-filled-text-field-bottom-space$/, ['no label']],
  // Resting colours.
  [/-text-field-label-text-color$/, REST.filter(s => s !== 'no label')],
  [/-text-field-(?:input-text|leading-icon|trailing-icon|outline)-color$/, REST],
  // The label's typography and spaces show wherever there is a label.
  [/-label-text-|-with-label-/, not('no label')],
  // The icons' sizes, the spaces next to them, and the space between them and the input.
  [/-icon-input-space$|-icon-size$|-with-(?:leading|trailing)-icon-/, ICONS],
];
// What differs between the variants: the filled text field's own leading and trailing spaces apply only without icons,
// while the outlined one's leading space also places its outline's start piece, so it shows in every state.
const BY_VARIANT = {
  filled: [[/-text-field-(?:leading|trailing)-space$/, NO_ICONS]],
  outlined: [[/-text-field-trailing-space$/, NO_ICONS]],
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/text-field.ts).
export { examples } from '../../packages/docs/src/examples/text-field.ts';
