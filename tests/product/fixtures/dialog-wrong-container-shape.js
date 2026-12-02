// Negative control for the token diff (dialog.tokens.spec.mjs): Substance's class-only md-dialog whose container
// corners fall back to 24px instead of 28px, registered as md-dialog. Test fixture only; never shipped.
import { MdDialog } from '/lib/substance/dialog/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { border-start-start-radius: var(--md-dialog-container-shape-start-start, '
  + 'var(--md-dialog-container-shape, var(--md-sys-shape-corner-extra-large, 24px))); }');

customElements.define('md-dialog', class extends MdDialog {
  static styles = [...MdDialog.styles, wrong];
});
