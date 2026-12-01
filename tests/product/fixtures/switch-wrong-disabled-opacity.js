// Negative control for the token diff (switch.tokens.spec.mjs): Substance's class-only md-switch whose disabled,
// unselected handle falls back to an opacity of 0.5 instead of 0.38, registered as md-switch. Test fixture only; never
// shipped.
import { MdSwitch } from '/lib/substance/switch/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.unselected.disabled .handle::before { opacity: var(--md-switch-disabled-handle-opacity, 0.5); }');

customElements.define('md-switch', class extends MdSwitch {
  static styles = [...MdSwitch.styles, wrong];
});
