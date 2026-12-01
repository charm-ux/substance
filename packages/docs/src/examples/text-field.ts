/**
 * The HTML examples of the text field docs page, shared by the page (pages/components/text-field.ts renders each one
 * live) and the visual differential (tests/product/text-field.diff.mjs renders each one with both libraries). Each has
 * a name and its markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the examples of docs/components/text-field.md, in page order, collected into one module, with their markup
 * verbatim except in two places: in the icons example an inline <svg> stands in for each <md-icon> and for the
 * <md-icon-button> toggle (neither has landed in Substance), and in the labels example the placeholder is "Email address"
 * instead of an example email address (the repository's privacy scan rejects any email address in committed and
 * published text).
 */

export interface Example {
  /** The example's name, as the specs title it. */
  name: string;
  /** Its markup, verbatim from the Material docs page unless its module header says otherwise. */
  markup: string;
}

const SEARCH =
  '<svg slot="leading-icon" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M9.5 3a6.5 6.5 0 0 1 5.16 10.45l5.2 5.2-1.42 1.41-5.2-5.2A6.5 6.5 0 1 1 9.5 3Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"/></svg>';
const VISIBILITY =
  '<svg slot="trailing-icon" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7Zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/></svg>';
const ERROR =
  '<svg slot="trailing-icon" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-1 5v7h2V7h-2Zm0 9v2h2v-2h-2Z"/></svg>';

export const examples: Example[] = [
  {
    name: 'usage',
    markup: `<md-filled-text-field label="Label" value="Value">
</md-filled-text-field>

<md-outlined-text-field label="Label" value="Value">
</md-outlined-text-field>`,
  },
  {
    name: 'input type',
    markup: `<md-filled-text-field label="Username" type="email">
</md-filled-text-field>

<md-filled-text-field label="Password" type="password">
</md-filled-text-field>`,
  },
  {
    name: 'labels',
    markup: `<md-outlined-text-field label="Favorite food">
</md-outlined-text-field>

<md-outlined-text-field placeholder="Email address">
</md-outlined-text-field>

<div>First name</div>
<md-outlined-text-field aria-label="First name">
</md-outlined-text-field>`,
  },
  {
    name: 'textarea',
    markup: `<style>
  md-filled-text-field {
    resize: vertical;
  }
</style>
<md-filled-text-field
    type="textarea"
    label="Vertical resize"
    rows="3">
</md-filled-text-field>`,
  },
  {
    name: 'icons',
    markup: `<md-outlined-text-field placeholder="Search for messages">
  ${SEARCH}
</md-outlined-text-field>

<md-outlined-text-field label="Password" type="password">
  ${VISIBILITY}
</md-outlined-text-field>

<md-outlined-text-field
    label="Username"
    error
    error-text="Username not available">
  ${ERROR}
</md-outlined-text-field>`,
  },
  {
    name: 'prefix and suffix',
    markup: `<md-outlined-text-field
    label="Dollar amount"
    type="number"
    value="0"
    prefix-text="$"
    suffix-text=".00">
</md-outlined-text-field>`,
  },
  {
    name: 'supporting text',
    markup: `<md-filled-text-field
    label="Comments"
    supporting-text="Provide comments for the issue">
</md-filled-text-field>

<md-filled-text-field
    label="Name"
    required
    supporting-text="*required"
    error-text="Please fill out this field">
</md-filled-text-field>`,
  },
  {
    name: 'character counter',
    markup: `<md-outlined-text-field label="Title" value="Short" maxlength="10">
</md-outlined-text-field>`,
  },
  {
    name: 'constraint validation',
    markup: `<form>
  <md-filled-text-field
      name="name"
      label="Name"
      required>
  </md-filled-text-field>
  <md-filled-text-field
      name="email"
      label="Email"
      pattern="[\\w\\d-]+"
      suffix-text="@gmail.com">
  </md-filled-text-field>
</form>`,
  },
  {
    name: 'manual validation',
    markup: `<md-outlined-text-field
    label="Username"
    value="jdoe"
    error
    error-text="Username is not available">
</md-outlined-text-field>`,
  },
  {
    name: 'accessibility',
    markup: `<div>Username</div>
<md-filled-text-field aria-label="Username"></md-filled-text-field>

<md-filled-text-field label="First" aria-label="First name"></md-filled-text-field>`,
  },
  {
    name: 'filled text field',
    markup: '<md-filled-text-field label="Filled" value="Value"></md-filled-text-field>',
  },
  {
    name: 'outlined text field',
    markup: '<md-outlined-text-field label="Outlined" value="Value"></md-outlined-text-field>',
  },
  {
    name: 'filled theming',
    markup: `<style>
:root {
  --md-filled-text-field-container-shape: 0px;
  --md-sys-typescale-body-large: 400 1rem system-ui;
  --md-sys-color-primary: #006a6a;
  --md-sys-color-surface-container-highest: #e0e3e2;
  --md-filled-text-field-label-text-color: #3f4948;
  --md-filled-text-field-input-text-color: #161d1d;
}
</style>

<md-filled-text-field label="Filled" value="Value">
</md-filled-text-field>`,
  },
  {
    name: 'outlined theming',
    markup: `<style>
:root {
  --md-outlined-text-field-container-shape: 0px;
  --md-sys-typescale-body-large: 400 1rem system-ui;
  --md-sys-color-primary: #006a6a;
  --md-outlined-text-field-label-text-color: #3f4948;
  --md-outlined-text-field-input-text-color: #161d1d;
}
</style>

<md-outlined-text-field label="Outlined" value="Value"></md-outlined-text-field>`,
  },
];
