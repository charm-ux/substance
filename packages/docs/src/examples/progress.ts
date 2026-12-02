/**
 * The HTML examples of the progress indicators docs page, shared by the page (pages/components/progress.ts renders each
 * one live) and the visual differential (tests/product/progress.diff.mjs renders each one with both libraries). Each has
 * its heading on the page, an id, and its markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the examples of docs/components/progress.md, in page order, with their markup verbatim, collected into one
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
    markup: `<md-circular-progress value="0.75"></md-circular-progress>
<md-circular-progress indeterminate></md-circular-progress>

<md-linear-progress indeterminate></md-linear-progress>
<md-linear-progress value="0.5"></md-linear-progress>`,
  },
  {
    name: 'four colors',
    markup: `<md-circular-progress four-color indeterminate></md-circular-progress>
<md-linear-progress four-color indeterminate></md-linear-progress>`,
  },
  {
    name: 'accessibility',
    markup: `<md-circular-progress value="0.5" aria-label="Page refresh progress"></md-circular-progress>

<md-linear-progress value="0.5" aria-label="Download progress"></md-linear-progress>`,
  },
  {
    name: 'circular progress',
    markup: `<md-circular-progress indeterminate></md-circular-progress>
<md-circular-progress value="0.6"></md-circular-progress>`,
  },
  {
    name: 'linear progress',
    markup: `<md-linear-progress indeterminate></md-linear-progress>
<md-linear-progress value="0.6"></md-linear-progress>`,
  },
  {
    name: 'buffer',
    markup: `<md-linear-progress value="0.5" buffer="0.8"></md-linear-progress>`,
  },
  {
    name: 'circular theming',
    markup: `<style>
:root {
  --md-circular-progress-size: 32px;
  --md-circular-progress-active-indicator-width: 20;
  --md-sys-color-primary: #006A6A;
}
</style>

<md-circular-progress value="0.5"></md-circular-progress>`,
  },
  {
    name: 'linear theming',
    markup: `<style>
:root {
  --md-linear-progress-track-height: 8px;
  --md-linear-progress-track-shape: 8px;
  --md-linear-progress-active-indicator-height: 8px;
  --md-sys-color-primary: #006A6A;
  --md-sys-color-surface-container-highest: #DDE4E3;
}
</style>

<md-linear-progress value="0.5"></md-linear-progress>`,
  },
];
