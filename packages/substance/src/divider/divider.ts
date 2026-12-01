/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./class.js`; this module registers it through Substance's idempotent registration
 * instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdDivider } from './class.js';

export { MdDivider };

declare global {
  interface HTMLElementTagNameMap {
    'md-divider': MdDivider;
  }
}

defineElement('md-divider', MdDivider);
