/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {html} from 'lit';

import {Field} from './field.js';

/**
 * A filled field component.
 */
export class FilledField extends Field {
  protected override renderBackground() {
    return html` <div class="background"></div> `;
  }

  protected override renderStateLayer() {
    return html` <div class="state-layer"></div> `;
  }

  protected override renderIndicator() {
    return html`<div class="active-indicator"></div>`;
  }
}
