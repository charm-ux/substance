// Negative control for the visual diff (switch.visual.spec.mjs): Substance's class-only md-switch with a selected track
// one step off in colour, registered as md-switch. Test fixture only; never shipped.
import { MdSwitch } from '/lib/substance/switch/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.selected .track::before { background-color: rgb(103, 80, 165); }');

customElements.define('md-switch', class extends MdSwitch {
  static styles = [...MdSwitch.styles, wrong];
});
