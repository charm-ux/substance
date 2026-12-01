// The chips as the differential specs see them: their entry modules in each library, the parts whose computed styles the
// token diff compares, the states each chip is rendered in, their public tokens, and the examples of their docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/chip.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { probeFor, tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, SUBSTANCE } from './support/fixtures.mjs';

export const PAGE = 'chip';

export const MODULES = ['assist-chip', 'chip-set', 'filter-chip', 'input-chip', 'suggestion-chip'];
export const entries = {
  material: MODULES.map(m => `${MATERIAL}chips/${m}.js`),
  substance: MODULES.map(m => `${SUBSTANCE}chips/${m}.js`),
};

// The examples also use <md-outlined-text-field>, which both libraries have, and <md-icon>, which Substance does not have
// yet: the visual diff loads @material/web's md-icon in both pages, so the icons render the same and only the chips differ.
export const exampleEntries = {
  material: [...entries.material, `${MATERIAL}textfield/outlined-text-field.js`, `${MATERIAL}icon/icon.js`],
  substance: [...entries.substance, `${SUBSTANCE}textfield/outlined-text-field.js`, `${MATERIAL}icon/icon.js`],
};

// The chips with tokens; md-chip-set reads none.
export const VARIANTS = ['assist', 'filter', 'input', 'suggestion'];

// An icon for the icon slot (the docs use <md-icon> and <img>; any element works).
const ICON = '<svg slot="icon" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
// Each chip sits 48px from the stage's corner: its touch target is 48px high and centred on it, so at the corner it would
// cover (0, 0), where the harness parks the pointer between states, and be hovered.
const chip = (tag, attributes = '', icon = false) => `<div style="padding: 48px"><${tag}${attributes}>${icon ? ICON : ''}Chip</${tag}></div>`;

// Every state the chips' styles distinguish, by chip. All chips: at rest, with an icon, disabled and soft-disabled (with
// an icon), hovered, keyboard-focused and pressed (with an icon, so the icon colours of the state are seen too), and the
// wrapper touch target, whose margin follows the container height (touch-target="none" only hides the touch area, which
// no token styles: chip.api.spec.mjs covers it). Right to left (the spacing is inline): with an icon, and on the filter
// chip removable, so the leading and trailing spacing are both seen in each chip. The assist, filter and suggestion chips:
// elevated, at rest, disabled and in each interaction. The filter and input chips: selected, at rest, disabled and in each
// interaction, and with the trailing remove button (the filter chip's `removable`; every input chip has it). The input
// chip: an avatar, at rest and disabled, and remove-only, whose focus lands on the remove button. Each state is a markup
// plus the traits the token rules below read.
//
// The token spec runs each token in two halves of the states, so that every test stays short in the slowest engine: the
// states every chip has (`at rest and interacting`), and the chip's own (elevated, selected, removable, avatar,
// remove-only).
const TRAITS = Object.fromEntries(VARIANTS.map(v => [v, {}]));
const STATES = Object.fromEntries(VARIANTS.map(v => [v, {}]));
const KINDS = Object.fromEntries(VARIANTS.map(v => [v, []]));
function state(variant, name, { attributes = '', icon = false, interact, dir, ...traits } = {}) {
  const tag = `md-${variant}-chip`;
  STATES[variant][name] = { markup: chip(tag, attributes, icon), ...(interact ? { interact } : {}), ...(dir ? { dir } : {}) };
  const kind = traits.avatar ? 'avatar' : traits.removeOnly ? 'remove-only' : traits.elevated ? 'elevated' : traits.selected ? 'selected'
    : traits.trailing && variant === 'filter' ? 'removable' : null;
  KINDS[variant].push([name, kind]);
  TRAITS[variant][name] = { icon, interact: interact ?? null, disabled: false, elevated: false, selected: false, trailing: false,
    avatar: false, removeOnly: false, touch: null, ...traits };
}
for (const variant of VARIANTS) {
  // The filter chip's remove button needs `removable`; the input chip always has one.
  const trailing = variant === 'input';
  const base = { trailing };
  state(variant, 'default', base);
  state(variant, 'icon', { ...base, icon: true });
  if (variant !== 'filter') state(variant, 'icon rtl', { ...base, icon: true, dir: 'rtl' });
  state(variant, 'disabled', { ...base, attributes: ' disabled', icon: true, disabled: true });
  state(variant, 'soft-disabled', { ...base, attributes: ' soft-disabled', icon: true, disabled: true });
  for (const interact of ['hover', 'focus', 'press']) state(variant, interact, { ...base, icon: true, interact });
  state(variant, 'touch-target wrapper', { ...base, attributes: ' touch-target="wrapper"', touch: 'wrapper' });
  if (variant !== 'input') {
    const elevated = { ...base, elevated: true, icon: true };
    state(variant, 'elevated', { ...elevated, attributes: ' elevated' });
    state(variant, 'elevated disabled', { ...elevated, attributes: ' elevated disabled', disabled: true });
    for (const interact of ['hover', 'focus', 'press']) state(variant, `elevated ${interact}`, { ...elevated, attributes: ' elevated', interact });
  }
  if (variant === 'filter' || variant === 'input') {
    const removable = variant === 'filter' ? ' removable' : '';
    const sel = { icon: true, trailing: true, selected: true };
    state(variant, 'selected', { ...sel, attributes: `${removable} selected` });
    state(variant, 'disabled selected', { ...sel, attributes: `${removable} disabled selected`, disabled: true });
    for (const interact of ['hover', 'focus', 'press']) state(variant, `${interact} selected`, { ...sel, attributes: `${removable} selected`, interact });
    if (variant === 'filter') {
      state(variant, 'removable', { icon: true, trailing: true, attributes: ' removable' });
      state(variant, 'removable rtl', { icon: true, trailing: true, attributes: ' removable', dir: 'rtl' });
      state(variant, 'removable disabled', { icon: true, trailing: true, attributes: ' removable disabled', disabled: true });
      for (const interact of ['hover', 'press']) state(variant, `removable ${interact}`, { icon: true, trailing: true, attributes: ' removable', interact });
      state(variant, 'elevated selected', { ...sel, trailing: false, elevated: true, attributes: ' elevated selected' });
      state(variant, 'elevated disabled selected', { ...sel, trailing: false, elevated: true, attributes: ' elevated disabled selected', disabled: true });
    }
  }
  if (variant === 'input') {
    state(variant, 'avatar', { ...base, attributes: ' avatar', icon: true, avatar: true });
    state(variant, 'avatar disabled', { ...base, attributes: ' avatar disabled', icon: true, avatar: true, disabled: true });
    state(variant, 'remove-only focus', { ...base, attributes: ' remove-only', icon: true, removeOnly: true, interact: 'focus' });
  }
}

// Each chip's states in two halves: name -> states.
export const HALVES = Object.fromEntries(VARIANTS.map(v => {
  const own = [...new Set(KINDS[v].map(([, kind]) => kind).filter(Boolean))];
  const named = own.length > 1 ? `${own.slice(0, -1).join(', ')} and ${own.at(-1)}` : own[0];
  return [v, {
    'at rest and interacting': KINDS[v].filter(([, kind]) => !kind).map(([name]) => name),
    [named]: KINDS[v].filter(([, kind]) => kind).map(([name]) => name),
  }];
}));

// The parts whose computed styles are compared: the host (shape, touch-target margin), the container and its background
// layer, the outline, the primary action (spacing), the label, the leading icon and the slotted icon, the checkmark of a
// selected filter chip, the touch target, the focus ring, the ripple's hover and pressed layers, the elevation's two
// shadows where the chip is elevated, and the remove button with its icon, focus ring and ripple where it has one.
const parts = variant => ({
  host: {},
  container: { shadow: '.container' },
  'container layer': { shadow: '.container', pseudo: '::before' },
  outline: { shadow: '.outline' },
  primary: { shadow: '.primary.action' },
  label: { shadow: '.label' },
  'leading icon': { shadow: '.leading.icon' },
  icon: { light: '[slot=icon]' },
  touch: { shadow: '.touch' },
  'focus-ring': { shadow: 'md-focus-ring' },
  'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
  'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
  ...(variant === 'input' ? {} : {
    'shadow key': { shadow: ['md-elevation', '.shadow'], pseudo: '::before' },
    'shadow ambient': { shadow: ['md-elevation', '.shadow'], pseudo: '::after' },
  }),
  ...(variant === 'filter' ? { checkmark: { shadow: '.checkmark' } } : {}),
  ...(variant === 'filter' || variant === 'input' ? {
    trailing: { shadow: '.trailing.action' },
    'trailing icon': { shadow: '.trailing.icon' },
    'trailing focus-ring': { shadow: '.trailing.action md-focus-ring' },
    'trailing ripple hover': { shadow: ['.trailing.action md-ripple', '.surface'], pseudo: '::before' },
    'trailing ripple pressed': { shadow: ['.trailing.action md-ripple', '.surface'], pseudo: '::after' },
  } : {}),
});

export const components = Object.fromEntries(VARIANTS.map(v => {
  const i = MODULES.indexOf(`${v}-chip`);
  return [v, { tag: `md-${v}-chip`, entries: { reference: entries.material[i], candidate: entries.substance[i] }, parts: parts(v), states: STATES[v] }];
}));

// The public tokens each chip reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(VARIANTS.map(v => [v, tokensFromInventory(`${v}-chip`)]));

// A value to set a token to: a font family for a font, a weight for a weight, a length for the input chip's shapes (whose
// first fallback is a calc() of the container height); otherwise one chosen from the type of its default.
export function valueFor(token, fallbacks) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-medium$/.test(token)) return '700';
  for (const f of fallbacks) {
    const value = probeFor(f);
    if (value) return value;
  }
  return null;
}

// Quirks: tokens no state shows, in @material/web as in Substance. The token diff proves both: equal to @material/web,
// and no effect anywhere.
// - The focus outline colour: its rule, `:where(:focus) .outline`, needs a focused ancestor of the outline, but the
//   outline is a sibling of the focused action, so a focused chip keeps its resting outline colour.
// - The selected focus colours: their rules, `:where(.selected:focus) ...`, need the container, which holds the
//   `selected` class, to be focused, and it never takes focus (its actions do), so a focused selected chip keeps the
//   selected resting colours.
// - The input chip's trailing space: every input chip has the remove button, whose `has-trailing` class sets the primary
//   action's end padding to 0 in place of the token.
const NEVER = {
  assist: ['focus-outline-color'],
  filter: ['focus-outline-color', 'selected-focus-label-text-color', 'selected-focus-leading-icon-color',
    'selected-focus-trailing-icon-color'],
  input: ['focus-outline-color', 'selected-focus-label-text-color', 'selected-focus-leading-icon-color',
    'selected-focus-trailing-icon-color', 'trailing-space'],
  suggestion: ['focus-outline-color'],
};
export const NEVER_SHOWN = Object.fromEntries(VARIANTS.map(v => [v, new Set(NEVER[v].map(n => `--md-${v}-chip-${n}`))]));

// The tokens that show only while the remove button has keyboard focus, which the harness's focus interaction (the host's
// focus(), which focuses the primary action) does not reach on a filter chip: the token spec proves these on their own,
// with the remove button focused (`chip.focus({trailing: true})`). On an input chip the remove-only state reaches it.
export const TRAILING_FOCUS = { filter: new Set(['--md-filter-chip-focus-trailing-icon-color']) };

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance), as a predicate over the state's traits; a token no rule names shows in every state (the
// container's height and shape, the typography, and on the input chip the icon size and spacing its remove button always
// shows). Every other state is listed in `noEffect` with the first state that shows the token, and the token diff proves
// both: that the token changes nothing in a listed state and something in every other one.
//
// The interaction rules (`:hover`, `:focus`, `:active`) come in that order, so a pressed chip, which is also hovered and
// (in Chromium) focused, shows the pressed tokens only. The ripple's colours apply in every state (its layers are only
// transparent at rest); its opacities show while hovered or pressed. Quirk: a disabled selected chip keeps its selected
// label, icon and remove-icon colours (the selected rules come after the disabled ones), so the disabled colours show
// only unselected; the disabled opacities show in both.
const hovered = t => t.interact === 'hover';
const pressed = t => t.interact === 'press';
const focused = t => t.interact === 'focus';
// At rest, or keyboard-focused on the remove button (remove-only), where the primary action keeps its resting colours.
const resting = t => !t.interact || t.removeOnly;
const RULES = [
  // Unselected colours, by interaction, and at rest.
  ['label-text-color', t => !t.selected && !t.disabled && resting(t)],
  ['leading-icon-color', t => !t.selected && !t.disabled && resting(t)],
  [/^(?:hover-label-text|hover-leading-icon)-color$/, t => !t.selected && hovered(t)],
  [/^(?:focus-label-text|focus-leading-icon)-color$/, t => !t.selected && focused(t) && !t.removeOnly],
  [/^(?:pressed-label-text|pressed-leading-icon)-color$/, t => !t.selected && pressed(t)],
  ['trailing-icon-color', t => t.trailing && !t.selected && !t.disabled && (!t.interact || (focused(t) && !t.removeOnly))],
  ['hover-trailing-icon-color', t => t.trailing && !t.selected && hovered(t)],
  ['focus-trailing-icon-color', t => t.removeOnly && focused(t)],
  ['pressed-trailing-icon-color', t => t.trailing && !t.selected && pressed(t)],
  // Selected colours: at rest and focused (see the quirk above), hovered, pressed.
  [/^selected-(?:label-text|leading-icon)-color$/, t => t.selected && (!t.interact || focused(t))],
  [/^selected-hover-(?:label-text|leading-icon)-color$/, t => t.selected && hovered(t)],
  [/^selected-pressed-(?:label-text|leading-icon)-color$/, t => t.selected && pressed(t)],
  ['selected-trailing-icon-color', t => t.selected && t.trailing && (!t.interact || focused(t))],
  ['selected-hover-trailing-icon-color', t => t.selected && t.trailing && hovered(t)],
  ['selected-pressed-trailing-icon-color', t => t.selected && t.trailing && pressed(t)],
  ['selected-container-color', t => t.selected && !t.disabled && !t.elevated],
  ['selected-outline-width', t => t.selected && !t.elevated],
  // The ripple.
  [/^(?:hover|pressed)-state-layer-color$/, t => !t.selected],
  ['hover-state-layer-opacity', t => !t.selected && (hovered(t) || pressed(t))],
  ['pressed-state-layer-opacity', t => !t.selected && pressed(t)],
  [/^selected-(?:hover|pressed)-state-layer-color$/, t => t.selected],
  ['selected-hover-state-layer-opacity', t => t.selected && (hovered(t) || pressed(t))],
  ['selected-pressed-state-layer-opacity', t => t.selected && pressed(t)],
  // Disabled colours and opacities (the avatar has its own opacity; an elevated chip has no outline).
  [/^disabled-(?:label-text|leading-icon)-color$/, t => t.disabled && !t.selected],
  ['disabled-label-text-opacity', t => t.disabled],
  ['disabled-leading-icon-opacity', t => t.disabled && !t.avatar],
  [/^disabled-outline-(?:color|opacity)$/, t => t.disabled && !t.elevated],
  [/^disabled-selected-container-(?:color|opacity)$/, t => t.disabled && t.selected && !t.elevated],
  ['disabled-trailing-icon-color', t => t.disabled && t.trailing && !t.selected],
  ['disabled-trailing-icon-opacity', t => t.disabled && t.trailing],
  ['disabled-avatar-opacity', t => t.disabled && t.avatar],
  // The outline: its colour unless disabled, its width unless selected; an elevated chip has none.
  ['outline-color', t => !t.disabled && !t.elevated],
  ['outline-width', t => !t.selected && !t.elevated],
  // Elevated chips.
  ['elevated-container-color', t => t.elevated && !t.selected && !t.disabled],
  ['elevated-selected-container-color', t => t.elevated && t.selected],
  ['elevated-container-elevation', t => t.elevated && !t.disabled && !t.interact],
  ['elevated-container-shadow-color', t => t.elevated],
  [/^elevated-disabled-container-(?:elevation|opacity)$/, t => t.elevated && t.disabled],
  ['elevated-disabled-container-color', t => t.elevated && t.disabled && !t.selected],
  ['elevated-hover-container-elevation', t => t.elevated && hovered(t)],
  ['elevated-focus-container-elevation', t => t.elevated && focused(t)],
  ['elevated-pressed-container-elevation', t => t.elevated && pressed(t)],
  // Spacing and icons: with an icon (a selected filter chip shows its checkmark), without one, with the remove button.
  ['with-leading-icon-leading-space', t => t.icon && !t.avatar],
  ['leading-space', t => !t.icon],
  ['with-trailing-icon-trailing-space', t => t.trailing],
  ['trailing-space', t => !t.trailing],
  [/^(?:icon-size|icon-label-space)$/, t => t.icon || t.trailing],
  [/^avatar-(?:shape|size)$/, t => t.avatar],
];
// System colours and shapes, by what they colour by default in each chip.
const SYSTEM = {
  assist: [
    ['--md-sys-color-outline', t => !t.disabled && !t.elevated],
    ['--md-sys-color-primary', t => !t.disabled],
    ['--md-sys-color-shadow', t => t.elevated],
    ['--md-sys-color-surface-container-low', t => t.elevated && !t.disabled],
  ],
  filter: [
    // Quirk: an elevated, disabled and selected chip keeps the selected container colour and label colours.
    ['--md-sys-color-on-surface', t => t.disabled && !(t.elevated && t.selected)],
    ['--md-sys-color-outline', t => !t.disabled && !t.elevated],
    ['--md-sys-color-primary', t => !t.disabled && !t.selected],
    ['--md-sys-color-secondary-container', t => t.selected && (!t.disabled || t.elevated)],
    ['--md-sys-color-shadow', t => t.elevated],
    ['--md-sys-color-surface-container-low', t => t.elevated && !t.selected && !t.disabled],
  ],
  input: [
    ['--md-sys-color-on-secondary-container', t => t.selected],
    ['--md-sys-color-on-surface', t => t.disabled],
    ['--md-sys-color-on-surface-variant', t => !t.selected],
    ['--md-sys-color-outline', t => !t.disabled],
    // Quirk (above): a disabled selected chip keeps its selected leading-icon colour, which defaults to primary.
    ['--md-sys-color-primary', t => !t.disabled || t.selected],
    ['--md-sys-color-secondary-container', t => t.selected && !t.disabled],
    ['--md-sys-shape-corner-full', t => t.avatar],
    ['--md-sys-shape-corner-small', t => !t.avatar],
  ],
  suggestion: [
    ['--md-sys-color-on-surface', t => t.disabled],
    ['--md-sys-color-outline', t => !t.disabled && !t.elevated],
    ['--md-sys-color-primary', t => !t.disabled],
    ['--md-sys-color-shadow', t => t.elevated],
    ['--md-sys-color-surface-container-low', t => t.elevated && !t.disabled],
  ],
};
// Rules that hold for one chip only: the input chip's icon size, spacing and trailing space (its remove button is always
// there, so they show in every state, except the trailing space, which no state shows: see NEVER_SHOWN).
const OWN = { input: new Set(['icon-size', 'icon-label-space', 'with-trailing-icon-trailing-space']) };

export function shownIn(variant, token) {
  if (NEVER_SHOWN[variant].has(token) || TRAILING_FOCUS[variant]?.has(token)) return null;
  const states = Object.keys(STATES[variant]);
  const prefix = `--md-${variant}-chip-`;
  let shows;
  if (token.startsWith(prefix)) {
    const name = token.slice(prefix.length);
    if (OWN[variant]?.has(name)) return null;
    shows = RULES.find(([pattern]) => (typeof pattern === 'string' ? pattern === name : pattern.test(name)))?.[1];
  } else {
    shows = SYSTEM[variant].find(([name]) => name === token)?.[1];
  }
  return shows ? states.filter(name => shows(TRAITS[variant][name])) : null;
}

// Tokens with no visible effect in a state, each with the state that shows it (see `shownIn`).
export const noEffect = Object.fromEntries(VARIANTS.map(v => {
  const out = {};
  for (const token of tokens[v].keys()) {
    const shows = shownIn(v, token);
    if (!shows) continue;
    for (const state of Object.keys(STATES[v])) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return [v, out];
}));

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/chip.ts).
export { examples } from '../../packages/docs/src/examples/chip.ts';
