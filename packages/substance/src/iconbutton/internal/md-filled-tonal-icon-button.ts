/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `iconbutton/class.js`); `iconbutton/filled-tonal-icon-button.js` registers it. Its JSDoc adds the tag, slots, the
 * focus ring part and the CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {IconButton} from './icon-button.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';
import {styles} from './filled-tonal-styles.cssresult.js';

/**
 * @summary Icon buttons help people take supplementary actions with a single
 * tap.
 *
 * @description
 * __Emphasis:__ Low emphasis – For optional or supplementary actions with the
 * least amount of prominence.
 *
 * __Rationale:__ The most compact and unobtrusive type of button, icon buttons
 * are used for optional supplementary actions such as "Bookmark" or "Star."
 *
 * __Example usages:__
 * - Add to Favorites
 * - Print
 *
 * @tag md-filled-tonal-icon-button
 * @final
 * @suppress {visibility}
 *
 * @slot - The icon (an `<md-icon>`, `<svg>` or `<img>`), shown when the button is not selected, and when it is
 * selected if no `selected` icon is given.
 * @slot selected - The icon shown when a `toggle` button is selected.
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 *
 * @cssprop --md-filled-tonal-icon-button-container-height - The container's height (default `40px`).
 * @cssprop --md-filled-tonal-icon-button-container-shape - The container's corner radius
 * (default `--md-sys-shape-corner-full`).
 * @cssprop --md-filled-tonal-icon-button-container-width - The container's width (default `40px`).
 * @cssprop --md-filled-tonal-icon-button-icon-size - The icon's size (default `24px`).
 * @cssprop --md-filled-tonal-icon-button-selected-container-color - The container's color when selected
 * (default `--md-sys-color-secondary-container`).
 */
export class MdFilledTonalIconButton extends IconButton {
  static override styles: CSSResultOrNative[] = [sharedStyles, styles];

  protected override getRenderClasses() {
    return {
      ...super.getRenderClasses(),
      'filled-tonal': true,
      'toggle-filled-tonal': this.toggle,
    };
  }
}
