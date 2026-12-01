// Negative control for the token diff (checkbox.tokens.spec.mjs): Substance's class-only md-checkbox whose selected,
// disabled container falls back to an opacity of 0.5 instead of 0.38, registered as md-checkbox. Test fixture only;
// never shipped.
import { MdCheckbox } from '/lib/substance/checkbox/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':where(.selected.disabled) .background { opacity: var(--md-checkbox-selected-disabled-container-opacity, 0.5); }');

customElements.define('md-checkbox', class extends MdCheckbox {
  static styles = [...MdCheckbox.styles, wrong];
});
