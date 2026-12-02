// md-checkbox as the differential specs see it: its entry modules in each library, the parts whose computed styles the
// token diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/checkbox.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'checkbox';

export const entries = {
  material: [`${MATERIAL}checkbox/checkbox.js`],
  substance: [substanceUrl('checkbox/checkbox')],
};

// Each checkbox sits 48px from the stage's corner: its native input is 48px square and centred on the 18px box, so at the
// corner it would cover (0, 0), where the harness parks the pointer between states, and be hovered.
const box = (attributes = '') => `<div style="padding: 48px"><md-checkbox${attributes}></md-checkbox></div>`;

// Every state the checkbox styles distinguish: unselected, checked and indeterminate (selected), checked in both
// directions (the container corners are logical), disabled unselected and checked, hovered, keyboard-focused and pressed
// both unselected and checked (the state layer and container colours differ when selected), and the two non-default
// touch targets.
const states = {
  unselected: { markup: box() },
  checked: { markup: box(' checked') },
  'checked rtl': { markup: box(' checked'), dir: 'rtl' },
  indeterminate: { markup: box(' indeterminate') },
  disabled: { markup: box(' disabled') },
  'disabled checked': { markup: box(' disabled checked') },
  hover: { markup: box(), interact: 'hover' },
  'hover checked': { markup: box(' checked'), interact: 'hover' },
  focus: { markup: box(), interact: 'focus' },
  'focus checked': { markup: box(' checked'), interact: 'focus' },
  press: { markup: box(), interact: 'press' },
  'press checked': { markup: box(' checked'), interact: 'press' },
  'touch-target wrapper': { markup: box(' touch-target="wrapper"') },
  'touch-target none': { markup: box(' touch-target="none"') },
};

export const component = {
  tag: 'md-checkbox',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (shape, size, touch-target margin), the native input (its size), the outline, the selected background, the
  // check mark's icon and its two strokes, the focus ring, and the ripple with its hover and pressed layers.
  parts: {
    host: {},
    input: { shadow: 'input' },
    outline: { shadow: '.outline' },
    background: { shadow: '.background' },
    icon: { shadow: '.icon' },
    'mark short': { shadow: '.mark.short' },
    'mark long': { shadow: '.mark.long' },
    'focus-ring': { shadow: 'md-focus-ring' },
    ripple: { shadow: 'md-ripple' },
    'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
    'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
  },
  states,
};

// The public tokens md-checkbox reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('checkbox');

// The states in which a token has a visible effect, by what it styles; a token no rule names shows in every state (the
// shape and size tokens, and the system colours several of its tokens fall back to). Every other state is listed in
// `noEffect` with the first state that shows the token, and the token diff proves both: that the token changes nothing in
// a listed state and something in every other one.
//
// The interaction rules (`:where(:hover)`, `:where(:focus-within)`, `:where(:active)`) come in that order, so a pressed
// checkbox, which is also hovered and focused, shows the pressed tokens only. The ripple's colours apply in every state
// (its layers are only transparent at rest); its opacities show while hovered or pressed.
const UNSELECTED = ['unselected', 'disabled', 'hover', 'focus', 'press', 'touch-target wrapper', 'touch-target none'];
const SELECTED = ['checked', 'checked rtl', 'indeterminate', 'disabled checked', 'hover checked', 'focus checked', 'press checked'];
const AT_REST = ['unselected', 'checked', 'checked rtl', 'indeterminate', 'touch-target wrapper', 'touch-target none'];
const SHOWN_IN = [
  [/^--md-checkbox-selected-disabled-container-/, ['disabled checked']],
  [/^--md-checkbox-(?:selected-disabled-icon-color|disabled-)|^--md-sys-color-surface$/, ['disabled', 'disabled checked']],
  [/^--md-checkbox-selected-hover-state-layer-opacity$/, ['hover checked', 'press checked']],
  [/^--md-checkbox-hover-state-layer-opacity$/, ['hover', 'press']],
  [/^--md-checkbox-selected-(?:hover|pressed)-state-layer-color$/, SELECTED],
  [/^--md-checkbox-(?:hover|pressed)-state-layer-color$/, UNSELECTED],
  [/^--md-checkbox-selected-pressed-state-layer-opacity$/, ['press checked']],
  [/^--md-checkbox-pressed-state-layer-opacity$/, ['press']],
  [/^--md-checkbox-(?:selected-)?hover-/, ['hover', 'hover checked']],
  [/^--md-checkbox-(?:selected-)?focus-/, ['focus', 'focus checked']],
  [/^--md-checkbox-(?:selected-)?pressed-/, ['press', 'press checked']],
  [/^--md-checkbox-(?:outline-|selected-icon-color$)|^--md-sys-color-on-surface-variant$/, AT_REST],
  [/^--md-checkbox-selected-container-color$/, [...AT_REST, 'disabled']],
  // The check mark's colours fall back to it; a disabled checkbox fills the mark with the surface colour instead.
  [/^--md-sys-color-on-primary$/, Object.keys(states).filter(s => !s.startsWith('disabled'))],
];

export function shownIn(token) {
  return SHOWN_IN.find(([pattern]) => pattern.test(token))?.[1] ?? null;
}

// Tokens with no visible effect in a state, each with the state that shows it (see `shownIn`).
export const noEffect = (() => {
  const out = {};
  for (const token of tokens.keys()) {
    const shows = shownIn(token);
    if (!shows) continue;
    for (const state of Object.keys(states)) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return out;
})();

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/checkbox.ts).
export { examples } from '../../packages/docs/src/examples/checkbox.ts';
