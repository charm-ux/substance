/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-outlined-field.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdOutlinedField } from './internal/md-outlined-field.js';

export { MdOutlinedField };

declare global {
  interface HTMLElementTagNameMap {
    'md-outlined-field': MdOutlinedField;
  }
}

defineElement('md-outlined-field', MdOutlinedField);
