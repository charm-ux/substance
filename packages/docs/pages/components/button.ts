/**
 * The button documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/button.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance, and the token tables list the
 * defaults Substance's styles (and Material's) actually use.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/button.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Buttons · Substance',
  seoHead: '<meta name="description" content="Substance buttons: md-elevated-button, md-filled-button, md-filled-tonal-button, md-outlined-button and md-text-button.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example document: Substance's browser runtime and the example's markup, verbatim. Each example has its own document
// so that its styles (the theming examples set tokens on :root) apply to it alone, as in the visual differential.
function exampleDocument(example: Example): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<link rel="stylesheet" href="${withBase('/_litro/substance.css')}">`,
    `<script type="module" src="${withBase('/_litro/substance.js')}"></script>`,
    '<style>body { margin: 8px; }</style></head><body>',
    example.markup,
    '</body></html>',
  ].join('');
}

function demo(name: string, height = 72) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

const TOKENS: Record<string, [string, string][]> = {
  'Elevated button': [
    ['--md-elevated-button-container-color', '--md-sys-color-surface-container-low'],
    ['--md-elevated-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-elevated-button-label-text-color', '--md-sys-color-primary'],
    ['--md-elevated-button-label-text-font', '--md-sys-typescale-label-large-font'],
  ],
  'Filled button': [
    ['--md-filled-button-container-color', '--md-sys-color-primary'],
    ['--md-filled-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-filled-button-label-text-color', '--md-sys-color-on-primary'],
    ['--md-filled-button-label-text-font', '--md-sys-typescale-label-large-font'],
  ],
  'Filled tonal button': [
    ['--md-filled-tonal-button-container-color', '--md-sys-color-secondary-container'],
    ['--md-filled-tonal-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-filled-tonal-button-label-text-color', '--md-sys-color-on-secondary-container'],
    ['--md-filled-tonal-button-label-text-font', '--md-sys-typescale-label-large-font'],
  ],
  'Outlined button': [
    ['--md-outlined-button-outline-color', '--md-sys-color-outline'],
    ['--md-outlined-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-outlined-button-label-text-color', '--md-sys-color-primary'],
    ['--md-outlined-button-label-text-font', '--md-sys-typescale-label-large-font'],
  ],
  'Text button': [
    ['--md-text-button-label-text-color', '--md-sys-color-primary'],
    ['--md-text-button-label-text-font', '--md-sys-typescale-label-large-font'],
  ],
};

// The public properties every button has (they all share one base class), as Material's API tables list them.
const PROPERTIES: [string, string, string, string, string][] = [
  ['softDisabled', 'soft-disabled', 'boolean', 'false', 'Whether or not the button is "soft-disabled" (disabled but still focusable).'],
  ['href', 'href', 'string', "''", 'The URL that the link button points to.'],
  ['download', 'download', 'string', "''", 'The filename to use when downloading the linked resource (link buttons only).'],
  ['target', 'target', '"" | "_blank" | "_parent" | "_self" | "_top"', "''", 'Where to display the linked href URL for a link button.'],
  ['trailingIcon', 'trailing-icon', 'boolean', 'false', 'Whether to render the icon at the inline end of the label rather than the inline start.'],
  ['hasIcon', 'has-icon', 'boolean', 'false', 'Whether to display the icon or not.'],
  ['name', 'name', 'string', 'undefined', 'The HTML name to use in form submission.'],
  ['disabled', 'disabled', 'boolean', 'undefined', 'Whether or not the element is disabled.'],
  ['type', 'type', 'string', "'submit'", 'The form submission behavior of the element: submit, reset or button.'],
  ['value', 'value', 'string', "''", "The value of the button, submitted with its name."],
  ['form', '', 'HTMLFormElement', 'undefined', "The associated form element with which this element's value will submit."],
  ['labels', '', 'NodeList', 'undefined', 'The labels this element is associated with.'],
];

const CLASSES: [string, string][] = [
  ['MdElevatedButton', 'md-elevated-button'],
  ['MdFilledButton', 'md-filled-button'],
  ['MdFilledTonalButton', 'md-filled-tonal-button'],
  ['MdOutlinedButton', 'md-outlined-button'],
  ['MdTextButton', 'md-text-button'],
];

@customElement('page-components-button')
export class ButtonPage extends LitElement {
  static override styles = css`
    main {
      max-width: 48rem;
      margin: 0 auto;
      padding: 2rem 1.5rem 4rem;
      line-height: 1.5;
    }
    .example {
      margin: 1rem 0;
    }
    .example iframe {
      display: block;
      width: 100%;
      border: 1px solid #c4c7c5;
      border-radius: 8px 8px 0 0;
      background: #fff;
    }
    .example pre {
      margin: 0;
      padding: 0.75rem 1rem;
      overflow-x: auto;
      border: 1px solid #c4c7c5;
      border-top: none;
      border-radius: 0 0 8px 8px;
      font-size: 0.875rem;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      font-size: 0.875rem;
    }
    th,
    td {
      text-align: start;
      vertical-align: top;
      padding: 0.25rem 0.5rem;
      border-bottom: 1px solid #c4c7c5;
    }
  `;

  override render() {
    return html`
      <main>
        <p><a href=${withBase('/')}>Substance</a></p>
        <h1>Buttons</h1>
        <p>
          Buttons help people initiate actions, from sending an email, to sharing a document, to liking a post. There are
          five types of common buttons: elevated, filled, filled tonal, outlined, and text.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/buttons">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#elevated-button">Elevated button</a></li>
          <li><a href="#filled-button">Filled button</a></li>
          <li><a href="#filled-tonal-button">Filled tonal button</a></li>
          <li><a href="#outlined-button">Outlined button</a></li>
          <li><a href="#text-button">Text button</a></li>
        </ol>

        <h2 id="usage">Usage</h2>
        <p>Buttons have label text that describes the action that will occur if a user taps a button.</p>
        ${demo('usage')}

        <h3 id="icon">Icon</h3>
        <p>An icon may optionally be added to a button to help communicate the button's action and help draw attention.</p>
        ${demo('icon')}

        <h2 id="accessibility">Accessibility</h2>
        <p>Add an <code>aria-label</code> attribute to buttons whose labels need a more descriptive label.</p>
        ${demo('accessibility')}

        <h3 id="focusable-and-disabled">Focusable and disabled</h3>
        <p>
          By default, disabled buttons are not focusable with the keyboard, while "soft-disabled" buttons are. Some use
          cases encourage focusability of disabled toolbar items to increase their discoverability. See the
          <a href="https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_disabled_controls">ARIA guidelines on
          focusability of disabled controls</a> for guidance on when this is recommended.
        </p>
        ${demo('focusable and disabled')}

        <h2 id="elevated-button">Elevated button</h2>
        <p>
          Elevated buttons are essentially filled tonal buttons with a shadow. To prevent shadow creep, only use them when
          absolutely necessary, such as when the button requires visual separation from a patterned background.
        </p>
        ${demo('elevated button')}

        <h2 id="filled-button">Filled button</h2>
        <p>
          Filled buttons have the most visual impact after the FAB, and should be used for important, final actions that
          complete a flow, like Save, Join now, or Confirm.
        </p>
        ${demo('filled button')}

        <h2 id="filled-tonal-button">Filled tonal button</h2>
        <p>
          A filled tonal button is an alternative middle ground between filled and outlined buttons. They're useful in
          contexts where a lower-priority button requires slightly more emphasis than an outline would give, such as
          "Next" in an onboarding flow.
        </p>
        ${demo('filled tonal button')}

        <h2 id="outlined-button">Outlined button</h2>
        <p>
          Outlined buttons are medium-emphasis buttons. They contain actions that are important, but aren't the primary
          action in an app.
        </p>
        ${demo('outlined button')}

        <h2 id="text-button">Text button</h2>
        <p>Text buttons are used for the lowest priority actions, especially when presenting multiple options.</p>
        ${demo('text button')}

        <h2 id="theming">Theming</h2>
        <p>Button supports Material theming and can be customized in terms of color, typography, and shape.</p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <h3>${title} example</h3>
          ${demo(`${title.toLowerCase()} theming`)}
        `)}

        <h2 id="api">API</h2>
        <p>
          The five buttons share one public API: the properties below, an optional <code>icon</code> slot and the default
          slot for the label. They are form-associated: a button submits or resets its form.
        </p>
        ${CLASSES.map(([name, tag]) => html`<h3>${name} <code>&lt;${tag}&gt;</code></h3>`)}
        <h4>Properties</h4>
        <table>
          <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
          <tbody>
            ${PROPERTIES.map(([property, attribute, type, value, description]) => html`
              <tr>
                <td><code>${property}</code></td>
                <td>${attribute ? html`<code>${attribute}</code>` : ''}</td>
                <td><code>${type}</code></td>
                <td><code>${value}</code></td>
                <td>${description}</td>
              </tr>
            `)}
          </tbody>
        </table>
      </main>
    `;
  }
}

export default ButtonPage;
