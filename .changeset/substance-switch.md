---
'@charm-ux/substance': minor
---

Add the switch, matching `@material/web` 2.5.0: `md-switch` (`switch/switch.js`, class `MdSwitch`), with its properties and their reflection, the selected and unselected icons (`icons`, `show-only-selected-icon` and the `on-icon` and `off-icon` slots), Space and Enter toggling, the `input` and `change` events, form association (name and value, reset and state restore), constraint validation (`required`, custom validity) and every `--md-switch-*` token with the same fallbacks. `switch/harness.js` is included. `switch/class.js` exports the class without registering it (a Substance extension). `all.js` registers and exports the switch, as in `@material/web`.

The manifest documents the switch's events, its icon slots and the CSS properties Material's docs page lists.
