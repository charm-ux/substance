/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {html} from 'lit';

import {Button} from './button.js';

/**
 * An outlined button component.
 */
export class OutlinedButton extends Button {
  protected override renderElevationOrOutline() {
    return html`<div class="outline"></div>`;
  }
}
