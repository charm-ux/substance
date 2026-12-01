/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {Harness} from '../testing/harness.js';

import {Radio} from './internal/radio.js';

/**
 * Test harness for radio.
 */
export class RadioHarness extends Harness<Radio> {
  override async getInteractiveElement() {
    await this.element.updateComplete;
    return this.element as HTMLElement;
  }
}
