// Negative control for the token diff (divider.tokens.spec.mjs): Substance's class-only md-divider whose colour falls back
// to the right literal but skips --md-sys-color-outline-variant, registered as md-divider. Without tokens it renders the
// same; only the system token shows the difference. Test fixture only; never shipped.
import { MdDivider } from '/lib/substance/divider/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { color: var(--md-divider-color, #cac4d0); }');

customElements.define('md-divider', class extends MdDivider {
  static styles = [...MdDivider.styles, wrong];
});
