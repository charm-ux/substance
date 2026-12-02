/**
 * The progress indicators documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/progress.md, abridged (no images, interactive demo or catalog markup) and written
 * as a Litro page; each HTML example renders live in its own frame with Substance.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/progress.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Progress indicators · Substance',
  seoHead: '<meta name="description" content="Substance progress indicators: md-circular-progress and md-linear-progress.">',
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

function demo(name: string, height = 88) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

function tokenTable(tokens: [string, string][]) {
  return html`
    <table>
      <thead><tr><th>Token</th><th>Default value</th></tr></thead>
      <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
    </table>
  `;
}

const CIRCULAR_TOKENS: [string, string][] = [
  ['--md-circular-progress-active-indicator-color', '--md-sys-color-primary'],
  ['--md-circular-progress-size', '48px'],
  ['--md-circular-progress-active-indicator-width', '8.3333 (%)'],
];

const LINEAR_TOKENS: [string, string][] = [
  ['--md-linear-progress-track-color', '--md-sys-color-surface-container-highest'],
  ['--md-linear-progress-track-height', '4px'],
  ['--md-linear-progress-track-shape', '--md-sys-shape-corner-none'],
  ['--md-linear-progress-active-indicator-color', '--md-sys-color-primary'],
  ['--md-linear-progress-active-indicator-height', '4px'],
];

type Property = [string, string, string, string, string];

const SHARED_PROPERTIES: Property[] = [
  ['value', 'value', 'number', '0', 'Progress to display, a fraction between 0 and max.'],
  ['max', 'max', 'number', '1', 'Maximum progress to display, defaults to 1.'],
  ['indeterminate', 'indeterminate', 'boolean', 'false', 'Whether or not to display indeterminate progress, which gives no indication to how long an activity will take.'],
  ['fourColor', 'four-color', 'boolean', 'false', 'Whether or not to render indeterminate mode using 4 colors instead of one.'],
];

const LINEAR_PROPERTIES: Property[] = [
  ['buffer', 'buffer', 'number', '0', 'Buffer amount to display, a fraction between 0 and max. If the value is 0 or negative, the buffer is not displayed.'],
  ...SHARED_PROPERTIES,
];

function propertyTable(properties: Property[]) {
  return html`
    <table>
      <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
      <tbody>
        ${properties.map(([property, attribute, type, value, description]) => html`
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
  `;
}

@customElement('page-components-progress')
export class ProgressPage extends LitElement {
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
        <h1>Progress indicators</h1>
        <p>
          Progress indicators inform users about the status of ongoing processes, such as loading an app or submitting a
          form.
        </p>
        <p>There are two types of progress indicators: linear and circular.</p>
        <ul>
          <li><a href="https://m3.material.io/components/progress-indicators">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#circular-progress">Circular progress</a></li>
          <li><a href="#linear-progress">Linear progress</a></li>
        </ol>

        <h2 id="usage">Usage</h2>
        <p>
          Progress indicators may be determinate to show progress, or indeterminate for an unspecified amount of
          progress.
        </p>
        ${demo('usage', 120)}

        <h3 id="four-colors">Four colors</h3>
        <p>
          Indeterminate progress indicators may cycle between four colors (primary, primary container, tertiary, and
          tertiary container by default).
        </p>
        ${demo('four colors')}

        <h2 id="accessibility">Accessibility</h2>
        <p>Add an <code>aria-label</code> attribute to progress indicators to give them a descriptive name.</p>
        ${demo('accessibility')}

        <h2 id="circular-progress">Circular progress</h2>
        <p>
          Circular progress indicators display progress by animating along an invisible circular track in a clockwise
          direction.
        </p>
        ${demo('circular progress')}

        <h2 id="linear-progress">Linear progress</h2>
        <p>Linear progress indicators display progress by animating along the length of a fixed, visible track.</p>
        ${demo('linear progress', 56)}

        <h3 id="buffer">Buffer</h3>
        <p>
          Linear progress indicators may show a buffer to communicate both determinate and indeterminate progress. The
          progress bar and track represent known progress while the buffer dots represent unknown progress.
        </p>
        ${demo('buffer', 40)}

        <h2 id="theming">Theming</h2>
        <p>Progress indicators supports Material theming and can be customized in terms of color.</p>
        <h3>Circular progress tokens</h3>
        ${tokenTable(CIRCULAR_TOKENS)}
        <p>Note: the active indicator width must be specified as a unit-less percentage of the size.</p>
        <p>
          The table is Material's; the default that <code>@material/web</code> 2.5.0's stylesheet applies, and Substance's
          with it, is <code>10</code>.
        </p>
        <h3>Circular progress example</h3>
        ${demo('circular theming', 56)}
        <h3>Linear progress tokens</h3>
        ${tokenTable(LINEAR_TOKENS)}
        <h3>Linear progress example</h3>
        ${demo('linear theming', 40)}

        <h2 id="api">API</h2>
        <h3>MdLinearProgress <code>&lt;md-linear-progress&gt;</code></h3>
        <h4>Properties</h4>
        ${propertyTable(LINEAR_PROPERTIES)}
        <h3>MdCircularProgress <code>&lt;md-circular-progress&gt;</code></h3>
        <h4>Properties</h4>
        ${propertyTable(SHARED_PROPERTIES)}
      </main>
    `;
  }
}

export default ProgressPage;
