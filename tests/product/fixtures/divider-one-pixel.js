// Negative control for the visual diff (divider.visual.spec.mjs): Substance's class-only md-divider with the leading inset
// one pixel wider (17px instead of 16px), registered as md-divider. On a 1px line that changes exactly one pixel. Test
// fixture only; never shipped.
import { MdDivider } from '/lib/substance/divider/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host([inset]), :host([inset-start]) { padding-inline-start: 17px; }');

customElements.define('md-divider', class extends MdDivider {
  static styles = [...MdDivider.styles, wrong];
});
