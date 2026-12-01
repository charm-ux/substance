/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./class.js`; this module registers it through Substance's idempotent registration
 * instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdRipple } from './class.js';

export { MdRipple };

declare global {
  interface HTMLElementTagNameMap {
    'md-ripple': MdRipple;
  }
}

defineElement('md-ripple', MdRipple);
