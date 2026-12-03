// Negative control for the token diff (slider.tokens.spec.mjs): Substance's class-only md-slider whose
// --md-slider-disabled-inactive-track-opacity falls back to 0.19 instead of 0.12, registered as md-slider. Test fixture
// only; never shipped.
import { MdSlider } from '/lib/substance/slider/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { --_disabled-inactive-track-opacity: var(--md-slider-disabled-inactive-track-opacity, 0.19); }');

customElements.define('md-slider', class extends MdSlider {
  static styles = [...MdSlider.styles, wrong];
});
