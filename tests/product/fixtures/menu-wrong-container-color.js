// Negative control for the token diff (menu.tokens.spec.mjs): Substance's class-only md-menu whose surface colour skips
// --md-menu-container-color (the fallback colour is right), registered as md-menu with Substance's md-menu-item and
// md-sub-menu. Test fixture only; never shipped.
import { MdMenu, MdMenuItem, MdSubMenu } from '/lib/substance/menu/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.items { background-color: var(--md-sys-color-surface-container, #f3edf7); }');

customElements.define('md-menu', class extends MdMenu {
  static styles = [...MdMenu.styles, wrong];
});
customElements.define('md-menu-item', MdMenuItem);
customElements.define('md-sub-menu', MdSubMenu);
