// Negative control for the token diff (field.tokens.spec.mjs): Substance's class-only md-filled-field whose hovered label
// reads the resting label colour token instead of the hover one, registered as md-filled-field. Test fixture only; never
// shipped.
import { MdFilledField } from '/lib/substance/field/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.field:hover .label { color: var(--md-filled-field-label-text-color, var(--md-sys-color-on-surface-variant, #49454f)); }');

customElements.define('md-filled-field', class extends MdFilledField {
  static styles = [...MdFilledField.styles, wrong];
});
