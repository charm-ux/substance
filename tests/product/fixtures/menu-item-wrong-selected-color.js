// Negative control for the token diff (menu.tokens.spec.mjs): Substance's class-only md-menu-item whose selected
// background is one step off Material's fallback, registered as md-menu-item with Substance's md-menu and md-sub-menu.
// Test fixture only; never shipped.
import { MdMenu, MdMenuItem, MdSubMenu } from '/lib/substance/menu/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.list-item.selected { background-color: var(--md-menu-item-selected-container-color, #e8def9); }');

customElements.define('md-menu', MdMenu);
customElements.define('md-menu-item', class extends MdMenuItem {
  static styles = [...MdMenuItem.styles, wrong];
});
customElements.define('md-sub-menu', MdSubMenu);
