/**
 * The HTML examples of the slider docs page, shared by the page (pages/components/slider.ts renders each one live) and
 * the visual differential (tests/product/slider.diff.mjs renders each one with both libraries). Each has its heading on
 * the page, an id, and its markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the examples of docs/components/slider.md, in page order, with their markup verbatim, collected into one
 * module.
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
    markup: `<md-slider></md-slider>
<md-slider ticks value="50"></md-slider>
<md-slider range value-start="25" value-end="75"></md-slider>`,
  },
  {
    name: 'continuous',
    markup: `<md-slider min="0" max="100" value="50"></md-slider>`,
  },
  {
    name: 'discrete',
    markup: `<md-slider step="5" ticks min="0" max="20"></md-slider>`,
  },
  {
    name: 'range',
    markup: `<md-slider range value-start="25" value-end="50"></md-slider>`,
  },
  {
    name: 'value label',
    markup: `<md-slider labeled></md-slider>`,
  },
  {
    name: 'theming',
    markup: `<style>
:root {
  /* System tokens */
  --md-sys-color-primary: #006A6A;

  /* Component tokens */
  --md-slider-handle-shape: 0px;
}
</style>

<md-slider
  range
  value-start="25"
  value-end="75"
  ticks
  step="5"
></md-slider>`,
  },
];
