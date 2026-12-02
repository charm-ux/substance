// Negative control for the visual diff (icon-button.visual.spec.mjs): Substance's class-only md-outlined-icon-button with
// its outline one pixel wider (2px instead of 1px), registered as md-outlined-icon-button. Test fixture only; never
// shipped.
import { MdOutlinedIconButton } from '/lib/substance/iconbutton/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { --_outline-width: 2px; }');

customElements.define('md-outlined-icon-button', class extends MdOutlinedIconButton {
  static styles = [...MdOutlinedIconButton.styles, wrong];
});
