/**
 * The text field classes without their registration (a Substance extension: the class-only entry). Importing it defines
 * no text field; `textfield/filled-text-field.js` and `textfield/outlined-text-field.js` register them. Like
 * @material/web's text field modules, it does register the fields the text fields render (`md-filled-field` and
 * `md-outlined-field`).
 */

export { MdFilledTextField } from './internal/md-filled-text-field.js';
export { MdOutlinedTextField } from './internal/md-outlined-text-field.js';
