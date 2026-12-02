// md-icon as the differential specs see it: its entry modules in each library, the parts whose computed styles the token
// diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'icon';

export const entries = {
  material: [`${MATERIAL}icon/icon.js`],
  substance: [substanceUrl('icon/icon')],
};

const SVG = '<svg viewBox="0 0 48 48"><path d="M6 40V8l38 16Z"/></svg>';

export const component = {
  tag: 'md-icon',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (its size, font and layout) and the slotted content the styles reach: an <svg> (filled with the current
  // colour) and any other element (stretched to the host's size), as in the docs page's examples.
  parts: { host: {}, 'slotted svg': { light: 'svg' }, 'slotted span': { light: 'span' } },
  // The three ways the docs page fills an icon: a ligature name, a code point wrapped in a span, and an <svg>. The styles
  // use no logical property, so no right-to-left state.
  states: {
    ligature: { markup: '<md-icon>settings</md-icon>' },
    codepoint: { markup: '<md-icon><span aria-label="home">&#xe88a;</span></md-icon>' },
    svg: { markup: `<md-icon>${SVG}</md-icon>` },
  },
};

// The public tokens md-icon reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('icon');

// Probe values for the tokens whose default the harness does not recognise (a font family).
export function probe(token) {
  return token === '--md-icon-font' ? 'serif' : null;
}

// Tokens with no visible effect in a state, each with the state that shows it. md-icon has none: the font and the size
// both change the host in every state.
export const noEffect = {};

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/icon.ts).
export { examples } from '../../packages/docs/src/examples/icon.ts';
