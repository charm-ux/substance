/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `list/class.js`); `list/list-item.js` registers it. Its JSDoc adds the tag, the slots, the parts and the CSS properties
 * Material's docs page lists, and its example's supporting text is not an email address. It names its superclass
 * `ListItemEl` rather than importing it as `ListItem`, so the manifest analyzer resolves the inherited members.
 */

import {CSSResultOrNative} from 'lit';

import {ListItemEl} from './listitem/list-item.js';
import {styles} from './listitem/list-item-styles.cssresult.js';

/**
 * @summary
 * Lists are continuous, vertical indexes of text or images. Items are placed
 * inside the list.
 *
 * @description
 * Lists consist of one or more list items, and can contain actions represented
 * by icons and text. List items come in three sizes: one-line, two-line, and
 * three-line.
 *
 * __Takeaways:__
 *
 * - Lists should be sorted in logical ways that make content easy to scan, such
 *   as alphabetical, numerical, chronological, or by user preference.
 * - Lists present content in a way that makes it easy to identify a specific
 *   item in a collection and act on it.
 * - Lists should present icons, text, and actions in a consistent format.
 *
 * Acceptable slot child variants are:
 *
 * - `img[slot=end]`
 * - `img[slot=start]`
 *
 *  @example
 * ```html
 * <md-list-item
 *     headline="User Name"
 *     supportingText="Signed in">
 *   <md-icon slot="start">account_circle</md-icon>
 *   <md-icon slot="end">check</md-icon>
 * </md-list-item>
 * ```
 *
 * @tag md-list-item
 * @final
 * @suppress {visibility}
 *
 * @slot - The headline, or custom content.
 * @slot overline - A line of text above the headline.
 * @slot headline - The first line of text.
 * @slot supporting-text - Supporting text lines underneath the headline.
 * @slot trailing-supporting-text - A small text snippet at the end of the item.
 * @slot start - Leading content, such as an icon, avatar, image or checkbox.
 * @slot end - Trailing content, such as an icon or a button.
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus (items of type `button` or `link` only).
 * @csspart ripple - The `<md-ripple>` state layer (items of type `button` or `link` only).
 *
 * @cssprop --md-list-item-label-text-color - The headline's color (default `--md-sys-color-on-surface`).
 * @cssprop --md-list-item-label-text-font - The headline's font family (default `--md-sys-typescale-body-large-font`).
 * @cssprop --md-list-item-supporting-text-color - The supporting text's color (default
 * `--md-sys-color-on-surface-variant`).
 * @cssprop --md-list-item-supporting-text-font - The supporting text's font family (default
 * `--md-sys-typescale-body-medium-font`).
 * @cssprop --md-list-item-trailing-supporting-text-color - The trailing supporting text's color (default
 * `--md-sys-color-on-surface-variant`).
 * @cssprop --md-list-item-trailing-supporting-text-font - The trailing supporting text's font family (default
 * `--md-sys-typescale-label-small-font`).
 * @cssprop --md-list-item-leading-icon-color - The color of the `start` slot's content (default
 * `--md-sys-color-on-surface-variant`).
 * @cssprop --md-list-item-trailing-icon-color - The color of the `end` slot's content (default
 * `--md-sys-color-on-surface-variant`).
 */
export class MdListItem extends ListItemEl {
  static override styles: CSSResultOrNative[] = [styles];
}
