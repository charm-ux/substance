/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: extends Substance's element base (core's CharmElement) instead of LitElement.
 */

import { property } from 'lit/decorators.js';
import { SubstanceElement } from '../../internal/substance-element.js';

/**
 * A divider component.
 */
export class Divider extends SubstanceElement {
  /**
   * Indents the divider with equal padding on both sides.
   */
  @property({ type: Boolean, reflect: true }) inset = false;

  /**
   * Indents the divider with padding on the leading side.
   */
  @property({ type: Boolean, reflect: true, attribute: 'inset-start' })
  insetStart = false;

  /**
   * Indents the divider with padding on the trailing side.
   */
  @property({ type: Boolean, reflect: true, attribute: 'inset-end' })
  insetEnd = false;
}
