/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * The documentation home page.
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the layout of the catalog's home page (catalog/site/index.html and site/css/home-page.css): a centred title, the
 * one-line description (its code not set as chips) and a note in primary at the text's weight; Substance's own text,
 * with the in-development note in place of the maintenance note and a note on the site's fonts. The components are
 * listed in the navigation drawer.
 */
import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { definePageData } from '@beatzball/litro';
import { withBase } from '../src/base.js';
import { DocsPage, contentStyles, shellStyles } from '../src/shell.js';

export const pageData = definePageData(async () => ({
  seoTitle: 'Substance',
  seoHead: '<meta name="description" content="Substance: a drop-in replacement for @material/web 2.5.0 built on @charm-ux/core (in development).">',
}));

@customElement('page-home')
export class HomePage extends DocsPage {
  static override styles = [
    shellStyles,
    contentStyles,
    css`
      h1,
      .subtitle {
        text-align: center;
        margin-block-start: 0;
      }

      /* As material-web.dev's home page, the description's code is not set as chips. */
      .subtitle code {
        display: inline;
        padding: 0;
        background: none;
        text-shadow: none;
      }

      /* As material-web.dev renders its note: primary, at the text's own weight. */
      .note {
        color: var(--md-sys-color-primary);
        font-weight: 400;
      }

      #fonts {
        font-size: var(--catalog-body-m-font-size);
        color: var(--md-sys-color-on-surface-variant);
        margin-block-start: 3rem;
      }
    `,
  ];

  protected readonly path = '/';
  protected readonly pageTitle = 'Substance';
  protected override readonly hasToc = false;

  protected renderContent() {
    return html`
      <h1>Substance</h1>
      <div class="subtitle">
        <p>
          <code>@charm-ux/substance</code> is a drop-in replacement for <code>@material/web</code> 2.5.0: the same tags,
          classes, attributes, events and design tokens, built on <code>@charm-ux/core</code>.
        </p>
        <p><strong class="note">Note: Substance is in development; the components that have landed are listed in the navigation.</strong></p>
      </div>
      <p id="fonts">
        This site sets its text in Roboto, the typeface Material's type tokens name, where material-web.dev uses Google
        Sans, which is not redistributable; it serves Roboto's Latin character set, and other scripts fall back to your
        system font. Code is set in your system's monospace font, where material-web.dev uses Google Sans Mono. Icons use
        Material Symbols Outlined. Both fonts are served by this site. Roboto is licensed under the SIL Open Font License
        1.1: its copyright notice and the licence text are in the
        <a href=${withBase('/THIRD_PARTY_NOTICES.md')}>third-party notices</a>.
      </p>
    `;
  }
}

export default HomePage;
