/**
 * The icon button documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/icon-button.md, abridged (no images, interactive demo or catalog markup) and
 * written as a Litro page; each HTML example renders live in its own frame with Substance, and the token tables list
 * the defaults Substance's styles (and Material's) actually use.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/icon-button.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Icon buttons · Substance',
  seoHead: '<meta name="description" content="Substance icon buttons: md-icon-button, md-filled-icon-button, md-filled-tonal-icon-button and md-outlined-icon-button.">',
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
  'Icon button': [
    ['--md-icon-button-icon-color', '--md-sys-color-on-surface-variant'],
    ['--md-icon-button-state-layer-shape', '--md-sys-shape-corner-full'],
    ['--md-icon-button-icon-size', '24px'],
  ],
  'Filled icon button': [
    ['--md-filled-icon-button-selected-container-color', '--md-sys-color-primary'],
    ['--md-filled-icon-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-filled-icon-button-container-width', '40px'],
    ['--md-filled-icon-button-container-height', '40px'],
    ['--md-filled-icon-button-icon-size', '24px'],
  ],
  'Filled tonal icon button': [
    ['--md-filled-tonal-icon-button-selected-container-color', '--md-sys-color-secondary-container'],
    ['--md-filled-tonal-icon-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-filled-tonal-icon-button-container-width', '40px'],
    ['--md-filled-tonal-icon-button-container-height', '40px'],
    ['--md-filled-tonal-icon-button-icon-size', '24px'],
  ],
  'Outlined icon button': [
    ['--md-outlined-icon-button-outline-color', '--md-sys-color-outline'],
    ['--md-outlined-icon-button-outline-width', '1px'],
    ['--md-outlined-icon-button-container-shape', '--md-sys-shape-corner-full'],
    ['--md-outlined-icon-button-container-width', '40px'],
    ['--md-outlined-icon-button-container-height', '40px'],
    ['--md-outlined-icon-button-icon-size', '24px'],
  ],
};

// The theming examples' frame heights: the filled, tonal and outlined examples draw an 80px button.
const THEMING_HEIGHT: Record<string, number> = {
  'Icon button': 72,
  'Filled icon button': 112,
  'Filled tonal icon button': 112,
  'Outlined icon button': 112,
};

// The public properties every icon button has (they all share one base class), as Material's API tables list them.
const PROPERTIES: [string, string, string, string, string][] = [
  ['softDisabled', 'soft-disabled', 'boolean', 'false', '"Soft-disables" the icon button (disabled but still focusable).'],
  ['flipIconInRtl', 'flip-icon-in-rtl', 'boolean', 'false', 'Flips the icon if it is in an RTL context at startup.'],
  ['href', 'href', 'string', "''", "Sets the underlying HTMLAnchorElement's href resource attribute."],
  ['download', 'download', 'string', "''", 'The filename to use when downloading the linked resource (link icon buttons only).'],
  ['target', 'target', '"" | LinkTarget', "''", "Sets the underlying HTMLAnchorElement's target attribute."],
  ['ariaLabelSelected', 'aria-label-selected', 'string', "''", 'The aria-label of the button when the button is toggleable and selected.'],
  ['toggle', 'toggle', 'boolean', 'false', 'When true, the button will toggle between selected and unselected states.'],
  ['selected', 'selected', 'boolean', 'false', 'Sets the selected state: the selected icon shows, or the default icon if no slot="selected" icon is provided.'],
  ['name', 'name', 'string', 'undefined', 'The HTML name to use in form submission.'],
  ['disabled', 'disabled', 'boolean', 'undefined', 'Whether or not the element is disabled.'],
  ['type', 'type', 'string', "'submit'", 'The form submission behavior of the element: submit, reset or button.'],
  ['value', 'value', 'string', "''", 'The value of the button, submitted with its name.'],
  ['form', '', 'HTMLFormElement', 'undefined', "The associated form element with which this element's value will submit."],
  ['labels', '', 'NodeList', 'undefined', 'The labels this element is associated with.'],
];

const EVENTS: [string, string, string, string, string][] = [
  ['input', 'InputEvent', 'Yes', 'Yes', 'Dispatched when a toggle button toggles'],
  ['change', 'Event', 'Yes', 'No', 'Dispatched when a toggle button toggles'],
];

const CLASSES: [string, string][] = [
  ['MdIconButton', 'md-icon-button'],
  ['MdFilledIconButton', 'md-filled-icon-button'],
  ['MdFilledTonalIconButton', 'md-filled-tonal-icon-button'],
  ['MdOutlinedIconButton', 'md-outlined-icon-button'],
];

@customElement('page-components-icon-button')
export class IconButtonPage extends LitElement {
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
        <h1>Icon buttons</h1>
        <p>
          <a href="https://m3.material.io/components/icon-buttons">Icon buttons</a> help people take supplementary actions
          with a single tap.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/icon-buttons">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#icon-button">Icon button</a></li>
          <li><a href="#filled-icon-button">Filled icon button</a></li>
          <li><a href="#filled-tonal-icon-button">Filled tonal icon button</a></li>
          <li><a href="#outlined-icon-button">Outlined icon button</a></li>
        </ol>

        <h2 id="usage">Usage</h2>
        <p>
          Use icon buttons to display actions in a compact layout. Icon buttons can represent opening actions such as
          opening an overflow menu or search, or represent binary actions that can be toggled on and off, such as
          favorite or bookmark.
        </p>
        <p>Icon buttons can be grouped together or they can stand alone.</p>
        <p>
          To use icons by name, see the <a href=${withBase('/components/icon#font')}>Icon</a> documentation for loading
          the icon font.
        </p>
        ${demo('usage')}

        <h3 id="links">Links</h3>
        <p>
          Add an
          <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/a#href"><code>href</code></a> and optionally a
          <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/a#target"><code>target</code></a> attribute to
          turn the icon button into a link.
        </p>
        ${demo('links')}

        <h3 id="toggle">Toggle</h3>
        <p>
          Toggle icon buttons allow a single choice to be selected or deselected, such as adding or removing something
          from favorites.
        </p>
        <p>
          Add a second icon in the <code>slot="selected"</code> slot to change the icon when selected. Toggle icon buttons
          can be pre-selected by adding the <code>selected</code> attribute.
        </p>
        ${demo('toggle', 120)}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          Add an
          <a href="https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-label"><code>aria-label</code></a>
          attribute to icon buttons whose labels need a more descriptive label.
        </p>
        ${demo('accessibility')}

        <h3 id="accessibility-toggle">Toggle</h3>
        <p>
          Add an <code>aria-label-selected</code> attribute to toggle buttons whose labels need a more descriptive label
          when selected.
        </p>
        ${demo('accessibility toggle')}

        <h3 id="focusable-and-disabled">Focusable and disabled</h3>
        <p>
          By default, disabled icon buttons are not focusable with the keyboard, while "soft-disabled" icon buttons are.
          Some use cases encourage focusability of disabled toolbar items to increase their discoverability.
        </p>
        <p>
          See the
          <a href="https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_disabled_controls">ARIA guidelines on
          focusability of disabled controls</a> for guidance on when this is recommended.
        </p>
        ${demo('focusable and disabled')}

        <h2 id="icon-button">Icon button</h2>
        <p>
          Standard icon buttons do not have a background or outline, and have the lowest emphasis of the icon buttons.
        </p>
        ${demo('icon button')}

        <h2 id="filled-icon-button">Filled icon button</h2>
        <p>Filled icon buttons have higher visual impact and are best for high emphasis actions.</p>
        ${demo('filled icon button')}

        <h2 id="filled-tonal-icon-button">Filled tonal icon button</h2>
        <p>
          Filled tonal icon buttons are a middle ground between filled and outlined icon buttons. They're useful in
          contexts where the button requires slightly more emphasis than an outline would give, such as a secondary
          action paired with a high emphasis action.
        </p>
        ${demo('filled tonal icon button')}

        <h2 id="outlined-icon-button">Outlined icon button</h2>
        <p>
          Outlined icon buttons are medium-emphasis buttons. They're useful when an icon button needs more emphasis than a
          standard icon button but less than a filled or filled tonal icon button.
        </p>
        ${demo('outlined icon button')}

        <h2 id="theming">Theming</h2>
        <p>Icon Button supports Material theming and can be customized in terms of color, and shape.</p>
        ${Object.entries(TOKENS).map(([title, tokens]) => html`
          <h3>${title} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${tokens.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <h3>${title} example</h3>
          ${demo(`${title.toLowerCase()} theming`, THEMING_HEIGHT[title])}
        `)}

        <h2 id="api">API</h2>
        <p>
          The four icon buttons share one public API: the properties and events below, the default slot for the icon and
          a <code>selected</code> slot for the icon of a selected toggle button. They are form-associated: an icon button
          submits or resets its form.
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

export default IconButtonPage;
