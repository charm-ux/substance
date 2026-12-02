// Negative control for the visual diff (progress.visual.spec.mjs): Substance's class-only md-linear-progress with its
// active indicator one step off in colour, registered as md-linear-progress. Test fixture only; never shipped.
import { MdLinearProgress } from '/lib/substance/progress/class.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.bar-inner { background: rgb(103, 80, 165); }');

customElements.define('md-linear-progress', class extends MdLinearProgress {
  static styles = [...MdLinearProgress.styles, wrong];
});
