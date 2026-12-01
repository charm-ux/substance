---
'@charm-ux/substance': minor
---

Add the fields, matching `@material/web` 2.5.0: `md-filled-field` and `md-outlined-field` (`field/<type>-field.js`, classes `MdFilledField` and `MdOutlinedField`), the container, floating label, supporting text, counter and error text that text fields and selects are built on, with their properties, slots, `reannounceError()` and every `--md-*-field-*` token with the same fallbacks. `field/harness.js` is included. `field/class.js` exports the two classes without registering them (a Substance extension). `all.js` registers and exports both fields, as in `@material/web`.
