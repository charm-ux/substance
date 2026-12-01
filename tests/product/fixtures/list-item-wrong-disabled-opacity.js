// Negative control for the token diff (list.tokens.spec.mjs): Substance's class-only md-list-item with a wrong disabled
// opacity default (0.38 instead of 0.3), registered as md-list-item. Test fixture only; never shipped.
import { MdListItem } from '/lib/substance/list/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.list-item.disabled { opacity: var(--md-list-item-disabled-opacity, 0.38); }');

customElements.define('md-list-item', class extends MdListItem {
  static styles = [...MdListItem.styles, wrong];
});
