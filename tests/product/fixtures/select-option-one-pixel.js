// Negative control for the visual diff (select.visual.spec.mjs): Substance's class-only md-select-option with its leading
// padding one pixel larger, registered as md-select-option with Substance's md-filled-select and md-outlined-select.
// Test fixture only; never shipped.
import { MdFilledSelect, MdOutlinedSelect, MdSelectOption } from '/lib/substance/select/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('md-item { padding-inline-start: calc(var(--md-menu-item-leading-space, 16px) + 1px); }');

customElements.define('md-filled-select', MdFilledSelect);
customElements.define('md-outlined-select', MdOutlinedSelect);
customElements.define('md-select-option', class extends MdSelectOption {
  static styles = [...MdSelectOption.styles, wrong];
});
