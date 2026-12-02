// md-dialog as the differential specs see it: its entry modules in each library, the parts whose computed styles the
// token diff compares, the states it is rendered in, its public tokens, and the examples of its docs page.
//
// The examples are the HTML examples of @material/web 2.5.0's docs page docs/components/dialog.md (Apache-2.0, Copyright
// Google LLC), in page order, verbatim; the docs page renders the same module.
import { tokensFromInventory } from './support/token-diff.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

export const PAGE = 'dialog';

export const entries = {
  material: [`${MATERIAL}dialog/dialog.js`],
  substance: [substanceUrl('dialog/dialog')],
};

// The examples also use <md-text-button>, which both libraries have: each page loads its own library's.
export const exampleEntries = {
  material: [...entries.material, `${MATERIAL}button/text-button.js`],
  substance: [...entries.substance, substanceUrl('button/text-button')],
};

// The slotted sections: an icon, a headline, content (a dialog form) and actions (native buttons, so only the dialog's
// own styles are read).
const ICON = '<svg slot="icon" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
const HEADLINE = '<div slot="headline">Headline</div>';
const CONTENT = '<form slot="content" id="f" method="dialog">Supporting text</form>';
const LONG = '<form slot="content" id="f" method="dialog"><div style="height: 2000px">Supporting text</div></form>';
const ACTIONS = '<div slot="actions"><button form="f" value="cancel">Cancel</button><button form="f" value="ok">Ok</button></div>';
// Opened with its animation: the token harness runs it to its end (finishing it costs the harness another round of
// updates and a frame), so the scroll observer has reported the scroll position before the styles are read. Opened with
// `quick`, the styles could be read before it reports, while the dialog still shows as scrollable.
const dialog = (content, attributes = ' open') => `<md-dialog${attributes}>${content}</md-dialog>`;

export const component = {
  tag: 'md-dialog',
  entries: { reference: entries.material[0], candidate: entries.substance[0] },
  // The host (display: contents; it carries the size and shape the dialog inherits), the scrim, the native dialog, the
  // container and its colour layer, the headline and its heading, the icon box, the scroller and the content, the
  // actions, the two dividers, and each slotted section.
  parts: {
    host: {},
    scrim: { shadow: '.scrim' },
    dialog: { shadow: 'dialog' },
    container: { shadow: '.container' },
    'container layer': { shadow: '.container', pseudo: '::before' },
    headline: { shadow: '.headline' },
    heading: { shadow: 'h2' },
    icon: { shadow: '.icon' },
    scroller: { shadow: '.scroller' },
    content: { shadow: '.content' },
    actions: { shadow: '.actions' },
    'headline divider': { shadow: '.headline md-divider' },
    'actions divider': { shadow: '.actions md-divider' },
    'slotted icon': { light: '[slot=icon]' },
    'slotted headline': { light: '[slot=headline]' },
    'slotted content': { light: '[slot=content]' },
    'slotted actions': { light: '[slot=actions]' },
  },
  // Closed; open with a headline, content and actions, in both directions (the corners are logical); open with an icon
  // too; open with content only; and open with content that scrolls (the top divider hidden, the bottom one shown).
  states: {
    closed: { markup: dialog(HEADLINE + CONTENT + ACTIONS, '') },
    open: { markup: dialog(HEADLINE + CONTENT + ACTIONS) },
    'open rtl': { markup: dialog(HEADLINE + CONTENT + ACTIONS), dir: 'rtl' },
    'open icon': { markup: dialog(ICON + HEADLINE + CONTENT + ACTIONS) },
    'open content only': { markup: dialog(CONTENT) },
    'open scrolling': { markup: dialog(HEADLINE + LONG + ACTIONS) },
  },
};

// The public tokens md-dialog reads, with their fallbacks, from the token inventory (inventory/tokens.json).
export const tokens = tokensFromInventory('dialog');

// Probe values for the tokens whose default is not a colour, length or number the harness recognises (a font family) or
// whose numeric probe would be invalid for the property (a font weight).
export function probe(token) {
  if (/-font$|typeface-(?:brand|plain)$/.test(token)) return 'serif';
  if (/-weight$|weight-regular$/.test(token)) return '700';
  return null;
}

// The icon's tokens style the slotted icon, so they show only in the state that has one. Every other token shows in
// every state (closed too: the computed styles of the closed dialog's parts carry the token). The token diff proves both:
// that such a token changes nothing in a listed state and something in every other one.
const ICON_STATE = 'open icon';
const ICON_TOKENS = [...tokens.keys()].filter(t => /^--md-dialog-icon-|^--md-sys-color-secondary$/.test(t));
export const noEffect = Object.fromEntries(ICON_TOKENS.map(token => [token,
  Object.fromEntries(Object.keys(component.states).filter(s => s !== ICON_STATE).map(s => [s, ICON_STATE]))]));

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/dialog.ts).
export { examples } from '../../packages/docs/src/examples/dialog.ts';
