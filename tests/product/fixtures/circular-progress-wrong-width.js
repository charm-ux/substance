// Negative control for the token diff (progress.tokens.spec.mjs): Substance's class-only md-circular-progress whose active
// indicator width falls back to the docs page's 8.3333 instead of the stylesheet's 10, registered as
// md-circular-progress. Test fixture only; never shipped.
import { MdCircularProgress } from '/lib/substance/progress/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync(':host { --_active-indicator-width: var(--md-circular-progress-active-indicator-width, 8.3333); }');

customElements.define('md-circular-progress', class extends MdCircularProgress {
  static styles = [...MdCircularProgress.styles, wrong];
});
