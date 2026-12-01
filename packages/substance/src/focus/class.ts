/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry); `./md-focus-ring.js`
 * registers it.
 */

import type { CSSResultOrNative } from 'lit';

import { FocusRing } from './internal/focus-ring.js';
import { styles } from './internal/focus-ring-styles.cssresult.js';

/**
 * TODO(b/267336424): add docs
 *
 * @tag md-focus-ring
 * @final
 */
export class MdFocusRing extends FocusRing {
  static override styles: CSSResultOrNative[] = [styles];
}
