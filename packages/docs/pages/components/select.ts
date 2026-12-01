/**
 * The select documentation page, after @material/web 2.5.0's docs/components/select.md.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: rewritten as a Litro page; each HTML example renders live in its own frame with Substance; the API tables
 * describe Substance's elements, which match Material's (the select's typeahead delay is given as its value, 200).
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/select.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Select · Substance',
  seoHead: '<meta name="description" content="Substance selects: md-filled-select, md-outlined-select and md-select-option.">',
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

function demo(name: string, height = 320) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

// The token sources Material's page links for each variant.
const SOURCES: Record<string, string> = {
  'Filled Select': 'https://github.com/material-components/material-web/blob/main/tokens/_md-comp-filled-select.scss',
  'Outlined Select': 'https://github.com/material-components/material-web/blob/main/tokens/_md-comp-outlined-select.scss',
};

// The tokens Material's page lists for each variant, with their defaults.
const TOKENS: Record<string, [string, string][]> = {
  'Filled Select': [
    ['--md-filled-select-text-field-container-color', '--md-sys-color-surface-container-highest'],
    ['--md-filled-select-text-field-container-shape', '--md-sys-shape-corner-extra-small'],
    ['--md-filled-select-text-field-input-text-color', '--md-sys-color-on-surface'],
    ['--md-filled-select-text-field-input-text-font', '--md-sys-typescale-body-large-font'],
  ],
  'Outlined Select': [
    ['--md-outlined-select-text-field-outline-color', '--md-sys-color-outline'],
    ['--md-outlined-select-text-field-container-shape', '--md-sys-shape-corner-extra-small'],
    ['--md-outlined-select-text-field-input-text-color', '--md-sys-color-on-surface'],
    ['--md-outlined-select-text-field-input-text-font', '--md-sys-typescale-body-large-font'],
  ],
};

// The example each variant's theming section shows.
const THEMING: Record<string, string> = { 'Filled Select': 'filled theming', 'Outlined Select': 'outlined theming' };

type Row = [string, string, string, string, string];

const SELECT_PROPERTIES: Row[] = [
  ['quick', 'quick', 'boolean', 'false', 'Opens the menu synchronously with no animation.'],
  ['required', 'required', 'boolean', 'false', 'Whether or not the select is required.'],
  ['errorText', 'error-text', 'string', "''", 'The error message that replaces supporting text when error is true. If errorText is an empty string, then the supporting text will continue to show. This error message overrides the error message displayed by reportValidity().'],
  ['label', 'label', 'string', "''", 'The floating label for the field.'],
  ['noAsterisk', 'no-asterisk', 'boolean', 'false', 'Disables the asterisk on the floating label, when the select is required.'],
  ['supportingText', 'supporting-text', 'string', "''", 'Conveys additional information below the select, such as how it should be used.'],
  ['error', 'error', 'boolean', 'false', 'Gets or sets whether or not the select is in a visually invalid state. This error state overrides the error state controlled by reportValidity().'],
  ['menuPositioning', 'menu-positioning', '"absolute" | "fixed" | "popover"', "'popover'", 'Whether or not the underlying md-menu should be position: fixed to display in a top-level manner, or position: absolute. position:fixed is useful for cases where select is inside of another element with stacking context and hidden overflows such as md-dialog.'],
  ['clampMenuWidth', 'clamp-menu-width', 'boolean', 'false', 'Clamps the menu-width to the width of the select.'],
  ['typeaheadDelay', 'typeahead-delay', 'number', '200', 'The max time between the keystrokes of the typeahead select / menu behavior before it clears the typeahead buffer.'],
  ['hasLeadingIcon', 'has-leading-icon', 'boolean', 'false', 'Whether or not the text field has a leading icon. Used for SSR.'],
  ['displayText', 'display-text', 'string', "''", 'Text to display in the field. Only set for SSR.'],
  ['menuAlign', 'menu-align', '"start" | "end"', "'start'", "Whether the menu should be aligned to the start or the end of the select's textbox."],
  ['value', 'value', 'string', 'undefined', 'The value of the currently selected option.'],
  ['selectedIndex', 'selected-index', 'number', 'undefined', 'The index of the currently selected option.'],
  ['name', 'name', 'string', 'undefined', 'The HTML name to use in form submission.'],
  ['disabled', 'disabled', 'boolean', 'undefined', 'Whether or not the element is disabled.'],
  ['options', '', 'SelectOption[]', 'undefined', "The select's options."],
  ['selectedOptions', '', 'SelectOption[]', 'undefined', 'The selected options.'],
  ['form', '', 'HTMLFormElement', 'undefined', "The associated form element with which this element's value will submit."],
  ['labels', '', 'NodeList', 'undefined', 'The labels this element is associated with.'],
  ['validity', '', 'ValidityState', 'undefined', 'Returns a ValidityState object that represents the validity states of the element.'],
  ['validationMessage', '', 'string', 'undefined', 'Returns a validation error message or an empty string if the element is valid.'],
  ['willValidate', '', 'boolean', 'undefined', 'Returns whether an element will successfully validate based on forms validation rules and constraints. Disabled and readonly elements will not validate.'],
];

const SELECT_METHODS: [string, string, string, string][] = [
  ['select', 'value', 'void', "Selects an option given the value of the option, and updates MdSelect's value."],
  ['selectIndex', 'index', 'void', "Selects an option given the index of the option, and updates MdSelect's value."],
  ['reset', '', 'void', 'Reset the select to its default value.'],
  ['showPicker', '', 'void', "Shows the picker. If it's already open, this is a no-op."],
  ['getUpdateComplete', '', 'Promise<boolean>', ''],
  ['formResetCallback', '', 'void', ''],
  ['formStateRestoreCallback', 'state', 'void', ''],
  ['click', '', 'void', ''],
  ['checkValidity', '', 'boolean', "Checks the element's constraint validation and returns true if the element is valid or false if not. If invalid, this method will dispatch an invalid event."],
  ['reportValidity', '', 'boolean', "Checks the element's constraint validation and returns true if the element is valid or false if not. If invalid, this method will dispatch a cancelable invalid event. If not canceled, the current validationMessage will be reported to the user."],
  ['setCustomValidity', 'error', 'void', "Sets the element's constraint validation error message. When set to a non-empty string, validity.customError will be true and validationMessage will display the provided error."],
];

const SELECT_EVENTS: [string, string, string, string, string][] = [
  ['change', 'Event', 'Yes', 'No', 'The native change event on <input>.'],
  ['input', 'InputEvent', 'Yes', 'Yes', 'The native input event on <input>.'],
  ['opening', 'Event', 'No', 'No', "Fired when the select's menu is about to open."],
  ['opened', 'Event', 'No', 'No', "Fired when the select's menu has finished animations and opened."],
  ['closing', 'Event', 'No', 'No', "Fired when the select's menu is about to close."],
  ['closed', 'Event', 'No', 'No', "Fired when the select's menu has finished animations and closed."],
];

const OPTION_PROPERTIES: Row[] = [
  ['disabled', 'disabled', 'boolean', 'false', 'Disables the item and makes it non-selectable and non-interactive.'],
  ['selected', 'selected', 'boolean', 'false', 'Sets the item in the selected visual state when a submenu is opened.'],
  ['value', 'value', 'string', "''", 'Form value of the option.'],
  ['type', '', 'string', "'option' as const", ''],
  ['typeaheadText', '', 'string', 'undefined', ''],
  ['displayText', '', 'string', 'undefined', ''],
];

const OPTION_EVENTS: [string, string, string, string, string][] = [
  ['close-menu', 'CustomEvent<{initiator: SelectOption, reason: Reason, itemPath: SelectOption[]}>', 'Yes', 'Yes', 'Closes the encapsulating menu on closable interaction.'],
  ['request-selection', 'Event', 'Yes', 'Yes', 'Requests the parent md-select to select this element (and deselect others if single-selection) when selected changed to true.'],
  ['request-deselection', 'Event', 'Yes', 'Yes', 'Requests the parent md-select to deselect this element when selected changed to false.'],
];

const code = (text: string) => (text ? html`<code>${text}</code>` : '');

function properties(rows: Row[]) {
  return html`
    <h4>Properties</h4>
    <table>
      <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
      <tbody>${rows.map(([property, attribute, type, value, description]) => html`
        <tr><td>${code(property)}</td><td>${code(attribute)}</td><td>${code(type)}</td><td>${code(value)}</td><td>${description}</td></tr>
      `)}</tbody>
    </table>
  `;
}

function events(rows: [string, string, string, string, string][]) {
  return html`
    <h4>Events</h4>
    <table>
      <thead><tr><th>Event</th><th>Type</th><th>Bubbles</th><th>Composed</th><th>Description</th></tr></thead>
      <tbody>${rows.map(([event, type, bubbles, composed, description]) => html`
        <tr><td>${code(event)}</td><td>${code(type)}</td><td>${bubbles}</td><td>${composed}</td><td>${description}</td></tr>
      `)}</tbody>
    </table>
  `;
}

function methods(rows: [string, string, string, string][]) {
  return html`
    <h4>Methods</h4>
    <table>
      <thead><tr><th>Method</th><th>Parameters</th><th>Returns</th><th>Description</th></tr></thead>
      <tbody>${rows.map(([method, parameters, returns, description]) => html`
        <tr><td>${code(method)}</td><td>${parameters ? code(parameters) : html`<em>None</em>`}</td><td>${code(returns)}</td><td>${description}</td></tr>
      `)}</tbody>
    </table>
  `;
}

@customElement('page-components-select')
export class SelectPage extends LitElement {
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
        <h1>Select</h1>
        <p>
          Select menus display a list of choices on temporary surfaces and display the currently selected menu item above
          the menu.
        </p>
        <ul>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="usage">Usage</h2>
        <p>
          Select (also referred to as a dropdown menu) allows choosing a value from a fixed list of available options. It
          is analogous to the native HTML
          <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/select"><code>&lt;select&gt;</code> element</a>.
        </p>
        ${demo('usage', 160)}

        <h3 id="required-select">Required select</h3>
        <p>Indicate that a selection is mandatory by adding the <code>required</code> attribute.</p>
        ${demo('required select', 96)}

        <h2 id="theming">Theming</h2>
        <p>
          Select supports
          <a href="https://github.com/material-components/material-web/blob/main/docs/theming/README.md">Material theming</a>
          and can be customized in terms of color, typography, and shape.
        </p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <ul><li><a href="${SOURCES[title]}">${title} tokens</a></li></ul>
          ${title === 'Filled Select' ? html`<p>To theme the select's dropdown menu, use the <code>md-menu</code> component
            tokens on the <code>::part(menu)</code> selector.</p>` : ''}
          <h3>${title} example</h3>
          ${demo(THEMING[title], 96)}
        `)}

        <h2 id="api">API</h2>
        <h3>MdFilledSelect <code>&lt;md-filled-select&gt;</code></h3>
        ${properties(SELECT_PROPERTIES)} ${methods(SELECT_METHODS)} ${events(SELECT_EVENTS)}

        <h3>MdOutlinedSelect <code>&lt;md-outlined-select&gt;</code></h3>
        ${properties(SELECT_PROPERTIES)} ${methods(SELECT_METHODS)} ${events(SELECT_EVENTS)}

        <h3>MdSelectOption <code>&lt;md-select-option&gt;</code></h3>
        ${properties(OPTION_PROPERTIES)} ${events(OPTION_EVENTS)}
      </main>
    `;
  }
}

export default SelectPage;
