/**
 * The chip classes without their registration (a Substance extension: the class-only entry). Importing it defines no
 * chip; `chips/<name>.js` registers each one. Like @material/web's chip modules, it does register the elements the chips
 * render (`md-elevation`, `md-focus-ring` and `md-ripple`).
 */

export { MdAssistChip } from './internal/md-assist-chip.js';
export { MdChipSet } from './internal/md-chip-set.js';
export { MdFilterChip } from './internal/md-filter-chip.js';
export { MdInputChip } from './internal/md-input-chip.js';
export { MdSuggestionChip } from './internal/md-suggestion-chip.js';
