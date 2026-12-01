// Negative control for the token diff (progress.tokens.spec.mjs): Substance's class-only md-linear-progress whose
// inactive track is drawn in the default track colour's literal, not through --md-linear-progress-track-color, registered
// as md-linear-progress. Without tokens it renders the same; only the token shows the difference. Test fixture only;
// never shipped.
import { MdLinearProgress } from '/lib/substance/progress/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.inactive-track { background: #e6e0e9; }');

customElements.define('md-linear-progress', class extends MdLinearProgress {
  static styles = [...MdLinearProgress.styles, wrong];
});
