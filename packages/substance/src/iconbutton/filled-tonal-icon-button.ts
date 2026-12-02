/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-filled-tonal-icon-button.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdFilledTonalIconButton } from './internal/md-filled-tonal-icon-button.js';

export { MdFilledTonalIconButton };

declare global {
  interface HTMLElementTagNameMap {
    'md-filled-tonal-icon-button': MdFilledTonalIconButton;
  }
}

defineElement('md-filled-tonal-icon-button', MdFilledTonalIconButton);
