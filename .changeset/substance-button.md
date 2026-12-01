---
'@charm-ux/substance': minor
---

Add the button family, matching `@material/web` 2.5.0: `md-elevated-button`, `md-filled-button`, `md-filled-tonal-button`, `md-outlined-button` and `md-text-button` (`button/<type>-button.js`, classes `MdElevatedButton`, `MdFilledButton`, `MdFilledTonalButton`, `MdOutlinedButton` and `MdTextButton`), with their properties and reflection, the icon slot, link buttons, form association (submit, reset, name and value) and every `--md-*-button-*` token with the same fallbacks. `button/harness.js`, `testing/harness.js` and `testing/transform-pseudo-classes.js` are included. `button/class.js` exports the five classes without registering them (a Substance extension). `all.js` registers and exports the five buttons, and `common.js` the filled, outlined and text buttons, as in `@material/web`.

The manifest documents the buttons' slots, parts and the CSS properties Material's docs page lists, and records attribute types and multi-line field defaults as `@material/web`'s manifest does.
