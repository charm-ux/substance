/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `chips/class.js`); `chips/chip-set.js` registers it. Its JSDoc replaces @material/web's "TODO: add docs" with a
 * summary, the tag and the slot Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {ChipSet} from './chip-set.js';
import {styles} from './chip-set-styles.cssresult.js';

/**
 * @summary Chip sets are toolbars that can display any type of chip or other toolbar items. Chips should always appear
 * in a set.
 *
 * @tag md-chip-set
 * @final
 * @suppress {visibility}
 *
 * @slot - The chips (and any other toolbar items) of the set.
 */
export class MdChipSet extends ChipSet {
  static override styles: CSSResultOrNative[] = [styles];
}
