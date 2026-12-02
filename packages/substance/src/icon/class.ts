/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry); `./icon.js` registers
 * it. JSDoc documents the slot and the CSS properties Material's docs page lists.
 */

import type { CSSResultOrNative } from 'lit';

import { Icon } from './internal/icon.js';
import { styles } from './internal/icon-styles.cssresult.js';

/**
 * @summary Icons can be used to represent common actions.
 *
 * @description Icons can be specified by name (a font ligature), by unicode
 * code point, or with an `<svg>` child element. The element hides itself from
 * assistive technology (`aria-hidden="true"`) when it connects, unless it is
 * connected with `aria-hidden="false"`, which it removes.
 *
 * @tag md-icon
 * @final
 *
 * @slot - The icon: a ligature name, a code point, or an `<svg>` element.
 *
 * @cssprop --md-icon-font - The icon font family (default `Material Symbols Outlined`).
 * @cssprop --md-icon-size - The icon's size: its width, height and font size (default `24px`).
 */
export class MdIcon extends Icon {
  static override styles: CSSResultOrNative[] = [styles];
}
