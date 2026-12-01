/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry); `./divider.js`
 * registers it.
 */

import type { CSSResultOrNative } from 'lit';

import { Divider } from './internal/divider.js';
import { styles } from './internal/divider-styles.cssresult.js';

/**
 * @summary A divider is a thin line that groups content in lists and
 * containers.
 *
 * @description Dividers can reinforce tapability, such as when used to separate
 * list items or define tappable regions in an accordion.
 *
 * @tag md-divider
 * @final
 */
export class MdDivider extends Divider {
  static override styles: CSSResultOrNative[] = [styles];
}
