---
'@charm-ux/substance': minor
---

Add the chips, matching `@material/web` 2.5.0: `md-chip-set`, `md-assist-chip`, `md-filter-chip`, `md-input-chip` and `md-suggestion-chip` (`chips/<name>.js`, classes `MdChipSet`, `MdAssistChip`, `MdFilterChip`, `MdInputChip` and `MdSuggestionChip`), with their properties and their reflection, link chips (`href`, `target`, `download`), elevated, selected, removable, avatar and remove-only chips, disabled and soft-disabled chips, the chip set's toolbar role and arrow-key, Home and End navigation (between chips and their remove buttons, right to left too), the `update-focus` and `remove` events, and every `--md-*-chip-*` token with the same fallbacks. `chips/harness.js` is included. `chips/class.js` exports the classes without registering them (a Substance extension). `all.js` registers and exports all five and `common.js` the chip set and the assist and filter chips, as in `@material/web`.

The manifest documents the chips' events, slots, CSS parts and the CSS properties Material's docs page lists.
