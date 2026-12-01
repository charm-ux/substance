---
'@charm-ux/substance': minor
---

Add the list family, matching `@material/web` 2.5.0: `md-list` and `md-list-item` (`list/list.js` and `list/list-item.js`, classes `MdList` and `MdListItem`, type `ListItemType`), with the item types (text, button and link), keyboard navigation (arrow keys, Home and End, right-to-left aware), `activateNextItem()` and `activatePreviousItem()`, the `request-activation` event, ARIA delegation, the item slots and every `--md-list-*` and `--md-list-item-*` token with the same fallbacks. `list/harness.js` is included. `list/class.js` exports both classes without registering them (a Substance extension). `all.js` and `common.js` register and export both, as in `@material/web`. List items render the labs `md-item` layout element, as `@material/web`'s do.

The manifest documents the list's and the items' slots, parts, the `request-activation` event and the CSS properties Material's docs page lists.
