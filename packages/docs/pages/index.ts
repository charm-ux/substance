// The documentation home page. Original to Substance.
import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../src/base.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Substance',
  seoHead: '<meta name="description" content="Substance: a drop-in replacement for @material/web 2.5.0 built on @charm-ux/core (in development).">',
}));

@customElement('page-home')
export class HomePage extends LitElement {
  static override styles = css`
    main {
      max-width: 48rem;
      margin: 0 auto;
      padding: 4rem 1.5rem;
      line-height: 1.5;
    }
  `;

  override render() {
    return html`
      <main>
        <h1>Substance</h1>
        <p>
          Substance is a drop-in replacement for <code>@material/web</code> 2.5.0: the same tags, classes, attributes,
          events and design tokens, built on <code>@charm-ux/core</code>. It is in development; the components that have
          landed are listed below.
        </p>
        <h2>Components</h2>
        <ul>
          <li><a href=${withBase('/components/button')}>Buttons</a></li>
          <li><a href=${withBase('/components/checkbox')}>Checkbox</a></li>
          <li><a href=${withBase('/components/chip')}>Chips</a></li>
          <li><a href=${withBase('/components/dialog')}>Dialogs</a></li>
          <li><a href=${withBase('/components/divider')}>Divider</a></li>
          <li><a href=${withBase('/components/fab')}>Floating action buttons (FAB)</a></li>
          <li><a href=${withBase('/components/field')}>Fields</a></li>
          <li><a href=${withBase('/components/icon')}>Icon</a></li>
          <li><a href=${withBase('/components/icon-button')}>Icon buttons</a></li>
          <li><a href=${withBase('/components/list')}>Lists</a></li>
          <li><a href=${withBase('/components/menu')}>Menus</a></li>
          <li><a href=${withBase('/components/progress')}>Progress indicators</a></li>
          <li><a href=${withBase('/components/radio')}>Radio</a></li>
          <li><a href=${withBase('/components/select')}>Select</a></li>
          <li><a href=${withBase('/components/slider')}>Sliders</a></li>
          <li><a href=${withBase('/components/switch')}>Switch</a></li>
          <li><a href=${withBase('/components/tabs')}>Tabs</a></li>
          <li><a href=${withBase('/components/text-field')}>Text field</a></li>
        </ul>
        <h2>Fonts</h2>
        <p id="fonts">
          This site sets its text in Roboto, the typeface Material's type tokens name, where material-web.dev uses Google
          Sans, which is not redistributable; it serves Roboto's Latin character set, and other scripts fall back to your
          system font. Code is set in your system's monospace font, where material-web.dev uses Google Sans Mono. Icons use
          Material Symbols Outlined. Both fonts are served by this site. Roboto is licensed under the SIL Open Font
          License 1.1: its copyright notice and the licence text are in the
          <a href=${withBase('/THIRD_PARTY_NOTICES.md')}>third-party notices</a>.
        </p>
      </main>
    `;
  }
}

export default HomePage;
