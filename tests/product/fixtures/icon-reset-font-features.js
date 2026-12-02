// Negative control for the font-feature inheritance test (icon.visual.spec.mjs): Substance's class-only md-icon that
// resets font-feature-settings on its host, so an ancestor's setting no longer reaches it, registered as md-icon. Test
// fixture only; never shipped.
import { MdIcon } from '/lib/substance/icon/class.js';

const reset = new CSSStyleSheet();
reset.replaceSync(':host { font-feature-settings: normal; }');

customElements.define('md-icon', class extends MdIcon {
  static styles = [...MdIcon.styles, reset];
});
