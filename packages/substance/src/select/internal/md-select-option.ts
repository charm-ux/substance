/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `select/class.js`); `select/select-option.js` registers it. Its JSDoc adds the tag, the slots and the parts.
 */

import {CSSResultOrNative} from 'lit';

import {styles} from '../../menu/internal/menuitem/menu-item-styles.cssresult.js';

import {SelectOptionEl} from './selectoption/select-option.js';

/**
 * @summary
 * Select menus display a list of choices on temporary surfaces and display the
 * currently selected menu item above the menu.
 *
 * @description
 * The select component allows users to choose a value from a fixed list of
 * available options. Composed of an interactive anchor button and a menu, it is
 * analogous to the native HTML `<select>` element. This is the option that
 * can be placed inside of an md-select.
 *
 * This component is a subclass of `md-menu-item` and can accept the same slots,
 * properties, and events as `md-menu-item`.
 *
 * @example
 * ```html
 * <md-outlined-select label="fruits">
 *   <!-- An empty selected option will give select an "un-filled" state -->
 *   <md-select-option selected></md-select-option>
 *   <md-select-option value="apple" headline="Apple"></md-select-option>
 *   <md-select-option value="banana" headline="Banana"></md-select-option>
 *   <md-select-option value="kiwi" headline="Kiwi"></md-select-option>
 *   <md-select-option value="orange" headline="Orange"></md-select-option>
 *   <md-select-option value="tomato" headline="Tomato"></md-select-option>
 * </md-outlined-select>
 * ```
 *
 * @tag md-select-option
 * @final
 * @suppress {visibility}
 *
 * @slot - The headline, or custom content.
 * @slot overline - A line of text above the headline.
 * @slot headline - The first line of text; the option's display and typeahead text by default.
 * @slot supporting-text - Supporting text lines underneath the headline.
 * @slot trailing-supporting-text - A small text snippet at the end of the option.
 * @slot start - Leading content, such as an icon.
 * @slot end - Trailing content, such as an icon.
 *
 * @csspart focus-ring - The `<md-focus-ring>` shown on keyboard focus.
 * @csspart ripple - The `<md-ripple>` state layer.
 */
export class MdSelectOption extends SelectOptionEl {
  static override styles: CSSResultOrNative[] = [styles];
}
