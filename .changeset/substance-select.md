---
'@charm-ux/substance': minor
---

Add the selects, matching `@material/web` 2.5.0: `md-filled-select`, `md-outlined-select` and `md-select-option` (`select/filled-select.js`, `select/outlined-select.js` and `select/select-option.js`, classes `MdFilledSelect`, `MdOutlinedSelect` and `MdSelectOption`, with the `SelectOption` type), with selection by pointer, keyboard and typeahead (open or closed), `value`, `selectedIndex`, `select()`, `selectIndex()`, `reset()` and `showPicker()`, form association, submission, reset and restore, required validation with `reportValidity()` shown as error text, the `input`, `change`, `opening`, `opened`, `closing` and `closed` events and the option's `close-menu`, `request-selection` and `request-deselection`, the slots and every `--md-filled-select-*`, `--md-outlined-select-*` and option (`--md-menu-item-*`) token with the same fallbacks. `select/harness.js` is included. `select/class.js` exports the three classes without registering them (a Substance extension). `all.js` registers and exports all three and `common.js` the outlined select and the option, as in `@material/web`. Options render the labs `md-item` layout element, as `@material/web`'s do.

The manifest documents the selects' and the option's slots, parts, events and the CSS properties Material's docs page lists.
