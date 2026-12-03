/**
 * The divider documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/divider.md, abridged (no images or catalog markup) and written as a Litro page;
 * each HTML example renders live in its own frame with Substance. The page is laid out in the site's shell (src/shell.ts),
 * with the catalog's component header.
 */
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { exampleDocument } from '../../src/example.js';
import { DocsPage, componentHeader } from '../../src/shell.js';
import { examples, type Example } from '../../src/examples/divider.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Divider · Substance',
  seoHead: '<meta name="description" content="Substance divider: md-divider.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example's document (src/example.ts): Substance's browser runtime and the example's markup, verbatim.
function exampleFor(example: Example, centered = false): string {
  return exampleDocument(example.markup, { centered });
}

function demo(name: string, height = 110) {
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
  ['--md-divider-color', '--md-sys-color-outline-variant'],
  ['--md-divider-thickness', '1px'],
];

const PROPERTIES: [string, string, string, string, string][] = [
  ['inset', 'inset', 'boolean', 'false', 'Indents the divider with equal padding on both sides.'],
  ['insetStart', 'inset-start', 'boolean', 'false', 'Indents the divider with padding on the leading side.'],
  ['insetEnd', 'inset-end', 'boolean', 'false', 'Indents the divider with padding on the trailing side.'],
];

@customElement('page-components-divider')
export class DividerPage extends DocsPage {
  protected readonly path = '/components/divider';
  protected readonly pageTitle = 'Divider';

  protected renderContent() {
    return html`
      ${componentHeader(
        'Divider',
        html`
          <p>
            A <a href="https://m3.material.io/components/divider">divider</a> is a thin line that groups content in lists
            and containers.
          </p>
          <p>
            Dividers can reinforce tapability, such as when used to separate list items or define tappable regions in an
            accordion.
          </p>
        `,
        exampleFor(byName.get('usage')!, true),
      )}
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
      <h3 id="tokens">Tokens</h3>
      <table>
        <thead><tr><th>Token</th><th>Default value</th></tr></thead>
        <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
      </table>
      <h3 id="example">Example</h3>
      ${demo('theming')}

      <h2 id="api">API</h2>
      <h3 id="mddivider-md-divider">MdDivider <code>&lt;md-divider&gt;</code></h3>
      <h4 id="properties">Properties</h4>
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
    `;
  }
}

export default DividerPage;
