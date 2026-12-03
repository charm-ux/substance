// md-slider as the differential specs see it: its entry modules in each library, the parts whose computed styles the
// token diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'slider';

export const entries = {
  material: [`${MATERIAL}slider/slider.js`],
  substance: substanceUrl(['slider/slider']),
};

// Each slider sits 48px from the stage's corner, so the pointer the harness parks at (0, 0) between states is not over
// it. The slider is 200px wide (its minimum inline size): the centre of the host, where the harness hovers and presses, is
// the middle of the track, so value 50 of the default 0-100 range.
const box = (attributes = '') => `<div style="padding: 48px"><md-slider${attributes}></md-slider></div>`;

// Every state the slider styles distinguish. Single: at rest (the value defaults to the middle), in RTL (the active
// track's clip is mirrored), disabled, with tick marks enabled and disabled, labeled, and hovered, keyboard-focused and
// pressed on its handle (labeled, so the label's shown state is read too). Range: at rest with the start handle at the
// centre, hovered and pressed there (the start handle) and keyboard-focused (focus() focuses the end handle), with both
// handles at the same value (the top handle's outline), and in RTL. Each state is a markup plus the traits the token
// rules below read.
const TRAITS = {};
const states = {};
function state(name, attributes, { disabled = false, range = false, ticks = false, labeled = false, overlap = false, interact, dir } = {}) {
  states[name] = { markup: box(attributes), ...(interact ? { interact } : {}), ...(dir ? { dir } : {}) };
  TRAITS[name] = { disabled, range, ticks, labeled, overlap, interact: interact ?? null };
}
state('default', '');
state('rtl', ' value="20"', { dir: 'rtl' });
state('disabled', ' disabled', { disabled: true });
state('ticks', ' ticks step="10"', { ticks: true });
state('ticks disabled', ' ticks step="10" disabled', { ticks: true, disabled: true });
state('labeled', ' labeled', { labeled: true });
for (const interact of ['hover', 'focus', 'press']) state(interact, ' labeled', { labeled: true, interact });
state('range', ' range value-start="50" value-end="75"', { range: true });
for (const interact of ['hover', 'focus', 'press']) {
  state(`range ${interact}`, ' range labeled value-start="50" value-end="75"', { range: true, labeled: true, interact });
}
state('range overlapping', ' range labeled value-start="50" value-end="50"', { range: true, labeled: true, overlap: true });
state('range rtl', ' range value-start="20" value-end="60"', { range: true, dir: 'rtl' });

// The handle parts, for the end handle (every slider has one) and the start handle (range only).
const handleParts = name => ({
  [`handle ${name}`]: { shadow: `.handle.${name}` },
  [`nub ${name}`]: { shadow: `.handle.${name} > .handleNub` },
  [`label ${name}`]: { shadow: `.handle.${name} .label` },
  [`label ${name} arrow`]: { shadow: `.handle.${name} .label`, pseudo: '::before' },
  [`label ${name} content`]: { shadow: `.handle.${name} .labelContent` },
  [`input ${name}`]: { shadow: `input.${name}` },
  [`focus-ring ${name}`]: { shadow: `.handle.${name} md-focus-ring` },
  [`ripple ${name} hover`]: { shadow: [`md-ripple.${name}`, '.surface'], pseudo: '::before' },
  [`ripple ${name} pressed`]: { shadow: [`md-ripple.${name}`, '.surface'], pseudo: '::after' },
  [`elevation ${name}`]: { shadow: [`.handle.${name} md-elevation`, '.shadow'], pseudo: '::before' },
  [`elevation ${name} key`]: { shadow: [`.handle.${name} md-elevation`, '.shadow'], pseudo: '::after' },
});

export const component = {
  tag: 'md-slider',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (its size and disabled opacity), the container, the inactive and active tracks, the tick marks, the handle
  // container, and for each handle: the handle, its nub, its label with its arrow and text, its native input, focus
  // ring, ripple layers and elevation shadows.
  parts: {
    host: {},
    container: { shadow: '.container' },
    'inactive track': { shadow: '.track', pseudo: '::before' },
    'active track': { shadow: '.track', pseudo: '::after' },
    'inactive tickmarks': { shadow: '.tickmarks', pseudo: '::before' },
    'active tickmarks': { shadow: '.tickmarks', pseudo: '::after' },
    'handle-container': { shadow: '.handleContainer' },
    ...handleParts('end'),
    ...handleParts('start'),
  },
  states,
};

// The public tokens md-slider reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('slider');

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  if (/-font$|typeface-plain$/.test(token)) return 'serif';
  if (/-weight$|weight-medium$/.test(token)) return '700';
  return null;
}

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance); a token no rule names shows in every state (the sizes and shapes of the tracks, handles,
// state layer and tick marks, the handle's shadow colour and the ripple's colours, which its layers always carry). Every
// other state is listed in `noEffect` with the first state that shows the token, and the token diff proves both: that
// the token changes nothing in a listed state and something in every other one.
//
// The handle's interaction colours come in the order focus, hover, pressed, so a pressed handle (hovered and focused too)
// shows the pressed colour only, and a hovered one the hover colour. A range slider's other handle keeps the resting
// colour in every interaction. The label is drawn (scaled to nothing) whenever `labeled` is set, so its tokens show in
// every labeled state, shown or not.
const SHOWN_IN = [
  // Disabled: the disabled colours, opacities and elevation, and the tick marks' disabled colour.
  [/^--md-slider-with-tick-marks-disabled-container-color$/, t => t.ticks && t.disabled],
  [/^--md-slider-disabled-|^--md-sys-color-on-surface$/, t => t.disabled],
  // Tick marks: the active ones in both states (disabled, they keep their colour under the host's opacity), the inactive
  // ones only enabled.
  [/^--md-slider-with-tick-marks-active-container-color$/, t => t.ticks],
  [/^--md-slider-with-tick-marks-inactive-container-color$|^--md-sys-color-on-surface-variant$/, t => t.ticks && !t.disabled],
  // The handle in each interaction, and the ripple's opacities (a pressed handle is hovered too).
  [/^--md-slider-focus-handle-color$/, t => t.interact === 'focus'],
  [/^--md-slider-hover-handle-color$/, t => t.interact === 'hover'],
  [/^--md-slider-pressed-(?:handle-color|state-layer-opacity)$/, t => t.interact === 'press'],
  [/^--md-slider-hover-state-layer-opacity$/, t => ['hover', 'press'].includes(t.interact)],
  // The outline of the top handle when the two overlap.
  [/^--md-slider-with-overlap-handle-outline-/, t => t.overlap],
  // The label, its text and typography.
  [/^--md-slider-label-|^--md-sys-typescale-|^--md-ref-typeface-/, t => t.labeled],
  [/^--md-sys-color-on-primary$/, t => t.labeled || t.ticks],
  // Resting colours, which the disabled ones replace; a single handle takes the interaction colour instead.
  [/^--md-slider-handle-color$/, t => !t.disabled && (t.range || !t.interact)],
  [/^--md-slider-(?:active-track-color|inactive-track-color|handle-elevation)$|^--md-sys-color-surface-container-highest$/,
    t => !t.disabled],
];

export function shownIn(token) {
  const shows = SHOWN_IN.find(([pattern]) => pattern.test(token))?.[1];
  return shows ? Object.keys(states).filter(name => shows(TRAITS[name])) : Object.keys(states);
}

// Tokens with no visible effect in a state (see `shownIn`), each with the first state that shows it.
export const noEffect = (() => {
  const out = {};
  for (const token of tokens.keys()) {
    const shows = shownIn(token);
    for (const state of Object.keys(states)) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return out;
})();

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/slider.ts).
export { examples } from '../../packages/docs/src/examples/slider.ts';
