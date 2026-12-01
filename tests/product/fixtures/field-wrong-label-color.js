// Negative control for the visual diff (field.visual.spec.mjs): Substance's class-only md-outlined-field whose label is
// drawn in rgb(73, 69, 80) instead of rgb(73, 69, 79), registered as md-outlined-field. Test fixture only; never shipped.
import { MdOutlinedField } from '/lib/substance/field/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.label { color: rgb(73, 69, 80); }');

customElements.define('md-outlined-field', class extends MdOutlinedField {
  static styles = [...MdOutlinedField.styles, wrong];
});
