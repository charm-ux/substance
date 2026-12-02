/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {Harness} from '../testing/harness.js';

import {IconButton} from './internal/icon-button.js';

/**
 * Test harness for icon buttons.
 */
export class IconButtonHarness extends Harness<IconButton> {
  protected override async getInteractiveElement() {
    await this.element.updateComplete;
    if (this.element.href) {
      return this.element.renderRoot.querySelector('a')!;
    }

    return this.element.renderRoot.querySelector('button')!;
  }
}
