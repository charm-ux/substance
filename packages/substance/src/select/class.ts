/**
 * The select classes without their registration (a Substance extension: the class-only entry). Importing it defines
 * none of `md-filled-select`, `md-outlined-select` and `md-select-option`; `select/filled-select.js`,
 * `select/outlined-select.js` and `select/select-option.js` register them. Like @material/web's select modules, it does
 * register the elements a select and an option render (`md-filled-field`, `md-outlined-field`, `md-menu`, `md-elevation`,
 * `md-focus-ring`, `md-item` and `md-ripple`).
 */

export { MdFilledSelect } from './internal/md-filled-select.js';
export { MdOutlinedSelect } from './internal/md-outlined-select.js';
export { MdSelectOption } from './internal/md-select-option.js';
