// Negative control for the token diff (icon-button.tokens.spec.mjs): Substance's class-only md-icon-button with a wrong
// --md-icon-button-icon-size default (20px instead of 24px) on the slotted icon, registered as md-icon-button. Test
// fixture only; never shipped.
import { MdIconButton } from '/lib/substance/iconbutton/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.icon ::slotted(*) { font-size: var(--md-icon-button-icon-size, 20px); }');

customElements.define('md-icon-button', class extends MdIconButton {
  static styles = [...MdIconButton.styles, wrong];
});
