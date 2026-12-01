/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `chips/class.js`); `chips/assist-chip.js` registers it. Its JSDoc replaces @material/web's "TODO: add docs" with a
 * summary, the tag, and the slots, parts and CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {AssistChip} from './assist-chip.js';
import {styles} from './assist-styles.cssresult.js';
import {styles as elevatedStyles} from './elevated-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * @summary Assist chips represent smart or automated actions that can span multiple apps, such as opening a
 * calendar event from the home screen.
 *
 * @tag md-assist-chip
 * @final
 * @suppress {visibility}
 *
 * @slot - The chip's label, when `label` is not set.
 * @slot icon - An optional leading icon (an `<md-icon>`, `<svg>` or `<img>`). Assigning one sets `has-icon`.
 *
 * @csspart elevation - The `<md-elevation>` that draws the container shadow of an `elevated` chip.
 * @csspart focus-ring - The `<md-focus-ring>` of the primary action, shown on keyboard focus.
 *
 * @cssprop --md-assist-chip-container-shape - The container's corner radius (default `--md-sys-shape-corner-small`).
 * @cssprop --md-assist-chip-icon-size - The icon's size (default `18px`).
 * @cssprop --md-assist-chip-label-text-color - The label's color (default `--md-sys-color-on-surface`).
 * @cssprop --md-assist-chip-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 * @cssprop --md-assist-chip-outline-color - The outline's color (default `--md-sys-color-outline`).
 */
export class MdAssistChip extends AssistChip {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    elevatedStyles,
    styles,
  ];
}
