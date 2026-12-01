// Negative control for the token diff (field.tokens.spec.mjs): Substance's class-only md-filled-field whose floating label
// size falls back to 0.875rem instead of 0.75rem when --md-filled-field-label-text-populated-size is unset, registered as
// md-filled-field. Test fixture only; never shipped.
import { MdFilledField } from '/lib/substance/field/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.label.floating { font-size: var(--md-filled-field-label-text-populated-size, 0.875rem); }');

customElements.define('md-filled-field', class extends MdFilledField {
  static styles = [...MdFilledField.styles, wrong];
});
