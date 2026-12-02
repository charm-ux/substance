---
'@charm-ux/substance': minor
---

Add the icon button family, matching `@material/web` 2.5.0: `md-icon-button`, `md-filled-icon-button`, `md-filled-tonal-icon-button` and `md-outlined-icon-button` (`iconbutton/<type>-icon-button.js`, classes `MdIconButton`, `MdFilledIconButton`, `MdFilledTonalIconButton` and `MdOutlinedIconButton`), with their properties and reflection, the default and `selected` icon slots, toggle buttons (`toggle`, `selected`, `aria-label-selected` and the `input` and `change` events), link icon buttons, `flip-icon-in-rtl`, soft-disabled, form association (submit, reset, name and value) and every `--md-*icon-button-*` token with the same fallbacks. `iconbutton/harness.js` is included. `iconbutton/class.js` exports the four classes without registering them (a Substance extension). `all.js` registers and exports the four icon buttons, and `common.js` the standard icon button, as in `@material/web`.
