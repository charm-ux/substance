// Negative control for the token diff (tabs.tokens.spec.mjs): Substance's class-only md-secondary-tab whose active hover
// label colour reads the resting active token (the same default colour), registered as md-secondary-tab. Test fixture
// only; never shipped.
import { MdSecondaryTab } from '/lib/substance/tabs/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host([active]:hover) { color: var(--_active-label-text-color); }');

customElements.define('md-secondary-tab', class extends MdSecondaryTab {
  static styles = [...MdSecondaryTab.styles, wrong];
});
