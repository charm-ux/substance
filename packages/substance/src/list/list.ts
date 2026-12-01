/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class lives in `./internal/md-list.js`; this module registers it through Substance's idempotent
 * registration instead of `@customElement`.
 */

import { defineElement } from '../internal/registration.js';
import { MdList } from './internal/md-list.js';

export { MdList };

declare global {
  interface HTMLElementTagNameMap {
    'md-list': MdList;
  }
}

defineElement('md-list', MdList);
