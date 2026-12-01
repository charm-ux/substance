// Negative control for the token diff (button.tokens.spec.mjs): Substance's class-only md-filled-button with a wrong
// --md-filled-button-icon-size default (20px instead of 18px) on the slotted icon, registered as md-filled-button. Test
// fixture only; never shipped.
import { MdFilledButton } from '/lib/substance/button/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('::slotted([slot=icon]) { font-size: var(--md-filled-button-icon-size, 20px); }');

customElements.define('md-filled-button', class extends MdFilledButton {
  static styles = [...MdFilledButton.styles, wrong];
});
