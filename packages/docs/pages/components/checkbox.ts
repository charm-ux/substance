/**
 * The checkbox documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/checkbox.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/checkbox.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Checkbox · Substance',
  seoHead: '<meta name="description" content="Substance checkbox: md-checkbox.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example document: Substance's browser runtime and the example's markup, verbatim. Each example has its own document
// so that its styles (the theming example sets tokens on :root) apply to it alone, as in the visual differential.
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

const TOKENS: [string, string][] = [
  ['--md-checkbox-outline-color', '--md-sys-color-on-surface-variant'],
  ['--md-checkbox-selected-container-color', '--md-sys-color-primary'],
  ['--md-checkbox-selected-icon-color', '--md-sys-color-on-primary'],
  ['--md-checkbox-container-shape', '2px'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['checked', 'checked', 'boolean', 'false', 'Whether or not the checkbox is selected.'],
  ['indeterminate', 'indeterminate', 'boolean', 'false', 'Whether or not the checkbox is indeterminate.'],
  ['required', 'required', 'boolean', 'false', 'When true, require the checkbox to be selected when participating in form submission.'],
  ['value', 'value', 'string', "'on'", 'The value of the checkbox that is submitted with a form when selected.'],
  ['name', 'name', 'string', 'undefined', 'The HTML name to use in form submission.'],
  ['disabled', 'disabled', 'boolean', 'undefined', 'Whether or not the element is disabled.'],
  ['form', '', 'HTMLFormElement', 'undefined', "The associated form element with which this element's value will submit."],
  ['labels', '', 'NodeList', 'undefined', 'The labels this element is associated with.'],
  ['validity', '', 'ValidityState', 'undefined', 'Returns a ValidityState object that represents the validity states of the element.'],
  ['validationMessage', '', 'string', 'undefined', 'Returns a validation error message or an empty string if the element is valid.'],
  ['willValidate', '', 'boolean', 'undefined', "Returns whether an element will successfully validate based on forms validation rules and constraints."],
];

const METHODS: [string, string, string, string][] = [
  ['formResetCallback', 'None', 'void', ''],
  ['formStateRestoreCallback', 'state', 'void', ''],
  ['checkValidity', 'None', 'boolean', "Checks the element's constraint validation; if invalid, dispatches an invalid event."],
  ['reportValidity', 'None', 'boolean', "Checks the element's constraint validation; if invalid, dispatches a cancelable invalid event and, unless it is canceled, reports the validation message."],
  ['setCustomValidity', 'error', 'void', "Sets the element's constraint validation error message."],
];

const EVENTS: [string, string, string, string, string][] = [
  ['change', 'Event', 'Yes', 'No', 'The native change event on <input>.'],
  ['input', 'InputEvent', 'Yes', 'Yes', 'The native input event on <input>.'],
];

@customElement('page-components-checkbox')
export class CheckboxPage extends LitElement {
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
        <h1>Checkbox</h1>
        <p>
          Checkboxes let users select one or more items from a list, or turn an item on or off.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/checkbox">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="usage">Usage</h2>
        <p>Checkboxes may be standalone, pre-checked, or indeterminate.</p>
        ${demo('usage')}

        <h3 id="label">Label</h3>
        <p>Associate a label with a checkbox using the <code>&lt;label&gt;</code> element.</p>
        ${demo('label', 112)}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          Add an <code>aria-label</code> attribute to checkboxes without labels or checkboxes whose labels need to be more
          descriptive.
        </p>
        ${demo('accessibility')}
        <p>
          Note: checkboxes are not automatically labelled by <code>&lt;label&gt;</code> elements and always need an
          <code>aria-label</code>.
        </p>

        <h2 id="theming">Theming</h2>
        <p>Checkbox supports Material theming and can be customized in terms of color and shape.</p>
        <h3>Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        ${demo('theming')}

        <h2 id="api">API</h2>
        <h3>MdCheckbox <code>&lt;md-checkbox&gt;</code></h3>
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

export default CheckboxPage;
