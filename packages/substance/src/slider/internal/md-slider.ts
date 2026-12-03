/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the class without its registration (a Substance extension: the class-only entry, re-exported by
 * `slider/class.js`); `slider/slider.js` registers it. Its JSDoc adds the tag, the CSS parts the slider renders and the
 * CSS properties Material's docs page lists.
 */

import {CSSResultOrNative} from 'lit';

import {styles as forcedColorsStyles} from './forced-colors-styles.cssresult.js';
import {Slider} from './slider.js';
import {styles} from './slider-styles.cssresult.js';

/**
 * @summary Sliders allow users to view and select a value (or range) along
 * a track.
 *
 * @description
 * Changes made with sliders are immediate, allowing the user to make slider
 * adjustments while determining a selection. Sliders shouldn’t be used to
 * adjust settings with any delay in providing user feedback. Sliders reflect
 * the current state of the settings they control.
 *
 * __Example usages:__
 * - Sliders are ideal for adjusting settings such as volume and brightness, or
 * for applying image filters.
 *
 * @tag md-slider
 * @final
 * @suppress {visibility}
 *
 * @csspart focus-ring - The focus ring of each handle.
 * @csspart elevation - The elevation (shadow) of each handle.
 * @csspart label - The text of each handle's value label (shown on interaction when `labeled` is set).
 *
 * @cssprop --md-slider-active-track-color - The active track's color (default `--md-sys-color-primary`).
 * @cssprop --md-slider-active-track-shape - The active track's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-slider-handle-color - The handle's color (default `--md-sys-color-primary`).
 * @cssprop --md-slider-handle-shape - The handle's corner radius (default `--md-sys-shape-corner-full`).
 * @cssprop --md-slider-inactive-track-color - The inactive track's color (default
 * `--md-sys-color-surface-container-highest`).
 * @cssprop --md-slider-inactive-track-shape - The inactive track's corner radius (default
 * `--md-sys-shape-corner-full`).
 */
export class MdSlider extends Slider {
  static override styles: CSSResultOrNative[] = [styles, forcedColorsStyles];
}
