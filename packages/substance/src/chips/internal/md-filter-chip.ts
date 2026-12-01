/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `chips/class.js`); `chips/filter-chip.js` registers it. Its JSDoc replaces @material/web's "TODO: add docs" with a
 * summary, the tag, and the slots, parts and CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {styles as elevatedStyles} from './elevated-styles.cssresult.js';
import {FilterChip} from './filter-chip.js';
import {styles} from './filter-styles.cssresult.js';
import {styles as selectableStyles} from './selectable-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';
import {styles as trailingIconStyles} from './trailing-icon-styles.cssresult.js';

/**
 * @summary Filter chips use tags or descriptive words to filter content. They can be a good alternative to toggle
 * buttons or checkboxes.
 *
 * @tag md-filter-chip
 * @final
 * @suppress {visibility}
 *
 * @slot - The chip's label, when `label` is not set.
 * @slot icon - An optional leading icon (an `<md-icon>`, `<svg>` or `<img>`). Assigning one sets `has-icon`.
 * @slot remove-trailing-icon - The icon of the trailing remove button (default: a cross).
 * @slot selected-icon - The leading icon shown while the chip is selected (default: a check mark).
 *
 * @csspart elevation - The `<md-elevation>` that draws the container shadow of an `elevated` chip.
 * @csspart focus-ring - The `<md-focus-ring>` of the primary action, shown on keyboard focus.
 * @csspart trailing-focus-ring - The `<md-focus-ring>` of the trailing remove button.
 *
 * @cssprop --md-filter-chip-container-shape - The container's corner radius (default `--md-sys-shape-corner-small`).
 * @cssprop --md-filter-chip-icon-size - The icon's size (default `18px`).
 * @cssprop --md-filter-chip-label-text-color - The label's color (default `--md-sys-color-on-surface-variant`).
 * @cssprop --md-filter-chip-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 * @cssprop --md-filter-chip-outline-color - The outline's color (default `--md-sys-color-outline`).
 * @cssprop --md-filter-chip-selected-container-color - The container's color when selected (default
 * `--md-sys-color-secondary-container`).
 */
export class MdFilterChip extends FilterChip {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    elevatedStyles,
    trailingIconStyles,
    selectableStyles,
    styles,
  ];
}
