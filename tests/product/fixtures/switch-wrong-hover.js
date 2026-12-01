// Negative control for the token diff (switch.tokens.spec.mjs): Substance's class-only md-switch whose hovered,
// unselected handle reads the resting handle colour token instead of the hover one, registered as md-switch. Test fixture
// only; never shipped.
import { MdSwitch } from '/lib/substance/switch/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.unselected:hover .handle::before { background-color: var(--md-switch-handle-color, var(--md-sys-color-outline, #79747e)); }');

customElements.define('md-switch', class extends MdSwitch {
  static styles = [...MdSwitch.styles, wrong];
});
