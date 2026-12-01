// Negative control for the token diff (text-field.tokens.spec.mjs): Substance's class-only md-filled-text-field whose
// prefix keeps a 4px trailing space instead of the 2px default, registered as md-filled-text-field. Test fixture only;
// never shipped.
import { MdFilledTextField } from '/lib/substance/textfield/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.prefix { padding-inline-end: var(--md-filled-text-field-input-text-prefix-trailing-space, 4px); }');

customElements.define('md-filled-text-field', class extends MdFilledTextField {
  static styles = [...MdFilledTextField.styles, wrong];
});
