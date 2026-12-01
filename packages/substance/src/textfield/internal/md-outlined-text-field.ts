/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `textfield/class.js`); `textfield/outlined-text-field.js` registers it. Its JSDoc adds the tag, the slots and the CSS
 * properties Material's docs page lists (Material's manifest description is kept first).
 */

import '../../field/outlined-field.js';

import {CSSResultOrNative} from 'lit';
import {literal} from 'lit/static-html.js';

import {styles as outlinedStyles} from './outlined-styles.cssresult.js';
import {OutlinedTextField} from './outlined-text-field.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * TODO(b/228525797): Add docs
 *
 * @summary Text fields let users enter text into a UI. The outlined text field has an outline around its container.
 *
 * @tag md-outlined-text-field
 * @final
 * @suppress {visibility}
 *
 * @slot leading-icon - An icon before the input, such as a search icon.
 * @slot trailing-icon - An icon or icon button after the input, such as a clear button or an error icon.
 *
 * @cssprop --md-outlined-text-field-container-shape - The container's corner radius (default
 * `--md-sys-shape-corner-extra-small`).
 * @cssprop --md-outlined-text-field-focus-outline-color - The outline's color while focused (default
 * `--md-sys-color-primary`).
 * @cssprop --md-outlined-text-field-input-text-font - The input text's font family (default
 * `--md-sys-typescale-body-large-font`).
 * @cssprop --md-outlined-text-field-label-text-font - The label's font family (default
 * `--md-sys-typescale-body-large-font`).
 */
export class MdOutlinedTextField extends OutlinedTextField {
  static override styles: CSSResultOrNative[] = [sharedStyles, outlinedStyles];

  protected override readonly fieldTag = literal`md-outlined-field`;
}
