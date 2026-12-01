/**
 * The HTML examples of the button docs page, shared by the page (pages/components/button.ts renders each one live) and
 * the visual differential (tests/product/button.diff.mjs renders each one with both libraries). Each has its heading
 * on the page, an id, and its markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the examples of docs/components/button.md, in page order, with their markup verbatim, collected into one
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
    markup: `<md-outlined-button>Back</md-outlined-button>
<md-filled-button>Complete</md-filled-button>`,
  },
  {
    name: 'icon',
    markup: `<md-filled-tonal-button>
  Send
  <svg slot="icon" viewBox="0 0 48 48"><path d="M6 40V8l38 16Zm3-4.65L36.2 24 9 12.5v8.4L21.1 24 9 27Zm0 0V12.5 27Z"/></svg>
</md-filled-tonal-button>

<md-text-button trailing-icon>
  Open
  <svg slot="icon" viewBox="0 0 48 48"><path d="M9 42q-1.2 0-2.1-.9Q6 40.2 6 39V9q0-1.2.9-2.1Q7.8 6 9 6h13.95v3H9v30h30V25.05h3V39q0 1.2-.9 2.1-.9.9-2.1.9Zm10.1-10.95L17 28.9 36.9 9H25.95V6H42v16.05h-3v-10.9Z"/></svg>
</md-text-button>`,
  },
  {
    name: 'accessibility',
    markup: '<md-elevated-button aria-label="Add a new contact">Add</md-elevated-button>',
  },
  {
    name: 'focusable and disabled',
    markup: `<div role="toolbar">
  <md-text-button>Copy</md-text-button>
  <md-text-button>Cut</md-text-button>
  <!--
    This button is disabled but kept focusable to improve its discoverability
    in the toolbar.
  -->
  <md-text-button soft-disabled>Paste</md-text-button>
</div>`,
  },
  { name: 'elevated button', markup: '<md-elevated-button>Elevated</md-elevated-button>' },
  { name: 'filled button', markup: '<md-filled-button>Filled</md-filled-button>' },
  { name: 'filled tonal button', markup: '<md-filled-tonal-button>Tonal</md-filled-tonal-button>' },
  { name: 'outlined button', markup: '<md-outlined-button>Outlined</md-outlined-button>' },
  { name: 'text button', markup: '<md-text-button>Text</md-text-button>' },
  {
    name: 'elevated button theming',
    markup: `<style>
:root {
  --md-elevated-button-container-shape: 0px;
  --md-elevated-button-label-text-font: system-ui;
  --md-sys-color-surface-container-low: #FAFDFC;
  --md-sys-color-primary: #191C1C;
}
</style>

<md-elevated-button>Elevated</md-elevated-button>`,
  },
  {
    name: 'filled button theming',
    markup: `<style>
:root {
  --md-filled-button-container-shape: 0px;
  --md-filled-button-label-text-font: system-ui;
  --md-sys-color-primary: #006A6A;
  --md-sys-color-on-primary: #FFFFFF;
}
</style>

<md-filled-button>Filled</md-filled-button>`,
  },
  {
    name: 'filled tonal button theming',
    markup: `<style>
:root {
  --md-filled-tonal-button-container-shape: 0px;
  --md-filled-tonal-button-label-text-font: system-ui;
  --md-sys-color-secondary-container: #CCE8E7;
  --md-sys-color-on-secondary-container: #051F1F;
}
</style>

<md-filled-tonal-button>Tonal</md-filled-tonal-button>`,
  },
  {
    name: 'outlined button theming',
    markup: `<style>
:root {
  --md-outlined-button-container-shape: 0px;
  --md-outlined-button-label-text-font: system-ui;
  --md-sys-color-primary: #006A6A;
  --md-sys-color-outline: #6F7979;
}
</style>

<md-outlined-button>Outlined</md-outlined-button>`,
  },
  {
    name: 'text button theming',
    markup: `<style>
:root {
  --md-text-button-label-text-font: system-ui;
  --md-sys-color-primary: #006A6A;
}
</style>

<md-text-button>Text</md-text-button>`,
  },
];
