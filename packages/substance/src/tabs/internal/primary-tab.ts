/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {property} from 'lit/decorators.js';

import {Tab} from './tab.js';

/**
 * A primary tab component.
 */
export class PrimaryTab extends Tab {
  /**
   * Whether or not the icon renders inline with label or stacked vertically.
   */
  @property({type: Boolean, attribute: 'inline-icon'}) inlineIcon = false;

  protected override getContentClasses() {
    return {
      ...super.getContentClasses(),
      'stacked': !this.inlineIcon,
    };
  }
}
