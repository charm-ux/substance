// md-radio as the differential specs see it: its entry modules in each library, the parts whose computed styles the token
// diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/radio.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'radio';

export const entries = {
  material: [`${MATERIAL}radio/radio.js`],
  substance: [substanceUrl('radio/radio')],
};

// Each radio sits 48px from the stage's corner: its touch target is 48px square and centred on the 20px icon, so at the
// corner it would cover (0, 0), where the harness parks the pointer between states, and be hovered.
const box = (attributes = '') => `<div style="padding: 48px"><md-radio${attributes}></md-radio></div>`;

// Every state the radio styles distinguish: unselected and checked, disabled unselected and checked, hovered,
// keyboard-focused and pressed both unselected and checked (the icon and state layer colours differ when selected), and
// the two non-default touch targets. The radio has no logical property, so no right-to-left state.
const states = {
  unselected: { markup: box() },
  checked: { markup: box(' checked') },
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
  tag: 'md-radio',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (size, touch-target margin), the container, the icon with its outer ring and inner dot, the touch target,
  // the focus ring, and the ripple with its hover and pressed layers.
  parts: {
    host: {},
    container: { shadow: '.container' },
    icon: { shadow: '.icon' },
    'outer circle': { shadow: '.outer.circle' },
    'inner circle': { shadow: '.inner.circle' },
    'touch-target': { shadow: '.touch-target' },
    'focus-ring': { shadow: 'md-focus-ring' },
    ripple: { shadow: 'md-ripple' },
    'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
    'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
  },
  states,
};

// The public tokens md-radio reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('radio');

// The states in which a token has a visible effect, by what it styles; a token no rule names shows in every state (the
// sizes, and the system colours several of its tokens fall back to). Every other state is listed in `noEffect` with the
// first state that shows the token, and the token diff proves both: that the token changes nothing in a listed state and
// something in every other one.
//
// The icon's interaction rules (`:host(:hover)`, `:host(:focus-within)`, `:host(:active)`) come in that order, so a
// pressed radio, which is also hovered and focused, shows the pressed tokens only, and the disabled rules come after
// them. The ripple's colours apply in every state (its layers are only transparent at rest); its opacities show while
// hovered or pressed.
const UNSELECTED = ['unselected', 'disabled', 'hover', 'focus', 'press', 'touch-target wrapper', 'touch-target none'];
const SELECTED = ['checked', 'disabled checked', 'hover checked', 'focus checked', 'press checked'];
const AT_REST = ['unselected', 'touch-target wrapper', 'touch-target none'];
const SHOWN_IN = [
  [/^--md-radio-disabled-selected-/, ['disabled checked']],
  [/^--md-radio-disabled-unselected-/, ['disabled']],
  [/^--md-radio-selected-hover-state-layer-opacity$/, ['hover checked', 'press checked']],
  [/^--md-radio-hover-state-layer-opacity$/, ['hover', 'press']],
  [/^--md-radio-selected-(?:hover|pressed)-state-layer-color$/, SELECTED],
  [/^--md-radio-(?:hover|pressed)-state-layer-color$/, UNSELECTED],
  [/^--md-radio-selected-pressed-state-layer-opacity$/, ['press checked']],
  [/^--md-radio-pressed-state-layer-opacity$/, ['press']],
  [/^--md-radio-selected-hover-icon-color$/, ['hover checked']],
  [/^--md-radio-selected-focus-icon-color$/, ['focus checked']],
  [/^--md-radio-selected-pressed-icon-color$/, ['press checked']],
  [/^--md-radio-hover-icon-color$/, ['hover']],
  [/^--md-radio-focus-icon-color$/, ['focus']],
  [/^--md-radio-pressed-icon-color$/, ['press']],
  [/^--md-radio-selected-icon-color$/, ['checked']],
  [/^--md-radio-icon-color$|^--md-sys-color-on-surface-variant$/, AT_REST],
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/radio.ts).
export { examples } from '../../packages/docs/src/examples/radio.ts';
