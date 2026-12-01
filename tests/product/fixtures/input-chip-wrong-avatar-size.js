// Negative control for the token diff (chip.tokens.spec.mjs): Substance's class-only md-input-chip whose avatar falls back
// to 20px instead of 24px, registered as md-input-chip. Test fixture only; never shipped.
import { MdInputChip } from '/lib/substance/chips/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.avatar .leading.icon ::slotted(:first-child) { height: var(--md-input-chip-avatar-size, 20px); width: var(--md-input-chip-avatar-size, 20px); }');

customElements.define('md-input-chip', class extends MdInputChip {
  static styles = [...MdInputChip.styles, wrong];
});
