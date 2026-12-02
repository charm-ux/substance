// md-divider as the differential specs see it: its entry modules in each library, the parts whose computed styles the token
// diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/divider.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim (the "Lorem ipsum..." text is as the Material page shortens it); the docs page
// renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'divider';

export const entries = {
  material: [`${MATERIAL}divider/divider.js`],
  substance: [substanceUrl('divider/divider')],
};

export const component = {
  tag: 'md-divider',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (its colour, height and inset padding) and the line, drawn by the host's ::before.
  parts: { host: {}, line: { pseudo: '::before' } },
  // Every attribute combination the styles distinguish, in both directions where the inline direction matters.
  states: {
    default: { markup: '<md-divider></md-divider>' },
    inset: { markup: '<md-divider inset></md-divider>' },
    'inset-start': { markup: '<md-divider inset-start></md-divider>' },
    'inset-end': { markup: '<md-divider inset-end></md-divider>' },
    'inset-start rtl': { markup: '<md-divider inset-start></md-divider>', dir: 'rtl' },
    'inset-end rtl': { markup: '<md-divider inset-end></md-divider>', dir: 'rtl' },
  },
};

// The public tokens md-divider reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('divider');

// Tokens with no visible effect in a state, each with the state that shows it. md-divider has none: every token changes
// the rendering in every state.
export const noEffect = {};

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/divider.ts).
export { examples } from '../../packages/docs/src/examples/divider.ts';
