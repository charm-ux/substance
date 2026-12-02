/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the catalog's src/components/theme-changer.ts with its hct-slider.ts and the colour handling of
 * src/utils/theme.ts and src/pages/global.ts. Until Substance has them, stand-ins replace three Material components:
 * native range inputs for md-slider, a native radio group styled as outlined segmented buttons for the labs segmented
 * button set (not part of Substance), and a native button with Substance's ripple and focus ring for the copy button
 * (md-icon-button). A change saves the source colour, the mode and both generated schemes through the page's head script
 * (src/theme.ts), which applies them to the page and its example frames; there are no change events.
 */
import { LitElement, css, html, type PropertyValues } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { styleMap } from 'lit/directives/style-map.js';
import { DEFAULT_SEED, hctFromHex, hexFromHct, themeDeclarations, themeFromSourceColor } from './color.js';
import { themeApi, type ColorMode } from './theme.js';

type SliderType = 'hue' | 'chroma' | 'tone';
const RANGES: Record<SliderType, [number, number]> = { hue: [0, 360], chroma: [0, 150], tone: [0, 100] };
const MODES: [ColorMode, string][] = [
  ['dark', 'dark_mode'],
  ['auto', 'brightness_medium'],
  ['light', 'light_mode'],
];

@customElement('docs-theme-changer')
export class ThemeChanger extends LitElement {
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };

  @state() selectedColorMode: ColorMode = 'auto';
  @state() hexColor = DEFAULT_SEED;
  @state() hue = 0;
  @state() chroma = 0;
  @state() tone = 0;
  @state() private copied = false;

  @query('#color-input') private inputEl!: HTMLInputElement;

  override render() {
    return html`
      <div id="head-wrapper">
        <h2>Theme Controls</h2>
        <button
          type="button"
          class="icon-button"
          title="Copy current theme to clipboard"
          aria-label="Copy current theme"
          @click=${this.onCopy}>
          <md-ripple></md-ripple><md-focus-ring></md-focus-ring>
          <md-icon>${this.copied ? 'check' : 'content_copy'}</md-icon>
        </button>
      </div>
      ${this.renderHexPicker()} ${this.renderHctPicker()} ${this.renderColorModePicker()}
    `;
  }

  private renderHexPicker() {
    return html`<div>
      <label id="hex" for="color-input">
        <span class="label">Hex Source Color</span>
        <span class="input-wrapper">
          <div class="overflow">
            <input id="color-input" @input=${this.onHexPickerInput} type="color" .value=${live(this.hexColor)} />
          </div>
          <md-focus-ring for="color-input"></md-focus-ring>
        </span>
      </label>
    </div>`;
  }

  private renderHctPicker() {
    return html`<div class="sliders">
      ${this.renderSlider('hue', 'Hue', this.hue)} ${this.renderSlider('chroma', 'Chroma', this.chroma)}
      ${this.renderSlider('tone', 'Tone', this.tone)}
    </div>`;
  }

  // hct-slider.ts: a labelled slider over a gradient of what each value gives.
  private renderSlider(type: SliderType, label: string, value: number) {
    const [min, max] = RANGES[type];
    return html`<section class="hct-slider">
      <label class="slider-label" for=${`${type}-slider`}>${label}</label>
      <input
        id=${`${type}-slider`}
        data-type=${type}
        type="range"
        min=${min}
        max=${max}
        step="any"
        .value=${live(String(value))}
        @input=${this.onSliderInput} />
      <div class="gradient" style=${styleMap({ background: this.buildGradient(type) })}></div>
    </section>`;
  }

  // A roving tabindex: the checked radio has 0 and the others -1, so the group stays one Tab stop in every engine (a
  // negative tabindex is focusable but not reached by sequential navigation; an explicit 0 on every radio makes Firefox
  // stop at each). The tabindex is set on all of them so that a click focuses its radio, as on material-web.dev, whose
  // segmented buttons are <button tabindex="0">: WebKit focuses a radio or a button on click only when its tabindex is
  // set. Without it, a click falls back to this element's delegated focus and moves focus to the hex field, which
  // scrolls the menu's list while the menu opens, so the click can miss its radio. The arrow keys move the selection
  // within the group whatever the tabindex, and the change re-renders the tabindex.
  private renderColorModePicker() {
    return html`<div class="segmented" role="radiogroup" aria-label="Color mode">
      ${MODES.map(
        ([mode, icon]) => html`<label class="segment" title=${mode}>
          <input
            type="radio"
            name="color-mode"
            value=${mode}
            aria-label="${mode} color scheme"
            tabindex=${this.selectedColorMode === mode ? '0' : '-1'}
            .checked=${live(this.selectedColorMode === mode)}
            @change=${this.onColorModeSelection} />
          <md-ripple></md-ripple>
          ${this.selectedColorMode === mode ? html`<md-icon class="check">check</md-icon>` : ''}
          <md-icon>${icon}</md-icon>
        </label>`,
      )}
    </div>`;
  }

  private buildGradient(type: SliderType) {
    const numStops = 100;
    const [, max] = RANGES[type];
    const hue = type === 'chroma' ? hctFromHex(this.hexColor || '#000').hue : 0;
    const stops: string[] = [];
    for (let i = 0; i < numStops; i++) {
      const at = (max / numStops) * i;
      const hex = type === 'hue' ? hexFromHct(at, 100, 50) : type === 'chroma' ? hexFromHct(hue, at, 50) : hexFromHct(0, 0, at);
      stops.push(`${hex} ${i}%`);
    }
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }

  override firstUpdated(changed: PropertyValues) {
    super.firstUpdated(changed);
    const saved = themeApi()?.get();
    this.selectedColorMode = saved?.mode ?? 'auto';
    this.hexColor = saved?.seed ?? DEFAULT_SEED;
    this.updateHctFromHex(this.hexColor);
  }

  private updateHctFromHex(hexColor: string) {
    const hct = hctFromHex(hexColor);
    this.hue = hct.hue;
    this.chroma = hct.chroma;
    this.tone = hct.tone;
  }

  private onSliderInput(event: Event) {
    const input = event.target as HTMLInputElement;
    this[input.dataset.type as SliderType] = Number(input.value);
    this.hexColor = hexFromHct(this.hue, this.chroma, this.tone);
    this.save();
  }

  private onHexPickerInput() {
    this.hexColor = this.inputEl.value;
    this.updateHctFromHex(this.hexColor);
    this.save();
  }

  private onColorModeSelection(event: Event) {
    this.selectedColorMode = (event.target as HTMLInputElement).value as ColorMode;
    this.save();
  }

  private save() {
    themeApi()?.set({
      seed: this.hexColor,
      mode: this.selectedColorMode,
      light: themeDeclarations(themeFromSourceColor(this.hexColor, false)),
      dark: themeDeclarations(themeFromSourceColor(this.hexColor, true)),
    });
  }

  // The catalog copies its saved stylesheet: the scheme in use, as one rule.
  private async onCopy() {
    const api = themeApi();
    const saved = api?.get();
    const dark = api?.isDark() ?? false;
    const declarations = saved ? (dark ? saved.dark : saved.light) : themeDeclarations(themeFromSourceColor(DEFAULT_SEED, dark));
    try {
      await navigator.clipboard.writeText(`:root,:host{${declarations}}`);
      this.copied = true;
      setTimeout(() => (this.copied = false), 2000);
    } catch {
      // The clipboard may be unavailable (permissions, insecure context); nothing is copied.
    }
  }

  static override styles = css`
    :host {
      position: relative;
      display: flex;
      flex-direction: column;
      /* material-web.dev's menu: 256px wide with these margins. */
      width: 224px;
      margin: var(--catalog-spacing-m, 12px) var(--catalog-spacing-l, 16px);
      color: var(--md-sys-color-on-surface);
      font-family: inherit;
    }

    :host > * {
      margin-block-end: var(--catalog-spacing-l, 16px);
    }

    :host > *:last-child {
      margin-block-end: 0;
    }

    #head-wrapper {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    h2 {
      margin: 0;
      font-size: 24px;
      font-weight: 400;
    }

    .icon-button {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      margin: -8px;
      padding: 0;
      border: none;
      border-radius: 9999px;
      background: none;
      color: var(--md-sys-color-on-surface-variant);
      cursor: pointer;
      outline: none;
      --md-focus-ring-shape: 9999px;
    }

    input[type='color'] {
      border: none;
      background: none;
      padding: 0;
    }

    .sliders,
    #hex {
      padding-inline: var(--catalog-spacing-m, 12px);
      border-radius: var(--catalog-shape-l, 16px);
      background-color: var(--md-sys-color-surface-variant);
      color: var(--md-sys-color-on-surface-variant);
    }

    .sliders {
      padding-block: 1px;
    }

    #hex {
      display: flex;
      padding: 12px;
      align-items: center;
    }

    #hex .label {
      flex-grow: 1;
    }

    #hex .input-wrapper {
      box-sizing: border-box;
      width: 48px;
      height: 48px;
      border: 1px solid var(--md-sys-color-on-secondary-container);
      position: relative;
    }

    #hex .input-wrapper,
    #hex md-focus-ring {
      border-radius: 50%;
    }

    .overflow {
      width: 100%;
      height: 100%;
      overflow: hidden;
      border-radius: inherit;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    #hex input {
      min-width: 200%;
      min-height: 200%;
      outline: none;
    }

    .hct-slider {
      display: flex;
      flex-direction: column;
      margin-block: 24px;
    }

    /* Stand-in for md-slider: a native range input in the slider's colours. */
    .hct-slider input {
      margin: 8px 0;
      accent-color: var(--md-sys-color-primary);
    }

    .slider-label,
    .gradient {
      margin-inline: 10px;
    }

    .gradient {
      height: 24px;
      border-radius: 12px;
      border: 1px solid currentColor;
      box-sizing: border-box;
    }

    /* Stand-in for md-outlined-segmented-button-set: a radio group drawn as outlined segmented buttons. */
    .segmented {
      display: flex;
      height: 40px;
    }

    .segment {
      position: relative;
      flex: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border: 1px solid var(--md-sys-color-outline);
      margin-inline-start: -1px;
      color: var(--md-sys-color-on-surface);
      cursor: pointer;
      --md-icon-size: 18px;
    }

    /* The focus ring's look (md-focus-ring follows its control's own focus, and the control here is the input). */
    .segment:has(input:focus-visible) {
      outline: 3px solid var(--md-sys-color-secondary);
      outline-offset: 2px;
      z-index: 1;
    }

    .segment:first-child {
      margin-inline-start: 0;
      border-start-start-radius: 9999px;
      border-end-start-radius: 9999px;
    }

    .segment:last-child {
      border-start-end-radius: 9999px;
      border-end-end-radius: 9999px;
    }

    .segment:has(input:checked) {
      background-color: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }

    .segment input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .segment md-ripple {
      border-radius: inherit;
    }

    @media (forced-colors: active) {
      #hex,
      .sliders {
        box-sizing: border-box;
        border: 1px solid CanvasText;
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    'docs-theme-changer': ThemeChanger;
  }
}
