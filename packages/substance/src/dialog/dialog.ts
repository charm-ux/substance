/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-dialog.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdDialog } from './internal/md-dialog.js';

export { MdDialog };

declare global {
  interface HTMLElementTagNameMap {
    'md-dialog': MdDialog;
  }
}

defineElement('md-dialog', MdDialog);
