/**
 * The slider documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/slider.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/slider.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Slider · Substance',
  seoHead: '<meta name="description" content="Substance slider: md-slider.">',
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
  ['--md-slider-active-track-color', '--md-sys-color-primary'],
  ['--md-slider-active-track-shape', '--md-sys-shape-corner-full'],
  ['--md-slider-inactive-track-color', '--md-sys-color-surface-container-highest'],
  ['--md-slider-inactive-track-shape', '--md-sys-shape-corner-full'],
  ['--md-slider-handle-color', '--md-sys-color-primary'],
  ['--md-slider-handle-shape', '--md-sys-shape-corner-full'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['min', 'min', 'number', '0', 'The slider minimum value'],
  ['max', 'max', 'number', '100', 'The slider maximum value'],
  ['value', 'value', 'number', 'undefined', 'The slider value displayed when range is false.'],
  ['valueStart', 'value-start', 'number', 'undefined', 'The slider start value displayed when range is true.'],
  ['valueEnd', 'value-end', 'number', 'undefined', 'The slider end value displayed when range is true.'],
  ['valueLabel', 'value-label', 'string', "''", "An optional label for the slider's value displayed when range is false; if not set, the label is the value itself."],
  ['valueLabelStart', 'value-label-start', 'string', "''", "An optional label for the slider's start value displayed when range is true; if not set, the label is the valueStart itself."],
  ['valueLabelEnd', 'value-label-end', 'string', "''", "An optional label for the slider's end value displayed when range is true; if not set, the label is the valueEnd itself."],
  ['ariaLabelStart', 'aria-label-start', 'string', "''", "Aria label for the slider's start handle displayed when range is true."],
  ['ariaValueTextStart', 'aria-valuetext-start', 'string', "''", "Aria value text for the slider's start value displayed when range is true."],
  ['ariaLabelEnd', 'aria-label-end', 'string', "''", "Aria label for the slider's end handle displayed when range is true."],
  ['ariaValueTextEnd', 'aria-valuetext-end', 'string', "''", "Aria value text for the slider's end value displayed when range is true."],
  ['step', 'step', 'number', '1', 'The step between values.'],
  ['ticks', 'ticks', 'boolean', 'false', 'Whether or not to show tick marks.'],
  ['labeled', 'labeled', 'boolean', 'false', 'Whether or not to show a value label when activated.'],
  ['range', 'range', 'boolean', 'false', 'Whether or not to show a value range. When false, the slider displays a slideable handle for the value property; when true, it displays slideable handles for the valueStart and valueEnd properties.'],
  ['name', 'name', 'string', 'undefined', 'The HTML name to use in form submission.'],
  ['disabled', 'disabled', 'boolean', 'undefined', 'Whether or not the element is disabled.'],
  ['nameStart', '', 'string', 'undefined', ''],
  ['nameEnd', '', 'string', 'undefined', ''],
  ['form', '', 'HTMLFormElement', 'undefined', "The associated form element with which this element's value will submit."],
  ['labels', '', 'NodeList', 'undefined', 'The labels this element is associated with.'],
];

const METHODS: [string, string, string, string][] = [
  ['formResetCallback', 'None', 'void', ''],
  ['formStateRestoreCallback', 'state', 'void', ''],
];

const EVENTS: [string, string, string, string, string][] = [
  ['change', 'Event', 'Yes', 'No', 'The native change event on <input>'],
  ['input', 'InputEvent', 'Yes', 'Yes', 'The native input event on <input>'],
];

@customElement('page-components-slider')
export class SliderPage extends LitElement {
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
        <h1>Sliders</h1>
        <p>
          Sliders allow users to view and select a value (or range) along a track. They're ideal for adjusting settings
          such as volume and brightness, or for applying image filters.
        </p>
        <p>Sliders can use icons or labels to represent a numeric or relative scale.</p>
        <ul>
          <li><a href="https://m3.material.io/components/sliders">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="usage">Usage</h2>
        <p>Sliders may be continuous or discrete, and may also represent a range.</p>
        ${demo('usage', 160)}

        <h3 id="continuous">Continuous</h3>
        <p>Allows users to select a value along a subjective range.</p>
        ${demo('continuous')}

        <h3 id="discrete">Discrete</h3>
        <p>
          Allows users to select a specific value from a predetermined range. Tick marks may be used to indicate available
          values.
        </p>
        ${demo('discrete')}

        <h3 id="range">Range</h3>
        <p>A range slider has two handles, and indicates a minimum and maximum value in a range.</p>
        ${demo('range')}

        <h3 id="value-label">Value label</h3>
        <p>A value label displays the specific value that corresponds with the handle's placement.</p>
        <p>
          The label appears when the handle is selected. For range sliders, labels appear when either handle is selected.
        </p>
        ${demo('value label')}

        <h2 id="theming">Theming</h2>
        <p>Slider supports Material theming and can be customized in terms of color and shape.</p>
        <h3>Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        ${demo('theming')}

        <h2 id="api">API</h2>
        <h3>MdSlider <code>&lt;md-slider&gt;</code></h3>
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

export default SliderPage;
