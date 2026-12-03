/**
 * The HTML examples of the FAB docs page, shared by the page (pages/components/fab.ts renders each one live) and the
 * visual differential (tests/product/fab.diff.mjs renders each one with both libraries). Each has its heading on the
 * page, an id, and its markup.
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the examples of docs/components/fab.md, in page order, with their markup verbatim, collected into one
 * module. The page repeats three examples verbatim (the icon-only FAB under Usage, Accessibility and FAB); each is
 * kept once.
 */

export interface Example {
  /** The example's name, as the specs title it. */
  name: string;
  /** Its markup, verbatim from the Material docs page. */
  markup: string;
}

// The branded logo the branded FAB examples use, verbatim.
const LOGO = `<svg slot="icon" viewBox="0 0 36 36">
    <path fill="#34A853" d="M16 16v14h4V20z"></path>
    <path fill="#4285F4" d="M30 16H20l-4 4h14z"></path>
    <path fill="#FBBC05" d="M6 16v4h10l4-4z"></path>
    <path fill="#EA4335" d="M20 16V6h-4v14z"></path>
    <path fill="none" d="M0 0h36v36H0z"></path>
  </svg>`;

export const examples: Example[] = [
  {
    name: 'usage',
    markup: `<md-fab aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'lowered',
    markup: `<md-fab lowered aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'accessibility extended',
    markup: `<md-fab label="Edit" aria-label="Edit Comment">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'extended',
    markup: `<md-fab label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'without icon',
    markup: '<md-fab label="Reroute"></md-fab>',
  },
  {
    name: 'colors',
    markup: `<md-fab variant="primary" aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>
<md-fab variant="secondary" aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>
<md-fab variant="tertiary" aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'sizes',
    markup: `<md-fab size="small" touch-target="none" aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>
<md-fab size="small" aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>
<md-fab aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>
<md-fab size="large" aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'branded',
    markup: `<md-branded-fab size="small" aria-label="Add">
  ${LOGO}
</md-branded-fab>`,
  },
  {
    name: 'branded extended',
    markup: `<md-branded-fab label="Add">
  ${LOGO}
</md-branded-fab>`,
  },
  {
    name: 'branded sizes',
    markup: `<md-branded-fab aria-label="Add">
  ${LOGO}
</md-branded-fab>
<md-branded-fab size="large" aria-label="Add">
  ${LOGO}
</md-branded-fab>`,
  },
  {
    name: 'fab theming',
    markup: `<style>
  :root {
    --md-sys-color-surface-container-high: #e3e9e9;
    --md-sys-color-primary: #006a6a;
    --md-fab-container-shape: 0px;
    --md-fab-icon-size: 36px;
    background-color: #f4fbfa;
  }
</style>
<md-fab aria-label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'extended fab theming',
    markup: `<style>
  :root {
    --md-sys-color-surface-container-high: #e3e9e9;
    --md-sys-color-on-surface: #161d1d;
    --md-sys-color-primary: #006a6a;
    --md-fab-container-shape: 0px;
    --md-fab-icon-size: 36px;
    background-color: #f4fbfa;
  }
</style>
<md-fab label="Edit">
  <md-icon slot="icon">edit</md-icon>
</md-fab>`,
  },
  {
    name: 'branded fab theming',
    markup: `<style>
  :root {
    --md-sys-color-surface-container-high: #e3e9e9;
    --md-sys-color-on-surface: #161d1d;
    --md-fab-branded-icon-size: 48px;
    --md-fab-branded-container-shape: 0px;
    background-color: #f4fbfa;
  }
</style>
<md-branded-fab size="small" aria-label="Add">
  ${LOGO}
</md-branded-fab>
<md-branded-fab size="small" label="Add">
  ${LOGO}
</md-branded-fab>`,
  },
];
