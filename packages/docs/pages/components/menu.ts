/**
 * The menu documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/menu.md, abridged (no images, interactive demo or catalog markup) and written as
 * a Litro page; each HTML example renders live in its own frame with Substance, and the token table lists the defaults
 * Substance's styles (and Material's) actually use. A note says the site does not load the icon font the examples'
 * <md-icon>s use, and that their <md-filled-text-field> has not landed in Substance yet.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/menu.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Menus · Substance',
  seoHead: '<meta name="description" content="Substance menus: md-menu, md-menu-item and md-sub-menu.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// An example document: Substance's browser runtime and the example's markup, verbatim (its script runs, so the buttons
// open their menus). Each example has its own document so that its styles (the theming example sets tokens on :root)
// apply to it alone, as in the visual differential.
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

function demo(name: string, height = 320) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

// The tokens Material's page lists, with the defaults the styles use. Material's page gives the menu item container
// colour's default as --md-sys-color-surface-container; its styles (and Substance's) use transparent, so the menu's
// colour shows through.
const TOKENS: [string, string][] = [
  ['--md-menu-container-color', '--md-sys-color-surface-container'],
  ['--md-menu-container-shape', '--md-sys-shape-corner-extra-small'],
  ['--md-menu-item-container-color', 'transparent'],
  ['--md-menu-item-selected-container-color', '--md-sys-color-secondary-container'],
];

type Row = [string, string, string, string, string];

const MENU_PROPERTIES: Row[] = [
  ['anchor', 'anchor', 'string', "''", 'The ID of the element in the same root node in which the menu should align to. Overrides setting anchorElement = elementReference. Either anchor or anchorElement must resolve to an HTMLElement for the menu to open.'],
  ['positioning', 'positioning', '"absolute" | "fixed" | "document" | "popover"', "'absolute'", 'Whether the positioning algorithm should calculate relative to the parent of the anchor element (absolute), relative to the window (fixed), or relative to the document (document). popover uses the popover API to render the menu in the top layer, falling back to fixed where the browser lacks it.'],
  ['quick', 'quick', 'boolean', 'false', 'Skips the opening and closing animations.'],
  ['hasOverflow', 'has-overflow', 'boolean', 'false', 'Displays overflow content like a submenu. Not required in most cases when using positioning="popover".'],
  ['open', 'open', 'boolean', 'false', 'Opens the menu and makes it visible. Alternative to the .show() and .close() methods.'],
  ['xOffset', 'x-offset', 'number', '0', "Offsets the menu's inline alignment from the anchor by the given number in pixels. This value is direction aware."],
  ['yOffset', 'y-offset', 'number', '0', "Offsets the menu's block alignment from the anchor by the given number in pixels."],
  ['noHorizontalFlip', 'no-horizontal-flip', 'boolean', 'false', 'Disable the flip behavior that usually happens on the horizontal axis when the surface would render outside the viewport.'],
  ['noVerticalFlip', 'no-vertical-flip', 'boolean', 'false', 'Disable the flip behavior that usually happens on the vertical axis when the surface would render outside the viewport.'],
  ['typeaheadDelay', 'typeahead-delay', 'number', '200', 'The max time between the keystrokes of the typeahead menu behavior before it clears the typeahead buffer.'],
  ['anchorCorner', 'anchor-corner', 'Corner', 'Corner.END_START', "The corner of the anchor which to align the menu in the standard logical property style of <block>-<inline>, e.g. 'end-start'."],
  ['menuCorner', 'menu-corner', 'Corner', 'Corner.START_START', "The corner of the menu which to align the anchor in the standard logical property style of <block>-<inline>, e.g. 'start-start'."],
  ['stayOpenOnOutsideClick', 'stay-open-on-outside-click', 'boolean', 'false', 'Keeps the menu open when the user clicks outside it. Clicking outside may still cause focusout to close the menu; see stayOpenOnFocusout.'],
  ['stayOpenOnFocusout', 'stay-open-on-focusout', 'boolean', 'false', "Keeps the menu open when focus leaves the menu's composed subtree."],
  ['skipRestoreFocus', 'skip-restore-focus', 'boolean', 'false', 'After closing, does not restore focus to the last focused element before the menu was opened.'],
  ['defaultFocus', 'default-focus', 'FocusState', 'FocusState.FIRST_ITEM', "The element that should be focused by default once opened. When setting it to 'list-root', give the menu a tabindex of 0."],
  ['noNavigationWrap', 'no-navigation-wrap', 'boolean', 'false', 'Turns off navigation wrapping. Use this for ARIA patterns that do not wrap focus, like combobox.'],
  ['isSubmenu', '', 'boolean', 'false', 'Whether or not the current menu is a submenu and should not handle specific navigation keys.'],
  ['typeaheadController', '', 'TypeaheadController', 'function { ... }', 'Handles typeahead navigation through the menu.'],
  ['anchorElement', '', 'HTMLElement & Partial<SurfacePositionTarget>', 'undefined', ''],
  ['items', '', 'MenuItem[]', 'undefined', ''],
];

const MENU_METHODS: [string, string, string][] = [
  ['getBoundingClientRect', 'DOMRect', ''],
  ['getClientRects', 'DOMRectList', ''],
  ['close', 'void', ''],
  ['show', 'void', ''],
  ['activateNextItem', 'MenuItem', 'Activates the next item in the menu. If at the end of the menu, the first item will be activated.'],
  ['activatePreviousItem', 'MenuItem', 'Activates the previous item in the menu. If at the start of the menu, the last item will be activated.'],
  ['reposition', 'void', 'Repositions the menu if it is open. Useful when document or window-positioned menus have their anchors moved while open.'],
];

const MENU_EVENTS: [string, string, string, string, string][] = [
  ['opening', 'Event', 'No', 'No', 'Fired before the opening animation begins'],
  ['opened', 'Event', 'No', 'No', 'Fired once the menu is open, after any animations'],
  ['closing', 'Event', 'No', 'No', 'Fired before the closing animation begins'],
  ['closed', 'Event', 'No', 'No', 'Fired once the menu is closed, after any animations'],
];

const ITEM_PROPERTIES: Row[] = [
  ['disabled', 'disabled', 'boolean', 'false', 'Disables the item and makes it non-selectable and non-interactive.'],
  ['type', 'type', 'MenuItemType', "'menuitem'", 'Sets the behavior and role of the menu item, defaults to "menuitem".'],
  ['href', 'href', 'string', "''", "Sets the underlying HTMLAnchorElement's href resource attribute."],
  ['target', 'target', '"" | "_blank" | "_parent" | "_self" | "_top"', "''", "Sets the underlying HTMLAnchorElement's target attribute when href is set."],
  ['keepOpen', 'keep-open', 'boolean', 'false', 'Keeps the menu open if clicked or keyboard selected.'],
  ['selected', 'selected', 'boolean', 'false', 'Sets the item in the selected visual state when a submenu is opened.'],
  ['typeaheadText', '', 'string', 'undefined', ''],
];

const SUB_MENU_PROPERTIES: Row[] = [
  ['anchorCorner', 'anchor-corner', 'Corner', 'Corner.START_END', 'The anchorCorner to set on the submenu.'],
  ['menuCorner', 'menu-corner', 'Corner', 'Corner.START_START', 'The menuCorner to set on the submenu.'],
  ['hoverOpenDelay', 'hover-open-delay', 'number', '400', 'The delay between mouseenter and submenu opening.'],
  ['hoverCloseDelay', 'hover-close-delay', 'number', '400', 'The delay between pointerleave and the submenu closing.'],
  ['isSubMenu', 'md-sub-menu', 'boolean', 'true', 'READONLY: self-identifies as a menu item and sets its identifying attribute.'],
  ['item', '', 'MenuItem', 'undefined', ''],
  ['menu', '', 'Menu', 'undefined', ''],
];

const SUB_MENU_EVENTS: [string, string, string, string, string][] = [
  ['deactivate-items', 'Event', 'Yes', 'Yes', 'Requests the parent menu to deselect other items when a submenu opens.'],
  ['request-activation', 'Event', 'Yes', 'Yes', 'Requests the parent to make the slotted item focusable and focus the item. Used internally for menu keyboard navigation; most applications do not need to listen for this event.'],
  ['deactivate-typeahead', 'Event', 'Yes', 'Yes', 'Requests the parent menu to deactivate the typeahead functionality when a submenu opens.'],
  ['activate-typeahead', 'Event', 'Yes', 'Yes', 'Requests the parent menu to activate the typeahead functionality when a submenu closes.'],
];

const code = (text: string) => (text ? html`<code>${text}</code>` : '');

function properties(rows: Row[]) {
  return html`
    <h4>Properties</h4>
    <table>
      <thead><tr><th>Property</th><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
      <tbody>${rows.map(([property, attribute, type, value, description]) => html`
        <tr><td>${code(property)}</td><td>${code(attribute)}</td><td>${code(type)}</td><td>${code(value)}</td><td>${description}</td></tr>
      `)}</tbody>
    </table>
  `;
}

function events(rows: [string, string, string, string, string][]) {
  return html`
    <h4>Events</h4>
    <table>
      <thead><tr><th>Event</th><th>Type</th><th>Bubbles</th><th>Composed</th><th>Description</th></tr></thead>
      <tbody>${rows.map(([event, type, bubbles, composed, description]) => html`
        <tr><td>${code(event)}</td><td>${code(type)}</td><td>${bubbles}</td><td>${composed}</td><td>${description}</td></tr>
      `)}</tbody>
    </table>
  `;
}

function methods(rows: [string, string, string][]) {
  return html`
    <h4>Methods</h4>
    <table>
      <thead><tr><th>Method</th><th>Parameters</th><th>Returns</th><th>Description</th></tr></thead>
      <tbody>${rows.map(([method, returns, description]) => html`
        <tr><td>${code(method)}</td><td><em>None</em></td><td>${code(returns)}</td><td>${description}</td></tr>
      `)}</tbody>
    </table>
  `;
}

@customElement('page-components-menu')
export class MenuPage extends LitElement {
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
        <h1>Menus</h1>
        <p>Menus display a list of choices on a temporary surface.</p>
        <ul>
          <li><a href="https://m3.material.io/components/menus">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>
        <p>
          The examples use <code>&lt;md-icon&gt;</code> with ligature names. This site does not load the Material
          Symbols font, so the icons below show their names as plain text (see <a href=${withBase('/components/icon')}>Icon</a>).
          They also use <code>&lt;md-filled-text-field&gt;</code>, which Substance does not have yet: until it lands, the
          text field is not rendered.
        </p>

        <h2 id="usage">Usage</h2>
        <p>
          When opened, menus position themselves to an anchor. Thus, either <code>anchor</code> or
          <code>anchorElement</code> must be supplied to <code>md-menu</code> before opening. Additionally, a shared parent
          of <code>position:relative</code> should be present around the menu and its anchor, because the default menu is
          positioned relative to the anchor element.
        </p>
        <p>
          Menus also render menu items such as <code>md-menu-item</code> and handle keyboard navigation between
          <code>md-menu-item</code>s as well as typeahead functionality. Additionally, <code>md-menu</code> interacts with
          <code>md-menu-item</code>s to help you determine how a menu was closed. Listen for and inspect the
          <code>close-menu</code> custom event's <code>details</code> to determine what action and items closed the menu.
        </p>
        ${demo('usage', 260)}

        <h3 id="submenus">Submenus</h3>
        <p>
          You can compose <code>&lt;md-menu&gt;</code>s inside of an <code>&lt;md-sub-menu&gt;</code>'s
          <code>menu</code> slot, but first the <code>has-overflow</code> attribute must be set on the root
          <code>&lt;md-menu&gt;</code> to disable overflow scrolling and display the nested submenus.
        </p>
        ${demo('submenus', 360)}

        <h3 id="popover-positioned-menus">Popover-positioned menus</h3>
        <p>
          Internally menu uses <code>position: absolute</code> by default. Though there are cases when the anchor and the
          node cannot share a common ancestor that is <code>position: relative</code>, or sometimes, menu will render below
          another item due to limitations with <code>position: absolute</code>.
        </p>
        <p>
          Popover-positioned menus use the native
          <a href="https://developer.mozilla.org/en-US/docs/Web/API/Popover_API">Popover API</a> to render above all other
          content, in the top layer. For browsers that do not support the Popover API, <code>md-menu</code> falls back to
          fixed-positioned menus.
        </p>
        ${demo('popover-positioned menus', 260)}

        <h3 id="fixed-positioned-menus">Fixed-positioned menus</h3>
        <p>
          This is the fallback implementation of <a href="#popover-positioned-menus">popover-positioned menus</a> and uses
          <code>position: fixed</code> rather than the default <code>position: absolute</code> which calculates its
          position relative to the window rather than the element.
        </p>
        <blockquote>
          Note: Fixed menu positions are positioned relative to the window and not the document. This means that the menu
          will not scroll with the anchor as the page is scrolled.
        </blockquote>
        ${demo('fixed-positioned menus', 260)}

        <h3 id="document-positioned-menus">Document-positioned menus</h3>
        <p>
          When set to <code>positioning="document"</code>, <code>md-menu</code> will position itself relative to the
          document as opposed to the element or the window from <code>"absolute"</code> and <code>"fixed"</code> values
          respectively.
        </p>
        <p>Document level positioning is useful for the following cases:</p>
        <ul>
          <li>
            There are no ancestor elements that produce a <code>relative</code> positioning context
            (<code>position: relative</code>, <code>position: absolute</code>, <code>position: fixed</code>,
            <code>transform: translate(x, y)</code>, etc.).
          </li>
          <li>The menu is hoisted to the top of the DOM (the last child of <code>&lt;body&gt;</code>, or the top layer).</li>
          <li>The same <code>md-menu</code> is being reused and the contents and anchors are being dynamically changed.</li>
        </ul>
        ${demo('document-positioned menus', 260)}

        <h2 id="accessibility">Accessibility</h2>
        <p>
          By default Menu is set up to function as a <code>role="menu"</code> with children as
          <code>role="menuitem"</code>. A common use case for this is the menu button example, where you would need to add
          keyboard interactions to the button to open the menu
          (<a href="https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/examples/menu-button-actions/">see W3C example</a>).
        </p>
        <p>
          Menu can also be adapted for other use cases. The role of each individual <code>md-menu-item</code> can be set
          with the <code>type</code> attribute. Anything else slotted into the menu that is not a list item in most cases
          should be set to <code>role="none"</code>, and <code>md-divider</code> should have <code>role="separator"</code>
          and <code>tabindex="-1"</code>.
        </p>
        ${demo('accessibility', 220)}

        <h2 id="theming">Theming</h2>
        <p>
          Menus support Material theming and can be customized in terms of color. Additionally, <code>md-menu</code>
          composes <code>md-list</code>, and each menu item extends <code>md-list-item</code>
          (<a href=${withBase('/components/list#theming')}>see theming documentation</a>), so most of the tokens for those
          components can also be used for Menu.
        </p>
        <h3>Menu Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        ${demo('theming', 260)}

        <h2 id="api">API</h2>
        <h3>MdMenu <code>&lt;md-menu&gt;</code></h3>
        ${properties(MENU_PROPERTIES)} ${methods(MENU_METHODS)} ${events(MENU_EVENTS)}

        <h3>MdMenuItem <code>&lt;md-menu-item&gt;</code></h3>
        ${properties(ITEM_PROPERTIES)}
        ${events([['close-menu', 'CustomEvent<{initiator: SelectOption, reason: Reason, itemPath: SelectOption[]}>', 'Yes', 'Yes',
          'Closes the encapsulating menu on closable interaction.']])}

        <h3>MdSubMenu <code>&lt;md-sub-menu&gt;</code></h3>
        ${properties(SUB_MENU_PROPERTIES)}
        ${methods([['show', 'Promise<void>', 'Shows the submenu.'], ['close', 'Promise<void>', 'Closes the submenu.']])}
        ${events(SUB_MENU_EVENTS)}
      </main>
    `;
  }
}

export default MenuPage;
