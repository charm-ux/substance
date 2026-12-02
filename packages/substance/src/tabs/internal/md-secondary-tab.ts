/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `tabs/class.js`); `tabs/secondary-tab.js` registers it. Its JSDoc adds the tag, the slots, the CSS parts and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {SecondaryTab} from './secondary-tab.js';
import {styles as secondaryStyles} from './secondary-tab-styles.cssresult.js';
import {styles as sharedStyles} from './tab-styles.cssresult.js';

// TODO(b/267336507): add docs
/**
 * @summary Tab allow users to display a tab within a Tabs.
 *
 * @tag md-secondary-tab
 * @final
 * @suppress {visibility}
 *
 * @slot - The tab's label.
 * @slot icon - The tab's icon (an `<md-icon>`), inline with the label.
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 * @csspart elevation - The tab's `<md-elevation>`.
 *
 * @cssprop --md-secondary-tab-container-color - The tab's background color (default `--md-sys-color-surface`).
 * @cssprop --md-secondary-tab-label-text-font - The label's font (default `--md-sys-typescale-title-small-font`).
 * @cssprop --md-secondary-tab-active-indicator-color - The active tab's indicator color (default
 * `--md-sys-color-primary`).
 * @cssprop --md-secondary-tab-icon-color - The icon's color (default `--md-sys-color-on-surface-variant`).
 * @cssprop --md-secondary-tab-container-shape - The tab's corner radius (default `--md-sys-shape-corner-none`).
 */
export class MdSecondaryTab extends SecondaryTab {
  static override styles: CSSResultOrNative[] = [sharedStyles, secondaryStyles];
}
