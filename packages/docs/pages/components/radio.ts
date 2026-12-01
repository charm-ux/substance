/**
 * The radio documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/radio.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/radio.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Radio · Substance',
  seoHead: '<meta name="description" content="Substance radio: md-radio.">',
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
  ['--md-radio-icon-color', '--md-sys-color-on-surface-variant'],
  ['--md-radio-selected-icon-color', '--md-sys-color-primary'],
  ['--md-radio-icon-size', '20px'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['required', 'required', 'boolean', 'false', 'Whether or not the radio is required. If any radio is required in a group, all radios are implicitly required.'],
  ['value', 'value', 'string', "'on'", 'The element value to use in form submission when checked.'],
  ['checked', 'checked', 'boolean', 'undefined', 'Whether or not the radio is selected.'],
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

// As dispatched (change first, then input): Material's docs page lists the two the other way round, with change composed
// and input not; both libraries dispatch a change that does not compose and an input that does.
const EVENTS: [string, string, string, string, string][] = [
  ['change', 'Event', 'Yes', 'No', 'Dispatched when the value changes from user interaction.'],
  ['input', 'InputEvent', 'Yes', 'Yes', 'Dispatched when the value changes from user interaction.'],
];

@customElement('page-components-radio')
export class RadioPage extends LitElement {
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
        <h1>Radio button</h1>
        <p>Radio buttons let people select one option from a set of options.</p>
        <ul>
          <li><a href="https://m3.material.io/components/radio-button">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="usage">Usage</h2>
        <p>
          Radios behave like <code>&lt;input type="radio"&gt;</code> elements and form a group with the same
          <code>name</code> attribute. Only one radio can be selected in a group.
        </p>
        <p>Radios can be pre-selected by adding a <code>checked</code> attribute.</p>
        <p>Add a <code>value</code> to identify which radio is selected in a form.</p>
        ${demo('usage')}

        <h3 id="label">Label</h3>
        <p>Associate a label with a radio using the <code>&lt;label&gt;</code> element.</p>
        ${demo('label', 112)}
        <p>
          Note: do not wrap radios inside of a <code>&lt;label&gt;</code>, which stops screen readers from correctly
          announcing the number of radios in a group.
        </p>

        <h2 id="accessibility">Accessibility</h2>
        <p>
          Add an <code>aria-label</code> attribute to radios without labels or radios whose labels need to be more
          descriptive.
        </p>
        <p>
          Place radios inside a <code>role="radiogroup"</code>. Radio groups must display a label, either with
          <code>aria-label</code> or <code>aria-labelledby</code>.
        </p>
        ${demo('accessibility', 200)}
        <p>
          Note: radios are not automatically labelled by <code>&lt;label&gt;</code> elements and always need an
          <code>aria-label</code>.
        </p>

        <h2 id="theming">Theming</h2>
        <p>Radios support Material theming and can be customized in terms of color.</p>
        <h3>Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        ${demo('theming')}

        <h2 id="api">API</h2>
        <h3>MdRadio <code>&lt;md-radio&gt;</code></h3>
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

export default RadioPage;
