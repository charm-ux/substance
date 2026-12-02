// Negative control for the visual diff (icon.visual.spec.mjs): Substance's class-only md-icon that fills a slotted <svg>
// with a colour one step off black instead of the current colour, registered as md-icon. Test fixture only; never
// shipped.
import { MdIcon } from '/lib/substance/icon/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('::slotted(svg) { fill: rgb(1, 0, 0); }');

customElements.define('md-icon', class extends MdIcon {
  static styles = [...MdIcon.styles, wrong];
});
