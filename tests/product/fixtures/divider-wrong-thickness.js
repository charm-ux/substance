// Negative control for the token diff (divider.tokens.spec.mjs): Substance's class-only md-divider with a wrong
// --md-divider-thickness default (2px instead of 1px), registered as md-divider. Test fixture only; never shipped.
import { MdDivider } from '/lib/substance/divider/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { height: var(--md-divider-thickness, 2px); }');

customElements.define('md-divider', class extends MdDivider {
  static styles = [...MdDivider.styles, wrong];
});
