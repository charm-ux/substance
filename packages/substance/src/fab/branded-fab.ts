/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-branded-fab.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdBrandedFab } from './internal/md-branded-fab.js';

export { MdBrandedFab };
export { type FabSize } from './internal/shared.js';

declare global {
  interface HTMLElementTagNameMap {
    'md-branded-fab': MdBrandedFab;
  }
}

defineElement('md-branded-fab', MdBrandedFab);
