---
'@charm-ux/substance': minor
---

Add the floating action buttons, matching `@material/web` 2.5.0: `md-fab` and `md-branded-fab` (`fab/fab.js` and `fab/branded-fab.js`, classes `MdFab` and `MdBrandedFab`, types `FabVariant` and `FabSize`), with their properties and reflection, the icon slot, the extended FAB (`label`), the sizes, colour variants and lowered elevation, the `aria-label` delegation and every `--md-fab-*` and `--md-fab-branded-*` token with the same fallbacks. `fab/harness.js` is included. `fab/class.js` exports the two classes without registering them (a Substance extension). `all.js` registers and exports both FABs, as in `@material/web`.

The manifest documents the FABs' icon slot, parts and the CSS properties Material's docs page lists. A member a class declares again (an override or a `declare` field) is now recorded with the privacy it states, on the class and its subclasses, as `@material/web`'s manifest records it.
