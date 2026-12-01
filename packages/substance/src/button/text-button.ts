/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-text-button.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdTextButton } from './internal/md-text-button.js';

export { MdTextButton };

declare global {
  interface HTMLElementTagNameMap {
    'md-text-button': MdTextButton;
  }
}

defineElement('md-text-button', MdTextButton);
