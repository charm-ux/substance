// Negative control for the visual diff (tabs.visual.spec.mjs): Substance's class-only md-tabs with its tab row one pixel
// lower (translated 1px down), registered as md-tabs, with Substance's primary tab. Test fixture only; never shipped.
import { MdPrimaryTab, MdTabs } from '/lib/substance/tabs/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.tabs { transform: translateY(1px); }');

customElements.define('md-tabs', class extends MdTabs {
  static styles = [...MdTabs.styles, wrong];
});
customElements.define('md-primary-tab', MdPrimaryTab);
