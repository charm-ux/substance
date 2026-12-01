// Negative control for the token diff (list.tokens.spec.mjs): Substance's class-only md-list-item whose supporting text
// colour skips --md-list-item-supporting-text-color (the fallback colour is right), registered as md-list-item. Test
// fixture only; never shipped.
import { MdListItem } from '/lib/substance/list/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync("[slot='supporting-text'] { color: var(--md-sys-color-on-surface-variant, #49454f); }");

customElements.define('md-list-item', class extends MdListItem {
  static styles = [...MdListItem.styles, wrong];
});
