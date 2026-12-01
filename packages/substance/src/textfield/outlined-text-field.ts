/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-outlined-text-field.js`; this module registers it through Substance's
 * idempotent registration instead of `@customElement`.
 */

import '../field/outlined-field.js';

import { defineElement } from '../internal/registration.js';
import { MdOutlinedTextField } from './internal/md-outlined-text-field.js';

export { MdOutlinedTextField };
export { type TextFieldType } from './internal/text-field.js';

declare global {
  interface HTMLElementTagNameMap {
    'md-outlined-text-field': MdOutlinedTextField;
  }
}

defineElement('md-outlined-text-field', MdOutlinedTextField);
