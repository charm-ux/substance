/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `button/class.js`); `button/outlined-button.js` registers it. Its JSDoc adds the tag, slots, parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {OutlinedButton} from './outlined-button.js';
import {styles as outlinedStyles} from './outlined-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * @summary Buttons help people take action, such as sending an email, sharing a
 * document, or liking a comment.
 *
 * @description
 * __Emphasis:__ Medium emphasis – For important actions that don’t distract
 * from other onscreen elements.
 *
 * __Rationale:__ Use an outlined button for actions that need attention but
 * aren’t the primary action, such as “See all” or “Add to cart.” This is also
 * the button to use for giving someone the opportunity to change their mind or
 * escape a flow.
 *
 * __Example usages:__
 * - Reply
 * - View all
 * - Add to cart
 * - Take out of trash
 *
 * @tag md-outlined-button
 * @final
 *
 * @slot - The button's label.
 * @slot icon - An optional icon (an `<md-icon>`, `<svg>` or `<img>`), at the inline start, or at the inline end with
 * `trailing-icon`. Assigning one sets `has-icon`.
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 * @csspart ripple - The `<md-ripple>` state layer.
 *
 * @cssprop --md-outlined-button-container-shape - The container's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-outlined-button-label-text-color - The label's color (default `--md-sys-color-primary`).
 * @cssprop --md-outlined-button-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 * @cssprop --md-outlined-button-outline-color - The outline's color (default `--md-sys-color-outline`).
 */
export class MdOutlinedButton extends OutlinedButton {
  static override styles: CSSResultOrNative[] = [sharedStyles, outlinedStyles];
}
