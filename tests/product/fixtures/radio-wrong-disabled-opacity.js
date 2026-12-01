// Negative control for the token diff (radio.tokens.spec.mjs): Substance's class-only md-radio whose selected, disabled
// icon falls back to an opacity of 0.5 instead of 0.38, registered as md-radio. Test fixture only; never shipped.
import { MdRadio } from '/lib/substance/radio/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host([disabled]) .checked .icon { opacity: var(--md-radio-disabled-selected-icon-opacity, 0.5); }');

customElements.define('md-radio', class extends MdRadio {
  static styles = [...MdRadio.styles, wrong];
});
