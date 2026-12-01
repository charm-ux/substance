// Negative control for the visual diff (dialog.visual.spec.mjs): Substance's class-only md-dialog with its headline
// one pixel further from the top, registered as md-dialog. Test fixture only; never shipped.
import { MdDialog } from '/lib/substance/dialog/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('slot[name=headline]::slotted(*) { padding-top: 25px; }');

customElements.define('md-dialog', class extends MdDialog {
  static styles = [...MdDialog.styles, wrong];
});
