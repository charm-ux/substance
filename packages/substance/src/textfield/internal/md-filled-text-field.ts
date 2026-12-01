/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `textfield/class.js`); `textfield/filled-text-field.js` registers it. Its JSDoc adds the tag, the slots and the CSS
 * properties Material's docs page lists (Material's manifest description is kept first).
 */

import '../../field/filled-field.js';

import {CSSResultOrNative} from 'lit';
import {literal} from 'lit/static-html.js';

import {styles as filledStyles} from './filled-styles.cssresult.js';
import {FilledTextField} from './filled-text-field.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * TODO(b/228525797): Add docs
 *
 * @summary Text fields let users enter text into a UI. The filled text field has a filled container and an active
 * indicator below it.
 *
 * @tag md-filled-text-field
 * @final
 * @suppress {visibility}
 *
 * @slot leading-icon - An icon before the input, such as a search icon.
 * @slot trailing-icon - An icon or icon button after the input, such as a clear button or an error icon.
 *
 * @cssprop --md-filled-text-field-container-shape - The container's corner radius (default
 * `--md-sys-shape-corner-extra-small` on the top corners).
 * @cssprop --md-filled-text-field-container-color - The container's color (default
 * `--md-sys-color-surface-container-highest`).
 * @cssprop --md-filled-text-field-focus-active-indicator-color - The active indicator's color while focused (default
 * `--md-sys-color-primary`).
 * @cssprop --md-filled-text-field-input-text-font - The input text's font family (default
 * `--md-sys-typescale-body-large-font`).
 * @cssprop --md-filled-text-field-label-text-font - The label's font family (default
 * `--md-sys-typescale-body-large-font`).
 */
export class MdFilledTextField extends FilledTextField {
  static override styles: CSSResultOrNative[] = [sharedStyles, filledStyles];

  protected override readonly fieldTag = literal`md-filled-field`;
}
