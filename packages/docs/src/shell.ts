/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the catalog's src/components/nav-drawer.ts, with its top-app-bar.ts, catalog-component-header(-title).ts,
 * site/_includes/default.html and the rules of site/css/global.css and md-layout.css, folded into one base class whose
 * render() is rendered inside each page's shadow root (Litro renders each page as one element): the app bar, the
 * navigation drawer (persistent from 1501px, modal below), the content pane and the "On this page" pane. The drawer's
 * pages come from src/site-pages.ts; the outline is read from the page's own headings. Signals, islands and
 * @lit-labs/motion animations removed (CSS transitions only); the closed modal drawer is hidden rather than inert so it
 * is out of the tab order before hydration; no Material Design logo (the home button is omitted); the GitHub button
 * links to Substance's repository and shows GitHub's current mark (src/github-mark.ts, not from the catalog); icon
 * buttons are native buttons with Substance's ripple and focus ring until Substance has md-icon-button; the component
 * header's image card shows a live example instead of a photograph. The rest of the page is inert from the theme menu's
 * opening event to its closed event rather than from the theme button's press, and a press while the menu closes reopens
 * it once closed: md-menu keeps @material/web 2.5.0's quirk of staying open with its surface not displayed when it is
 * reopened during its close animation, which left the catalog's page inert behind an invisible menu. Escape on the theme
 * menu gives focus to the theme button, also when the menu was opened with the pointer (a press does not focus a button in
 * WebKit).
 */
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { state } from 'lit/decorators.js';
import { withBase } from './base.js';
import { githubMark } from './github-mark.js';
import { SECTIONS } from './site-pages.js';

export const REPOSITORY_URL = 'https://github.com/charm-ux/substance';

// ---------------------------------------------------------------------------------------------------------------------
// The outline of a page, read from its template: every h2, h3 and h4 with an id, nested by level.

export interface OutlineEntry {
  id: string;
  text: string;
  children: OutlineEntry[];
}

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const escapeText = (text: string) => text.replace(/[&<>]/g, c => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

function isTemplate(value: unknown): value is TemplateResult {
  return typeof value === 'object' && value !== null && 'strings' in value && 'values' in value;
}

// The markup a template would produce for its text and nested templates (attribute bindings are not needed: headings
// carry static ids).
function flatten(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return escapeText(String(value));
  if (Array.isArray(value)) return value.map(flatten).join('');
  if (isTemplate(value)) {
    return value.strings.reduce((out, part, i) => out + part + (i < value.values.length ? flatten(value.values[i]) : ''), '');
  }
  return '';
}

/** A heading id from its text, as the catalog's anchors make them: lower case, letters, digits and hyphens. */
export function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/\s+/g, '-');
}

export function outlineOf(template: TemplateResult): OutlineEntry[] {
  const top: OutlineEntry[] = [];
  const stack: { level: number; entry: OutlineEntry }[] = [];
  for (const match of flatten(template).matchAll(/<h([234])\s[^>]*?\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g)) {
    const level = Number(match[1]);
    const text = match[3].replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|amp|quot|#39|nbsp);/g, e => ENTITIES[e]).replace(/\s+/g, ' ').trim();
    const entry: OutlineEntry = { id: match[2], text, children: [] };
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    (stack.length ? stack[stack.length - 1].entry.children : top).push(entry);
    stack.push({ level, entry });
  }
  return top;
}

// ---------------------------------------------------------------------------------------------------------------------
// The component header: the title card and, in place of material-web.dev's photograph, a card with a live example.

export function componentHeader(title: string, lead: TemplateResult, example?: string): TemplateResult {
  return html`
    <div class="component-header">
      <div class="header-grid">
        <div class="header-title">
          <h1>${title}</h1>
          ${lead}
        </div>
        ${example
          ? html`<div class="header-image"><iframe title=${`${title}: live example`} srcdoc=${example}></iframe></div>`
          : nothing}
      </div>
    </div>
  `;
}


const COLLAPSIBLE = '(max-width: 1500px)';

// ---------------------------------------------------------------------------------------------------------------------
// Styles: the catalog's global and layout rules, scoped to the page's shadow root.

export const shellStyles = css`
  :host {
    /* global.css :root (the catalog's sizes) */
    --catalog-display-xl-font-size: 88px;
    --catalog-display-m-font-size: 45px;
    --catalog-title-l-font-size: 22px;
    --catalog-title-m-font-size: 16px;
    --catalog-title-s-font-size: 14px;
    --catalog-body-l-font-size: 16px;
    --catalog-body-m-font-size: 14px;
    --catalog-headline-s-font-size: 24px;
    --catalog-label-s-font-size: 11px;
    --catalog-shape-xl: 28px;
    --catalog-shape-l: 16px;
    --catalog-shape-m: 12px;
    --catalog-shape-s: 8px;
    --catalog-shape-xs: 4px;
    --catalog-spacing-xl: 28px;
    --catalog-spacing-l: 16px;
    --catalog-spacing-m: 12px;
    --catalog-spacing-s: 8px;
    --catalog-top-app-bar-height: calc(48px + 2 * var(--catalog-spacing-m));
    --catalog-image-border-radius: 22px;
    /* nav-drawer.ts :host */
    --_drawer-width: var(--catalog-drawer-width, 300px);
    --_pane-margin-inline-start: 0px;
    --_pane-margin-inline-end: var(--catalog-spacing-l);
    --_pane-margin-block-end: var(--catalog-spacing-l);
    --_toc-pane-width: 250px;
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    font-size: var(--catalog-body-l-font-size);
    background-color: var(--md-sys-color-surface-container);
    color: var(--md-sys-color-on-surface);
  }

  @media screen and (max-width: 600px) {
    :host {
      --catalog-display-xl-font-size: 55px;
      --catalog-title-l-font-size: 16px;
      --catalog-body-l-font-size: 14px;
      --catalog-body-m-font-size: 12px;
      --catalog-spacing-xl: 16px;
      --catalog-spacing-l: 12px;
    }
  }

  a {
    color: var(--md-sys-color-primary);
    text-decoration: none;
  }

  a:hover,
  a:focus-visible {
    text-decoration: underline;
  }

  /* top-app-bar.ts */
  .top-app-bar {
    display: block;
    height: var(--catalog-top-app-bar-height);
  }

  .top-app-bar header {
    position: fixed;
    inset: 0 0 auto 0;
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--catalog-top-app-bar-height);
    padding: var(--catalog-spacing-m) var(--catalog-spacing-l);
    background-color: var(--md-sys-color-surface-container);
    color: var(--md-sys-color-on-surface);
    z-index: 12;
  }

  .default-content {
    width: 100%;
    display: flex;
    align-items: center;
  }

  #home-link {
    color: var(--md-sys-color-primary);
    font-size: max(var(--catalog-title-l-font-size), 22px);
    text-decoration: none;
    padding-inline: 12px;
    position: relative;
    outline: none;
    vertical-align: middle;
  }

  .start .menu-button {
    display: none;
  }

  .end {
    flex-grow: 1;
    display: flex;
    justify-content: flex-end;
  }

  .menu-anchor {
    position: relative;
  }

  @media (max-width: 1500px) {
    .start .menu-button {
      display: inline-flex;
    }
  }

  /* Stand-in for md-icon-button (standard): a 40px state layer and a 24px icon in on-surface-variant. */
  .icon-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 40px;
    height: 40px;
    margin: 4px;
    padding: 0;
    border: none;
    border-radius: 9999px;
    background: none;
    color: var(--md-sys-color-on-surface-variant);
    cursor: pointer;
    outline: none;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
    --md-focus-ring-shape: 9999px;
  }

  .icon-button:hover,
  .icon-button:focus-visible {
    text-decoration: none;
  }

  .icon-button svg {
    display: block;
    width: 24px;
    height: 24px;
  }

  /* GitHub's mark in its black variant on a light scheme and its white variant on a dark one, as GitHub's logo
     guidelines allow; the two published files differ only in this fill. */
  .github-mark {
    display: contents;
  }

  .github-mark path {
    fill: light-dark(black, white);
  }

  .icon-button md-icon {
    --md-icon-size: 24px;
  }

  md-icon:not(:defined) {
    width: 24px;
    height: 24px;
    overflow: hidden;
  }

  /* nav-drawer.ts */
  .body {
    display: flex;
    flex-grow: 1;
  }

  .spacer {
    position: relative;
    transition: min-width 0.5s cubic-bezier(0.3, 0, 0, 1);
  }

  .spacer,
  aside {
    min-width: var(--_drawer-width);
    max-width: var(--_drawer-width);
  }

  .pane {
    box-sizing: border-box;
    overflow: auto;
    width: 100%;
    height: calc(100dvh - var(--catalog-top-app-bar-height) - var(--_pane-margin-block-end));
    background-color: var(--md-sys-color-surface);
    border-radius: var(--catalog-shape-xl);
  }

  .pane,
  .panes {
    transition: 0.5s cubic-bezier(0.3, 0, 0, 1);
    transition-property: margin, height, border-radius, max-width, width;
  }

  .panes {
    display: flex;
    justify-content: start;
    flex-direction: row-reverse;
    gap: var(--_pane-margin-inline-end);
    margin-inline: var(--_pane-margin-inline-start) var(--_pane-margin-inline-end);
    width: 100%;
    max-width: calc(100% - var(--_drawer-width) - var(--_pane-margin-inline-start) - var(--_pane-margin-inline-end));
  }

  .pane.content-pane {
    flex-grow: 1;
  }

  .pane.toc {
    box-sizing: border-box;
    flex-shrink: 0;
    width: var(--_toc-pane-width);
  }

  .toc .scroll-wrapper {
    padding-inline: var(--catalog-spacing-xl);
  }

  .pane.toc p {
    margin-block: 0;
    font-size: var(--catalog-label-s-font-size);
  }

  .pane.toc h2 {
    margin-block: var(--catalog-spacing-s) var(--catalog-spacing-m);
    font-size: var(--catalog-headline-s-font-size);
    font-weight: 400;
  }

  .content {
    flex-grow: 1;
    display: flex;
    justify-content: center;
    box-sizing: border-box;
    padding-inline: var(--catalog-spacing-xl);
    width: 100%;
  }

  .content main {
    display: block;
    width: 100%;
    outline: none;
  }

  aside {
    transition: transform 0.5s cubic-bezier(0.3, 0, 0, 1);
    position: fixed;
    isolation: isolate;
    inset: var(--catalog-top-app-bar-height) 0 0 0;
    z-index: 12;
    background-color: var(--md-sys-color-surface-container);
    overflow: hidden;
  }

  .scroll-wrapper {
    overflow-y: auto;
    max-height: 100%;
    border-radius: inherit;
    box-sizing: border-box;
  }

  .pane .scroll-wrapper {
    padding-block: var(--catalog-spacing-xl);
  }

  .scrim {
    background-color: rgba(0, 0, 0, 0.32);
  }

  @media (max-width: 900px) {
    .pane.toc {
      display: none;
    }
  }

  @media (max-width: 1500px) {
    :host {
      --_pane-margin-inline-start: var(--catalog-spacing-xl);
    }

    .spacer {
      min-width: 0px;
    }

    .panes {
      max-width: calc(100% - var(--_pane-margin-inline-start) - var(--_pane-margin-inline-end));
    }

    .content {
      max-width: 100vw;
      padding-inline: var(--catalog-spacing-xl);
    }

    .scrim {
      position: fixed;
      inset: 0;
      z-index: 11;
    }

    aside {
      transition: transform 0.5s cubic-bezier(0.3, 0, 0, 1), visibility 0s 0.5s;
      transform: translateX(-100%);
      visibility: hidden;
      border-radius: 0 var(--catalog-shape-xl) var(--catalog-shape-xl) 0;
    }

    :host(:dir(rtl)) aside {
      transform: translateX(100%);
      border-radius: var(--catalog-shape-xl) 0 0 var(--catalog-shape-xl);
    }

    .open aside {
      transition: transform 0.5s cubic-bezier(0.2, 0, 0, 1);
      transform: translateX(0);
      visibility: visible;
    }

    :host(:dir(rtl)) .open aside {
      transform: translateX(0);
    }
  }

  @media (max-width: 600px) {
    :host {
      --_pane-margin-block-end: 0px;
      --_pane-margin-inline-start: 0px;
      --_pane-margin-inline-end: 0px;
    }

    .pane {
      border-end-start-radius: 0;
      border-end-end-radius: 0;
    }
  }

  @media (pointer: fine) {
    :host {
      --_scrollbar-width: 8px;
    }

    .scroll-wrapper {
      scrollbar-color: var(--md-sys-color-primary) transparent;
      scrollbar-width: thin;
    }

    .content {
      padding-inline-end: calc(var(--catalog-spacing-xl) - var(--_scrollbar-width));
    }

    .scroll-wrapper::-webkit-scrollbar {
      background-color: transparent;
      width: var(--_scrollbar-width);
    }

    .scroll-wrapper::-webkit-scrollbar-thumb {
      background-color: var(--md-sys-color-primary);
      border-radius: calc(var(--_scrollbar-width) / 2);
    }
  }

  /* global.css: the drawer's list */
  md-list.nav {
    --md-list-container-color: transparent;
    display: block;
    margin-inline: var(--catalog-spacing-m);
    min-width: unset;
  }

  md-list.nav md-list-item {
    margin-block: var(--catalog-spacing-m);
    display: block;
    --md-focus-ring-shape: var(--catalog-shape-xl);
    border-radius: var(--catalog-shape-xl);
  }

  md-list.nav md-list-item[selected] {
    background-color: var(--md-sys-color-surface-container-highest);
  }

  md-list.nav md-list-item::part(focus-ring) {
    --md-focus-ring-shape: var(--catalog-shape-xl);
  }

  md-list.nav md-item [slot='headline'] {
    padding-block: 2px;
  }

  md-list.nav md-item:first-of-type {
    padding-block: 0;
  }

  md-list.nav md-item {
    font-size: var(--catalog-headline-s-font-size);
    padding-block-end: 0;
  }

  md-list.nav md-item + md-list-item {
    margin-block-start: 0;
  }

  /* Before Substance upgrades them: the list's metrics, so the drawer does not shift. */
  md-list.nav:not(:defined) md-item:not(:defined) {
    display: block;
    padding: 12px 16px 0;
  }

  md-list.nav:not(:defined) md-list-item:not(:defined) {
    display: flex;
    align-items: center;
    min-height: 56px;
    padding-inline: 16px;
    box-sizing: border-box;
    color: var(--md-sys-color-on-surface);
  }

  /* md-layout.css: the outline */
  .toc ol {
    list-style-type: none;
    font-size: var(--catalog-body-m-font-size);
  }

  .toc nav > ol {
    padding: 0;
  }

  .toc ol ol {
    list-style-type: circle;
    padding-inline-start: var(--catalog-spacing-xl);
  }

  .toc ol li {
    margin-block: var(--catalog-spacing-m);
  }

  @media (forced-colors: active) {
    .pane {
      border: 1px solid CanvasText;
    }

    md-list.nav md-list-item[selected] {
      border: 4px double CanvasText;
    }

    md-list.nav md-list-item {
      border: 1px solid CanvasText;
    }

    @media (max-width: 1500px) {
      aside {
        box-sizing: border-box;
        border: 1px solid CanvasText;
      }

      .scrim {
        background-color: rgba(0, 0, 0, 0.75);
      }
    }
  }
`;

// The page body: the catalog's markdown rules (global.css, md-layout.css), the component header and the live examples.
export const contentStyles = css`
  main {
    line-height: 1.5;
  }

  main > * {
    max-width: min(100%, 980px);
    margin-inline: auto;
    box-sizing: border-box;
  }

  main > .component-header {
    max-width: 1760px;
  }

  h1 {
    font-size: var(--catalog-display-xl-font-size);
    font-weight: 400;
    line-height: normal;
  }

  h2 {
    font-size: calc(1.5 * var(--catalog-title-l-font-size));
    font-weight: 400;
  }

  h3 {
    font-size: calc(1.17 * var(--catalog-title-m-font-size));
    font-weight: 400;
  }

  h4 {
    font-size: var(--catalog-title-s-font-size);
    font-weight: 700;
  }

  code,
  pre {
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
  }

  :not(pre) > code {
    display: inline-flex;
    background-color: var(--md-sys-color-surface-variant);
    text-shadow: 0 1px 1px var(--md-sys-color-surface-variant);
    color: var(--md-sys-color-on-surface);
    padding: 4px;
    border-radius: 8px;
  }

  table {
    border-spacing: 0;
    display: block;
    overflow-x: auto;
    max-width: max-content;
  }

  td,
  th {
    text-align: start;
    vertical-align: top;
    border-block-start: 1px solid var(--md-sys-color-outline-variant);
    border-inline-start: 1px solid var(--md-sys-color-outline-variant);
    padding: 8px 16px;
  }

  tr:last-of-type td,
  tr:last-of-type th {
    border-block-end: 1px solid var(--md-sys-color-outline-variant);
  }

  tr td:last-of-type,
  tr th:last-of-type {
    border-inline-end: 1px solid var(--md-sys-color-outline-variant);
  }

  th {
    background-color: var(--md-sys-color-surface-container);
    text-shadow: 0 1px 1px var(--md-sys-color-surface-container-lowest);
    color: var(--md-sys-color-on-surface);
    font-size: 1.25em;
    font-weight: 400;
  }

  thead tr:first-of-type th:first-of-type {
    border-start-start-radius: var(--catalog-shape-xl);
  }

  thead tr:first-of-type th:last-of-type {
    border-start-end-radius: var(--catalog-shape-xl);
  }

  tbody tr:last-of-type td:first-of-type {
    border-end-start-radius: var(--catalog-shape-xl);
  }

  tbody tr:last-of-type td:last-of-type {
    border-end-end-radius: var(--catalog-shape-xl);
  }

  /* catalog-component-header.ts and catalog-component-header-title.ts */
  .component-header {
    display: block;
    container: header / inline-size;
    position: relative;
    margin-inline: auto;
    margin-block-end: var(--catalog-spacing-l);
  }

  .header-title {
    box-sizing: border-box;
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    border-radius: var(--catalog-shape-xl);
    padding: 56px;
    background-color: var(--md-sys-color-surface-variant);
    color: var(--md-sys-color-on-surface-variant);
  }

  /* The catalog asks for 475; material-web.dev serves Google Sans at 400 only, so its titles render at 400. */
  .header-title h1 {
    margin-block: 0 8px;
    font-weight: 400;
  }

  .header-title p {
    font-size: var(--catalog-title-l-font-size);
    margin-block-start: 0;
  }

  .header-title > :last-child {
    margin-block-end: 0;
  }

  .header-image {
    display: flex;
    background-color: var(--md-sys-color-surface-variant);
    border-radius: var(--catalog-shape-xl);
    overflow: hidden;
    margin-block-start: 16px;
    /* The catalog's card is 3:2 for a photograph; a live example is a few controls, centred in a shorter card. */
    height: clamp(192px, 32cqi, 320px);
    max-width: 100%;
  }

  .header-image iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: none;
    background: transparent;
  }

  @container header (width > 1000px) {
    .header-grid {
      display: grid;
      gap: 8px;
      grid-template-columns: repeat(2, 1fr);
      grid-auto-flow: row;
    }

    .header-image {
      margin-block-start: 0;
      height: auto;
      min-height: 100%;
      max-height: 544px;
    }
  }

  @media screen and (max-width: 600px) {
    .header-title {
      padding: 32px;
    }
  }

  /* The live examples: the frame, then its source, in one outlined figure. */
  .example {
    margin-block: 1rem;
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--catalog-image-border-radius);
    overflow: hidden;
  }

  .example iframe {
    display: block;
    width: 100%;
    border: none;
    background: var(--md-sys-color-surface);
  }

  .example pre,
  pre.code {
    margin: 0;
    padding: 0.75rem 1rem;
    overflow-x: auto;
    font-size: 0.875rem;
    background: var(--md-sys-color-surface-container-low);
    color: var(--md-sys-color-on-surface);
  }

  .example pre {
    border-block-start: 1px solid var(--md-sys-color-outline-variant);
  }

  pre.code {
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--catalog-shape-s);
  }

  @media (forced-colors: active) {
    .header-title,
    .header-image {
      border: 1px solid CanvasText;
    }
  }
`;

// ---------------------------------------------------------------------------------------------------------------------
// The base class of every page.

export abstract class DocsPage extends LitElement {
  static override styles = [shellStyles, contentStyles];

  /** The page's route path, without the base ('/', '/components/button'). */
  protected abstract readonly path: string;
  /** The page's name, as the "On this page" pane's heading. */
  protected abstract readonly pageTitle: string;
  /** Whether the page has an "On this page" pane. */
  protected readonly hasToc: boolean = true;

  protected abstract renderContent(): TemplateResult;

  @state() private drawerOpen = false;
  @state() private collapsible = false;
  @state() private menuOpen = false;
  // From the theme menu's opening to its closed (its events, not its open property): the rest of the page is inert.
  @state() private menuShown = false;
  // From the theme menu's closing to its closed or next opening.
  private menuClosing = false;
  // The theme button was pressed while the menu was closing: it reopens once closed.
  private menuReopen = false;
  // Escape closed the theme menu: focus goes to the theme button once the menu has given focus back.
  private menuEscaped = false;
  private query?: MediaQueryList;
  private readonly onQuery = () => {
    this.collapsible = this.query?.matches ?? false;
  };

  override connectedCallback() {
    super.connectedCallback();
    this.query = window.matchMedia(COLLAPSIBLE);
    this.onQuery();
    this.query.addEventListener('change', this.onQuery);
    // On the host, the common ancestor of the drawer and the app bar: Escape closes the modal drawer wherever focus is.
    this.addEventListener('keydown', this.onKeydown);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.query?.removeEventListener('change', this.onQuery);
    this.removeEventListener('keydown', this.onKeydown);
  }

  override render() {
    const content = this.renderContent();
    const modal = this.collapsible && this.drawerOpen;
    return html`
      <div class="top-app-bar">${this.renderTopAppBar()}</div>
      <div class="body ${this.drawerOpen ? 'open' : ''}">
        <div class="spacer" ?inert=${this.menuShown}>
          ${modal ? html`<div class="scrim" @click=${this.closeDrawer}></div>` : nothing}
          <aside>
            <div class="scroll-wrapper">${this.renderNav()}</div>
          </aside>
        </div>
        <div class="panes">
          ${this.hasToc ? this.renderToc(outlineOf(content), modal) : nothing}
          <div class="pane content-pane" ?inert=${modal || this.menuShown}>
            <div class="scroll-wrapper">
              <div class="content">
                <main id="main-content" tabindex="0">${content}</main>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderTopAppBar() {
    const open = this.drawerOpen;
    return html`
      <header>
        <div class="default-content">
          <section class="start">
            <button
              type="button"
              class="icon-button menu-button"
              title="${open ? 'Close' : 'Open'} navigation menu"
              aria-label="${open ? 'Close' : 'Open'} navigation menu"
              aria-expanded=${open ? 'true' : 'false'}
              @click=${this.toggleDrawer}>
              <md-ripple></md-ripple><md-focus-ring></md-focus-ring>
              <md-icon>${open ? 'menu_open' : 'menu'}</md-icon>
            </button>
          </section>

          <a href=${withBase('/')} id="home-link">Substance<md-focus-ring for="home-link"></md-focus-ring></a>

          <section class="end">
            <a
              class="icon-button"
              href=${REPOSITORY_URL}
              target="_blank"
              rel="noopener"
              title="GitHub repository"
              aria-label="GitHub repository">
              <md-ripple></md-ripple><md-focus-ring></md-focus-ring>${githubMark}
            </a>
            <span class="menu-anchor">
              <button
                type="button"
                id="theme-button"
                class="icon-button"
                title="Page theme controls"
                aria-label="Page theme controls"
                aria-haspopup="dialog"
                aria-expanded=${this.menuOpen ? 'true' : 'false'}
                @click=${this.onPaletteClick}>
                <md-ripple></md-ripple><md-focus-ring></md-focus-ring>
                <md-icon>palette</md-icon>
              </button>
              <md-menu
                anchor="theme-button"
                menu-corner="start-end"
                anchor-corner="end-end"
                default-focus="none"
                role="dialog"
                aria-label="Page color theme controls"
                .open=${this.menuOpen}
                @opening=${this.onMenuOpening}
                @opened=${this.onMenuOpened}
                @closing=${this.onMenuClosing}
                @closed=${this.onMenuClosed}
                @keydown=${this.onMenuKeydown}>
                ${this.menuOpen ? html`<docs-theme-changer></docs-theme-changer>` : nothing}
              </md-menu>
            </span>
          </section>
        </div>
      </header>
    `;
  }

  private renderNav() {
    return html`
      <md-list class="nav" aria-label="List of pages and components">
        ${SECTIONS.map(
          (section, i) => html`
            ${i > 0 ? html`<md-divider role="separator"></md-divider>` : nothing}
            <md-item><div slot="headline">${section.heading}</div></md-item>
            ${section.pages.map(
              page => html`<md-list-item
                type="link"
                href=${withBase(page.path)}
                ?selected=${page.path === this.path}
                tabindex=${page.path === this.path ? '0' : '-1'}
                >${page.label}</md-list-item
              >`,
            )}
          `,
        )}
      </md-list>
    `;
  }

  private renderToc(outline: OutlineEntry[], modal: boolean) {
    const list = (entries: OutlineEntry[]): TemplateResult => html`<ol>
      ${entries.map(
        e => html`<li><a href="#${e.id}">${e.text}</a>${e.children.length ? list(e.children) : nothing}</li>`,
      )}
    </ol>`;
    return html`
      <div class="pane toc" ?inert=${modal || this.menuShown}>
        <div class="scroll-wrapper">
          <p>On this page:</p>
          <h2>${this.pageTitle}</h2>
          <nav aria-label="On this page" @click=${this.onTocClick}>${list(outline)}</nav>
        </div>
      </div>
    `;
  }

  protected override firstUpdated(changed: PropertyValues) {
    super.firstUpdated(changed);
    // The headings live in this shadow root, which fragment navigation cannot reach.
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) this.renderRoot.querySelector<HTMLElement>(`#${CSS.escape(id)}`)?.scrollIntoView();
  }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (changed.has('drawerOpen' as keyof DocsPage) && this.drawerOpen && this.collapsible) {
      this.renderRoot.querySelector<HTMLElement>('md-list.nav md-list-item[tabindex="0"]')?.focus();
    }
  }

  private toggleDrawer() {
    this.drawerOpen = !this.drawerOpen;
  }

  private closeDrawer() {
    this.drawerOpen = false;
  }

  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.drawerOpen && this.collapsible && !event.defaultPrevented) {
      event.preventDefault();
      this.drawerOpen = false;
      this.renderRoot.querySelector<HTMLElement>('.menu-button')?.focus();
    }
  };

  private onTocClick(event: MouseEvent) {
    const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
    if (!link) return;
    const id = link.getAttribute('href')!.slice(1);
    const target = this.renderRoot.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView();
    history.replaceState(history.state, '', `#${id}`);
  }

  // The theme controls load with the colour library on first use. md-menu, as @material/web 2.5.0's, stays open with its
  // surface not displayed (and never dispatches closed) when it is reopened during its close animation, so a press while
  // the menu closes reopens it once closed.
  private async onPaletteClick() {
    await import('./theme-changer.js');
    this.drawerOpen = false;
    if (this.menuClosing) this.menuReopen = true;
    else this.menuOpen = true;
  }

  private onMenuOpening() {
    this.menuClosing = false;
    this.menuReopen = false;
    this.menuEscaped = false;
    this.menuShown = true;
  }

  private onMenuOpened() {
    this.renderRoot.querySelector<HTMLElement>('docs-theme-changer')?.focus();
  }

  // The menu also closes itself (a press outside it, focus leaving it): its open property follows. md-menu gives focus
  // back to the element focused when it opened, before closing; after Escape that is the theme button in every engine
  // (a press does not focus a button in WebKit, so a menu opened with the pointer gives it to the page's outlet).
  private onMenuClosing() {
    this.menuClosing = true;
    this.menuOpen = false;
    if (this.menuEscaped) this.renderRoot.querySelector<HTMLElement>('#theme-button')?.focus();
    this.menuEscaped = false;
  }

  private onMenuClosed() {
    this.menuClosing = false;
    this.menuShown = false;
    this.menuOpen = this.menuReopen;
    this.menuReopen = false;
  }

  private onMenuKeydown(event: KeyboardEvent) {
    if (!event.defaultPrevented && event.key === 'Escape') {
      event.preventDefault();
      this.menuEscaped = this.menuOpen;
      this.menuOpen = false;
    }
  }

}
