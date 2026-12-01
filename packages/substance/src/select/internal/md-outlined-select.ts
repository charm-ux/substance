/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `select/class.js`); `select/outlined-select.js` registers it. Its JSDoc adds the tag, the slots, the parts and the CSS
 * properties Material's docs page lists. The select's `exportparts="focus-ring: menu-focus-ring"` on its menu
 * exports nothing, since `md-menu` has no `focus-ring` part, so `menu-focus-ring` is not documented as a part.
 */

import {CSSResultOrNative} from 'lit';

import {OutlinedSelect} from './outlined-select.js';
import {styles} from './outlined-select-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * @summary
 * Select menus display a list of choices on temporary surfaces and display the
 * currently selected menu item above the menu.
 *
 * @description
 * The select component allows users to choose a value from a fixed list of
 * available options. Composed of an interactive anchor button and a menu, it is
 * analogous to the native HTML `<select>` element. This is the "outlined"
 * variant.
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
 * @tag md-outlined-select
 * @final
 * @suppress {visibility}
 *
 * @slot - The `<md-select-option>` elements to choose from.
 * @slot leading-icon - An optional leading icon; set `has-leading-icon` to make room for it before the first render.
 * @slot trailing-icon - Replaces the default trailing arrow icon.
 *
 * @csspart field - The `<md-outlined-field>` the select renders.
 * @csspart menu - The `<md-menu>` that holds the options.
 *
 * @cssprop --md-outlined-select-text-field-outline-color - The field's outline color (default `--md-sys-color-outline`).
 * @cssprop --md-outlined-select-text-field-container-shape - The field's corner radius (default
 * `--md-sys-shape-corner-extra-small`).
 * @cssprop --md-outlined-select-text-field-input-text-color - The selected option's text color (default
 * `--md-sys-color-on-surface`).
 * @cssprop --md-outlined-select-text-field-input-text-font - The selected option's font family (default
 * `--md-sys-typescale-body-large-font`).
 */
export class MdOutlinedSelect extends OutlinedSelect {
  static override styles: CSSResultOrNative[] = [sharedStyles, styles];
}
