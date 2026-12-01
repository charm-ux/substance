/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `button/class.js`); `button/filled-tonal-button.js` registers it. Its JSDoc adds the tag, slots, parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {FilledTonalButton} from './filled-tonal-button.js';
import {styles as tonalStyles} from './filled-tonal-styles.cssresult.js';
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
 * __Rationale:__ Filled tonal buttons have a lighter background color and
 * darker label color, making them less visually prominent than a regular,
 * filled button. They’re still used for final or unblocking actions in a flow,
 * but do so with less emphasis.
 *
 * __Example usages:__
 * - Save
 * - Confirm
 * - Done
 *
 * @tag md-filled-tonal-button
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
 * @cssprop --md-filled-tonal-button-container-color - The container's color (default `--md-sys-color-secondary-container`).
 * @cssprop --md-filled-tonal-button-container-shape - The container's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-filled-tonal-button-label-text-color - The label's color (default `--md-sys-color-on-secondary-container`).
 * @cssprop --md-filled-tonal-button-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 */
export class MdFilledTonalButton extends FilledTonalButton {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    sharedElevationStyles,
    tonalStyles,
  ];
}
