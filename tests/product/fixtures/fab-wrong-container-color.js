// Negative control for the visual diff (fab.visual.spec.mjs): Substance's class-only md-fab whose container is drawn
// in rgb(236, 230, 241) instead of rgb(236, 230, 240), registered as md-fab. Test fixture only; never shipped.
import { MdFab } from '/lib/substance/fab/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { --_container-color: rgb(236, 230, 241); }');

customElements.define('md-fab', class extends MdFab {
  static styles = [...MdFab.styles, wrong];
});
