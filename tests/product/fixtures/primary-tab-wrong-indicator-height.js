// Negative control for the token diff (tabs.tokens.spec.mjs): Substance's class-only md-primary-tab with a wrong
// --md-primary-tab-active-indicator-height default (2px instead of 3px), registered as md-primary-tab. Test fixture only;
// never shipped.
import { MdPrimaryTab } from '/lib/substance/tabs/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { --_active-indicator-height: var(--md-primary-tab-active-indicator-height, 2px); }');

customElements.define('md-primary-tab', class extends MdPrimaryTab {
  static styles = [...MdPrimaryTab.styles, wrong];
});
