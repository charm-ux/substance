/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: extends Substance's element base (core's CharmElement) instead of LitElement.
 */

import {html} from 'lit';

import {SubstanceElement} from '../../internal/substance-element.js';

/**
 * A component for elevation.
 */
export class Elevation extends SubstanceElement {
  override connectedCallback() {
    super.connectedCallback();
    // Needed for VoiceOver, which will create a "group" if the element is a
    // sibling to other content.
    this.setAttribute('aria-hidden', 'true');
  }

  protected override render() {
    return html`<span class="shadow"></span>`;
  }
}
