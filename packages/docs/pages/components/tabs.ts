/**
 * The tabs documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/tabs.md, abridged (no images, interactive demo or catalog markup) and written as a
 * Litro page; each HTML example renders live in its own frame with Substance. The token tables are Material's.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/tabs.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Tabs · Substance',
  seoHead: '<meta name="description" content="Substance tabs: md-tabs, md-primary-tab and md-secondary-tab.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example document: Substance's browser runtime, the site stylesheet (which serves the Material Symbols font) and
// the example's markup, verbatim. Each example has its own document so that its styles (the theming examples set tokens
// on :root) apply to it alone, as in the visual differential.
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

const TOKENS: Record<string, [string, string][]> = {
  'Primary tab': [
    ['--md-primary-tab-container-color', '--md-sys-color-surface'],
    ['--md-primary-tab-label-text-font', '--md-sys-typescale-title-small-font'],
    ['--md-primary-tab-active-indicator-color', '--md-sys-color-primary'],
    ['--md-primary-tab-icon-color', '--md-sys-color-on-surface-variant'],
    ['--md-primary-tab-container-shape', '--md-sys-shape-corner-none'],
  ],
  'Secondary tab': [
    ['--md-secondary-tab-container-color', '--md-sys-color-surface'],
    ['--md-secondary-tab-label-text-font', '--md-sys-typescale-title-small-font'],
    ['--md-secondary-tab-active-indicator-color', '--md-sys-color-primary'],
    ['--md-secondary-tab-icon-color', '--md-sys-color-on-surface-variant'],
    ['--md-secondary-tab-container-shape', '--md-sys-shape-corner-none'],
  ],
};

type Row = [string, string, string, string, string];

const TABS_PROPERTIES: Row[] = [
  ['autoActivate', 'auto-activate', 'boolean', 'false', 'Whether or not to automatically select a tab when it is focused.'],
  ['activeTabIndex', 'active-tab-index', 'number', 'undefined', ''],
  ['tabs', '', 'Tab[]', 'undefined', 'The tabs of this tab bar.'],
  ['activeTab', '', 'Tab', 'undefined', ''],
];

const TAB_PROPERTIES: Row[] = [
  ['isTab', 'md-tab', 'boolean', 'true', "The attribute md-tab indicates that the element is a tab for the parent element, <md-tabs>. Make sure if you're implementing your own md-tab component that you have an md-tab attribute set."],
  ['active', 'active', 'boolean', 'false', 'Whether or not the tab is selected.'],
  ['hasIcon', 'has-icon', 'boolean', 'false', 'In SSR, set this to true when an icon is present.'],
  ['iconOnly', 'icon-only', 'boolean', 'false', 'In SSR, set this to true when there is no label and only an icon.'],
  ['selected', 'selected', 'boolean', 'undefined', ''],
];

const PRIMARY_TAB_PROPERTIES: Row[] = [
  ['inlineIcon', 'inline-icon', 'boolean', 'false', 'Whether or not the icon renders inline with label or stacked vertically.'],
  ...TAB_PROPERTIES,
];

const METHODS: [string, string, string, string][] = [
  ['scrollToTab', 'tabToScrollTo', 'Promise<void>', 'Scrolls the toolbar, if overflowing, to the active tab, or the provided tab.'],
];

const EVENTS: Row[] = [
  ['change', 'Event', 'Yes', 'No', "Fired when the selected tab changes. The target's activeTabIndex or activeTab provide information about the selection change. The change event is fired when a user interaction like a space/enter key or click cause a selection change. The tab selection based on these actions can be cancelled by calling preventDefault on the triggering keydown or click event."],
];

function properties(rows: Row[]) {
  return html`
    <table>
      <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
      <tbody>
        ${rows.map(([property, attribute, type, value, description]) => html`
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
  `;
}

@customElement('page-components-tabs')
export class TabsPage extends LitElement {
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
        <h1>Tabs</h1>
        <p>
          <a href="https://m3.material.io/components/tabs">Tabs</a> organize groups of related content that are at the same
          level of hierarchy.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/tabs">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#primary-tabs">Primary tabs</a></li>
          <li><a href="#secondary-tabs">Secondary tabs</a></li>
        </ol>

        <h2 id="usage">Usage</h2>
        <p>Tabs contain multiple primary or secondary tab children. Use the same type of tab in a tab bar.</p>
        ${demo('usage', 130)}

        <h3 id="selection">Selection</h3>
        <p>Add an <code>active</code> attribute to change which tab is selected.</p>
        ${demo('selection')}
        <p>To observe changes to tab selections, add an event listener to <code>&lt;md-tabs&gt;</code>, listening for the <code>change</code> event.</p>
        <pre><code>tabs.addEventListener('change', (event: Event) => {
  if (event.target.activeTabIndex === 2) {
    // ... perform logic only if index of selected item is 2.
  }
});</code></pre>

        <h3 id="icons">Icons</h3>
        <p>Tabs may optionally show an icon.</p>
        <p>
          Icons communicate the type of content within a tab. Icons should be simple and recognizable. To use icons by
          name, see the <a href=${withBase('/components/icon#font')}>Icon</a> documentation for loading the icon font.
        </p>
        ${demo('icons', 90)}
        <p>Tabs may optionally show icons without a label.</p>
        ${demo('icons without labels')}

        <h2 id="primary-tabs">Primary tabs</h2>
        <p>
          Primary tabs are placed at the top of the content pane under a top app bar. They display the main content
          destinations.
        </p>
        ${demo('primary tabs', 90)}

        <h3 id="inline-icons">Inline icons</h3>
        <p>Primary tabs can show their icons inline, like secondary tabs.</p>
        ${demo('inline icons')}

        <h2 id="secondary-tabs">Secondary tabs</h2>
        <p>
          Secondary tabs are used within a content area to further separate related content and establish hierarchy.
        </p>
        ${demo('secondary tabs')}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          Add an
          <a href="https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-label"><code>aria-label</code></a>
          attribute to <code>&lt;md-tabs&gt;</code> and any individual tab whose label needs to be more descriptive, such
          as icon-only tabs.
        </p>
        ${demo('accessibility')}

        <h3 id="tab-panels">Tab panels</h3>
        <p>
          Every tab must reference a
          <a href="https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/tabpanel_role"><code>role="tabpanel"</code></a>
          element with <code>aria-controls</code>. Tab panels must be labelled with <code>aria-label</code> or
          <code>aria-labelledby</code>.
        </p>
        <p>It's common to reference the panel's tab with <code>aria-labelledby</code>.</p>
        ${demo('tab panels', 100)}

        <h2 id="theming">Theming</h2>
        <p>Tabs supports Material theming and can be customized in terms of color, typography, and shape.</p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <h3>${title} example</h3>
          ${demo(`${title.toLowerCase()} theming`)}
        `)}

        <h2 id="api">API</h2>
        <h3>MdTabs <code>&lt;md-tabs&gt;</code></h3>
        <h4>Properties</h4>
        ${properties(TABS_PROPERTIES)}
        <h4>Methods</h4>
        <table>
          <thead><tr><th>Method</th><th>Parameters</th><th>Returns</th><th>Description</th></tr></thead>
          <tbody>
            ${METHODS.map(([method, parameters, returns, description]) => html`
              <tr>
                <td><code>${method}</code></td>
                <td><code>${parameters}</code></td>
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

        <h3>MdPrimaryTab <code>&lt;md-primary-tab&gt;</code></h3>
        <h4>Properties</h4>
        ${properties(PRIMARY_TAB_PROPERTIES)}

        <h3>MdSecondaryTab <code>&lt;md-secondary-tab&gt;</code></h3>
        <h4>Properties</h4>
        ${properties(TAB_PROPERTIES)}
      </main>
    `;
  }
}

export default TabsPage;
