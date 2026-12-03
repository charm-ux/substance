/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `fab/class.js`); `fab/branded-fab.js` registers it. Its JSDoc adds the tag, the slot, the parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {Fab, FabVariant} from './fab.js';
import {styles} from './fab-branded-styles.cssresult.js';
import {styles as forcedColors} from './forced-colors-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * @summary Floating action buttons (FABs) help people take primary actions.
 * They’re used to represent the most important action on a screen, such as
 * Create or Reply.
 *
 * @description
 * __Emphasis:__ High emphasis – For the primary, most important, or most common
 * action on a screen
 *
 * __Rationale:__ The FAB remains the default component for a screen’s primary
 * action. It comes in three sizes: small FAB, FAB, and large FAB. The extended
 * FAB’s wider format and text label give it more visual prominence than a  FAB.
 * It’s often used on larger screens where a FAB would seem too small. Branded
 * FABs are used to specifically call attention to branded logo icons.
 *
 * __Example usages:__
 * - FAB
 *   - Create
 *   - Compose
 * - Extended FAB
 *   - Create
 *   - Compose
 *   - New Thread
 *   - New File
 *
 * @tag md-branded-fab
 * @final
 * @suppress {visibility}
 *
 * @slot icon - The FAB's icon, usually a multi-colored logo (an `<svg>` or `<img>`). It is hidden from assistive
 * technology when the FAB has a `label` or an `aria-label`.
 *
 * @csspart elevation - The `<md-elevation>` that draws the container shadow.
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 *
 * @cssprop --md-fab-branded-container-color - The container's color (default
 * `--md-sys-color-surface-container-high`).
 * @cssprop --md-fab-branded-container-shape - The container's corner radius (default `--md-sys-shape-corner-large`).
 * @cssprop --md-fab-branded-icon-size - The icon's size (default `36px`).
 * @cssprop --md-fab-branded-label-text-font - The label's font family (default
 * `--md-sys-typescale-label-large-font`).
 */
export class MdBrandedFab extends Fab {
  /**
   * Branded FABs have no variants
   */
  declare variant: FabVariant;

  override getRenderClasses() {
    return {
      ...super.getRenderClasses(),
      'primary': false,
      'secondary': false,
      'tertiary': false,
      'small': false,
    };
  }
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    styles,
    forcedColors,
  ];
}
