// Negative control for the token diff (select.tokens.spec.mjs): Substance's class-only md-filled-select whose field
// container colour skips --md-filled-select-text-field-container-color (the fallback colour is right), registered as
// md-filled-select with Substance's md-select-option. Test fixture only; never shipped.
import { MdFilledSelect, MdSelectOption } from '/lib/substance/select/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.field { --md-filled-field-container-color: var(--md-sys-color-surface-container-highest, #e6e0e9); }');

customElements.define('md-filled-select', class extends MdFilledSelect {
  static styles = [...MdFilledSelect.styles, wrong];
});
customElements.define('md-select-option', MdSelectOption);
