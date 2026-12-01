/**
 * The menu classes without their registration (a Substance extension: the class-only entry). Importing it defines
 * none of `md-menu`, `md-menu-item` and `md-sub-menu`; `menu/menu.js`, `menu/menu-item.js` and `menu/sub-menu.js`
 * register them. Like @material/web's menu modules, it does register the elements a menu and a menu item render
 * (`md-elevation`, `md-focus-ring`, `md-item` and `md-ripple`).
 */

export { MdMenu } from './internal/md-menu.js';
export { MdMenuItem } from './internal/md-menu-item.js';
export { MdSubMenu } from './internal/md-sub-menu.js';
