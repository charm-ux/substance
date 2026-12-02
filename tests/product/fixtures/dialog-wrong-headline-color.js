// Negative control for the token diff (dialog.tokens.spec.mjs): Substance's class-only md-dialog whose headline reads
// --md-sys-color-on-surface-variant instead of --md-dialog-headline-color, registered as md-dialog. Test fixture only;
// never shipped.
import { MdDialog } from '/lib/substance/dialog/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.headline { color: var(--md-sys-color-on-surface-variant, #49454f); }');

customElements.define('md-dialog', class extends MdDialog {
  static styles = [...MdDialog.styles, wrong];
});
