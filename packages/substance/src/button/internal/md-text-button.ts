/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `button/class.js`); `button/text-button.js` registers it. Its JSDoc adds the tag, slots, parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {styles as sharedStyles} from './shared-styles.cssresult.js';
import {TextButton} from './text-button.js';
import {styles as textStyles} from './text-styles.cssresult.js';

/**
 * @summary Buttons help people take action, such as sending an email, sharing a
 * document, or liking a comment.
 *
 * @description
 * __Emphasis:__ Low emphasis – For optional or supplementary actions with the
 * least amount of prominence
 *
 * __Rationale:__ Text buttons have less visual prominence, so should be used
 * for low emphasis actions, such as an alternative option.
 *
 * __Example usages:__
 * - Learn more
 * - View all
 * - Change account
 * - Turn on
 *
 * @tag md-text-button
 * @final
 *
 * @slot - The button's label.
 * @slot icon - An optional icon (an `<md-icon>`, `<svg>` or `<img>`), at the inline start, or at the inline end with
 * `trailing-icon`. Assigning one sets `has-icon`.
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 * @csspart ripple - The `<md-ripple>` state layer.
 *
 * @cssprop --md-text-button-label-text-color - The label's color (default `--md-sys-color-primary`).
 * @cssprop --md-text-button-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 */
export class MdTextButton extends TextButton {
  static override styles: CSSResultOrNative[] = [sharedStyles, textStyles];
}
