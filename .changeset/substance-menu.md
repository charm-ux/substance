---
'@charm-ux/substance': minor
---

Add the menu family, matching `@material/web` 2.5.0: `md-menu`, `md-menu-item` and `md-sub-menu` (`menu/menu.js`, `menu/menu-item.js` and `menu/sub-menu.js`, classes `MdMenu`, `MdMenuItem` and `MdSubMenu`, with `CloseReason`, `Corner`, `FocusState` and the `Menu`, `MenuItem`, `ListItem` and `CloseMenuEvent` types), with the positioning modes (absolute, fixed, document and popover), the open and close animations, keyboard navigation and typeahead, default focus, outside-click and focus-out closing, nested sub-menus opened by hover or keyboard, the `opening`, `opened`, `closing`, `closed` and `close-menu` events and the sub-menu events, the item slots and every `--md-menu-*` and `--md-menu-item-*` token with the same fallbacks. `menu/harness.js` is included. `menu/class.js` exports the three classes without registering them (a Substance extension). `all.js` and `common.js` register and export them, as in `@material/web`. Menu items render the labs `md-item` layout element, as `@material/web`'s do.

The manifest documents the menu's, the items' and the sub-menu's slots, parts, events and the CSS properties Material's docs page lists.
