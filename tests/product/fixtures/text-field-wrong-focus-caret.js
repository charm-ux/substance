// Negative control for the token diff (text-field.tokens.spec.mjs): Substance's class-only md-filled-text-field whose
// focused caret reads the resting caret colour token instead of the focus one, registered as md-filled-text-field. Test
// fixture only; never shipped.
import { MdFilledTextField } from '/lib/substance/textfield/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':focus-within .input { caret-color: var(--md-filled-text-field-caret-color, var(--md-sys-color-primary, #6750a4)); }');

customElements.define('md-filled-text-field', class extends MdFilledTextField {
  static styles = [...MdFilledTextField.styles, wrong];
});
