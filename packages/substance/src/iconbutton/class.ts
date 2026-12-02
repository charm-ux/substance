/**
 * The icon button classes without their registration (a Substance extension: the class-only entry). Importing it
 * defines no icon button; `iconbutton/<variant>-icon-button.js` registers each one. Like @material/web's icon button
 * modules, it does register the elements the icon buttons render (`md-focus-ring` and `md-ripple`).
 */

export { MdFilledIconButton } from './internal/md-filled-icon-button.js';
export { MdFilledTonalIconButton } from './internal/md-filled-tonal-icon-button.js';
export { MdIconButton } from './internal/md-icon-button.js';
export { MdOutlinedIconButton } from './internal/md-outlined-icon-button.js';
