// Negative control for the token diff (chip.tokens.spec.mjs): Substance's class-only md-filter-chip whose hovered, selected
// label reads the resting selected label colour token instead of the hover one, registered as md-filter-chip. Test fixture
// only; never shipped.
import { MdFilterChip } from '/lib/substance/chips/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.selected:hover .label { color: var(--md-filter-chip-selected-label-text-color, var(--md-sys-color-on-secondary-container, #1d192b)); }');

customElements.define('md-filter-chip', class extends MdFilterChip {
  static styles = [...MdFilterChip.styles, wrong];
});
