/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `progress/class.js`); `progress/linear-progress.js` registers it. Its JSDoc adds the tag and the CSS properties
 * Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {LinearProgress} from './linear-progress.js';
import {styles} from './linear-progress-styles.cssresult.js';

/**
 * @summary Linear progress indicators display progress by animating along the
 * length of a fixed, visible track.
 *
 * @description
 * Progress indicators inform users about the status of ongoing processes.
 * - Determinate indicators display how long a process will take.
 * - Indeterminate indicators express an unspecified amount of wait time.
 *
 * @tag md-linear-progress
 * @final
 * @suppress {visibility}
 *
 * @cssprop --md-linear-progress-active-indicator-color - The active indicator's color (default
 * `--md-sys-color-primary`).
 * @cssprop --md-linear-progress-active-indicator-height - The active indicator's height (default `4px`).
 * @cssprop --md-linear-progress-track-color - The track's color (default `--md-sys-color-surface-container-highest`).
 * @cssprop --md-linear-progress-track-height - The track's height (default `4px`).
 * @cssprop --md-linear-progress-track-shape - The track's corner radius (default `--md-sys-shape-corner-none`).
 */
export class MdLinearProgress extends LinearProgress {
  static override styles: CSSResultOrNative[] = [styles];
}
