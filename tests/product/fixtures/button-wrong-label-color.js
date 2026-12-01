// Negative control for the visual diff (button.visual.spec.mjs): Substance's class-only md-text-button with a slightly
// different label colour, registered as md-text-button. Test fixture only; never shipped.
import { MdTextButton } from '/lib/substance/button/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.button { color: rgb(103, 80, 165); }');

customElements.define('md-text-button', class extends MdTextButton {
  static styles = [...MdTextButton.styles, wrong];
});
