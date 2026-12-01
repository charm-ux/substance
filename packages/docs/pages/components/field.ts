/**
 * The field documentation page (@material/web 2.5.0 has no docs page for the field).
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the descriptions follow the field's source (field/internal/field.ts) and catalog stories (field/demo); each
 * HTML example renders live in its own frame with Substance, and the token tables list the defaults Substance's styles
 * (and Material's) actually use.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/field.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Fields · Substance',
  seoHead: '<meta name="description" content="Substance fields: md-filled-field and md-outlined-field, the containers text fields and selects are built on.">',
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

const TOKENS: Record<string, [string, string][]> = {
  'Filled field': [
    ['--md-filled-field-container-color', '--md-sys-color-surface-container-highest'],
    ['--md-filled-field-container-shape', '--md-sys-shape-corner-extra-small (top), --md-sys-shape-corner-none (bottom)'],
    ['--md-filled-field-active-indicator-color', '--md-sys-color-on-surface-variant'],
    ['--md-filled-field-focus-active-indicator-color', '--md-sys-color-primary'],
    ['--md-filled-field-label-text-color', '--md-sys-color-on-surface-variant'],
    ['--md-filled-field-label-text-font', '--md-sys-typescale-body-large-font'],
    ['--md-filled-field-supporting-text-color', '--md-sys-color-on-surface-variant'],
  ],
  'Outlined field': [
    ['--md-outlined-field-outline-color', '--md-sys-color-outline'],
    ['--md-outlined-field-focus-outline-color', '--md-sys-color-primary'],
    ['--md-outlined-field-container-shape', '--md-sys-shape-corner-extra-small'],
    ['--md-outlined-field-label-text-color', '--md-sys-color-on-surface-variant'],
    ['--md-outlined-field-label-text-font', '--md-sys-typescale-body-large-font'],
    ['--md-outlined-field-supporting-text-color', '--md-sys-color-on-surface-variant'],
  ],
};

// The public properties both fields have (they share one base class), as Material's manifest lists them.
const PROPERTIES: [string, string, string, string, string][] = [
  ['disabled', 'disabled', 'boolean', 'false', 'Whether the field is disabled. Disabling a focused field clears focused.'],
  ['error', 'error', 'boolean', 'false', 'Whether the field shows its error state. While disabled, the error colours are dropped, but the error text still replaces the supporting text.'],
  ['focused', 'focused', 'boolean', 'false', 'Whether the field draws its focused state. The field does not track focus itself; set it from the content.'],
  ['label', 'label', 'string', "''", 'The floating label. Without one the field renders no label.'],
  ['noAsterisk', 'no-asterisk', 'boolean', 'false', 'Whether to leave out the asterisk a required field adds to its label.'],
  ['populated', 'populated', 'boolean', 'false', 'Whether the content has a value, which floats the label.'],
  ['required', 'required', 'boolean', 'false', 'Whether the field is required: its label ends with an asterisk.'],
  ['resizable', 'resizable', 'boolean', 'false', 'Whether the container can be resized (with the host\'s CSS resize).'],
  ['supportingText', 'supporting-text', 'string', "''", 'Text below the field that describes it.'],
  ['errorText', 'error-text', 'string', "''", 'Text that replaces the supporting text while in error, announced to screen readers.'],
  ['count', 'count', 'number', '-1', 'The current character count; with max, shows a counter.'],
  ['max', 'max', 'number', '-1', 'The maximum character count; the counter shows when count is 0 or more and max is more than 0.'],
  ['hasStart', 'has-start', 'boolean', 'false', 'Whether the field has leading content in the start slot.'],
  ['hasEnd', 'has-end', 'boolean', 'false', 'Whether the field has trailing content in the end slot.'],
];

const CLASSES: [string, string][] = [
  ['MdFilledField', 'md-filled-field'],
  ['MdOutlinedField', 'md-outlined-field'],
];

@customElement('page-components-field')
export class FieldPage extends LitElement {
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
        <h1>Fields</h1>
        <p>
          A field is the container, label and supporting text of a form control, without the control. Text fields and
          selects are built on it; use it to give a custom control the same look. There are two types: filled and
          outlined. The control goes in the default slot, and the field draws whatever state its properties say.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/text-fields">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#filled-field">Filled field</a></li>
          <li><a href="#outlined-field">Outlined field</a></li>
        </ol>

        <h2 id="filled-field">Filled field</h2>
        <p>Filled fields have more visual emphasis than outlined fields, making them stand out when surrounded by other content.</p>
        ${demo('filled field')}

        <h2 id="outlined-field">Outlined field</h2>
        <p>Outlined fields have less visual emphasis than filled fields; they suit forms with many fields.</p>
        ${demo('outlined field')}

        <h2 id="usage">Usage</h2>
        <h3 id="state">Populated and focused</h3>
        <p>
          The field does not watch its content: set <code>populated</code> when the content has a value and
          <code>focused</code> while it has focus. Either one floats the label.
        </p>
        ${demo('populated and focused', 160)}

        <h3 id="leading-and-trailing-content">Leading and trailing content</h3>
        <p>
          Put icons or other content in the <code>start</code> and <code>end</code> slots, and set <code>has-start</code>
          and <code>has-end</code> so the field makes room for them.
        </p>
        ${demo('leading and trailing content', 160)}

        <h3 id="supporting-text">Supporting text, counter and error</h3>
        <p>
          <code>supporting-text</code> shows below the field, and <code>count</code> with a positive <code>max</code> shows a
          counter.
          In <code>error</code>, <code>error-text</code> replaces the supporting text and is announced to screen readers.
          A <code>required</code> field adds an asterisk to its label unless <code>no-asterisk</code> is set.
        </p>
        ${demo('required, counter and error', 200)}

        <h3 id="disabled">Disabled</h3>
        ${demo('disabled', 200)}

        <h3 id="resizable">Resizable</h3>
        <p>A <code>resizable</code> field around a <code>&lt;textarea&gt;</code> can be resized with the host's CSS <code>resize</code>.</p>
        ${demo('resizable', 112)}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          The field's label does not name the control: label the control itself, for example with <code>aria-label</code>. Elements
          placed in the <code>aria-describedby</code> slot receive the supporting or error text and the counter, and are
          hidden, so the control's <code>aria-describedby</code> can reference them. Call <code>reannounceError()</code> to
          announce unchanged error text again.
        </p>

        <h2 id="theming">Theming</h2>
        <p>Fields support Material theming and can be customized in terms of color, typography, and shape.</p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <h3>${title} example</h3>
          ${demo(`${title.toLowerCase()} theming`, 112)}
        `)}

        <h2 id="api">API</h2>
        <p>
          The two fields share one public API: the properties below; the default slot for the content; the
          <code>start</code>, <code>end</code>, <code>container</code> and <code>aria-describedby</code> slots; and the
          <code>reannounceError()</code> and <code>getSurfacePositionClientRect()</code> methods.
        </p>
        ${CLASSES.map(([name, tag]) => html`<h3>${name} <code>&lt;${tag}&gt;</code></h3>`)}
        <h4>Properties</h4>
        <table>
          <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
          <tbody>
            ${PROPERTIES.map(([property, attribute, type, value, description]) => html`
              <tr>
                <td><code>${property}</code></td>
                <td><code>${attribute}</code></td>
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

export default FieldPage;
