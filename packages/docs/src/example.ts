// The documents of the live examples: Substance's browser runtime and the example's markup, each in its own frame so its
// styles (a theming example sets tokens on :root) apply to it alone, as in the visual differential. A frame takes the
// site stylesheet (Roboto, the icon font and the default colour scheme) and attaches to the page's theme, so it renders in
// the scheme the reader picked. Original to Substance.
import { withBase } from './base.js';
import { frameThemeScript } from './theme.js';

export interface ExampleOptions {
  /** Markup before the example's own (a control the example needs, such as a button that opens a dialog). */
  before?: string;
  /** Centres the example in its frame (the header card). */
  centered?: boolean;
}

const BODY = 'body{margin:8px;color:var(--md-sys-color-on-surface)}';
const CENTERED = 'html,body{height:100%}body{margin:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;'
  + 'justify-content:center;align-content:center;color:var(--md-sys-color-on-surface)}';

export function exampleDocument(markup: string, options: ExampleOptions = {}): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<link rel="stylesheet" href="${withBase('/_litro/substance.css')}">`,
    frameThemeScript,
    `<script type="module" src="${withBase('/_litro/substance.js')}"></script>`,
    `<style>${options.centered ? CENTERED : BODY}</style></head><body>`,
    options.before ?? '',
    markup,
    '</body></html>',
  ].join('');
}
