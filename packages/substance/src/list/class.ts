/**
 * The list classes without their registration (a Substance extension: the class-only entry). Importing it defines
 * neither `md-list` nor `md-list-item`; `list/list.js` and `list/list-item.js` register them. Like @material/web's list
 * item module, it does register the elements a list item renders (`md-item`, `md-focus-ring` and `md-ripple`).
 */

export { MdList } from './internal/md-list.js';
export { MdListItem } from './internal/md-list-item.js';
