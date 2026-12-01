// Negative control for the token diff (select.tokens.spec.mjs): Substance's class-only md-select-option whose selected
// background is one step off Material's fallback. Test fixture only; never shipped.
import { MdSelectOption } from '/lib/substance/select/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.list-item.selected { background-color: var(--md-menu-item-selected-container-color, #e8def9); }');

customElements.define('md-select-option', class extends MdSelectOption {
  static styles = [...MdSelectOption.styles, wrong];
});
