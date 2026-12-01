// Negative control for the visual diff (chip.visual.spec.mjs): Substance's class-only md-assist-chip whose outline is drawn
// in rgb(121, 116, 127) instead of the default outline colour rgb(121, 116, 126), registered as md-assist-chip. Test
// fixture only; never shipped.
import { MdAssistChip } from '/lib/substance/chips/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.outline { border-color: rgb(121, 116, 127); }');

customElements.define('md-assist-chip', class extends MdAssistChip {
  static styles = [...MdAssistChip.styles, wrong];
});
