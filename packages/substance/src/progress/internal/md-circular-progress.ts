/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `progress/class.js`); `progress/circular-progress.js` registers it. Its JSDoc adds the tag and the CSS properties
 * Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {CircularProgress} from './circular-progress.js';
import {styles} from './circular-progress-styles.cssresult.js';

/**
 * @summary Circular progress indicators display progress by animating along an
 * invisible circular track in a clockwise direction. They can be applied
 * directly to a surface, such as a button or card.
 *
 * @description
 * Progress indicators inform users about the status of ongoing processes.
 * - Determinate indicators display how long a process will take.
 * - Indeterminate indicators express an unspecified amount of wait time.
 *
 * @tag md-circular-progress
 * @final
 * @suppress {visibility}
 *
 * @cssprop --md-circular-progress-active-indicator-color - The active indicator's color (default
 * `--md-sys-color-primary`).
 * @cssprop --md-circular-progress-active-indicator-width - The active indicator's width, a unit-less percentage of the
 * size (default `10`).
 * @cssprop --md-circular-progress-size - The indicator's width and height (default `48px`).
 */
export class MdCircularProgress extends CircularProgress {
  static override styles: CSSResultOrNative[] = [styles];
}
