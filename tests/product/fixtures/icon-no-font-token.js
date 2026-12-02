// Negative control for the token diff (icon.tokens.spec.mjs): Substance's class-only md-icon whose font is the right
// literal but skips --md-icon-font, registered as md-icon. Without tokens it renders the same; only the token shows the
// difference. Test fixture only; never shipped.
import { MdIcon } from '/lib/substance/icon/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { font-family: Material Symbols Outlined; }');

customElements.define('md-icon', class extends MdIcon {
  static styles = [...MdIcon.styles, wrong];
});
