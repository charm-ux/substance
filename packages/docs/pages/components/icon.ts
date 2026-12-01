/**
 * The icon documentation page.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the text of docs/components/icon.md, abridged (no images, interactive demo or catalog markup) and written as
 * a Litro page; each HTML example renders live in its own frame with Substance. A section says how apps load the font
 * (self-hosted, or from Google Fonts); the site serves its own copy of Material Symbols Outlined, so the example frames
 * leave out the theming example's Google Fonts links, which the code under the frame shows verbatim.
 */
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../../src/base.js';
import { examples, type Example } from '../../src/examples/icon.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Icon · Substance',
  seoHead: '<meta name="description" content="Substance icon: md-icon.">',
}));

const byName = new Map(examples.map(e => [e.name, e]));

// A Google Fonts stylesheet link in an example's markup (the theming example has three), with its line break.
const GOOGLE_FONTS_LINK = /<link\b[^>]*\bhref="https:\/\/fonts\.googleapis\.com\/[^"]*"[^>]*>\n?/g;

// An example document: Substance's browser runtime and the example's markup, verbatim except for Google Fonts links:
// this site loads no third-party font or stylesheet, and serves Material Symbols Outlined itself (with the site
// stylesheet). Each example has its own document so that its styles apply to it alone, as in the visual differential.
function exampleDocument(example: Example): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<link rel="stylesheet" href="${withBase('/_litro/substance.css')}">`,
    `<script type="module" src="${withBase('/_litro/substance.js')}"></script>`,
    '<style>body { margin: 8px; }</style></head><body>',
    example.markup.replace(GOOGLE_FONTS_LINK, ''),
    '</body></html>',
  ].join('');
}

function demo(name: string, height = 56) {
  const example = byName.get(name);
  if (!example) throw new Error(`unknown example ${name}`);
  return html`
    <figure class="example">
      <iframe title=${`${name} example`} srcdoc=${exampleDocument(example)} style=${`height: ${height}px`} loading="lazy"></iframe>
      <pre><code>${example.markup}</code></pre>
    </figure>
  `;
}

function code(text: string) {
  return html`<pre class="code"><code>${text}</code></pre>`;
}

const FONT = (family: string) => `<link href="https://fonts.googleapis.com/icon?family=${family}" rel="stylesheet">`;

// Self-hosting the font: the variable Material Symbols Outlined file, declared with @font-face (as this site does).
const SELF_HOSTED = `@font-face {
  font-family: 'Material Symbols Outlined';
  font-style: normal;
  font-weight: 100 700;
  font-display: block;
  src: url('/fonts/material-symbols-outlined.woff2') format('woff2');
}`;

const TOKENS: [string, string][] = [
  ['--md-icon-font', "'Material Symbols Outlined'"],
  ['--md-icon-size', '24px'],
];

@customElement('page-components-icon')
export class IconPage extends LitElement {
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
    .example pre,
    pre.code {
      margin: 0;
      padding: 0.75rem 1rem;
      overflow-x: auto;
      border: 1px solid #c4c7c5;
      border-radius: 0 0 8px 8px;
      font-size: 0.875rem;
    }
    .example pre {
      border-top: none;
    }
    pre.code {
      border-radius: 8px;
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
        <h1>Icon</h1>
        <p>
          <a href="https://m3.material.io/styles/icons/overview">Icons</a> can be used to represent common actions.
          Material Symbols are a set of variable icon fonts created at seven weights across three different styles.
        </p>
        <ul>
          <li><a href="https://m3.material.io/styles/icons">Design article</a></li>
          <li><a href="#api">API Documentation</a></li>
        </ul>

        <h2 id="font">Loading the font</h2>
        <p>
          <code>md-icon</code> draws icons given by name or code point with the Material Symbols font, which it does not
          load itself: your app loads it, as with Material Web. Without it, those icons show as plain text in the page's
          font; SVG icons need no font.
        </p>
        <p>
          Either self-host the font, for example the variable <code>material-symbols-outlined.woff2</code> from the
          <a href="https://www.npmjs.com/package/material-symbols"><code>material-symbols</code></a> npm package, declared
          with <code>@font-face</code>:
        </p>
        ${code(SELF_HOSTED)}
        <p>or link it from Google Fonts, as shown for each style below.</p>
        <p>
          This site self-hosts Material Symbols Outlined and makes no request to Google Fonts. The theming example's frame
          leaves out the Google Fonts links shown in its code, so its Rounded and Sharp rows show the icon names as text.
        </p>

        <h2 id="usage">Usage</h2>
        <p>Icons can be specified by name, unicode code point, or have an <code>&lt;svg&gt;</code> child element.</p>
        ${demo('usage')}
        <p>
          The full range of icons can be found on the <a href="https://fonts.google.com/icons">Material Symbols</a> font
          page.
        </p>
        <p>Material Symbols icons are available in three styles: <strong>outlined</strong>, <strong>rounded</strong>, and
          <strong>sharp</strong>.</p>
        <p>
          In addition, Material Symbols have four adjustable stylistic variable font attributes called axes. An axis is a
          typographic term referring to the attribute of a symbol that can be altered to create visual variations.
        </p>
        <p>
          Each style symbol contains four axes: <strong>weight</strong>, <strong>fill</strong>, <strong>grade</strong>,
          and <strong>optical size</strong>.
        </p>
        <p>
          The <code>weight</code> and <code>optical size</code> attributes are handled automatically, but the
          <code>fill</code> and <code>grade</code> attributes are custom to the Material Symbols font, and must be set
          with the
          <a href="https://developer.mozilla.org/en-US/docs/Web/CSS/font-variation-settings"><code>font-variation-settings</code></a>
          property.
        </p>

        <h3 id="outlined">Outlined</h3>
        <p>
          Outlined symbols use stroke and fill attributes for a light, clean style that works well in dense UIs. The
          stroke weight of outlined icons can be adjusted to complement or contrast the weight of your typography.
        </p>
        <p>Load the font with</p>
        ${code(FONT('Material+Symbols+Outlined'))}

        <h3 id="rounded">Rounded</h3>
        <p>
          Rounded symbols use a corner radius that pairs well with brands that use heavier typography, curved logos, or
          circular elements to express their style.
        </p>
        <p>Load the font with</p>
        ${code(FONT('Material+Symbols+Rounded'))}
        <p>To use Rounded icons, set <code>--md-icon-font</code> to <code>'Material Symbols Rounded'</code>.</p>

        <h3 id="sharp">Sharp</h3>
        <p>
          Sharp symbols display corners with straight edges, for a crisp style that remains legible even at smaller
          scales. These rectangular shapes can support brand styles that aren't well-reflected by rounded shapes.
        </p>
        <p>Load the font with</p>
        ${code(FONT('Material+Symbols+Sharp'))}
        <p>To use Sharp icons, set <code>font-family</code> to <code>'Material Symbols Sharp'</code>.</p>

        <h3 id="fill">Fill</h3>
        <p>
          Filled Icons gives you the ability to transition from a more outlined style to a reversed or more filled style.
        </p>
        <p>
          A fill attribute can be used to convey a state of transition, such as unfilled and filled states. Values range
          from <code>0</code> to <code>1</code>, with <code>1</code> being completely filled. Along with weight, fill is a
          primary attribute that impacts the overall look of a symbol.
        </p>
        <p>
          All styles of Material Symbols can be filled by setting <code>font-variation-settings</code> to
          <code>'FILL' 1</code>.
        </p>

        <h2 id="accessibility">Accessibility</h2>
        <p>Icons are mostly intended to be used inside of other components that have accessibility settings.</p>
        <p>
          If used on their own, Icons should be given an accessible name if they are focusable. If you use icons by name,
          they will be announced by screen readers without any extra steps.
        </p>
        <p>
          If using codepoints, wrap the codepoint in a <code>&lt;span&gt;</code> with an
          <a href="https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-label"><code>aria-label</code></a>
          attribute.
        </p>
        ${demo('accessibility codepoint')}
        <p>If using SVG icons, add an <code>aria-label</code> attribute to the SVG element.</p>
        ${demo('accessibility svg')}
        <p>
          The icon itself is hidden from assistive technology: it sets <code>aria-hidden="true"</code> when it connects,
          unless it connects with <code>aria-hidden="false"</code>, which it removes.
        </p>

        <h2 id="theming">Theming</h2>
        <h3>Tokens</h3>
        <table>
          <thead><tr><th>Token</th><th>Default value</th></tr></thead>
          <tbody>${TOKENS.map(([token, value]) => html`<tr><td><code>${token}</code></td><td><code>${value}</code></td></tr>`)}</tbody>
        </table>
        <h3>Example</h3>
        ${demo('theming', 340)}

        <h2 id="api">API</h2>
        <h3>MdIcon <code>&lt;md-icon&gt;</code></h3>
        <p>
          <code>md-icon</code> has no properties, methods or events of its own. Its default slot holds the icon: a
          ligature name, a code point, or an <code>&lt;svg&gt;</code> element.
        </p>
      </main>
    `;
  }
}

export default IconPage;
