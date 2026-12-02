/**
 * The divider documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/divider.md, abridged (no images or catalog markup) and written as a Litro page;
 * each HTML example renders live in its own frame with Substance.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/divider.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Divider · Substance',
  seoHead: '<meta name="description" content="Substance divider: md-divider.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example document: Substance's browser runtime, the site stylesheet and the example's markup, verbatim. Each example
// has its own document so that its styles (the theming example sets tokens on :root) apply to it alone, as in the
// visual differential.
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

function demo(name: string, height = 110) {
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
  ['--md-divider-color', '--md-sys-color-outline-variant'],
  ['--md-divider-thickness', '1px'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['inset', 'inset', 'boolean', 'false', 'Indents the divider with equal padding on both sides.'],
  ['insetStart', 'inset-start', 'boolean', 'false', 'Indents the divider with padding on the leading side.'],
  ['insetEnd', 'inset-end', 'boolean', 'false', 'Indents the divider with padding on the trailing side.'],
];

@customElement('page-components-divider')
export class DividerPage extends LitElement {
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
        <h1>Divider</h1>
        <p>
          A <a href="https://m3.material.io/components/divider">divider</a> is a thin line that groups content in lists
          and containers.
        </p>
        <p>
          Dividers can reinforce tapability, such as when used to separate list items or define tappable regions in an
          accordion.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/divider">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="usage">Usage</h2>
        <p>Use full width dividers to separate larger sections of unrelated content.</p>
        ${demo('usage')}

        <h3 id="inset-dividers">Inset dividers</h3>
        <p>Use inset dividers to separate related content within a section.</p>
        ${demo('inset dividers')}
        <p>
          Inset dividers are equally indented from both sides of the screen by default. Use <code>inset-start</code> or
          <code>inset-end</code> to change this.
        </p>
        ${demo('leading inset divider')}

        <h2 id="accessibility">Accessibility</h2>
        <p>Dividers are decorative by default and not announced by assistive technology.</p>
        <p>
          Add a
          <a href="https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/separator_role"><code>role="separator"</code></a>
          attribute to non-decorative dividers that should be announced.
        </p>
        ${demo('accessibility', 120)}

        <h2 id="theming">Theming</h2>
        <p>Divider supports Material theming and can be customized with CSS custom property tokens.</p>
        <h3>Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        ${demo('theming')}

        <h2 id="api">API</h2>
        <h3>MdDivider <code>&lt;md-divider&gt;</code></h3>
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

export default DividerPage;
