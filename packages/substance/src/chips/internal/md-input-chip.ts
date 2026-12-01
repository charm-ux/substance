/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `chips/class.js`); `chips/input-chip.js` registers it. Its JSDoc replaces @material/web's "TODO: add docs" with a
 * summary, the tag, and the slots, parts and CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {InputChip} from './input-chip.js';
import {styles} from './input-styles.cssresult.js';
import {styles as selectableStyles} from './selectable-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';
import {styles as trailingIconStyles} from './trailing-icon-styles.cssresult.js';

/**
 * @summary Input chips represent discrete pieces of information entered by a user, such as Gmail contacts or filter
 * options within a search field.
 *
 * @tag md-input-chip
 * @final
 * @suppress {visibility}
 *
 * @slot - The chip's label, when `label` is not set.
 * @slot icon - An optional leading icon (an `<md-icon>`, `<svg>` or `<img>`). Assigning one sets `has-icon`.
 * @slot remove-trailing-icon - The icon of the trailing remove button (default: a cross).
 *
 * @csspart focus-ring - The `<md-focus-ring>` of the primary action, shown on keyboard focus.
 * @csspart trailing-focus-ring - The `<md-focus-ring>` of the trailing remove button.
 *
 * @cssprop --md-input-chip-container-shape - The container's corner radius (default `--md-sys-shape-corner-small`; with
 * `avatar`, half the container height).
 * @cssprop --md-input-chip-icon-size - The icon's size (default `18px`).
 * @cssprop --md-input-chip-label-text-color - The label's color (default `--md-sys-color-on-surface-variant`).
 * @cssprop --md-input-chip-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 * @cssprop --md-input-chip-outline-color - The outline's color (default `--md-sys-color-outline`).
 */
export class MdInputChip extends InputChip {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    trailingIconStyles,
    selectableStyles,
    styles,
  ];
}
