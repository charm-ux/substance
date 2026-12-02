// Negative control for the token diff (icon-button.tokens.spec.mjs): Substance's class-only md-filled-icon-button whose
// hovered selected icon reads the resting selected icon colour token instead of the hover one, registered as
// md-filled-icon-button. Test fixture only; never shipped.
import { MdFilledIconButton } from '/lib/substance/iconbutton/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.selected:not(:disabled):hover { color: var(--md-filled-icon-button-toggle-selected-icon-color, var(--md-sys-color-on-primary, #fff)); }');

customElements.define('md-filled-icon-button', class extends MdFilledIconButton {
  static styles = [...MdFilledIconButton.styles, wrong];
});
