/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry); `./elevation.js`
 * registers it. JSDoc documents the CSS properties Material's docs page lists.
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
 *
 * @cssprop --md-elevation-level - The elevation level, 0 to 5.
 * @cssprop --md-elevation-shadow-color - The shadow color.
 */
export class MdElevation extends Elevation {
  static override styles: CSSResultOrNative[] = [styles];
}
