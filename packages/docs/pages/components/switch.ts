/**
 * The switch documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/switch.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance. The page is laid out in the site's shell
 * (src/shell.ts), with the catalog's component header.
 */
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { exampleDocument } from '../../src/example.js';
import { DocsPage, componentHeader } from '../../src/shell.js';
import { examples, type Example } from '../../src/examples/switch.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Switch · Substance',
  seoHead: '<meta name="description" content="Substance switch: md-switch.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example's document (src/example.ts): Substance's browser runtime and the example's markup, verbatim.
function exampleFor(example: Example, centered = false): string {
  return exampleDocument(example.markup, { centered });
}

function demo(name: string, height = 72) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleFor(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

const TOKENS: [string, string][] = [
  ['--md-switch-handle-color', '--md-sys-color-outline'],
  ['--md-switch-handle-shape', '--md-sys-shape-corner-full'],
  ['--md-switch-track-color', '--md-sys-color-surface-container-highest'],
  ['--md-switch-track-shape', '--md-sys-shape-corner-full'],
  ['--md-switch-selected-handle-color', '--md-sys-color-on-primary'],
  ['--md-switch-selected-track-color', '--md-sys-color-primary'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['selected', 'selected', 'boolean', 'false', 'Puts the switch in the selected state and sets the form submission value to the value property.'],
  ['icons', 'icons', 'boolean', 'false', 'Shows both the selected and deselected icons.'],
  ['showOnlySelectedIcon', 'show-only-selected-icon', 'boolean', 'false', 'Shows only the selected icon, and not the deselected icon. If true, overrides the behavior of the icons property.'],
  ['required', 'required', 'boolean', 'false', 'When true, require the switch to be selected when participating in form submission.'],
  ['value', 'value', 'string', "'on'", 'The value associated with this switch on form submission. null is submitted when selected is false.'],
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

// As dispatched: Material's docs page lists both as neither bubbling nor composing, while its descriptions say otherwise;
// both libraries dispatch an input that bubbles and composes and a change that bubbles and does not compose.
const EVENTS: [string, string, string, string, string][] = [
  ['input', 'InputEvent', 'Yes', 'Yes', 'Fired whenever selected changes due to user interaction (bubbles and composed).'],
  ['change', 'Event', 'Yes', 'No', 'Fired whenever selected changes due to user interaction (bubbles).'],
];

@customElement('page-components-switch')
export class SwitchPage extends DocsPage {
  protected readonly path = '/components/switch';
  protected readonly pageTitle = 'Switch';

  protected renderContent() {
    return html`
      ${componentHeader(
        'Switch',
        html`
          <p><a href="https://m3.material.io/components/switch">Switches</a> toggle the state of an item on or off.</p>
        `,
        exampleFor(byName.get('usage')!, true),
      )}
      <ul>
        <li><a href="https://m3.material.io/components/switch">Design article</a></li>
        <li><a href="#api">API Documentation</a></li>
      </ul>

      <h2 id="usage">Usage</h2>
      <p>Switches are similar to checkboxes, and can be unselected or selected.</p>
      ${demo('usage')}

      <h3 id="icons">Icons</h3>
      <p>
        Icons can be used to visually emphasize the switch's selected state. Switches can choose to display both icons
        or only selected icons.
      </p>
      ${demo('icons')}

      <h3 id="label">Label</h3>
      <p>Associate a label with a switch using the <code>&lt;label&gt;</code> element.</p>
      ${demo('label')}

      <h2 id="accessibility">Accessibility</h2>
      <p>
        Add an <code>aria-label</code> attribute to switches without labels or switches whose labels need to be more
        descriptive.
      </p>
      ${demo('accessibility')}
      <p>
        Note: switches are not automatically labelled by <code>&lt;label&gt;</code> elements and always need an
        <code>aria-label</code>.
      </p>

      <h2 id="theming">Theming</h2>
      <p>Switches support Material theming and can be customized in terms of color and shape.</p>
      <h3 id="tokens">Tokens</h3>
      <table>
        <thead><tr><th>Token</th><th>Default value</th></tr></thead>
        <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
      </table>
      <h3 id="example">Example</h3>
      ${demo('theming')}

      <h2 id="api">API</h2>
      <h3 id="mdswitch-md-switch">MdSwitch <code>&lt;md-switch&gt;</code></h3>
      <h4 id="properties">Properties</h4>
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
      <h4 id="methods">Methods</h4>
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
      <h4 id="events">Events</h4>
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
    `;
  }
}

export default SwitchPage;
