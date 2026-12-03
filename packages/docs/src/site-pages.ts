// The site's pages, in the navigation drawer's order: a section heading, then its pages. A new page adds one line here.
// Labels follow material-web.dev's drawer. Original to Substance.

export interface SitePage {
  /** Root-absolute path without the base, as the page's route. */
  path: string;
  label: string;
}

export interface SiteSection {
  heading: string;
  pages: SitePage[];
}

export const SECTIONS: SiteSection[] = [
  { heading: 'About', pages: [{ path: '/', label: 'Home' }] },
  {
    heading: 'Components',
    pages: [
      { path: '/components/button', label: 'Buttons' },
      { path: '/components/checkbox', label: 'Checkbox' },
      { path: '/components/chip', label: 'Chips' },
      { path: '/components/dialog', label: 'Dialogs' },
      { path: '/components/divider', label: 'Divider' },
      { path: '/components/fab', label: 'Floating action button (FAB)' },
      { path: '/components/field', label: 'Fields' },
      { path: '/components/icon', label: 'Icon' },
      { path: '/components/icon-button', label: 'Icon Buttons' },
      { path: '/components/list', label: 'Lists' },
      { path: '/components/menu', label: 'Menus' },
      { path: '/components/progress', label: 'Progress indicators' },
      { path: '/components/radio', label: 'Radio' },
      { path: '/components/select', label: 'Select' },
      { path: '/components/slider', label: 'Sliders' },
      { path: '/components/switch', label: 'Switch' },
      { path: '/components/tabs', label: 'Tabs' },
      { path: '/components/text-field', label: 'Text field' },
    ],
  },
];
