---
'@charm-ux/substance': minor
---

Add the progress indicators, matching `@material/web` 2.5.0: `md-circular-progress` (`progress/circular-progress.js`, class `MdCircularProgress`) and `md-linear-progress` (`progress/linear-progress.js`, class `MdLinearProgress`), with their properties (`value`, `max`, `indeterminate`, `four-color` and the linear `buffer`), the `progressbar` role and its ARIA range, `aria-label` delegation, the determinate, indeterminate, four-colour and buffer renderings and their animations, and every `--md-circular-progress-*` and `--md-linear-progress-*` token with the same fallbacks. `progress/harness.js` is included. `progress/class.js` exports the classes without registering them (a Substance extension). `all.js` and `common.js` register and export both, as in `@material/web`.

The manifest documents the CSS properties Material's docs page lists.
