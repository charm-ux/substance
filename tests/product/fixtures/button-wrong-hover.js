// Negative control for the token diff (button.tokens.spec.mjs): Substance's class-only md-filled-button whose hovered
// label reads the resting label colour token instead of the hover one, registered as md-filled-button. Test fixture
// only; never shipped.
import { MdFilledButton } from '/lib/substance/button/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host(:hover) .button { color: var(--md-filled-button-label-text-color, var(--md-sys-color-on-primary, #fff)); }');

customElements.define('md-filled-button', class extends MdFilledButton {
  static styles = [...MdFilledButton.styles, wrong];
});
