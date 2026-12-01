/**
 * The chip documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/chip.md, abridged (no images, interactive demo or catalog markup) and written as
 * a Litro page; each HTML example renders live in its own frame with Substance, and the token tables list the defaults
 * Substance's styles (and Material's) actually use. A note says the examples' <md-icon> has not landed in Substance yet.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/chip.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Chips · Substance',
  seoHead: '<meta name="description" content="Substance chips: md-chip-set, md-assist-chip, md-filter-chip, md-input-chip and md-suggestion-chip.">',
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

function demo(name: string, height = 120) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

// The tokens Material's page lists, with the defaults the styles use. Material's page gives every chip's label colour as
// --md-sys-color-on-surface; only the assist chip's styles (and Substance's) use it, the others read
// --md-sys-color-on-surface-variant.
const tokenRows = (chip: string, label: string, selected = false): [string, string][] => [
  ...(selected ? [[`--md-${chip}-chip-selected-container-color`, '--md-sys-color-secondary-container'] as [string, string]] : []),
  [`--md-${chip}-chip-outline-color`, '--md-sys-color-outline'],
  [`--md-${chip}-chip-container-shape`, '--md-sys-shape-corner-small'],
  [`--md-${chip}-chip-icon-size`, '18px'],
  [`--md-${chip}-chip-label-text-color`, label],
  [`--md-${chip}-chip-label-text-font`, '--md-sys-typescale-label-large-font'],
];
const TOKENS: [string, [string, string][]][] = [
  ['Assist chip', tokenRows('assist', '--md-sys-color-on-surface')],
  ['Filter chip', tokenRows('filter', '--md-sys-color-on-surface-variant', true)],
  ['Input chip', tokenRows('input', '--md-sys-color-on-surface-variant')],
  ['Suggestion chip', tokenRows('suggestion', '--md-sys-color-on-surface-variant')],
];

type Property = [string, string, string, string, string];
const FOCUSABLE = 'https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_disabled_controls';
const COMMON: Property[] = [
  ['disabled', 'disabled', 'boolean', 'false', 'Whether or not the chip is disabled. Disabled chips are not focusable, unless always-focusable is set.'],
  ['softDisabled', 'soft-disabled', 'boolean', 'false', 'Whether or not the chip is "soft-disabled" (disabled but still focusable). Use this when a chip needs increased visibility when disabled.'],
  ['alwaysFocusable', 'always-focusable', 'boolean', 'false', 'When true, allow disabled chips to be focused with arrow keys. Add this when a chip needs increased visibility when disabled.'],
  ['label', 'label', 'string', "''", 'The label of the chip.'],
  ['hasIcon', 'has-icon', 'boolean', 'false', 'Only needed for SSR. Add this attribute when a chip has a slot="icon" to avoid a Flash Of Unstyled Content.'],
];
const LINK: Property[] = [
  ['elevated', 'elevated', 'boolean', 'false', ''],
  ['href', 'href', 'string', "''", ''],
  ['download', 'download', 'string', "''", 'The filename to use when downloading the linked resource. If not specified, the browser will determine a filename. This is only applicable when the chip is used as a link (href is set).'],
  ['target', 'target', '"" | "_blank" | "_parent" | "_self" | "_top"', "''", ''],
];
const REMOVE: Property[] = [
  ['handleTrailingActionFocus', '', '() => void', 'undefined', ''],
  ['ariaLabelRemove', '', 'string', 'undefined', ''],
];
const UPDATE_FOCUS: [string, string, string, string, string] = ['update-focus', 'Event', 'Yes', 'No', 'Dispatched when disabled is toggled.'];
const REMOVE_EVENT: [string, string, string, string, string] = ['remove', 'Event', 'No', 'No', 'Dispatched when the remove button is clicked.'];

const API: { name: string; tag: string; properties: Property[]; events: [string, string, string, string, string][] }[] = [
  { name: 'MdChipSet', tag: 'md-chip-set', properties: [['chips', '', 'Chip[]', 'undefined', '']], events: [] },
  { name: 'MdAssistChip', tag: 'md-assist-chip', properties: [...LINK, ...COMMON], events: [UPDATE_FOCUS] },
  {
    name: 'MdFilterChip',
    tag: 'md-filter-chip',
    properties: [
      ['elevated', 'elevated', 'boolean', 'false', ''],
      ['removable', 'removable', 'boolean', 'false', ''],
      ['selected', 'selected', 'boolean', 'false', ''],
      ['hasSelectedIcon', 'has-selected-icon', 'boolean', 'false', 'Only needed for SSR. Add this attribute when a filter chip has a slot="selected-icon" to avoid a Flash Of Unstyled Content.'],
      ...COMMON,
      ...REMOVE,
    ],
    events: [REMOVE_EVENT, UPDATE_FOCUS],
  },
  {
    name: 'MdInputChip',
    tag: 'md-input-chip',
    properties: [
      ['avatar', 'avatar', 'boolean', 'false', ''],
      ['href', 'href', 'string', "''", ''],
      ['target', 'target', '"" | "_blank" | "_parent" | "_self" | "_top"', "''", ''],
      ['removeOnly', 'remove-only', 'boolean', 'false', ''],
      ['selected', 'selected', 'boolean', 'false', ''],
      ...COMMON,
      ...REMOVE,
    ],
    events: [REMOVE_EVENT, UPDATE_FOCUS],
  },
  { name: 'MdSuggestionChip', tag: 'md-suggestion-chip', properties: [...LINK, ...COMMON], events: [UPDATE_FOCUS] },
];

@customElement('page-components-chip')
export class ChipPage extends LitElement {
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
        <h1>Chips</h1>
        <p>Chips help people enter information, make selections, filter content, or trigger actions.</p>
        <p>
          While buttons are expected to appear consistently and with familiar calls to action, chips should appear
          dynamically as a group of multiple interactive elements.
        </p>
        <ul>
          <li><a href="https://m3.material.io/components/chips">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>
        <p>
          The examples use <code>&lt;md-icon&gt;</code>, which Substance does not have yet: until it lands, the icons
          below show their ligature names as plain text.
        </p>

        <h2 id="types">Types</h2>
        <ol>
          <li><a href="#assist-chip">Assist chip</a></li>
          <li><a href="#filter-chip">Filter chip</a></li>
          <li><a href="#input-chip">Input chip</a></li>
          <li><a href="#suggestion-chip">Suggestion chip</a></li>
        </ol>

        <h2 id="usage">Usage</h2>
        <p>Choose the type of chip based on its purpose and author.</p>
        <ul>
          <li><strong>Assist</strong> chips are common actions, such as adding an event to a calendar.</li>
          <li><strong>Filter</strong> chips are tags used to filter content, such as shopping categories.</li>
          <li><strong>Input</strong> chips are pieces of information entered by a user, such as event attendees.</li>
          <li><strong>Suggestion</strong> chips represent dynamic suggestions for user input, such as text message replies.</li>
        </ul>
        ${demo('usage', 64)}

        <h3 id="chip-sets">Chip sets</h3>
        <p>
          Chips should always appear in a set. Chip sets are
          <a href="https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/toolbar_role">toolbars</a>
          that can display any type of chip or other toolbar items.
        </p>
        ${demo('chip sets')}

        <h3 id="icons">Icons</h3>
        <p>All chips may display an optional icon. Input chips can specify if an avatar picture is displayed.</p>
        ${demo('icons', 64)}

        <h3 id="elevated">Elevated</h3>
        <p>
          Assist, filter, and suggestion chips can be elevated if the placement requires protection, such as on top of an
          image.
        </p>
        ${demo('elevated', 96)}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          Add an <code>aria-label</code> attribute to chip sets or reference a label with <code>aria-labelledby</code>.
          Add an <code>aria-label</code> to chips whose labels need to be more descriptive.
        </p>
        ${demo('accessibility')}

        <h3 id="focusable-and-disabled">Focusable and disabled</h3>
        <p>
          By default, disabled chips are not focusable with the keyboard, while "soft-disabled" chips are. Some use cases
          encourage focusability of disabled toolbar items to increase their discoverability. See the
          <a href=${FOCUSABLE}>ARIA guidelines on focusability of disabled controls</a> for guidance on when this is
          recommended.
        </p>
        ${demo('focusable and disabled', 160)}

        <h2 id="assist-chip">Assist chip</h2>
        <p>
          Assist chips represent smart or automated actions that can span multiple apps, such as opening a calendar event
          from the home screen.
        </p>
        <p>
          Assist chips function as though the user asked an assistant to complete the action. They should appear
          dynamically and contextually in a UI.
        </p>
        ${demo('assist chip')}

        <h2 id="filter-chip">Filter chip</h2>
        <p>
          Filter chips use tags or descriptive words to filter content. They can be a good alternative to toggle buttons
          or checkboxes.
        </p>
        ${demo('filter chip')}

        <h3 id="removable">Removable</h3>
        <p>Filter chips can optionally be removable from the chip set. Removable chips have a trailing remove icon.</p>
        ${demo('removable')}

        <h2 id="input-chip">Input chip</h2>
        <p>
          Input chips represent discrete pieces of information entered by a user, such as Gmail contacts or filter options
          within a search field.
        </p>
        <p>Input chips whose icons are user images may add the <code>avatar</code> attribute to display the image in a larger circle.</p>
        ${demo('input chip', 140)}

        <h3 id="remove-only">Remove-only</h3>
        <p>
          All input chips are removable. If an input chip does not have an action associated with clicking on it, it may be
          marked as <code>remove-only</code>.
        </p>
        ${demo('remove-only')}

        <h2 id="suggestion-chip">Suggestion chip</h2>
        <p>
          Suggestion chips help narrow a user's intent by presenting dynamically generated suggestions, such as possible
          responses or search filters.
        </p>
        ${demo('suggestion chip')}

        <h2 id="theming">Theming</h2>
        <p>Chips support Material theming and can be customized in terms of color, typography, and shape.</p>
        ${TOKENS.map(([name, rows]) => html`
          <h3>${name} tokens</h3>
          <table>
            <thead><tr><th>Token</th><th>Default value</th></tr></thead>
            <tbody>${rows.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
          </table>
          <h3>${name} example</h3>
          ${demo(`${name.toLowerCase()} theming`, 64)}
        `)}

        <h2 id="api">API</h2>
        ${API.map(({ name, tag, properties, events }) => html`
          <h3>${name} <code>&lt;${tag}&gt;</code></h3>
          <h4>Properties</h4>
          <table>
            <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
            <tbody>
              ${properties.map(([property, attribute, type, value, description]) => html`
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
          ${events.length ? html`
            <h4>Events</h4>
            <table>
              <thead><tr><th>Event</th><th>Type</th><th>Bubbles</th><th>Composed</th><th>Description</th></tr></thead>
              <tbody>
                ${events.map(([event, type, bubbles, composed, description]) => html`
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
          ` : ''}
        `)}
      </main>
    `;
  }
}

export default ChipPage;
