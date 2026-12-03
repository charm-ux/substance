// Negative control for the token diff (slider.tokens.spec.mjs): Substance's class-only md-slider whose hovered handle
// reads the resting handle colour token instead of the hover one, registered as md-slider. Test fixture only; never
// shipped.
import { MdSlider } from '/lib/substance/slider/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.container > .handleContainerPadded .handle.hover > .handleNub { background: var(--md-slider-handle-color, var(--md-sys-color-primary, #6750a4)); }');

customElements.define('md-slider', class extends MdSlider {
  static styles = [...MdSlider.styles, wrong];
});
