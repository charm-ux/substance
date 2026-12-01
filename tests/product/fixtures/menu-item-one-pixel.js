// Negative control for the visual diff (menu.visual.spec.mjs): Substance's class-only md-menu-item with its leading
// padding one pixel larger, registered as md-menu-item with Substance's md-menu and md-sub-menu. Test fixture only; never
// shipped.
import { MdMenu, MdMenuItem, MdSubMenu } from '/lib/substance/menu/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('md-item { padding-inline-start: calc(var(--md-menu-item-leading-space, 16px) + 1px); }');

customElements.define('md-menu', MdMenu);
customElements.define('md-menu-item', class extends MdMenuItem {
  static styles = [...MdMenuItem.styles, wrong];
});
customElements.define('md-sub-menu', MdSubMenu);
