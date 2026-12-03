// Negative control for the token diff (fab.tokens.spec.mjs): Substance's class-only md-fab whose pressed lowered FAB
// keeps its resting lowered elevation (level 1 instead of the lowered pressed one, also 1 by default, so only setting the
// token shows it), registered as md-fab. Test fixture only; never shipped.
import { MdFab } from '/lib/substance/fab/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.fab.lowered:active { --md-elevation-level: var(--_lowered-container-elevation); }');

customElements.define('md-fab', class extends MdFab {
  static styles = [...MdFab.styles, wrong];
});
