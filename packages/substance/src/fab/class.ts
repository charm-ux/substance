/**
 * The FAB classes without their registration (a Substance extension: the class-only entry). Importing it defines no
 * FAB; `fab/fab.js` and `fab/branded-fab.js` register them. Like @material/web's FAB modules, it does register the
 * elements the FABs render (`md-elevation`, `md-focus-ring` and `md-ripple`).
 */

export { MdBrandedFab } from './internal/md-branded-fab.js';
export { MdFab } from './internal/md-fab.js';
