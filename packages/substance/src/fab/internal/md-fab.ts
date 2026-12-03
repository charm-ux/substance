/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `fab/class.js`); `fab/fab.js` registers it. Its JSDoc adds the tag, the slot, the parts and the CSS properties
 * Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {Fab} from './fab.js';
import {styles} from './fab-styles.cssresult.js';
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
 * It’s often used on larger screens where a FAB would seem too small.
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
 * @tag md-fab
 * @final
 * @suppress {visibility}
 *
 * @slot icon - The FAB's icon (an `<md-icon>`, `<svg>` or `<img>`). It is hidden from assistive technology when the
 * FAB has a `label` or an `aria-label`.
 *
 * @csspart elevation - The `<md-elevation>` that draws the container shadow.
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 *
 * @cssprop --md-fab-container-color - The container's color (default `--md-sys-color-surface-container-high`).
 * @cssprop --md-fab-container-shape - The container's corner radius (default `--md-sys-shape-corner-large`).
 * @cssprop --md-fab-icon-color - The icon's color (default `--md-sys-color-primary`).
 * @cssprop --md-fab-icon-size - The icon's size (default `24px`).
 * @cssprop --md-fab-label-text-font - The label's font family (default `--md-sys-typescale-label-large-font`).
 * @cssprop --md-fab-large-container-shape - A large FAB's corner radius (default `--md-sys-shape-corner-extra-large`).
 * @cssprop --md-fab-large-icon-size - A large FAB's icon size (default `36px`).
 * @cssprop --md-fab-lowered-container-color - A lowered FAB's container color (default
 * `--md-sys-color-surface-container-low`).
 * @cssprop --md-fab-small-container-shape - A small FAB's corner radius (default `--md-sys-shape-corner-medium`).
 * @cssprop --md-fab-small-icon-size - A small FAB's icon size (default `24px`).
 */
export class MdFab extends Fab {
  static override styles: CSSResultOrNative[] = [
    sharedStyles,
    styles,
    forcedColors,
  ];
}
