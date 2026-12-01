/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `button/class.js`); `button/filled-button.js` registers it. Its JSDoc adds the tag, slots, parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {FilledButton} from './filled-button.js';
import {styles as filledStyles} from './filled-styles.cssresult.js';
import {styles as sharedElevationStyles} from './shared-elevation-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * @summary Buttons help people take action, such as sending an email, sharing a
 * document, or liking a comment.
 *
 * @description
 * __Emphasis:__ High emphasis – For the primary, most important, or most common
 * action on a screen
 *
 * __Rationale:__ The filled button’s contrasting surface color makes it the
 * most prominent button after the FAB. It’s used for final or unblocking
 * actions in a flow.
 *
 * __Example usages:__
 * - Save
 * - Confirm
 * - Done
 *
 * @tag md-filled-button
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
 * @cssprop --md-filled-button-container-color - The container's color (default `--md-sys-color-primary`).
 * @cssprop --md-filled-button-container-shape - The container's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-filled-button-label-text-color - The label's color (default `--md-sys-color-on-primary`).
 * @cssprop --md-filled-button-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 */
export class MdFilledButton extends FilledButton {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    sharedElevationStyles,
    filledStyles,
  ];
}
