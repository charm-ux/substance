/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `tabs/class.js`); `tabs/tabs.js` registers it. Its JSDoc adds the tag, the slot and the CSS part.
 */

import {CSSResultOrNative} from 'lit';

import {Tabs} from './tabs.js';
import {styles} from './tabs-styles.cssresult.js';

// TODO(b/267336507): add docs
/**
 * @summary Tabs displays a list of selectable tabs.
 *
 * @tag md-tabs
 * @final
 * @suppress {visibility}
 *
 * @slot - The tabs (`<md-primary-tab>`s or `<md-secondary-tab>`s); use the same type of tab in a tab bar.
 *
 * @csspart divider - The `<md-divider>` drawn under the tabs.
 */
export class MdTabs extends Tabs {
  static override styles: CSSResultOrNative[] = [styles];
}
