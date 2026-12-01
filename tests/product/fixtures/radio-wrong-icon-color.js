// Negative control for the visual diff (radio.visual.spec.mjs): Substance's class-only md-radio with a selected icon one
// step off in colour, registered as md-radio. Test fixture only; never shipped.
import { MdRadio } from '/lib/substance/radio/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.checked .icon { fill: rgb(103, 80, 165); }');

customElements.define('md-radio', class extends MdRadio {
  static styles = [...MdRadio.styles, wrong];
});
