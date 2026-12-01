/**
 * The HTML examples of the field docs page, shared by the page (pages/components/field.ts renders each one live) and the
 * visual differential (tests/product/field.diff.mjs renders each one with both libraries). Each has a name and its
 * markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: @material/web has no docs page for the field; these examples follow its catalog stories
 * (field/demo/stories.ts): a 256px field around an <input> or <textarea>, with the stories' knobs written as attributes,
 * and an inline <svg> in place of <md-icon> for the leading and trailing content.
 */

export interface Example {
  /** The example's name, as the specs title it. */
  name: string;
  /** Its markup. */
  markup: string;
}

const WIDTH = '<style>md-filled-field, md-outlined-field { width: 256px; }</style>';
const SEARCH =
  '<svg slot="start" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M9.5 3a6.5 6.5 0 0 1 5.16 10.45l5.2 5.2-1.42 1.41-5.2-5.2A6.5 6.5 0 1 1 9.5 3Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"/></svg>';
const EVENT =
  '<svg slot="end" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M7 2h2v2h6V2h2v2h3v18H4V4h3V2Zm11 8H6v10h12V10Zm-5 3h4v4h-4v-4Z"/></svg>';

export const examples: Example[] = [
  {
    name: 'filled field',
    markup: `${WIDTH}
<md-filled-field label="Label" supporting-text="Supporting text">
  <input>
</md-filled-field>`,
  },
  {
    name: 'outlined field',
    markup: `${WIDTH}
<md-outlined-field label="Label" supporting-text="Supporting text">
  <input>
</md-outlined-field>`,
  },
  {
    name: 'populated and focused',
    markup: `${WIDTH}
<md-filled-field label="Populated" populated>
  <input value="Value">
</md-filled-field>
<md-outlined-field label="Focused" focused>
  <input>
</md-outlined-field>`,
  },
  {
    name: 'leading and trailing content',
    markup: `${WIDTH}
<md-filled-field label="Date" has-start has-end>
  ${SEARCH}
  <input>
  ${EVENT}
</md-filled-field>
<md-outlined-field label="Date" has-start has-end>
  ${SEARCH}
  <input>
  ${EVENT}
</md-outlined-field>`,
  },
  {
    name: 'required, counter and error',
    markup: `${WIDTH}
<md-filled-field label="Name" required count="5" max="20" supporting-text="Your full name">
  <input value="Alice">
</md-filled-field>
<md-outlined-field label="Email" populated error error-text="Enter a valid address" supporting-text="Work email">
  <input value="alice@">
</md-outlined-field>`,
  },
  {
    name: 'disabled',
    markup: `${WIDTH}
<md-filled-field label="Disabled" disabled supporting-text="Supporting text">
  <input disabled>
</md-filled-field>
<md-outlined-field label="Disabled" disabled populated>
  <input disabled value="Value">
</md-outlined-field>`,
  },
  {
    name: 'resizable',
    markup: `${WIDTH}
<md-outlined-field label="Comments" resizable style="resize: both">
  <textarea rows="1"></textarea>
</md-outlined-field>`,
  },
  {
    name: 'filled field theming',
    markup: `<style>
:root {
  --md-filled-field-container-shape: 0px;
  --md-filled-field-label-text-font: system-ui;
  --md-sys-color-surface-container-highest: #DAE5E4;
  --md-sys-color-primary: #006A6A;
  --md-sys-color-on-surface-variant: #3F4948;
}
md-filled-field { width: 256px; }
</style>

<md-filled-field label="Themed" focused supporting-text="Supporting text">
  <input>
</md-filled-field>`,
  },
  {
    name: 'outlined field theming',
    markup: `<style>
:root {
  --md-outlined-field-container-shape: 0px;
  --md-outlined-field-label-text-font: system-ui;
  --md-sys-color-primary: #006A6A;
  --md-sys-color-outline: #6F7979;
}
md-outlined-field { width: 256px; }
</style>

<md-outlined-field label="Themed" supporting-text="Supporting text">
  <input>
</md-outlined-field>`,
  },
];
