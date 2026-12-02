// Negative control for the visual diff (slider.visual.spec.mjs): Substance's class-only md-slider whose active track is
// one step off the default primary colour, registered as md-slider. Test fixture only; never shipped.
import { MdSlider } from '/lib/substance/slider/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.track::after { background: rgb(103, 80, 165); }');

customElements.define('md-slider', class extends MdSlider {
  static styles = [...MdSlider.styles, wrong];
});
