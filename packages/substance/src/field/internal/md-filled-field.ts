/**
 * @license
 * Copyright 2021 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `field/class.js`); `field/filled-field.js` registers it. Its JSDoc adds the tag, slots and the main CSS properties
 * (Material has no docs page for the field; its manifest description is kept first).
 */

import {CSSResultOrNative} from 'lit';

import {FilledField} from './filled-field.js';
import {styles as filledStyles} from './filled-styles.cssresult.js';
import {styles as sharedStyles} from './shared-styles.cssresult.js';

/**
 * TODO(b/228525797): add docs
 *
 * @summary The filled container, label and supporting text that `md-filled-text-field` and `md-filled-select` are built
 * on. It draws no control of its own: the content in its default slot is the control.
 *
 * @tag md-filled-field
 * @final
 * @suppress {visibility}
 *
 * @slot - The field's content, usually an `<input>`, `<textarea>` or the select's value.
 * @slot start - Leading content, such as an icon; set `has-start` to make room for it.
 * @slot end - Trailing content, such as an icon; set `has-end` to make room for it.
 * @slot container - Content drawn inside the container, behind the field's content.
 * @slot aria-describedby - Elements that receive the supporting or error text and the counter, rendered into them and
 * hidden, for the content's `aria-describedby` to reference.
 *
 * @cssprop --md-filled-field-container-shape - The container's corner radius (default `--md-sys-shape-corner-extra-small` on the top corners, `--md-sys-shape-corner-none` on the bottom ones).
 * @cssprop --md-filled-field-container-color - The container's color (default `--md-sys-color-surface-container-highest`).
 * @cssprop --md-filled-field-active-indicator-color - The active indicator's color at rest (default
 * `--md-sys-color-on-surface-variant`).
 * @cssprop --md-filled-field-focus-active-indicator-color - The active indicator's color while focused (default
 * `--md-sys-color-primary`).
 * @cssprop --md-filled-field-label-text-color - The label's color at rest (default `--md-sys-color-on-surface-variant`).
 * @cssprop --md-filled-field-label-text-font - The label's font family (default `--md-sys-typescale-body-large-font`).
 * @cssprop --md-filled-field-supporting-text-color - The supporting text's color (default
 * `--md-sys-color-on-surface-variant`).
 */
export class MdFilledField extends FilledField {
  static override styles: CSSResultOrNative[] = [sharedStyles, filledStyles];
}
