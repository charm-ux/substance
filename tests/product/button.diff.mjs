// The five button tags as the differential specs see them: their entry modules in each library, the parts whose computed
// styles the token diff compares, the states they are rendered in, their public tokens, and the examples of their docs
// page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/button.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'button';

export const VARIANTS = ['elevated', 'filled', 'filled-tonal', 'outlined', 'text'];

export const entries = {
  material: VARIANTS.map(v => `${MATERIAL}button/${v}-button.js`),
  substance: substanceUrl(['button/elevated-button', 'button/filled-button', 'button/filled-tonal-button', 'button/outlined-button', 'button/text-button']),
};

// An icon in the icon slot (any element works; the docs use an <svg>).
const ICON_MARKUP = '<svg slot="icon" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

const button = (tag, attributes = '', icon = false) => `<${tag}${attributes}>Label${icon ? ICON_MARKUP : ''}</${tag}>`;

// Every state the button styles distinguish: with no icon, a leading and a trailing icon (in both directions, as the icon
// spacing is inline), disabled and soft-disabled, hovered, keyboard-focused and pressed (each with an icon, so the icon
// colours of the state are seen too), and the two non-default touch targets.
const states = tag => ({
  default: { markup: button(tag) },
  icon: { markup: button(tag, '', true) },
  'icon rtl': { markup: button(tag, '', true), dir: 'rtl' },
  'trailing-icon': { markup: button(tag, ' trailing-icon', true) },
  'trailing-icon rtl': { markup: button(tag, ' trailing-icon', true), dir: 'rtl' },
  disabled: { markup: button(tag, ' disabled', true) },
  'soft-disabled': { markup: button(tag, ' soft-disabled', true) },
  hover: { markup: button(tag, '', true), interact: 'hover' },
  focus: { markup: button(tag, '', true), interact: 'focus' },
  press: { markup: button(tag, '', true), interact: 'press' },
  'touch-target wrapper': { markup: button(tag, ' touch-target="wrapper"') },
  'touch-target none': { markup: button(tag, ' touch-target="none"') },
});

// The parts whose computed styles are compared: the host (shape, padding, typography), the native button (label colour),
// the background (container colour), the label (disabled colour), the slotted icon, the touch target, the focus ring, the
// ripple's hover and pressed layers and, where the variant has them, the elevation's two shadows or the outline.
const parts = variant => ({
  host: {},
  button: { shadow: '.button' },
  background: { shadow: '.background' },
  label: { shadow: '.label' },
  icon: { light: '[slot=icon]' },
  touch: { shadow: '.touch' },
  'focus-ring': { shadow: 'md-focus-ring' },
  'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
  'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
  ...(variant === 'outlined' ? { outline: { shadow: '.outline' } } : {}),
  ...(['elevated', 'filled', 'filled-tonal'].includes(variant)
    ? { 'shadow key': { shadow: ['md-elevation', '.shadow'], pseudo: '::before' }, 'shadow ambient': { shadow: ['md-elevation', '.shadow'], pseudo: '::after' } }
    : {}),
});

export const components = Object.fromEntries(VARIANTS.map((v, i) => {
  const tag = `md-${v}-button`;
  return [v, {
    tag,
    entries: { reference: entries.material[i], candidate: entries.substance[i] },
    parts: parts(v),
    states: states(tag),
  }];
}));

// The public tokens each button reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(VARIANTS.map(v => [v, tokensFromInventory(`${v}-button`)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-medium$/.test(token)) return '700';
  return null;
}

// The states in which a token has a visible effect, by what it styles; a token no rule names shows in every state (the
// shape, spacing and typography tokens, and the state-layer colours, which the ripple always paints with). Every other
// state is listed in `noEffect` with the first state that shows the token, and the token diff proves both: that the token
// changes nothing in a listed state and something in every other one.
const ICON = ['icon', 'icon rtl', 'trailing-icon', 'trailing-icon rtl'];
const LEADING_ICON = ['icon', 'icon rtl', 'disabled', 'soft-disabled', 'hover', 'focus', 'press'];
const SHOWN_IN = [
  // Disabled colours and opacities (the disabled colours fall back to --md-sys-color-on-surface).
  [/-disabled-|^--md-sys-color-on-surface$/, ['disabled', 'soft-disabled']],
  // The hover state layer's opacity shows while hovered, and a pressed button is hovered too.
  [/-hover-state-layer-opacity$/, ['hover', 'press']],
  [/-hover-(?!state-layer-color$)/, ['hover']],
  [/-focus-/, ['focus']],
  [/-pressed-(?!state-layer-color$)/, ['press']],
  [/-with-leading-icon-/, LEADING_ICON],
  [/-with-trailing-icon-/, ['trailing-icon', 'trailing-icon rtl']],
  // The icon colour at rest (each interaction and the disabled state has its own); the size in every state with an icon.
  [/-icon-color$/, ICON],
  [/-icon-size$/, [...ICON, 'disabled', 'soft-disabled', 'hover', 'focus', 'press']],
  // The label colour except in an interaction (each has its own). Disabled included: the disabled colour is set on the
  // label, but the native button under it keeps the label colour.
  [/-label-text-color$/, ['default', ...ICON, 'disabled', 'soft-disabled', 'touch-target wrapper', 'touch-target none']],
  // The elevation at rest (each interaction and the disabled state has its own level).
  [/-container-elevation$/, ['default', ...ICON, 'touch-target wrapper', 'touch-target none']],
  // The outline colour unless pressed or disabled.
  [/-button-outline-color$/, ['default', ...ICON, 'hover', 'focus', 'touch-target wrapper', 'touch-target none']],
  // The container colour, and the system colour it falls back to, unless disabled.
  [/-button-container-color$|^--md-sys-color-(?:surface-container-low|secondary-container|outline)$/,
    ['default', ...ICON, 'hover', 'focus', 'press', 'touch-target wrapper', 'touch-target none']],
];
// The filled button's container is --md-sys-color-primary, so that token is a container colour there; in the other
// buttons it colours the label and the state layers, which show in every state.
const CONTAINER = SHOWN_IN.at(-1)[1];

export function shownIn(variant, token) {
  if (variant === 'filled' && token === '--md-sys-color-primary') return CONTAINER;
  return SHOWN_IN.find(([pattern]) => pattern.test(token))?.[1] ?? null;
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/button.ts).
export { examples } from '../../packages/docs/src/examples/button.ts';
