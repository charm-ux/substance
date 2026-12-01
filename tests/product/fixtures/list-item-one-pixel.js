// Negative control for the visual diff (list.visual.spec.mjs): Substance's class-only md-list and md-list-item, with the
// item's leading padding one pixel larger, registered as md-list and md-list-item. Test fixture only; never shipped.
import { MdList, MdListItem } from '/lib/substance/list/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('md-item { padding-inline-start: calc(var(--md-list-item-leading-space, 16px) + 1px); }');

customElements.define('md-list', MdList);
customElements.define('md-list-item', class extends MdListItem {
  static styles = [...MdListItem.styles, wrong];
});
