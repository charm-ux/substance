---
'@charm-ux/substance': minor
---

Add `md-divider` (`divider/divider.js`, class `MdDivider`), matching `@material/web` 2.5.0: the `inset`, `inset-start` and `inset-end` properties and their reflection, and the `--md-divider-color` and `--md-divider-thickness` tokens with the same fallbacks. `divider/class.js` exports the class without registering it (a Substance extension). `all.js` now registers and exports it. `lit` 3.3.3 is now a direct runtime dependency.
