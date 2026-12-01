/**
 * @license
 * Copyright 2018 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `checkbox/class.js`); `checkbox/checkbox.js` registers it. Its JSDoc adds the tag and the CSS properties Material's
 * docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {Checkbox} from './checkbox.js';
import {styles} from './checkbox-styles.cssresult.js';

/**
 * @summary Checkboxes allow users to select one or more items from a set.
 * Checkboxes can turn an option on or off.
 *
 * @description
 * Use checkboxes to:
 * - Select one or more options from a list
 * - Present a list containing sub-selections
 * - Turn an item on or off in a desktop environment
 *
 * @tag md-checkbox
 * @final
 *
 * @cssprop --md-checkbox-container-shape - The container's corner radius (default `2px`).
 * @cssprop --md-checkbox-outline-color - The outline color when unselected (default
 * `--md-sys-color-on-surface-variant`).
 * @cssprop --md-checkbox-selected-container-color - The container color when selected (default
 * `--md-sys-color-primary`).
 * @cssprop --md-checkbox-selected-icon-color - The check mark color when selected (default `--md-sys-color-on-primary`).
 */
export class MdCheckbox extends Checkbox {
  static override styles: CSSResultOrNative[] = [styles];
}
