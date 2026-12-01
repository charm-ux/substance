/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry); `./elevation.js`
 * registers it.
 */

import type { CSSResultOrNative } from 'lit';

import { Elevation } from './internal/elevation.js';
import { styles } from './internal/elevation-styles.cssresult.js';

/**
 * The `<md-elevation>` custom element with default styles.
 *
 * Elevation is the relative distance between two surfaces along the z-axis.
 *
 * @tag md-elevation
 * @final
 */
export class MdElevation extends Elevation {
  static override styles: CSSResultOrNative[] = [styles];
}
