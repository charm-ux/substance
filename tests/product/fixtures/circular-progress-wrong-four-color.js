// Negative control for the frozen diff of the animated states (progress.tokens.spec.mjs): Substance's class-only
// md-circular-progress whose four-colour cycle shows its second and third colours in each other's place, registered as
// md-circular-progress. Test fixture only; never shipped.
import { MdCircularProgress } from '/lib/substance/progress/class.js';

const steps = [['one', 0, 15], ['three', 25, 40], ['two', 50, 65], ['four', 75, 90], ['one', 100]];
const frames = steps.flatMap(([color, ...at]) => at.map(p => `${p}%{border-top-color:var(--_four-color-active-indicator-${color}-color);`
  + `border-right-color:var(--_four-color-active-indicator-${color}-color)}`)).join('');
const wrong = new CSSStyleSheet();
wrong.replaceSync(`@keyframes four-color{${frames}}`);

customElements.define('md-circular-progress', class extends MdCircularProgress {
  static styles = [...MdCircularProgress.styles, wrong];
});
