// Negative control for the token diff (radio.tokens.spec.mjs): Substance's class-only md-radio whose hovered icon reads the
// resting icon colour token instead of the hover one, registered as md-radio. Test fixture only; never shipped.
import { MdRadio } from '/lib/substance/radio/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host(:hover) .icon { fill: var(--md-radio-icon-color, var(--md-sys-color-on-surface-variant, #49454f)); }');

customElements.define('md-radio', class extends MdRadio {
  static styles = [...MdRadio.styles, wrong];
});
