/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {Harness} from '../testing/harness.js';

import {CircularProgress} from './internal/circular-progress.js';
import {LinearProgress} from './internal/linear-progress.js';

/**
 * Test harness for linear-progress.
 */
export class LinearProgressHarness extends Harness<LinearProgress> {
  override async getInteractiveElement() {
    await this.element.updateComplete;
    return this.element.querySelector<HTMLElement>('.progress')!;
  }
}

/**
 * Test harness for circular-progress.
 */
export class CircularProgressHarness extends Harness<CircularProgress> {
  override async getInteractiveElement() {
    await this.element.updateComplete;
    return this.element.querySelector<HTMLElement>('.progress')!;
  }
}
