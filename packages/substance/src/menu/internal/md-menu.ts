/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `menu/class.js`); `menu/menu.js` registers it. Its JSDoc adds the tag, the slot and the CSS properties Material's docs
 * page lists.
 */

import {CSSResultOrNative} from 'lit';

import {Menu} from './menu.js';
import {styles} from './menu-styles.cssresult.js';

/**
 * @summary Menus display a list of choices on a temporary surface.
 *
 * @description
 * Menus appear when users interact with a button, action, or other control.
 *
 * They can be opened from a variety of elements, most commonly icon buttons,
 * buttons, and text fields.
 *
 * md-menu listens for the `close-menu` and `deselect-items` events.
 *
 * - `close-menu` closes the menu when dispatched from a child element.
 * - `deselect-items` deselects all of its immediate menu-item children.
 *
 * @example
 * ```html
 * <div style="position:relative;">
 *   <button
 *       id="anchor"
 *       @click=${() => this.menuRef.value.show()}>
 *     Click to open menu
 *   </button>
 *   <!--
 *     `has-overflow` is required when using a submenu which overflows the
 *     menu's contents.
 *
 *     Additionally, `anchor` ingests an idref which do not pass through shadow
 *     roots. You can also set `.anchorElement` to an element reference if
 *     necessary.
 *   -->
 *   <md-menu anchor="anchor" has-overflow ${ref(menuRef)}>
 *     <md-menu-item headline="This is a headline"></md-menu-item>
 *     <md-sub-menu>
 *       <md-menu-item
 *           slot="item"
 *           headline="this is a submenu item">
 *       </md-menu-item>
 *       <md-menu slot="menu">
 *         <md-menu-item headline="This is an item inside a submenu">
 *         </md-menu-item>
 *       </md-menu>
 *     </md-sub-menu>
 *   </md-menu>
 * </div>
 * ```
 *
 * @tag md-menu
 * @final
 * @suppress {visibility}
 *
 * @slot - The menu's items (`<md-menu-item>`s and `<md-sub-menu>`s) and any other content, such as `<md-divider>`s.
 *
 * @cssprop --md-menu-container-color - The menu's background color (default `--md-sys-color-surface-container`).
 * @cssprop --md-menu-container-shape - The menu's corner radius (default `--md-sys-shape-corner-extra-small`).
 */
export class MdMenu extends Menu {
  static override styles: CSSResultOrNative[] = [styles];
}
