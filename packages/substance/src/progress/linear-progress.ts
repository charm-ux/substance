/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-linear-progress.js`; this module registers it through Substance's
 * idempotent registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdLinearProgress } from './internal/md-linear-progress.js';

export { MdLinearProgress };

declare global {
  interface HTMLElementTagNameMap {
    'md-linear-progress': MdLinearProgress;
  }
}

defineElement('md-linear-progress', MdLinearProgress);
