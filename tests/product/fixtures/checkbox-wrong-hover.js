// Negative control for the token diff (checkbox.tokens.spec.mjs): Substance's class-only md-checkbox whose hovered
// outline reads the resting outline colour token instead of the hover one, registered as md-checkbox. Test fixture only;
// never shipped.
import { MdCheckbox } from '/lib/substance/checkbox/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':where(:hover) .outline { border-color: var(--md-checkbox-outline-color, var(--md-sys-color-on-surface-variant, #49454f)); }');

customElements.define('md-checkbox', class extends MdCheckbox {
  static styles = [...MdCheckbox.styles, wrong];
});
