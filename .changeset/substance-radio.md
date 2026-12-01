---
'@charm-ux/substance': minor
---

Add the radio, matching `@material/web` 2.5.0: `md-radio` (`radio/radio.js`, class `MdRadio`), with its properties and their reflection, single selection among the radios of a group (the same `name` in the same root), arrow-key navigation and the group's tab stop, the `change` and `input` events, form association (name and value, reset and state restore), constraint validation (`required` across the group, custom validity) and every `--md-radio-*` token with the same fallbacks. `radio/harness.js`, `labs/behaviors/focusable.js` and `labs/behaviors/validators/radio-validator.js` are included. `radio/class.js` exports the class without registering it (a Substance extension). `all.js` and `common.js` register and export the radio, as in `@material/web`.

The manifest documents the radio's events and the CSS properties Material's docs page lists.
