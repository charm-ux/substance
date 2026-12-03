/**
 * The tabs classes without their registration (a Substance extension: the class-only entry). Importing it defines none
 * of `md-tabs`, `md-primary-tab` and `md-secondary-tab`; `tabs/tabs.js`, `tabs/primary-tab.js` and
 * `tabs/secondary-tab.js` register them. Like @material/web's tabs modules, it does register the elements the tabs
 * render (`md-divider`, `md-elevation`, `md-focus-ring` and `md-ripple`).
 */

export { MdPrimaryTab } from './internal/md-primary-tab.js';
export { MdSecondaryTab } from './internal/md-secondary-tab.js';
export { MdTabs } from './internal/md-tabs.js';
