/**
 * The list documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/list.md, abridged (no images, interactive demo or catalog markup) and written as
 * a Litro page; each HTML example renders live in its own frame with Substance, and the token tables list the defaults
 * Substance's styles (and Material's) actually use. A note says the site does not load the icon font the examples'
 * <md-icon>s use.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/list.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Lists · Substance',
  seoHead: '<meta name="description" content="Substance lists: md-list and md-list-item.">',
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

function demo(name: string, height = 280) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

// The tokens Material's page lists, with the defaults the styles use. Material's page gives the label font as
// --md-sys-typescale-label-large-font; its styles (and Substance's) read --md-sys-typescale-body-large-font. Its other
// rows name tokens 2.5.0's styles do not read (container shape, icon sizes, avatar and image tokens); they are listed
// with that note.
const TOKENS: Record<string, [string, string][]> = {
  'List & List Item': [
    ['--md-list-container-color', '--md-sys-color-surface'],
    ['--md-list-item-label-text-color', '--md-sys-color-on-surface'],
    ['--md-list-item-supporting-text-color', '--md-sys-color-on-surface-variant'],
    ['--md-list-item-trailing-supporting-text-color', '--md-sys-color-on-surface-variant'],
    ['--md-list-item-label-text-font', '--md-sys-typescale-body-large-font'],
    ['--md-list-item-supporting-text-font', '--md-sys-typescale-body-medium-font'],
    ['--md-list-item-trailing-supporting-text-font', '--md-sys-typescale-label-small-font'],
  ],
  'Icon List Item': [
    ['--md-list-item-leading-icon-color', '--md-sys-color-on-surface-variant'],
    ['--md-list-item-trailing-icon-color', '--md-sys-color-on-surface-variant'],
  ],
};

const UNREAD = [
  '--md-list-item-container-shape', '--md-list-item-leading-icon-size', '--md-list-item-trailing-icon-size',
  '--md-list-item-leading-avatar-label-color', '--md-list-item-leading-avatar-label-font', '--md-list-item-leading-avatar-color',
  '--md-list-item-leading-avatar-size', '--md-list-item-leading-avatar-shape', '--md-list-item-leading-image-height',
  '--md-list-item-leading-image-width', '--md-list-item-leading-image-shape',
];

const ITEM_PROPERTIES: [string, string, string, string, string][] = [
  ['disabled', 'disabled', 'boolean', 'false', 'Disables the item and makes it non-selectable and non-interactive.'],
  ['type', 'type', 'ListItemType', "'text'", 'Sets the behavior of the list item, defaults to "text". Change to "link" or "button" for interactive items.'],
  ['href', 'href', 'string', "''", "Sets the underlying HTMLAnchorElement's href resource attribute."],
  ['target', 'target', '"" | "_blank" | "_parent" | "_self" | "_top"', "''", "Sets the underlying HTMLAnchorElement's target attribute when href is set."],
];

@customElement('page-components-list')
export class ListPage extends LitElement {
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
        <h1>Lists</h1>
        <p>Lists are continuous, vertical indexes of text and images.</p>
        <ul>
          <li><a href="https://m3.material.io/components/lists">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>
        <p>
          The examples use <code>&lt;md-icon&gt;</code> with ligature names. This site does not load the Material
          Symbols font, so the icons below show their names as plain text (see <a href=${withBase('/components/icon')}>Icon</a>).
        </p>

        <h2 id="usage">Usage</h2>
        <p><code>&lt;md-list&gt;</code> is a container composed of <code>&lt;md-list-item&gt;</code>s of different types.</p>
        ${demo('usage', 400)}

        <h2 id="icon-items">Icon Items</h2>
        <p>Icons can be slotted into list-items' <code>start</code> or <code>end</code> slot.</p>
        ${demo('icon items', 200)}

        <h2 id="image-items">Image Items</h2>
        <p>Images should be slotted into list-items' <code>start</code> slot.</p>
        ${demo('image items', 240)}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          List can have its <code>role</code> and <code>tabindex</code> set via the <code>role</code> and
          <code>tabindex</code> attributes, and list items can have their <code>role</code> and <code>tabindex</code> set
          via the <code>type</code> and <code>tabindex</code> attributes respectively.
        </p>
        <blockquote>
          NOTE: List item has a limited set of <code>type</code>s that can be set on it. This is to ensure that your list
          remains accessible with all other properties and options presented to it. See the <code>ListItemType</code>
          TypeScript type exported by list item for the current accepted values.
        </blockquote>
        <p>
          By default these values are set to <code>role="list"</code> and <code>tabindex="-1"</code> for list, and
          <code>role="listitem"</code> and <code>tabindex="0"</code> for list items.
        </p>

        <h2 id="theming">Theming</h2>
        <p>List and List Item supports Material theming and can be customized in terms of color, typography, and shape.</p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title}</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
        `)}
        <p>
          Material's page also lists these tokens, which neither <code>@material/web</code> 2.5.0's styles nor Substance's
          read: ${UNREAD.map((t, i) => html`${i ? ', ' : ''}<code>${t}</code>`)}.
        </p>
        <h3>List &amp; List Item Example</h3>
        ${demo('list and list item theming', 260)}
        <h3>Icon List Item Example</h3>
        ${demo('icon list item theming', 200)}
        <h3>Image List Item Example</h3>
        ${demo('image list item theming', 220)}

        <h2 id="api">API</h2>
        <h3>MdList <code>&lt;md-list&gt;</code></h3>
        <h4>Properties</h4>
        <table>
          <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
          <tbody><tr><td><code>items</code></td><td></td><td><code>ListItem[]</code></td><td><code>undefined</code></td><td></td></tr></tbody>
        </table>
        <h4>Methods</h4>
        <table>
          <thead><tr><th>Method</th><th>Parameters</th><th>Returns</th><th>Description</th></tr></thead>
          <tbody>
            <tr><td><code>activateNextItem</code></td><td><em>None</em></td><td><code>ListItem</code></td>
              <td>Activates the next item in the list. If at the end of the list, the first item will be activated.</td></tr>
            <tr><td><code>activatePreviousItem</code></td><td><em>None</em></td><td><code>ListItem</code></td>
              <td>Activates the previous item in the list. If at the start of the list, the last item will be activated.</td></tr>
          </tbody>
        </table>

        <h3>MdListItem <code>&lt;md-list-item&gt;</code></h3>
        <h4>Properties</h4>
        <table>
          <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
          <tbody>
            ${ITEM_PROPERTIES.map(([property, attribute, type, value, description]) => html`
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
        <h4>Events</h4>
        <table>
          <thead><tr><th>Event</th><th>Type</th><th>Bubbles</th><th>Composed</th><th>Description</th></tr></thead>
          <tbody>
            <tr><td><code>request-activation</code></td><td><code>Event</code></td><td>Yes</td><td>Yes</td>
              <td>Requests the list to set <code>tabindex=0</code> on the item and focus it. Used internally for list keyboard
                navigation; most applications do not need to listen for this event.</td></tr>
          </tbody>
        </table>
      </main>
    `;
  }
}

export default ListPage;
