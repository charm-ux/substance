// Negative control for the visual diff (text-field.visual.spec.mjs): Substance's class-only md-outlined-text-field whose
// input text is drawn in rgb(29, 27, 33) instead of rgb(29, 27, 32), registered as md-outlined-text-field. Test fixture
// only; never shipped.
import { MdOutlinedTextField } from '/lib/substance/textfield/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.input { color: rgb(29, 27, 33); }');

customElements.define('md-outlined-text-field', class extends MdOutlinedTextField {
  static styles = [...MdOutlinedTextField.styles, wrong];
});
