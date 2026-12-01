/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-filled-field.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdFilledField } from './internal/md-filled-field.js';

export { MdFilledField };

declare global {
  interface HTMLElementTagNameMap {
    'md-filled-field': MdFilledField;
  }
}

defineElement('md-filled-field', MdFilledField);
