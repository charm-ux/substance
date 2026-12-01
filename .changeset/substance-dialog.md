---
'@charm-ux/substance': minor
---

Add the dialog, matching `@material/web` 2.5.0: `md-dialog` (`dialog/dialog.js`, class `MdDialog`), with its properties (`open`, `quick`, `returnValue`, `type`, `no-focus-trap` and the `getOpenAnimation` and `getCloseAnimation` hooks), `show()` and `close()`, closing through a `<form method="dialog">`, Escape and a click on the scrim, the focus trap, the `open`, `opened`, `close`, `closed` and `cancel` events, the headline, content, actions and icon slots, and every `--md-dialog-*` token with the same fallbacks. `dialog/harness.js` is included. `dialog/class.js` exports the class without registering it (a Substance extension). `all.js` and `common.js` register and export the dialog, as in `@material/web`.

The manifest documents the dialog's events, its slots and the CSS properties Material's docs page lists.
