/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `menu/class.js`); `menu/menu-item.js` registers it. Its JSDoc adds the tag, the slots, the part and the CSS properties
 * Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {MenuItemEl} from './menuitem/menu-item.js';
import {styles} from './menuitem/menu-item-styles.cssresult.js';

/**
 * @summary Menus display a list of choices on a temporary surface.
 *
 * @description
 * Menu items are the selectable choices within the menu. Menu items must
 * implement the `MenuItem` interface and also have the `md-menu-item`
 * attribute. Additionally menu items are list items so they must also have the
 * `md-list-item` attribute.
 *
 * Menu items can control a menu by selectively firing the `close-menu` and
 * `deselect-items` events.
 *
 * @tag md-menu-item
 * @final
 * @suppress {visibility}
 *
 * @slot - The headline, or custom content.
 * @slot overline - A line of text above the headline.
 * @slot headline - The first line of text.
 * @slot supporting-text - Supporting text lines underneath the headline.
 * @slot trailing-supporting-text - A small text snippet at the end of the item.
 * @slot start - Leading content, such as an icon.
 * @slot end - Trailing content, such as an icon (for example the arrow of a sub-menu's item).
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 * @csspart ripple - The `<md-ripple>` state layer.
 *
 * @cssprop --md-menu-item-container-color - The item's background color (default `transparent`).
 * @cssprop --md-menu-item-selected-container-color - The background color of a selected item (default
 * `--md-sys-color-secondary-container`).
 */
export class MdMenuItem extends MenuItemEl {
  static override styles: CSSResultOrNative[] = [styles];
}
