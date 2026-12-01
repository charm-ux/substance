/**
 * The text field documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/text-field.md, abridged (no images, interactive demo or catalog markup) and
 * written as a Litro page; each HTML example renders live in its own frame with Substance (in the icons example, inline
 * SVG stands in for md-icon and md-icon-button, which have not landed in Substance, and the labels example's placeholder
 * is "Email address" rather than an example email address, which the privacy scan rejects).
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/text-field.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Text field · Substance',
  seoHead: '<meta name="description" content="Substance text fields: md-filled-text-field and md-outlined-text-field.">',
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

function demo(name: string, height = 112) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

const INPUT_TYPES: [string, string][] = [
  ['text', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/text'],
  ['email', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/email'],
  ['number', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/number'],
  ['password', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/password'],
  ['search', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/search'],
  ['tel', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/tel'],
  ['url', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/url'],
  ['textarea', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/textarea'],
];

const TOKENS: Record<string, [string, string][]> = {
  'Filled text field': [
    ['--md-filled-text-field-container-shape', '--md-sys-shape-corner-extra-small'],
    ['--md-filled-text-field-container-color', '--md-sys-color-surface-container-highest'],
    ['--md-filled-text-field-focus-active-indicator-color', '--md-sys-color-primary'],
    ['--md-filled-text-field-input-text-font', '--md-sys-typescale-body-large-font'],
    ['--md-filled-text-field-label-text-font', '--md-sys-typescale-body-large-font'],
  ],
  'Outlined text field': [
    ['--md-outlined-text-field-container-shape', '--md-sys-shape-corner-extra-small'],
    ['--md-outlined-text-field-focus-outline-color', '--md-sys-color-primary'],
    ['--md-outlined-text-field-input-text-font', '--md-sys-typescale-body-large-font'],
    ['--md-outlined-text-field-label-text-font', '--md-sys-typescale-body-large-font'],
  ],
};

// The public properties both text fields have (they share one base class), as Material's docs page lists them.
const PROPERTIES: [string, string, string, string, string][] = [
  ['error', 'error', 'boolean', 'false', 'Gets or sets whether or not the text field is in a visually invalid state. This error state overrides the error state controlled by reportValidity().'],
  ['errorText', 'error-text', 'string', "''", 'The error message that replaces supporting text when error is true. If errorText is an empty string, then the supporting text will continue to show. This error message overrides the error message displayed by reportValidity().'],
  ['label', 'label', 'string', "''", 'The floating Material label of the textfield component. It informs the user about what information is requested for a text field. It is aligned with the input text, is always visible, and it floats when focused or when text is entered into the textfield. This label also sets accessibilty labels, but the accessible label is overriden by aria-label.'],
  ['noAsterisk', 'no-asterisk', 'boolean', 'false', 'Disables the asterisk on the floating label, when the text field is required.'],
  ['required', 'required', 'boolean', 'false', 'Indicates that the user must specify a value for the input before the owning form can be submitted and will render an error state when reportValidity() is invoked when value is empty. Additionally the floating label will render an asterisk "*" when true.'],
  ['value', 'value', 'string', "''", 'The current value of the text field. It is always a string.'],
  ['prefixText', 'prefix-text', 'string', "''", 'An optional prefix to display before the input value.'],
  ['suffixText', 'suffix-text', 'string', "''", 'An optional suffix to display after the input value.'],
  ['hasLeadingIcon', 'has-leading-icon', 'boolean', 'false', 'Whether or not the text field has a leading icon. Used for SSR.'],
  ['hasTrailingIcon', 'has-trailing-icon', 'boolean', 'false', 'Whether or not the text field has a trailing icon. Used for SSR.'],
  ['supportingText', 'supporting-text', 'string', "''", 'Conveys additional information below the text field, such as how it should be used.'],
  ['textDirection', 'text-direction', 'string', "''", 'Override the input text CSS direction. Useful for RTL languages that use LTR notation for fractions.'],
  ['rows', 'rows', 'number', '2', 'The number of rows to display for a type="textarea" text field. Defaults to 2.'],
  ['cols', 'cols', 'number', '20', 'The number of cols to display for a type="textarea" text field. Defaults to 20.'],
  ['inputMode', 'inputmode', 'string', "''", ''],
  ['max', 'max', 'string', "''", 'Defines the greatest value in the range of permitted values.'],
  ['maxLength', 'maxlength', 'number', '-1', 'The maximum number of characters a user can enter into the text field. Set to -1 for none.'],
  ['min', 'min', 'string', "''", 'Defines the most negative value in the range of permitted values.'],
  ['minLength', 'minlength', 'number', '-1', 'The minimum number of characters a user can enter into the text field. Set to -1 for none.'],
  ['noSpinner', 'no-spinner', 'boolean', 'false', 'When true, hide the spinner for type="number" text fields.'],
  ['pattern', 'pattern', 'string', "''", "A regular expression that the text field's value must match to pass constraint validation."],
  ['placeholder', 'placeholder', 'string', "''", 'Defines the text displayed in the textfield when it has no value. Provides a brief hint to the user as to the expected type of data that should be entered into the control. Unlike label, the placeholder is not visible and does not float when the textfield has a value.'],
  ['readOnly', 'readonly', 'boolean', 'false', "Indicates whether or not a user should be able to edit the text field's value."],
  ['multiple', 'multiple', 'boolean', 'false', 'Indicates that input accepts multiple email addresses.'],
  ['step', 'step', 'string', "''", "Returns or sets the element's step attribute, which works with min and max to limit the increments at which a numeric or date-time value can be set."],
  ['type', 'type', 'TextFieldType | UnsupportedTextFieldType', "'text'", 'The <input> type to use, defaults to "text". The type greatly changes how the text field behaves.'],
  ['autocomplete', 'autocomplete', 'string', "''", 'Describes what, if any, type of autocomplete functionality the input should provide.'],
  ['name', 'name', 'string', 'undefined', 'The HTML name to use in form submission.'],
  ['disabled', 'disabled', 'boolean', 'undefined', 'Whether or not the element is disabled.'],
  ['selectionDirection', '', '"none" | "forward" | "backward"', 'undefined', ''],
  ['selectionEnd', '', 'number', 'undefined', ''],
  ['selectionStart', '', 'number', 'undefined', ''],
  ['valueAsNumber', '', 'number', 'undefined', ''],
  ['valueAsDate', '', 'Date', 'undefined', ''],
  ['form', '', 'HTMLFormElement', 'undefined', "The associated form element with which this element's value will submit."],
  ['labels', '', 'NodeList', 'undefined', 'The labels this element is associated with.'],
  ['validity', '', 'ValidityState', 'undefined', 'Returns a ValidityState object that represents the validity states of the element.'],
  ['validationMessage', '', 'string', 'undefined', 'Returns a validation error message or an empty string if the element is valid.'],
  ['willValidate', '', 'boolean', 'undefined', 'Returns whether an element will successfully validate based on forms validation rules and constraints. Disabled and readonly elements will not validate.'],
];

const METHODS: [string, string, string, string][] = [
  ['select', 'None', 'void', 'Selects all the text in the text field.'],
  ['setRangeText', 'args', 'void', ''],
  ['setSelectionRange', 'start, end, direction', 'void', 'Sets the start and end positions of a selection in the text field.'],
  ['showPicker', 'None', 'void', 'Shows the browser picker for an input element of type "date", "time", etc.'],
  ['stepDown', 'stepDecrement', 'void', 'Decrements the value of a numeric type text field by step or n step number of times.'],
  ['stepUp', 'stepIncrement', 'void', 'Increments the value of a numeric type text field by step or n step number of times.'],
  ['reset', 'None', 'void', 'Reset the text field to its default value.'],
  ['formResetCallback', 'None', 'void', ''],
  ['formStateRestoreCallback', 'state', 'void', ''],
  ['checkValidity', 'None', 'boolean', "Checks the element's constraint validation and returns true if the element is valid or false if not. If invalid, this method will dispatch an invalid event."],
  ['reportValidity', 'None', 'boolean', "Checks the element's constraint validation and returns true if the element is valid or false if not. If invalid, this method will dispatch a cancelable invalid event. If not canceled, a the current validationMessage will be reported to the user."],
  ['setCustomValidity', 'error', 'void', "Sets the element's constraint validation error message. When set to a non-empty string, validity.customError will be true and validationMessage will display the provided error."],
];

const EVENTS: [string, string, string, string, string][] = [
  ['select', 'Event', 'Yes', 'No', 'The native select event on <input>.'],
  ['change', 'Event', 'Yes', 'No', 'The native change event on <input>.'],
  ['input', 'InputEvent', 'Yes', 'Yes', 'The native input event on <input>.'],
];

const CLASSES: [string, string][] = [
  ['MdFilledTextField', 'md-filled-text-field'],
  ['MdOutlinedTextField', 'md-outlined-text-field'],
];

@customElement('page-components-text-field')
export class TextFieldPage extends LitElement {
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
        <h1>Text field</h1>
        <p>Text fields let users enter text into a UI.</p>
        <ul>
          <li><a href="https://m3.material.io/components/text-fields">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#filled-text-field">Filled text field</a></li>
          <li><a href="#outlined-text-field">Outlined text field</a></li>
        </ol>

        <h2 id="usage">Usage</h2>
        <p>
          Text fields behave like <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input"><code>&lt;input&gt;</code></a>
          elements. They provide a container with labels for user input.
        </p>
        ${demo('usage', 80)}

        <h3 id="input-type">Input type</h3>
        <p>
          A text field's <code>type</code> attribute changes how the text field works, such as displaying a different
          keyboard or providing default validation.
        </p>
        <ul>
          ${INPUT_TYPES.map(([type, href], i) => html`<li><a href=${href}><code>type="${type}"</code></a>${i === 0 ? ' (default)' : ''}</li>`)}
        </ul>
        ${demo('input type', 80)}
        <p>
          Tip: use the <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inputmode"><code>inputmode</code></a>
          attribute for more control over the displayed keyboard.
        </p>

        <h3 id="labels">Labels</h3>
        <p>
          Text fields should label their value with a floating <code>label</code>, a <code>placeholder</code>, or an external
          label. Labels help the user understand what value to input.
        </p>
        ${demo('labels', 160)}
        <p>
          Note: text fields do not currently support <code>aria-labelledby</code>. External labels must provide an
          <code>aria-label</code>.
        </p>

        <h3 id="textarea">Textarea</h3>
        <p>
          Multi-line text fields behave like
          <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/textarea"><code>&lt;textarea&gt;</code></a> elements.
        </p>
        <p>
          Textareas can specify the initial number of <code>rows</code>. Use CSS <code>width</code>, <code>height</code>, and
          <code>resize</code> to control the resize behavior of a textarea.
        </p>
        ${demo('textarea', 120)}

        <h3 id="icons">Icons</h3>
        <p>
          Text fields may display optional icons. Use icons to describe the input method (such as a search icon), provide
          additional functionality (such as a clear icon), or to express errors.
        </p>
        ${demo('icons', 112)}

        <h3 id="prefix-and-suffix">Prefix and suffix</h3>
        <p>Add <code>prefix-text</code> and <code>suffix-text</code> attributes to text fields to display additional context for the value.</p>
        ${demo('prefix and suffix', 80)}

        <h3 id="supporting-text">Supporting text</h3>
        <p>
          Supporting text conveys additional information about the input field, such as how it will be used. Supporting text
          can be replaced with error text when <a href="#validation">validating</a>.
        </p>
        ${demo('supporting text', 104)}

        <h3 id="character-counter">Character counter</h3>
        <p>Text fields with a <code>maxlength</code> attribute will display a character counter.</p>
        ${demo('character counter', 104)}

        <h3 id="validation">Validation</h3>
        <p>
          Text fields that validate can use <a href="#constraint-validation">constraint validation</a> or
          <a href="#manual-validation">manual validation</a>.
        </p>
        <h4 id="constraint-validation">Constraint validation</h4>
        <p>
          Text fields may validate using the browser's
          <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Constraint_validation">constraint validation</a> API.
          Each <a href="#input-type">input type</a> above links to an article that describes how to validate it.
        </p>
        <p>Text fields in a <code>&lt;form&gt;</code> will validate on submission, or by calling <code>textField.reportValidity()</code>.</p>
        ${demo('constraint validation', 80)}
        <p>Use the following properties and methods to check and report validation errors.</p>
        <ul>
          <li><code>validity</code> is the text field's current <code>ValidityState</code>.</li>
          <li><code>setCustomValidity()</code> sets a custom error message.</li>
          <li><code>checkValidity()</code> dispatches an <code>invalid</code> event.</li>
          <li><code>reportValidity()</code> dispatches an <code>invalid</code> event and displays the error in the text field's supporting text.</li>
        </ul>
        <h4 id="manual-validation">Manual validation</h4>
        <p>
          Alternatively, text fields can manually control their error state and error message. Use manual validation if the
          text fields are driven by application state logic.
        </p>
        ${demo('manual validation', 104)}
        <p>
          Tip: prefer <a href="#constraint-validation">constraint validation</a> when possible for more platform features,
          such as <code>&lt;form&gt;</code> validation and listening to <code>invalid</code> events.
        </p>

        <h2 id="accessibility">Accessibility</h2>
        <p>
          Add an <code>aria-label</code> attribute to text fields with external labels or text fields whose labels need to be
          more descriptive.
        </p>
        ${demo('accessibility', 112)}

        <h2 id="filled-text-field">Filled text field</h2>
        ${demo('filled text field', 80)}
        <p>
          Filled and outlined text fields are functionally identical. See
          <a href="https://m3.material.io/components/text-fields/guidelines">choosing a text field</a> for guidance on which
          one to use.
        </p>

        <h2 id="outlined-text-field">Outlined text field</h2>
        ${demo('outlined text field', 80)}
        <p>
          Filled and outlined text fields are functionally identical. See
          <a href="https://m3.material.io/components/text-fields/guidelines">choosing a text field</a> for guidance on which
          one to use.
        </p>

        <h2 id="theming">Theming</h2>
        <p>Text fields support Material theming and can be customized in terms of color, typography, and shape.</p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <h3>${title} example</h3>
          ${demo(`${title.split(' ')[0].toLowerCase()} theming`, 80)}
        `)}

        <h2 id="api">API</h2>
        <p>
          The two text fields share one public API (the properties, methods and events below), and the
          <code>leading-icon</code> and <code>trailing-icon</code> slots.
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

export default TextFieldPage;
