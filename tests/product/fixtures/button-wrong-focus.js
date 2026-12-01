// Negative control for the token diff (button.tokens.spec.mjs): Substance's class-only md-filled-button with a wrong
// focus elevation default (level 3 instead of 0), registered as md-filled-button. Test fixture only; never shipped.
import { MdFilledButton } from '/lib/substance/button/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host(:focus-within) md-elevation { --md-elevation-level: var(--md-filled-button-focus-container-elevation, 3); }');

customElements.define('md-filled-button', class extends MdFilledButton {
  static styles = [...MdFilledButton.styles, wrong];
});
