/**
 * The floating action button (FAB) documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/fab.md, abridged (no images, interactive demo or catalog markup) and written as a
 * Litro page; each HTML example renders live in its own frame with Substance, and an example the Material page repeats
 * is shown once. The page is laid out in the site's shell (src/shell.ts), with the catalog's component header.
 */
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { exampleDocument } from '../../src/example.js';
import { DocsPage, componentHeader } from '../../src/shell.js';
import { examples, type Example } from '../../src/examples/fab.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Floating action buttons (FAB) · Substance',
  seoHead: '<meta name="description" content="Substance floating action buttons: md-fab and md-branded-fab.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example's document (src/example.ts): Substance's browser runtime and the example's markup, verbatim.
function exampleFor(example: Example, centered = false): string {
  return exampleDocument(example.markup, { centered });
}

function demo(name: string, height = 104) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleFor(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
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

const FAB_TOKENS: [string, string][] = [
  ['--md-fab-container-color', '--md-sys-color-surface-container-high'],
  ['--md-fab-lowered-container-color', '--md-sys-color-surface-container-low'],
  ['--md-fab-container-shape', '--md-sys-shape-corner-large'],
  ['--md-fab-icon-color', '--md-sys-color-primary'],
  ['--md-fab-icon-size', '24px'],
];
const SIZE_TOKENS: [string, string][] = [
  ['--md-fab-small-container-shape', '--md-sys-shape-corner-medium'],
  ['--md-fab-small-icon-size', '24px'],
  ['--md-fab-large-container-shape', '--md-sys-shape-corner-extra-large'],
  ['--md-fab-large-icon-size', '36px'],
];
const EXTENDED_TOKENS: [string, string][] = [['--md-fab-label-text-font', '--md-sys-typescale-label-large-font']];
const BRANDED_TOKENS: [string, string][] = [
  ['--md-fab-branded-container-color', '--md-sys-color-surface-container-high'],
  ['--md-fab-branded-container-shape', '--md-sys-shape-corner-large'],
  ['--md-fab-branded-icon-size', '36px'],
  ['--md-fab-branded-label-text-font', '--md-sys-typescale-label-large-font'],
];

// The public properties both FABs have (they share one base class), as Material's API tables list them.
const PROPERTIES: [string, string, string, string, string][] = [
  ['variant', 'variant', 'FabVariant', "'surface'", 'The FAB color variant to render.'],
  ['size', 'size', 'FabSize', "'medium'", 'The size of the FAB. NOTE: Branded FABs cannot be sized to small, and Extended FABs do not have different sizes.'],
  ['label', 'label', 'string', "''", 'The text to display on the FAB.'],
  ['lowered', 'lowered', 'boolean', 'false', "Lowers the FAB's elevation."],
];

@customElement('page-components-fab')
export class FabPage extends DocsPage {
  protected readonly path = '/components/fab';
  protected readonly pageTitle = 'Floating action buttons (FAB)';

  protected renderContent() {
    return html`
      ${componentHeader(
        'Floating action buttons (FAB)',
        html`
          <p>
            <a href="https://m3.material.io/components/floating-action-button">Floating action buttons (FABs)</a> help
            people take primary actions. They're used to represent the most important action on a screen, such as Create
            or Reply.
          </p>
          <p>
            A FAB represents the most important action on a screen. It puts key actions within reach. Extended FABs help
            people take primary actions. They're wider than FABs to accommodate a text label and larger target area.
          </p>
        `,
        exampleFor(byName.get('usage')!, true),
      )}
      <ul>
        <li><a href="https://m3.material.io/components/floating-action-button">Design article: FAB</a></li>
        <li><a href="https://m3.material.io/components/extended-fab">Design article: Extended FAB</a></li>
        <li><a href="#api">API Documentation</a></li>
      </ul>

      <h2 id="types">Types</h2>
      <ol>
        <li><a href="#fab">FAB</a></li>
        <li><a href="#sizes">Small FAB</a></li>
        <li><a href="#sizes">Large FAB</a></li>
      </ol>
      <h3 id="extended-fab">Extended FAB</h3>
      <ul>
        <li><a href="#extended">Extended FAB with both icon and label text</a></li>
        <li><a href="#without-icon">Extended FAB without icon</a></li>
      </ul>

      <h2 id="usage">Usage</h2>
      <p>FABs should have an icon, such as a font <code>md-icon</code>, an <code>svg</code>, or an <code>img</code>.</p>
      ${demo('usage')}

      <h3 id="lowered">Lowered</h3>
      <p>FABs can be set to a lower elevation with the <code>lowered</code> attribute.</p>
      ${demo('lowered')}

      <h2 id="accessibility">Accessibility</h2>
      <p>
        Icon-only FABs must include an <code>aria-label</code> that describes its action, as in the usage example above.
        Otherwise if <code>aria-label</code> is not provided, the FAB will default to announcing its visible contents.
      </p>
      <p>
        Extended FABs use their <code>label</code> for accessibility. Add an <code>aria-label</code> for additional
        context if needed. By supplying the <code>label</code> attribute, the extended FAB will make sure that the icon
        is not announced.
      </p>
      ${demo('accessibility extended')}

      <h2 id="fab">FAB</h2>
      <p>FABs should display a clear and understandable icon, as in the usage example above.</p>

      <h3 id="extended">Extended</h3>
      <p>FABs may be extended with a label for additional emphasis. Extended FABs can omit their icon.</p>
      ${demo('extended')}

      <h4 id="without-icon">Without icon</h4>
      <p>Extended FABs are the only FABs that can be used without an icon.</p>
      ${demo('without icon')}

      <h3 id="colors">Colors</h3>
      <p>
        FAB colors may be changed with the <code>variant</code> attribute. It can be set to "surface" (default),
        "primary", "secondary", or "tertiary".
      </p>
      ${demo('colors')}

      <h3 id="sizes">Sizes</h3>
      <p>
        FABs may be small, medium (default), or large by setting the <code>size</code> attribute. Small FABs can
        optionally further reduce their touch target.
      </p>
      ${demo('sizes', 136)}

      <h2 id="branded-fab">Branded FAB</h2>
      <p>
        Branded FABs use a brightly colored logo for their icon. Unlike <a href="#fab">FAB</a>, branded FABs do not
        have color variants.
      </p>
      ${demo('branded')}

      <h3 id="branded-extended">Extended</h3>
      <p>
        Branded FABs may be extended with a label for additional emphasis. Unlike <a href="#fab">FAB</a>, branded FABs
        should always display their logo icon.
      </p>
      ${demo('branded extended')}

      <h3 id="branded-sizes">Sizes</h3>
      <p>Branded FABs may be medium (default) or large by setting the <code>size</code> attribute.</p>
      ${demo('branded sizes', 136)}

      <h2 id="theming">Theming</h2>
      <p>FAB supports Material theming and can be customized in terms of color, typography, and shape.</p>

      <h3 id="fab-tokens">FAB tokens</h3>
      ${tokenTable(FAB_TOKENS)}
      <h3 id="fab-example">FAB example</h3>
      ${demo('fab theming')}

      <h4 id="sizes-tokens">Sizes tokens</h4>
      ${tokenTable(SIZE_TOKENS)}

      <h4 id="extended-fab-tokens">Extended FAB tokens</h4>
      ${tokenTable(EXTENDED_TOKENS)}
      <h4 id="extended-fab-example">Extended FAB example</h4>
      ${demo('extended fab theming')}

      <h3 id="branded-fab-tokens">Branded FAB tokens</h3>
      ${tokenTable(BRANDED_TOKENS)}
      <h3 id="branded-fab-example">Branded FAB example</h3>
      ${demo('branded fab theming')}

      <h2 id="api">API</h2>
      <p>
        The two FABs share one public API: the properties below and an <code>icon</code> slot. A branded FAB accepts
        <code>variant</code> but always renders its surface colors, and renders <code>size="small"</code> as medium.
        FABs are not form-associated.
      </p>
      <h3 id="mdfab-md-fab">MdFab <code>&lt;md-fab&gt;</code></h3>
      <h3 id="mdbrandedfab-md-branded-fab">MdBrandedFab <code>&lt;md-branded-fab&gt;</code></h3>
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

export default FabPage;
