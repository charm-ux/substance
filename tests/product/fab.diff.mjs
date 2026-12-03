// md-fab and md-branded-fab as the differential specs see them: their entry modules in each library, the parts whose
// computed styles the token diff compares, the states they are rendered in, their public tokens, and the examples of the
// FAB docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/fab.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';
import { probeFor, tokensFromInventory } from './support/token-diff.mjs';

export const PAGE = 'fab';

export const VARIANTS = ['fab', 'branded-fab'];

export const entries = {
  fab: { material: `${MATERIAL}fab/fab.js`, substance: substanceUrl('fab/fab') },
  'branded-fab': { material: `${MATERIAL}fab/branded-fab.js`, substance: substanceUrl('fab/branded-fab') },
  icon: { material: `${MATERIAL}icon/icon.js`, substance: substanceUrl('icon/icon') },
};

// Both FABs and md-icon (the docs examples' icons), for the visual differential and the API checks.
export const both = {
  material: [entries.fab.material, entries['branded-fab'].material, entries.icon.material],
  substance: [entries.fab.substance, entries['branded-fab'].substance, entries.icon.substance],
};

// An icon in the icon slot (any element works; the docs use an <md-icon> or an <svg>).
const ICON_MARKUP = '<svg slot="icon" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

// One state: its markup, from the attributes and whether it has a label, and the traits the token rules read.
function state(tag, { attributes = '', label = false, dir, interact, ...traits }) {
  const markup = `<${tag}${attributes}${label ? ' label="Label"' : ''}>${ICON_MARKUP}</${tag}>`;
  return {
    state: { markup, ...(dir ? { dir } : {}), ...(interact ? { interact } : {}) },
    traits: { size: 'medium', variant: 'surface', lowered: false, extended: label, wrapper: false, interact: interact ?? null, ...traits },
  };
}

function describe(tag, defs) {
  const states = {};
  const traits = {};
  for (const [name, def] of Object.entries(defs)) {
    const s = state(tag, def);
    states[name] = s.state;
    traits[name] = s.traits;
  }
  return { states, traits };
}

// md-fab: every size, the lowered elevation, each colour variant (extended, so its label colour shows too), the extended
// FAB in both directions, each interaction (extended, so the label colours of the interaction would show), lowered (with
// no label, so the container width shows) and in every colour variant (extended), and the touch targets.
const fabStates = describe('md-fab', {
  default: {},
  small: { attributes: ' size="small"', size: 'small' },
  large: { attributes: ' size="large"', size: 'large' },
  lowered: { attributes: ' lowered', lowered: true },
  extended: { label: true },
  'extended rtl': { label: true, dir: 'rtl' },
  primary: { attributes: ' variant="primary"', label: true, variant: 'primary' },
  secondary: { attributes: ' variant="secondary"', label: true, variant: 'secondary' },
  tertiary: { attributes: ' variant="tertiary"', label: true, variant: 'tertiary' },
  hover: { label: true, interact: 'hover' },
  focus: { label: true, interact: 'focus' },
  press: { label: true, interact: 'press' },
  'lowered hover': { attributes: ' lowered', lowered: true, interact: 'hover' },
  'lowered focus': { attributes: ' lowered', lowered: true, interact: 'focus' },
  'lowered press': { attributes: ' lowered', lowered: true, interact: 'press' },
  'primary hover': { attributes: ' variant="primary"', label: true, variant: 'primary', interact: 'hover' },
  'primary focus': { attributes: ' variant="primary"', label: true, variant: 'primary', interact: 'focus' },
  'primary press': { attributes: ' variant="primary"', label: true, variant: 'primary', interact: 'press' },
  'secondary hover': { attributes: ' variant="secondary"', label: true, variant: 'secondary', interact: 'hover' },
  'secondary focus': { attributes: ' variant="secondary"', label: true, variant: 'secondary', interact: 'focus' },
  'secondary press': { attributes: ' variant="secondary"', label: true, variant: 'secondary', interact: 'press' },
  'tertiary hover': { attributes: ' variant="tertiary"', label: true, variant: 'tertiary', interact: 'hover' },
  'tertiary focus': { attributes: ' variant="tertiary"', label: true, variant: 'tertiary', interact: 'focus' },
  'tertiary press': { attributes: ' variant="tertiary"', label: true, variant: 'tertiary', interact: 'press' },
  'touch-target wrapper': { attributes: ' touch-target="wrapper"', wrapper: true },
  'small touch-target wrapper': { attributes: ' size="small" touch-target="wrapper"', size: 'small', wrapper: true },
  'large touch-target wrapper': { attributes: ' size="large" touch-target="wrapper"', size: 'large', wrapper: true },
  'touch-target none': { attributes: ' touch-target="none"' },
});

// md-branded-fab: the same, without colour variants (the interactions extended, the lowered ones not). Quirks: size="small" renders a medium FAB, and a variant changes
// nothing; both are states here, so the token diff shows them as @material/web draws them.
const brandedStates = describe('md-branded-fab', {
  default: {},
  small: { attributes: ' size="small"' },
  large: { attributes: ' size="large"', size: 'large' },
  primary: { attributes: ' variant="primary"' },
  lowered: { attributes: ' lowered', lowered: true },
  extended: { label: true },
  'extended rtl': { label: true, dir: 'rtl' },
  hover: { label: true, interact: 'hover' },
  focus: { label: true, interact: 'focus' },
  press: { label: true, interact: 'press' },
  'lowered hover': { attributes: ' lowered', lowered: true, interact: 'hover' },
  'lowered focus': { attributes: ' lowered', lowered: true, interact: 'focus' },
  'lowered press': { attributes: ' lowered', lowered: true, interact: 'press' },
  'touch-target wrapper': { attributes: ' touch-target="wrapper"', wrapper: true },
  'large touch-target wrapper': { attributes: ' size="large" touch-target="wrapper"', size: 'large', wrapper: true },
  'touch-target none': { attributes: ' touch-target="none"' },
});

const STATES = { fab: fabStates.states, 'branded-fab': brandedStates.states };
const TRAITS = { fab: fabStates.traits, 'branded-fab': brandedStates.traits };

// The parts whose computed styles are compared: the host (its margin around a wrapper touch target), the native button
// (container colour, size, shape and the icon colour of an interaction), the icon wrapper and the slotted icon, the label
// of an extended FAB, the touch target, the focus ring, the ripple's hover and pressed layers and the elevation's two
// shadows.
const PARTS = {
  host: {},
  fab: { shadow: '.fab' },
  'icon wrapper': { shadow: '.icon' },
  icon: { light: '[slot=icon]' },
  label: { shadow: '.label' },
  touch: { shadow: '.touch-target' },
  'focus-ring': { shadow: 'md-focus-ring' },
  'ripple hover': { shadow: ['md-ripple', '.surface'], pseudo: '::before' },
  'ripple pressed': { shadow: ['md-ripple', '.surface'], pseudo: '::after' },
  'shadow key': { shadow: ['md-elevation', '.shadow'], pseudo: '::before' },
  'shadow ambient': { shadow: ['md-elevation', '.shadow'], pseudo: '::after' },
};

export const components = Object.fromEntries(VARIANTS.map(v => [v, {
  tag: `md-${v}`,
  entries: { reference: entries[v].material, candidate: entries[v].substance },
  parts: PARTS,
  states: STATES[v],
}]));

// The public tokens each FAB reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = Object.fromEntries(VARIANTS.map(v => [v, tokensFromInventory(v)]));

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight). The container height and width grow the FAB
// (72px, no size's default) rather than shrink it to the harness's 7px: a hovered or pressed FAB that shrank would leave
// the pointer, placed at its centre before the token is set, on the edge of its touch target, where WebKit's hit test
// for :hover is not deterministic.
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-medium$/.test(token)) return '700';
  if (/-container-(?:height|width)$/.test(token)) return '72px';
  return null;
}

export const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);

// The states in which a token has a visible effect, by what it styles. Every other state is listed in `noEffect` with the
// first state that shows the token, and the token diff proves both: that the token changes nothing in a listed state and
// something in every other one. The rules hold for both FABs: a branded FAB is always the surface colour, as it has no
// colour variants. Token names are matched without their prefix (`--md-fab-` or `--md-fab-branded-`).
//
// The interaction rules (`:focus`, `:hover`, `:active`) come in that order, so a pressed FAB shows the pressed tokens
// only. The ripple's colours apply in every state (its layers are only transparent at rest); its opacities show while
// hovered or pressed. A colour variant has its own container, icon, label and ripple colours; an extended FAB has no size
// (`size` sets no class with a label), so the medium tokens apply to it; the lowered tokens replace the container colour
// and the elevations.
const COLOURS = ['primary', 'secondary', 'tertiary'];
const INTERACTION = { focus: 'focus', hover: 'hover', pressed: 'press' };
const surface = t => t.variant === 'surface';
const medium = t => t.size === 'medium';
const RULES = [
  ['container-color', t => surface(t) && !t.lowered],
  ['container-elevation', t => !t.lowered && !t.interact],
  ['container-shadow-color', () => true],
  [/^container-(?:height|shape(?:-(?:start|end)-(?:start|end))?)$/, medium],
  ['container-width', t => medium(t) && !t.extended],
  [/^(focus|hover|pressed)-container-elevation$/, (t, m) => !t.lowered && t.interact === INTERACTION[m[1]]],
  [/^(focus|hover|pressed)-icon-color$/, (t, m) => surface(t) && t.interact === INTERACTION[m[1]]],
  [/^(?:hover|pressed)-state-layer-color$/, surface],
  ['hover-state-layer-opacity', t => t.interact === 'hover' || t.interact === 'press'],
  ['pressed-state-layer-opacity', t => t.interact === 'press'],
  ['icon-color', surface],
  ['icon-size', medium],
  ['label-text-color', t => surface(t) && t.extended],
  [/^label-text-(?:font|line-height|size|weight)$/, t => t.extended],
  [/^large-/, t => t.size === 'large'],
  [/^small-/, t => t.size === 'small'],
  ['lowered-container-color', t => t.lowered],
  ['lowered-container-elevation', t => t.lowered && !t.interact],
  [/^lowered-(focus|hover|pressed)-container-elevation$/, (t, m) => t.lowered && t.interact === INTERACTION[m[1]]],
  [/^(primary|secondary|tertiary)-(?:container|icon|(?:hover|pressed)-state-layer)-color$/, (t, m) => t.variant === m[1]],
  [/^(primary|secondary|tertiary)-(focus|hover|pressed)-icon-color$/, (t, m) => t.variant === m[1] && t.interact === INTERACTION[m[2]]],
  [/^(primary|secondary|tertiary)-label-text-color$/, (t, m) => t.variant === m[1] && t.extended],
];
// System tokens, by what they style by default.
const SYSTEM = [
  [/^--md-(?:ref-typeface-|sys-typescale-label-large-)/, t => t.extended],
  ['--md-sys-color-on-surface', t => t.extended],
  ['--md-sys-color-primary', surface],
  ['--md-sys-color-shadow', () => true],
  ['--md-sys-color-surface-container-high', t => surface(t) && !t.lowered],
  ['--md-sys-color-surface-container-low', t => t.lowered],
  [/^--md-sys-color-(?:on-)?(primary|secondary|tertiary)-container$/, (t, m) => t.variant === m[1]],
  ['--md-sys-shape-corner-extra-large', t => t.size === 'large'],
  ['--md-sys-shape-corner-large', medium],
  ['--md-sys-shape-corner-medium', t => t.size === 'small'],
];

// Quirk: the hover, focus and pressed label colours never show. @material/web's rules for them select a `.fab` inside
// the `.fab` (`.fab:hover .fab .label`), which no FAB renders, so an extended FAB keeps its resting label colour.
const NEVER = new RegExp(`^(?:(?:${COLOURS.join('|')})-)?(?:focus|hover|pressed)-label-text-color$`);
const prefix = variant => (variant === 'branded-fab' ? '--md-fab-branded-' : '--md-fab-');
export const NEVER_SHOWN = Object.fromEntries(VARIANTS.map(v => [v,
  new Set([...tokens[v].keys()].filter(t => t.startsWith(prefix(v)) && NEVER.test(t.slice(prefix(v).length))))]));

const match = (rules, name) => {
  for (const [pattern, shows] of rules) {
    const m = typeof pattern === 'string' ? (pattern === name ? [name] : null) : pattern.exec(name);
    if (m) return t => shows(t, m);
  }
  return null;
};

// The states that show `token`, or null for a token no state shows (NEVER_SHOWN) or no rule names.
export function shownIn(variant, token) {
  if (NEVER_SHOWN[variant].has(token)) return null;
  const shows = token.startsWith(prefix(variant)) ? match(RULES, token.slice(prefix(variant).length)) : match(SYSTEM, token);
  return shows ? Object.keys(STATES[variant]).filter(name => shows(TRAITS[variant][name])) : null;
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

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/fab.ts).
export { examples } from '../../packages/docs/src/examples/fab.ts';

export { STATES };
