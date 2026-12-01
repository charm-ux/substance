/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `button/class.js`); `button/elevated-button.js` registers it. Its JSDoc adds the tag, slots, parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {ElevatedButton} from './elevated-button.js';
import {styles as elevatedStyles} from './elevated-styles.cssresult.js';
import {styles as sharedElevationStyles} from './shared-elevation-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * @summary Buttons help people take action, such as sending an email, sharing a
 * document, or liking a comment.
 *
 * @description
 * __Emphasis:__ Medium emphasis – For important actions that don’t distract
 * from other onscreen elements.
 *
 * __Rationale:__ Elevated buttons are essentially filled buttons with a lighter
 * background color and a shadow. To prevent shadow creep, only use them when
 * absolutely necessary, such as when the button requires visual separation from
 * a patterned background.
 *
 * __Example usages:__
 * - Reply
 * - View all
 * - Add to cart
 * - Take out of trash
 *
 * @tag md-elevated-button
 * @final
 *
 * @slot - The button's label.
 * @slot icon - An optional icon (an `<md-icon>`, `<svg>` or `<img>`), at the inline start, or at the inline end with
 * `trailing-icon`. Assigning one sets `has-icon`.
 *
 * @csspart elevation - The `<md-elevation>` that draws the container shadow.
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 * @csspart ripple - The `<md-ripple>` state layer.
 *
 * @cssprop --md-elevated-button-container-color - The container's color (default `--md-sys-color-surface-container-low`).
 * @cssprop --md-elevated-button-container-shape - The container's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-elevated-button-label-text-color - The label's color (default `--md-sys-color-primary`).
 * @cssprop --md-elevated-button-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 */
export class MdElevatedButton extends ElevatedButton {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    sharedElevationStyles,
    elevatedStyles,
  ];
}
