/**
 * The dialog documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/dialog.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance, with an "Open dialog" button above
 * the example's markup to open its dialog. The theming note says the example sets a token the dialog does not read.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/dialog.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Dialogs · Substance',
  seoHead: '<meta name="description" content="Substance dialogs: md-dialog.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example document: Substance's browser runtime, a button that opens the example's dialog (a modal dialog shows only
// once opened), and the example's markup, verbatim. Each example has its own document so that its styles (the theming
// example sets tokens on :root) apply to it alone, as in the visual differential.
function exampleDocument(example: Example): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<link rel="stylesheet" href="${withBase('/_litro/substance.css')}">`,
    `<script type="module" src="${withBase('/_litro/substance.js')}"></script>`,
    '<style>body { margin: 8px; }</style></head><body>',
    '<button type="button" onclick="document.querySelector(\'md-dialog\').show()">Open dialog</button>',
    example.markup,
    '</body></html>',
  ].join('');
}

function demo(name: string, height = 360) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

const TOKENS: [string, string][] = [
  ['--md-dialog-container-color', '--md-sys-color-surface-container-high'],
  ['--md-dialog-headline-color', '--md-sys-color-on-surface'],
  ['--md-dialog-headline-font', '--md-sys-typescale-headline-small-font'],
  ['--md-dialog-supporting-text-color', '--md-sys-color-on-surface-variant'],
  ['--md-dialog-supporting-text-font', '--md-sys-typescale-body-medium-font'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['quick', 'quick', 'boolean', 'false', 'Skips the opening and closing animations.'],
  ['returnValue', '', 'string', "''", "Gets or sets the dialog's return value, usually to indicate which button a user pressed to close it. See HTMLDialogElement's returnValue."],
  ['type', 'type', 'string', 'undefined', 'The type of dialog for accessibility. Set this to alert to announce a dialog as an alert dialog.'],
  ['noFocusTrap', 'no-focus-trap', 'boolean', 'false', 'Disables focus trapping, which by default keeps keyboard Tab navigation within the dialog. When disabled, after focusing the last element of a dialog, pressing Tab again will release focus from the window back to the browser (such as the URL bar). Focus trapping is recommended for accessibility, and should not typically be disabled. Only turn this off if the use case of a dialog is more accessible without focus trapping.'],
  ['open', 'open', 'boolean', 'undefined', ''],
  ['getOpenAnimation', '', '() => DialogAnimation', 'function { ... }', 'Gets the opening animation for a dialog. Set to a new function to customize the animation.'],
  ['getCloseAnimation', '', '() => DialogAnimation', 'function { ... }', 'Gets the closing animation for a dialog. Set to a new function to customize the animation.'],
];

const METHODS: [string, string, string, string][] = [
  ['show', 'None', 'Promise<void>', "Opens the dialog and fires a cancelable open event. After a dialog's animation, an opened event is fired. Add an autofocus attribute to a child of the dialog that should receive focus after opening."],
  ['close', 'returnValue', 'Promise<void>', "Closes the dialog and fires a cancelable close event. After a dialog's animation, a closed event is fired."],
];

const EVENTS: [string, string, string, string, string][] = [
  ['open', 'Event', 'No', 'No', 'Dispatched when the dialog is opening before any animations.'],
  ['opened', 'Event', 'No', 'No', 'Dispatched when the dialog has opened after any animations.'],
  ['close', 'Event', 'No', 'No', 'Dispatched when the dialog is closing before any animations.'],
  ['closed', 'Event', 'No', 'No', 'Dispatched when the dialog has closed after any animations.'],
  ['cancel', 'Event', 'No', 'No', 'Dispatched when the dialog has been canceled by clicking on the scrim or pressing Escape.'],
];

@customElement('page-components-dialog')
export class DialogPage extends LitElement {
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
        <h1>Dialogs</h1>
        <p>Dialogs provide important prompts in a user flow.</p>
        <ul>
          <li><a href="https://m3.material.io/components/dialogs">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="usage">Usage</h2>
        <p>
          Dialogs behave like <code>&lt;dialog&gt;</code> elements, and can be closed with a
          <code>&lt;form method="dialog"&gt;</code> element.
        </p>
        <p>Dialogs have three optional sections: the headline title, the main content, and action buttons.</p>
        ${demo('usage')}
        <p>Tip: use <code>margin</code>, <code>height</code>, and <code>width</code> CSS properties to control the dialog's size and position.</p>

        <h3 id="opening-and-closing">Opening and closing</h3>
        <p>Dialogs are opened and closed by setting the <code>open</code> attribute or property.</p>
        ${demo('open')}
        <p>
          Dialogs are also opened and closed by calling <code>dialog.show()</code> and <code>dialog.close()</code>. Both
          return a Promise that resolves after the dialog's animation finishes.
        </p>
        <pre><code>closeButton.addEventListener('click', async () => {
  await dialog.close();
});</code></pre>

        <h3 id="return-value">Return value</h3>
        <p>A button's value attribute will set the dialog's <code>returnValue</code> property to identify which button closed it.</p>
        ${demo('return-value')}
        <pre><code>dialog.addEventListener('close', () => {
  const cancelClicked = dialog.returnValue === 'cancel';
  const okClicked = dialog.returnValue === 'ok';
});</code></pre>

        <h2 id="accessibility">Accessibility</h2>
        <p>Dialogs are labelled by their headlines. Add an <code>aria-label</code> attribute to dialogs without a headline.</p>
        ${demo('accessibility')}

        <h3 id="alerts">Alerts</h3>
        <p>
          Add a <code>type="alert"</code> attribute to dialogs that need to communicate an important message and require
          a user's response.
        </p>
        <p>Common examples include error messages that require confirmation and other action confirmation prompts.</p>
        ${demo('alert')}

        <h2 id="theming">Theming</h2>
        <p>Dialogs support Material theming and can be customized in terms of color, typography, and shape.</p>
        <h3>Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        <p>
          As on Material's page, the example sets <code>--md-sys-color-surface-container-highest</code>; the dialog's
          container reads <code>--md-sys-color-surface-container-high</code>, so its colour does not change.
        </p>
        ${demo('theming')}

        <h2 id="api">API</h2>
        <h3>MdDialog <code>&lt;md-dialog&gt;</code></h3>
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
        <h4>Methods</h4>
        <table>
          <thead><tr><th>Method</th><th>Parameters</th><th>Returns</th><th>Description</th></tr></thead>
          <tbody>
            ${METHODS.map(([method, parameters, returns, description]) => html`
              <tr>
                <td><code>${method}</code></td>
                <td>${parameters === 'None' ? html`<em>None</em>` : html`<code>${parameters}</code>`}</td>
                <td><code>${returns}</code></td>
                <td>${description}</td>
              </tr>
            `)}
          </tbody>
        </table>
        <h4>Events</h4>
        <table>
          <thead><tr><th>Event</th><th>Type</th><th>Bubbles</th><th>Composed</th><th>Description</th></tr></thead>
          <tbody>
            ${EVENTS.map(([event, type, bubbles, composed, description]) => html`
              <tr>
                <td><code>${event}</code></td>
                <td><code>${type}</code></td>
                <td>${bubbles}</td>
                <td>${composed}</td>
                <td>${description}</td>
              </tr>
            `)}
          </tbody>
        </table>
      </main>
    `;
  }
}

export default DialogPage;
