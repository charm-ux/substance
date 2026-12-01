/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `switch/class.js`); `switch/switch.js` registers it. Its JSDoc adds the tag, the two icon slots the switch renders
 * and the CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {Switch} from './switch.js';
import {styles} from './switch-styles.cssresult.js';

/**
 * @summary Switches toggle the state of a single item on or off.
 *
 * @description
 * There's one type of switch in Material. Use this selection control when the
 * user needs to toggle a single item on or off.
 *
 * @tag md-switch
 * @final
 * @suppress {visibility}
 *
 * @slot on-icon - The icon shown in the handle when the switch is selected and `icons` or `show-only-selected-icon`
 * is set (default: a check mark).
 * @slot off-icon - The icon shown in the handle when the switch is not selected and `icons` is set without
 * `show-only-selected-icon` (default: a cross).
 *
 * @cssprop --md-switch-handle-color - The handle color when unselected (default `--md-sys-color-outline`).
 * @cssprop --md-switch-handle-shape - The handle's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-switch-selected-handle-color - The handle color when selected (default `--md-sys-color-on-primary`).
 * @cssprop --md-switch-selected-track-color - The track color when selected (default `--md-sys-color-primary`).
 * @cssprop --md-switch-track-color - The track color when unselected (default
 * `--md-sys-color-surface-container-highest`).
 * @cssprop --md-switch-track-shape - The track's corner radius (default `--md-sys-shape-corner-full`).
 */
export class MdSwitch extends Switch {
  static override styles: CSSResultOrNative[] = [styles];
}
