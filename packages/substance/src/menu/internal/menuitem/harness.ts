/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

import {LitElement} from 'lit';

import {ListItemHarness} from '../../../list/internal/listitem/harness.js';
import {MenuItem} from '../controllers/menuItemController.js';

/**
 * Test harness for menu item.
 */
export class MenuItemHarness extends ListItemHarness<MenuItem & LitElement> {}
