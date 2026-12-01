/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-filled-text-field.js`; this module registers it through Substance's
 * idempotent registration instead of `@customElement`.
 */

import '../field/filled-field.js';

import { defineElement } from '../internal/registration.js';
import { MdFilledTextField } from './internal/md-filled-text-field.js';

export { MdFilledTextField };
export { type TextFieldType } from './internal/text-field.js';

declare global {
  interface HTMLElementTagNameMap {
    'md-filled-text-field': MdFilledTextField;
  }
}

defineElement('md-filled-text-field', MdFilledTextField);
