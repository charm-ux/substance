/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `dialog/class.js`); `dialog/dialog.js` registers it. Its JSDoc adds the tag, the slots the dialog renders and the CSS
 * properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {Dialog} from './dialog.js';
import {styles} from './dialog-styles.cssresult.js';

/**
 * @summary Dialogs can require an action, communicate information, or help
 * users accomplish a task. There are two types of dialogs: basic and
 * full-screen.
 *
 * @description
 * A dialog is a modal window that appears in front of app content to provide
 * critical information or ask for a decision. Dialogs disable all app
 * functionality when they appear, and remain on screen until confirmed,
 * dismissed, or a required action has been taken.
 *
 * Dialogs are purposefully interruptive, so they should be used sparingly.
 * A less disruptive alternative is to use a menu, which provides options
 * without interrupting a user’s experience.
 *
 * On mobile devices only, complex dialogs should be displayed fullscreen.
 *
 * __Example usages:__
 * - Common use cases for basic dialogs include alerts, quick selection, and
 * confirmation.
 * - More complex dialogs may contain actions that require a series of tasks
 * to complete. One example is creating a calendar entry with the event title,
 * date, location, and time.
 *
 * @tag md-dialog
 * @final
 * @suppress {visibility}
 *
 * @slot headline - The dialog's headline.
 * @slot content - The dialog's supporting content; a `<form method="dialog">` here closes the dialog when submitted.
 * @slot actions - The dialog's action buttons.
 * @slot icon - An optional icon shown above the headline.
 *
 * @cssprop --md-dialog-container-color - The dialog's container color (default
 * `--md-sys-color-surface-container-high`).
 * @cssprop --md-dialog-headline-color - The headline's text color (default `--md-sys-color-on-surface`).
 * @cssprop --md-dialog-headline-font - The headline's font family (default `--md-sys-typescale-headline-small-font`).
 * @cssprop --md-dialog-supporting-text-color - The content's text color (default
 * `--md-sys-color-on-surface-variant`).
 * @cssprop --md-dialog-supporting-text-font - The content's font family (default
 * `--md-sys-typescale-body-medium-font`).
 */
export class MdDialog extends Dialog {
  static override styles: CSSResultOrNative[] = [styles];
}
