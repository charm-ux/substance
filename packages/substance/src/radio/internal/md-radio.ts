/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `radio/class.js`); `radio/radio.js` registers it. Its JSDoc adds the tag and the CSS properties Material's docs page
 * lists.
 */

import {CSSResultOrNative} from 'lit';

import {Radio} from './radio.js';
import {styles} from './radio-styles.cssresult.js';

/**
 * @summary Radio buttons allow users to select one option from a set.
 *
 * @description
 * Radio buttons are the recommended way to allow users to make a single
 * selection from a list of options.
 *
 * Only one radio button can be selected at a time.
 *
 * Use radio buttons to:
 * - Select a single option from a set
 * - Expose all available options
 *
 * @tag md-radio
 * @final
 *
 * @cssprop --md-radio-icon-color - The unselected icon color (default `--md-sys-color-on-surface-variant`).
 * @cssprop --md-radio-icon-size - The icon size (default `20px`).
 * @cssprop --md-radio-selected-icon-color - The selected icon color (default `--md-sys-color-primary`).
 */
export class MdRadio extends Radio {
  static override styles: CSSResultOrNative[] = [styles];
}
