// Negative control for the token diff (fab.tokens.spec.mjs): Substance's class-only md-fab whose hovered button reads
// the resting icon colour token instead of the hover one, registered as md-fab. Test fixture only; never shipped.
import { MdFab } from '/lib/substance/fab/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.fab:hover { color: var(--md-fab-icon-color, var(--md-sys-color-primary, #6750a4)); }');

customElements.define('md-fab', class extends MdFab {
  static styles = [...MdFab.styles, wrong];
});
