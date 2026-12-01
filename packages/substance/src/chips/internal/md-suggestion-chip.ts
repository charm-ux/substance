/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `chips/class.js`); `chips/suggestion-chip.js` registers it. Its JSDoc replaces @material/web's "TODO: add docs" with a
 * summary, the tag, and the slots, parts and CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {styles as elevatedStyles} from './elevated-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';
import {SuggestionChip} from './suggestion-chip.js';
import {styles} from './suggestion-styles.cssresult.js';

/**
 * @summary Suggestion chips help narrow a user's intent by presenting dynamically generated suggestions, such as
 * possible responses or search filters.
 *
 * @tag md-suggestion-chip
 * @final
 * @suppress {visibility}
 *
 * @slot - The chip's label, when `label` is not set.
 * @slot icon - An optional leading icon (an `<md-icon>`, `<svg>` or `<img>`). Assigning one sets `has-icon`.
 *
 * @csspart elevation - The `<md-elevation>` that draws the container shadow of an `elevated` chip.
 * @csspart focus-ring - The `<md-focus-ring>` of the primary action, shown on keyboard focus.
 *
 * @cssprop --md-suggestion-chip-container-shape - The container's corner radius (default `--md-sys-shape-corner-small`).
 * @cssprop --md-suggestion-chip-icon-size - The icon's size (default `18px`).
 * @cssprop --md-suggestion-chip-label-text-color - The label's color (default `--md-sys-color-on-surface-variant`).
 * @cssprop --md-suggestion-chip-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 * @cssprop --md-suggestion-chip-outline-color - The outline's color (default `--md-sys-color-outline`).
 */
export class MdSuggestionChip extends SuggestionChip {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    elevatedStyles,
    styles,
  ];
}
