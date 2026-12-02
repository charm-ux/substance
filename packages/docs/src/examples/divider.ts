/**
 * The HTML examples of the divider docs page, shared by the page (pages/components/divider.ts renders each one live) and
 * the visual differential (tests/product/divider.diff.mjs renders each one with both libraries). Each has a name and its
 * markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the examples of docs/components/divider.md, in page order, collected into one module, with their markup
 * verbatim (the "Lorem ipsum..." text is as the Material page shortens it).
 */

export interface Example {
  /** The example's name, as the specs title it. */
  name: string;
  /** Its markup, verbatim from the Material docs page. */
  markup: string;
}

export const examples: Example[] = [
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
