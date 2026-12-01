// Negative control for the visual diff (checkbox.visual.spec.mjs): Substance's class-only md-checkbox with a check mark
// one step off in colour, registered as md-checkbox. Test fixture only; never shipped.
import { MdCheckbox } from '/lib/substance/checkbox/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.icon { fill: rgb(254, 255, 255); }');

customElements.define('md-checkbox', class extends MdCheckbox {
  static styles = [...MdCheckbox.styles, wrong];
});
