// md-switch as the differential specs see it: its entry modules in each library, the parts whose computed styles the
// token diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/switch.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'switch';

export const entries = {
  material: [`${MATERIAL}switch/switch.js`],
  substance: [substanceUrl('switch/switch')],
};

// Each switch sits 48px from the stage's corner: its native input is at least 48px square and centred on the track, so
// at the corner it would cover (0, 0), where the harness parks the pointer between states, and be hovered.
const box = (attributes = '') => `<div style="padding: 48px"><md-switch${attributes}></md-switch></div>`;

// Every state the switch styles distinguish: unselected and selected, selected in both directions (the handle's margin
// and the corners are logical), disabled unselected and selected, hovered, keyboard-focused and pressed both unselected
// and selected (each has its own track, handle and icon colours), with both icons (at rest, in each interaction and
// disabled, unselected and selected: each icon has its own colours) and with the selected icon only (unselected and
// selected: the handle takes the icon size only when the icon shows), and the two non-default touch targets. Each state
// is a markup plus the traits the token rules below read.
const TRAITS = {};
const states = {};
function state(name, { selected = false, disabled = false, icons = null, interact, dir } = {}) {
  const attributes = (icons === 'both' ? ' icons' : icons === 'only' ? ' show-only-selected-icon' : '')
    + (disabled ? ' disabled' : '') + (selected ? ' selected' : '');
  states[name] = { markup: box(attributes), ...(interact ? { interact } : {}), ...(dir ? { dir } : {}) };
  // withIcon: the handle has the `with-icon` class, so the icon sizes the handle.
  TRAITS[name] = { selected, disabled, icons, interact: interact ?? null, withIcon: icons === 'both' || (icons === 'only' && selected) };
}
state('unselected');
state('selected', { selected: true });
state('selected rtl', { selected: true, dir: 'rtl' });
state('disabled', { disabled: true });
state('disabled selected', { disabled: true, selected: true });
for (const interact of ['hover', 'focus', 'press']) {
  state(interact, { interact });
  state(`${interact} selected`, { interact, selected: true });
}
state('icons', { icons: 'both' });
state('icons selected', { icons: 'both', selected: true });
for (const interact of ['hover', 'focus', 'press']) {
  state(`icons ${interact}`, { icons: 'both', interact });
  state(`icons ${interact} selected`, { icons: 'both', interact, selected: true });
}
state('icons disabled', { icons: 'both', disabled: true });
state('icons disabled selected', { icons: 'both', disabled: true, selected: true });
state('selected icon', { icons: 'only' });
state('selected icon selected', { icons: 'only', selected: true });
states['touch-target wrapper'] = { markup: box(' touch-target="wrapper"') };
TRAITS['touch-target wrapper'] = { ...TRAITS.unselected };
states['touch-target none'] = { markup: box(' touch-target="none"') };
TRAITS['touch-target none'] = { ...TRAITS.unselected };

export const component = {
  tag: 'md-switch',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (touch-target margin), the switch box, the native input (the touch target), the track and its colour layer,
  // the handle's container, the handle and its colour layer, the icons and each icon, the focus ring, and the ripple with
  // its hover and pressed layers.
  parts: {
    host: {},
    switch: { shadow: '.switch' },
    input: { shadow: 'input' },
    track: { shadow: '.track' },
    'track layer': { shadow: '.track', pseudo: '::before' },
    'handle-container': { shadow: '.handle-container' },
    handle: { shadow: '.handle' },
    'handle layer': { shadow: '.handle', pseudo: '::before' },
    icons: { shadow: '.icons' },
    'icon on': { shadow: '.icon--on' },
    'icon off': { shadow: '.icon--off' },
    'focus-ring': { shadow: 'md-focus-ring' },
    ripple: { shadow: 'md-ripple' },
    'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
    'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
  },
  states,
};

// The public tokens md-switch reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('switch');

// Quirk: @material/web's track styles read the unselected focus colours under `.unselected:focus-visible`, a selector on
// the switch's <div>, which never takes focus (its input does), so these tokens change nothing in any state, in
// @material/web as in Substance, and a focused unselected switch keeps its resting track colours. The token diff proves
// both: equal to @material/web, and no effect anywhere.
export const NEVER_SHOWN = new Set(['--md-switch-focus-track-color', '--md-switch-focus-track-outline-color']);

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance); a token no rule names shows in every state (the shapes and sizes of the track, the handle's
// corners, the state layer and the touch target). Every other state is listed in `noEffect` with the first state that
// shows the token, and the token diff proves both: that the token changes nothing in a listed state and something in
// every other one.
//
// The interaction rules (`:hover`, `:focus-within`, `:active`) come in that order, so a pressed switch, which is also
// hovered, shows the pressed tokens only. The icons are drawn (transparent) whichever state the switch is in, so each
// icon's resting colour shows wherever no interaction or disabled colour replaces it. The ripple's colours apply in every
// state (its layers are only transparent at rest); its opacities show while hovered or pressed.
const at = interaction => t => t.interact === interaction;
const SHOWN_IN = [
  // Disabled colours and opacities: the icons' only with icons, the track's opacity both unselected and selected.
  [/^--md-switch-disabled-selected-icon-/, t => t.icons === 'both' && t.disabled && t.selected],
  [/^--md-switch-disabled-icon-/, t => t.icons === 'both' && t.disabled && !t.selected],
  [/^--md-switch-disabled-selected-/, t => t.disabled && t.selected],
  [/^--md-switch-disabled-track-opacity$/, t => t.disabled],
  [/^--md-switch-disabled-/, t => t.disabled && !t.selected],
  // The ripple.
  [/^--md-switch-selected-hover-state-layer-opacity$/, t => t.selected && ['hover', 'press'].includes(t.interact)],
  [/^--md-switch-hover-state-layer-opacity$/, t => !t.selected && ['hover', 'press'].includes(t.interact)],
  [/^--md-switch-selected-pressed-state-layer-opacity$/, t => t.selected && t.interact === 'press'],
  [/^--md-switch-pressed-state-layer-opacity$/, t => !t.selected && t.interact === 'press'],
  [/^--md-switch-selected-(?:hover|pressed)-state-layer-color$/, t => t.selected],
  [/^--md-switch-(?:hover|pressed)-state-layer-color$/, t => !t.selected],
  // Interaction colours: the selected icon (drawn with either icon setting) and the unselected icon (with both icons),
  // and the handle and track, each in its own interaction.
  ...['hover', 'focus', 'press'].flatMap(interaction => {
    const name = interaction === 'press' ? 'pressed' : interaction;
    return [
      [new RegExp(`^--md-switch-selected-${name}-icon-color$`), t => t.icons !== null && t.selected && at(interaction)(t)],
      [new RegExp(`^--md-switch-${name}-icon-color$`), t => t.icons === 'both' && !t.selected && at(interaction)(t)],
      [new RegExp(`^--md-switch-selected-${name}-(?:handle|track)-color$`), t => t.selected && at(interaction)(t)],
      [new RegExp(`^--md-switch-${name}-(?:handle|track|track-outline)-color$`), t => !t.selected && at(interaction)(t)],
    ];
  }),
  // The handle's sizes: pressed, then with an icon, then selected or not.
  [/^--md-switch-pressed-handle-/, at('press')],
  [/^--md-switch-with-icon-handle-/, t => t.withIcon && t.interact !== 'press'],
  [/^--md-switch-selected-handle-(?:height|width)$/, t => t.selected && !t.withIcon && t.interact !== 'press'],
  [/^--md-switch-handle-(?:height|width)$/, t => !t.selected && !t.withIcon && t.interact !== 'press'],
  // The icons' sizes, and their resting colours wherever no interaction or disabled colour of their state replaces them.
  [/^--md-switch-selected-icon-size$/, t => t.icons !== null],
  [/^--md-switch-icon-size$/, t => t.icons === 'both'],
  [/^--md-switch-selected-icon-color$/, t => t.icons !== null && !(t.selected && (t.interact || t.disabled))],
  [/^--md-switch-icon-color$/, t => t.icons === 'both' && !(!t.selected && (t.interact || t.disabled))],
  // Resting colours. Quirk (see NEVER_SHOWN): the unselected track keeps its resting colours when focused.
  [/^--md-switch-selected-(?:handle|track)-color$|^--md-sys-color-on-primary$/, t => t.selected && !t.interact && !t.disabled],
  [/^--md-switch-handle-color$/, t => !t.selected && !t.interact && !t.disabled],
  [/^--md-switch-track-(?:color|outline-color)$/, t => !t.selected && !t.disabled && (!t.interact || t.interact === 'focus')],
  [/^--md-switch-track-outline-width$/, t => !t.selected],
  // System colours, by what they colour by default.
  [/^--md-sys-color-on-primary-container$/, t => t.icons !== null && !(t.selected && t.disabled)],
  [/^--md-sys-color-on-surface$/, t => !t.selected || t.disabled],
  [/^--md-sys-color-on-surface-variant$/, t => !t.selected && t.interact !== null],
  [/^--md-sys-color-outline$/, t => !t.selected && !t.disabled],
  [/^--md-sys-color-primary-container$/, t => t.selected && t.interact !== null],
  [/^--md-sys-color-primary$/, t => t.selected],
  [/^--md-sys-color-surface-container-highest$/, t => !t.selected || t.icons === 'both'],
  [/^--md-sys-color-surface$/, t => t.selected && t.disabled],
];

export function shownIn(token) {
  if (NEVER_SHOWN.has(token)) return null;
  const shows = SHOWN_IN.find(([pattern]) => pattern.test(token))?.[1];
  return shows ? Object.keys(states).filter(name => shows(TRAITS[name])) : null;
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/switch.ts).
export { examples } from '../../packages/docs/src/examples/switch.ts';
