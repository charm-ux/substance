// Negative control for the token diff (icon.tokens.spec.mjs): Substance's class-only md-icon with a wrong
// --md-icon-size default for its width (25px instead of 24px), registered as md-icon. Test fixture only; never shipped.
import { MdIcon } from '/lib/substance/icon/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { width: var(--md-icon-size, 25px); }');

customElements.define('md-icon', class extends MdIcon {
  static styles = [...MdIcon.styles, wrong];
});
