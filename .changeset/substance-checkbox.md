---
'@charm-ux/substance': minor
---

Add the checkbox, matching `@material/web` 2.5.0: `md-checkbox` (`checkbox/checkbox.js`, class `MdCheckbox`), with its properties and their reflection, the indeterminate state, the `input` and `change` events, form association (name and value, reset and state restore), constraint validation (`required`, custom validity) and every `--md-checkbox-*` token with the same fallbacks. `checkbox/harness.js` and `labs/behaviors/validators/checkbox-validator.js` are included. `checkbox/class.js` exports the class without registering it (a Substance extension). `all.js` and `common.js` register and export the checkbox, as in `@material/web`.

The manifest documents the checkbox's events and the CSS properties Material's docs page lists.
