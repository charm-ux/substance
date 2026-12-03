---
'@charm-ux/substance': minor
---

Add the slider, matching `@material/web` 2.5.0: `md-slider` (`slider/slider.js`, class `MdSlider`), continuous, discrete (`step`, `ticks`) and range (`range`, `value-start`, `value-end`) sliders with value labels (`labeled` and the `value-label` attributes), the per-handle ARIA attributes, keyboard and pointer input, the `input` and `change` events, form association (`name`, `name-start` and `name-end`, reset and state restore), the forced-colors styles and every `--md-slider-*` token with the same fallbacks. `slider/harness.js` is included. `slider/class.js` exports the class without registering it (a Substance extension). `all.js` registers and exports the slider, as in `@material/web`.

The manifest documents the slider's events, its CSS parts and the CSS properties Material's docs page lists. The docs site has a slider page with live examples.
