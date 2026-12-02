// The four icon button tags as the differential specs see them: their entry modules in each library, the parts whose
// computed styles the token diff compares, the states they are rendered in, their public tokens, and the examples of
// their docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/icon-button.md (Apache-2.0,
// Copyright Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'icon-button';

// The variants by module name: iconbutton/<variant>.js registers md-<variant>.
export const VARIANTS = ['icon-button', 'filled-icon-button', 'filled-tonal-icon-button', 'outlined-icon-button'];

export const entries = {
  material: VARIANTS.map(v => `${MATERIAL}iconbutton/${v}.js`),
  substance: substanceUrl(['iconbutton/icon-button', 'iconbutton/filled-icon-button', 'iconbutton/filled-tonal-icon-button', 'iconbutton/outlined-icon-button']),
};

// The examples also use <md-icon>, which both libraries have: each page loads its own library's.
export const exampleEntries = {
  material: [...entries.material, `${MATERIAL}icon/icon.js`],
  substance: [...entries.substance, substanceUrl('icon/icon')],
};

// The icon (default slot) and the selected icon (selected slot). Any element works; the docs use <md-icon>.
const ICON = '<svg viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
const SELECTED_ICON = '<svg slot="selected" viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>';

const iconButton = (tag, attributes = '') => `<${tag}${attributes}>${ICON}${SELECTED_ICON}</${tag}>`;

// Every state the icon button styles distinguish, with its traits: at rest, an icon flipped in a right-to-left context,
// disabled and soft-disabled, hovered, keyboard-focused and pressed; an unselected toggle at rest and in each interaction
// (the filled and tonal buttons colour it apart); a selected toggle at rest, disabled and in each interaction; a link
// icon button; and the two non-default touch targets.
const STATES = {
  default: {},
  'flip-icon-in-rtl rtl': { attributes: ' flip-icon-in-rtl', dir: 'rtl' },
  disabled: { attributes: ' disabled', disabled: true },
  'soft-disabled': { attributes: ' soft-disabled', disabled: true },
  hover: { interact: 'hover' },
  focus: { interact: 'focus' },
  press: { interact: 'press' },
  toggle: { attributes: ' toggle', toggle: true },
  'toggle hover': { attributes: ' toggle', toggle: true, interact: 'hover' },
  'toggle focus': { attributes: ' toggle', toggle: true, interact: 'focus' },
  'toggle press': { attributes: ' toggle', toggle: true, interact: 'press' },
  selected: { attributes: ' toggle selected', toggle: true, selected: true },
  'selected disabled': { attributes: ' toggle selected disabled', toggle: true, selected: true, disabled: true },
  'selected hover': { attributes: ' toggle selected', toggle: true, selected: true, interact: 'hover' },
  'selected focus': { attributes: ' toggle selected', toggle: true, selected: true, interact: 'focus' },
  'selected press': { attributes: ' toggle selected', toggle: true, selected: true, interact: 'press' },
  link: { attributes: ' href="#x"' },
  'touch-target wrapper': { attributes: ' touch-target="wrapper"' },
  'touch-target none': { attributes: ' touch-target="none"' },
};
const TRAITS = Object.fromEntries(Object.entries(STATES).map(([name, s]) => [name, {
  interact: s.interact ?? null, disabled: !!s.disabled, toggle: !!s.toggle, selected: !!s.selected,
}]));

const states = tag => Object.fromEntries(Object.entries(STATES).map(([name, s]) => [name, {
  markup: iconButton(tag, s.attributes ?? ''),
  ...(s.dir ? { dir: s.dir } : {}),
  ...(s.interact ? { interact: s.interact } : {}),
}]));

// The parts whose computed styles are compared: the host (size, margin), the native button (icon colour, shape), its
// ::before (the container of the filled and tonal buttons, the outline and selected container of the outlined one), the
// icon wrapper (disabled opacity, RTL flip), the slotted icon and selected icon (size), the touch target, the link, the
// focus ring and the ripple's hover and pressed layers.
const parts = {
  host: {},
  button: { shadow: '.icon-button' },
  container: { shadow: '.icon-button', pseudo: '::before' },
  icon: { shadow: '.icon' },
  'slotted icon': { light: 'svg:not([slot])' },
  'slotted selected icon': { light: '[slot=selected]' },
  touch: { shadow: '.touch' },
  link: { shadow: '.link' },
  'focus-ring': { shadow: 'md-focus-ring' },
  'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
  'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
};

export const components = Object.fromEntries(VARIANTS.map((v, i) => {
  const tag = `md-${v}`;
  return [v, {
    tag,
    entries: { reference: entries.material[i], candidate: entries.substance[i] },
    parts,
    states: states(tag),
  }];
}));

// The public tokens each icon button reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(VARIANTS.map(v => [v, tokensFromInventory(v)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises. None: every
// icon button token is a colour, a length, an opacity or a shape.
export function probe() {
  return null;
}

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance), as a predicate over the state's traits; a token no rule names shows in every state (the
// sizes and shapes). Every other state is listed in `noEffect` with the first state that shows the token, and the
// token diff proves both: that the token changes nothing in a listed state and something in every other one.
//
// The interaction rules (`:hover`, `:focus`, `:active`) come in that order, so a pressed button, which is also hovered
// and (in Chromium) focused, shows the pressed colours only. The ripple's colours apply in every state (its layers are
// only transparent at rest); its opacities show while hovered or pressed. A toggle button that is unselected is styled
// as an untoggled one by the standard and outlined buttons, and apart (`toggle-*` tokens) by the filled and tonal ones.
// Selected rules apply to an enabled button only, except the ripple colours and the outlined button's disabled
// selected container; a disabled selected button takes the disabled colours.
const hovered = t => t.interact === 'hover';
const focused = t => t.interact === 'focus';
const pressed = t => t.interact === 'press';
const resting = t => !t.interact && !t.disabled;
// The standard and outlined buttons: an unselected toggle looks like an untoggled button.
const UNSELECTED = [
  ['icon-color', t => !t.selected && resting(t)],
  ['hover-icon-color', t => !t.selected && hovered(t)],
  ['focus-icon-color', t => !t.selected && focused(t)],
  ['pressed-icon-color', t => !t.selected && pressed(t)],
  [/^(?:hover|pressed)-state-layer-color$/, t => !t.selected],
  ['selected-icon-color', t => t.selected && resting(t)],
  ['selected-hover-icon-color', t => t.selected && hovered(t)],
  ['selected-focus-icon-color', t => t.selected && focused(t)],
  ['selected-pressed-icon-color', t => t.selected && pressed(t)],
  [/^selected-(?:hover|pressed)-state-layer-color$/, t => t.selected],
];
// The filled and tonal buttons: an untoggled button, an unselected toggle and a selected one each have their colours.
const CONTAINED = [
  ['container-color', t => !t.toggle && !t.disabled],
  ['icon-color', t => !t.toggle && resting(t)],
  ['hover-icon-color', t => !t.toggle && hovered(t)],
  ['focus-icon-color', t => !t.toggle && focused(t)],
  ['pressed-icon-color', t => !t.toggle && pressed(t)],
  [/^(?:hover|pressed)-state-layer-color$/, t => !t.toggle],
  ['unselected-container-color', t => t.toggle && !t.selected],
  ['toggle-icon-color', t => t.toggle && !t.selected && !t.interact],
  ['toggle-hover-icon-color', t => t.toggle && !t.selected && hovered(t)],
  ['toggle-focus-icon-color', t => t.toggle && !t.selected && focused(t)],
  ['toggle-pressed-icon-color', t => t.toggle && !t.selected && pressed(t)],
  [/^toggle-(?:hover|pressed)-state-layer-color$/, t => t.toggle && !t.selected],
  ['selected-container-color', t => t.selected && !t.disabled],
  ['toggle-selected-icon-color', t => t.selected && resting(t)],
  ['toggle-selected-hover-icon-color', t => t.selected && hovered(t)],
  ['toggle-selected-focus-icon-color', t => t.selected && focused(t)],
  ['toggle-selected-pressed-icon-color', t => t.selected && pressed(t)],
  [/^toggle-selected-(?:hover|pressed)-state-layer-color$/, t => t.selected],
  [/^disabled-container-(?:color|opacity)$/, t => t.disabled],
];
const RULES = {
  'icon-button': [
    ...UNSELECTED,
    ['hover-state-layer-opacity', t => !t.selected && (hovered(t) || pressed(t))],
    ['pressed-state-layer-opacity', t => !t.selected && pressed(t)],
    ['selected-hover-state-layer-opacity', t => t.selected && (hovered(t) || pressed(t))],
    ['selected-pressed-state-layer-opacity', t => t.selected && pressed(t)],
    [/^disabled-icon-(?:color|opacity)$/, t => t.disabled],
  ],
  'filled-icon-button': [
    ...CONTAINED,
    ['hover-state-layer-opacity', t => hovered(t) || pressed(t)],
    ['pressed-state-layer-opacity', pressed],
    [/^disabled-icon-(?:color|opacity)$/, t => t.disabled],
  ],
  'outlined-icon-button': [
    ...UNSELECTED,
    // The selected button has no outline (its width is 0) but keeps its colour; a selected disabled one has its own
    // container opacity.
    ['outline-color', t => !t.disabled],
    ['outline-width', t => !t.selected],
    ['selected-container-color', t => t.selected && !t.disabled],
    ['hover-state-layer-opacity', t => hovered(t) || pressed(t)],
    ['pressed-state-layer-opacity', pressed],
    [/^disabled-(?:icon-color|icon-opacity|outline-color)$/, t => t.disabled],
    ['disabled-outline-opacity', t => t.disabled && !t.selected],
    [/^disabled-selected-container-(?:color|opacity)$/, t => t.disabled && t.selected],
  ],
};
RULES['filled-tonal-icon-button'] = RULES['filled-icon-button'];
// System colours, by what they colour by default in each button.
const SYSTEM = {
  'icon-button': [
    ['--md-sys-color-on-surface', t => t.disabled],
    ['--md-sys-color-on-surface-variant', t => !t.selected],
    ['--md-sys-color-primary', t => t.selected],
  ],
  'filled-icon-button': [
    ['--md-sys-color-on-primary', t => !t.toggle || t.selected],
    ['--md-sys-color-on-surface', t => t.disabled],
    // The container, the unselected toggle's icon and state layers, and the selected container.
    ['--md-sys-color-primary', t => !t.disabled],
    ['--md-sys-color-surface-container-highest', t => t.toggle && !t.selected],
  ],
  'filled-tonal-icon-button': [
    ['--md-sys-color-on-secondary-container', t => !t.toggle || t.selected],
    ['--md-sys-color-on-surface', t => t.disabled],
    ['--md-sys-color-on-surface-variant', t => t.toggle && !t.selected],
    // The container and the selected container.
    ['--md-sys-color-secondary-container', t => !(t.toggle && !t.selected) && !t.disabled],
    ['--md-sys-color-surface-container-highest', t => t.toggle && !t.selected],
  ],
  'outlined-icon-button': [
    ['--md-sys-color-inverse-on-surface', t => t.selected],
    ['--md-sys-color-inverse-surface', t => t.selected && !t.disabled],
    // The pressed state layer unselected, and the disabled colours.
    ['--md-sys-color-on-surface', t => !t.selected || t.disabled],
    ['--md-sys-color-on-surface-variant', t => !t.selected],
    ['--md-sys-color-outline', t => !t.disabled],
  ],
};

export function shownIn(variant, token) {
  const prefix = `--md-${variant}-`;
  let shows;
  if (token.startsWith(prefix)) {
    const name = token.slice(prefix.length);
    shows = RULES[variant].find(([pattern]) => (typeof pattern === 'string' ? pattern === name : pattern.test(name)))?.[1];
  } else {
    shows = SYSTEM[variant].find(([name]) => name === token)?.[1];
  }
  return shows ? Object.keys(STATES).filter(name => shows(TRAITS[name])) : null;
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/icon-button.ts).
export { examples } from '../../packages/docs/src/examples/icon-button.ts';
