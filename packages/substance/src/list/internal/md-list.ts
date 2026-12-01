/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `list/class.js`); `list/list.js` registers it. Its JSDoc adds the tag, the slot and the CSS property Material's docs
 * page lists.
 */

import {CSSResultOrNative} from 'lit';

import {List} from './list.js';
import {styles} from './list-styles.cssresult.js';

/**
 * @summary Lists are continuous, vertical indexes of text or images.
 *
 * @description
 * Lists consist of one or more list items, and can contain actions represented
 * by icons and text. List items come in three sizes: one-line, two-line, and
 * three-line.
 *
 * __Takeaways:__
 *
 * - Lists should be sorted in logical ways that make content easy to scan, such
 *   as alphabetical, numerical, chronological, or by user preference.
 * - Lists present content in a way that makes it easy to identify a specific
 *   item in a collection and act on it.
 * - Lists should present icons, text, and actions in a consistent format.
 *
 * @tag md-list
 * @final
 * @suppress {visibility}
 *
 * @slot - The list's items (`<md-list-item>`s) and any other content, such as `<md-divider>`s.
 *
 * @cssprop --md-list-container-color - The list's background color (default `--md-sys-color-surface`).
 */
export class MdList extends List {
  static override styles: CSSResultOrNative[] = [styles];
}
