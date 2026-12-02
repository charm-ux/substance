// md-divider as the differential specs see it: its entry modules in each library, the parts whose computed styles the token
// diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/divider.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim apart from the shortened "Lorem ipsum..." text, which the page itself elides.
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

export const examples = [
  {
    name: 'usage',
    markup: `<section>
  <p>Lorem ipsum...</p>
  <md-divider></md-divider>
  <p>Lorem ipsum...</p>
</section>`,
  },
  {
    name: 'inset dividers',
    markup: `<section>
  <p>Material 2</p>
  <md-divider inset></md-divider>
  <p>Material 3</p>
</section>`,
  },
  {
    name: 'leading inset divider',
    markup: `<section>
  <p>Material 2</p>
  <md-divider inset-start></md-divider>
  <p>Material 3</p>
</section>`,
  },
  {
    name: 'accessibility',
    markup: `<ul>
  <li>Item one</li>
  <md-divider inset></md-divider>
  <li>Item two</li>
  <md-divider role="separator"></md-divider>
  <li>Item three</li>
  <md-divider inset></md-divider>
  <li>Item four</li>
</ul>`,
  },
  {
    name: 'theming',
    markup: `<style>
:root {
  --md-sys-color-outline-variant: #BEC9C8;
  --md-divider-thickness: 2px;
}
</style>

<section>
  <p>Lorem ipsum...</p>
  <md-divider></md-divider>
  <p>Lorem ipsum...</p>
</section>`,
  },
];
