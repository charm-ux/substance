---
'@charm-ux/substance': minor
---

Add the icon, matching `@material/web` 2.5.0: `md-icon` (`icon/icon.js`, class `MdIcon`), with its default slot for a ligature name, a code point or an `<svg>`, `aria-hidden="true"` set on connection (and removed when connected with `aria-hidden="false"`), and the `--md-icon-font` and `--md-icon-size` tokens with the same fallbacks. `icon/class.js` exports the class without registering it (a Substance extension). `all.js` and `common.js` register and export the icon, as in `@material/web`.

The manifest documents the icon's slot and the CSS properties Material's docs page lists.
