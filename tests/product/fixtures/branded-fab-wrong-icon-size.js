// Negative control for the token diff (fab.tokens.spec.mjs): Substance's class-only md-branded-fab whose icon size falls
// back to 24px instead of 36px, registered as md-branded-fab. Test fixture only; never shipped.
import { MdBrandedFab } from '/lib/substance/fab/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { --_icon-size: var(--md-fab-branded-icon-size, 24px); }');

customElements.define('md-branded-fab', class extends MdBrandedFab {
  static styles = [...MdBrandedFab.styles, wrong];
});
