/**
 * @license
 * Copyright 2023 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: the catalog's src/utils/theme.ts, src/utils/apply-theme-string.ts and src/inline/apply-saved-theme.ts,
 * combined into one synchronous head script that needs no colour library: the saved choice holds the source colour, the
 * mode and the light and dark schemes generated from it, so the script applies the right one before the first paint and
 * when the system's preference changes in "auto". The default scheme is a stylesheet (src/scheme.css), not a saved
 * string. Storage is namespaced, every access is guarded (a choice whose write fails holds for the page), saved values
 * are validated before use, other tabs follow a change, and example frames attach to the page so they render in the
 * same scheme.
 */
import { withBase } from './base.js';

export type ColorMode = 'light' | 'dark' | 'auto';

/** A saved choice: the source colour, the mode, and the declarations of its light and dark schemes. */
export interface ThemeState {
  seed: string;
  mode: ColorMode;
  light: string;
  dark: string;
}

export const THEME_STORAGE_KEY = 'substance-docs-theme';
/** Dispatched on window by the head script each time it applies the scheme. */
export const THEME_CHANGE_EVENT = 'substance-docs-theme-change';

const script = [
  '(function(){',
  `var K=${JSON.stringify(THEME_STORAGE_KEY)},E=${JSON.stringify(THEME_CHANGE_EVENT)},d=document,mem=null,docs=[],`,
  // Only well-formed declarations of system colours are ever written into a stylesheet.
  'R=/^(--md-sys-color-[a-z-]+:#[0-9a-f]{6};){1,64}$/;',
  'function ok(s){return!!s&&typeof s==="object"&&/^#[0-9a-fA-F]{6}$/.test(s.seed)',
  '&&(s.mode==="light"||s.mode==="dark"||s.mode==="auto")&&R.test(s.light)&&R.test(s.dark)}',
  // mem holds a choice whose storage write failed; it is authoritative for this page until another tab writes one.
  'function g(){if(mem)return mem;try{var s=JSON.parse(localStorage.getItem(K));if(ok(s))return s}catch(e){}return null}',
  // A fresh query each time: WebKit updates an existing MediaQueryList only when it next notifies its listeners.
  'function sd(){return!!window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches}',
  'function dk(s){var m=s?s.mode:"auto";return m==="dark"||(m==="auto"&&sd())}',
  // With no saved choice the default stylesheet applies. On the page, :root:root wins over it wherever it is loaded. In
  // a frame the choice is a default for the example, not an override: a plain :root rule placed after the site
  // stylesheet (the frame script runs right after it) and before the example's markup, so an example that sets system
  // colours on :root (the theming examples) keeps them.
  'function css(f){var s=g();if(!s)return"";var k=dk(s);',
  'return(f?":root":":root:root")+"{color-scheme:"+(k?"dark":"light")+";"+(k?s.dark:s.light)+"}"}',
  'function put(doc,c){var e=doc.getElementById(K);if(!e){e=doc.createElement("style");e.id=K;',
  '(doc.head||doc.documentElement).appendChild(e)}if(e.textContent!==c)e.textContent=c}',
  'function a(){var c=css(),cf=css(1);put(d,c);',
  // A frame's document drops out once its frame is gone.
  'docs=docs.filter(function(x){if(!x.defaultView)return false;try{put(x,cf);return true}catch(e){return false}});',
  'try{window.dispatchEvent(new CustomEvent(E))}catch(e){}}',
  'a();',
  'if(window.matchMedia){var m=window.matchMedia("(prefers-color-scheme: dark)");',
  'if(m.addEventListener)m.addEventListener("change",a);else if(m.addListener)m.addListener(a)}',
  'window.addEventListener("storage",function(e){if(e.key===K||e.key===null){mem=null;a()}});',
  'window.__substanceDocsTheme={get:g,isDark:function(){return dk(g())},',
  'set:function(s){if(!ok(s))return;try{localStorage.setItem(K,JSON.stringify(s));mem=null}catch(e){mem=s}a()},',
  'attach:function(doc){if(docs.indexOf(doc)<0)docs.push(doc);put(doc,css(1))}};',
  '})();',
].join('');

// The site's own root rules (the example frames do not take them): the catalog's global.css background and text colour.
const siteRoot = 'html{background-color:var(--md-sys-color-surface-container);color:var(--md-sys-color-on-surface)}'
  + 'body{margin:0}';

/**
 * Markup for every page's <head>: the site stylesheet (fonts and the default scheme) linked before the first paint, the
 * site's root rules, then the synchronous theme script.
 */
export const themeHead = `<link rel="stylesheet" href="${withBase('/_litro/substance.css')}">`
  + `<style>${siteRoot}</style><script>${script}</script>`;

/** For an example frame's <head>, after its stylesheet: attaches the frame to the page's scheme. */
export const frameThemeScript = '<script>try{parent.__substanceDocsTheme.attach(document)}catch(e){}</script>';

interface ThemeApi {
  get(): ThemeState | null;
  isDark(): boolean;
  set(state: ThemeState): void;
  attach(doc: Document): void;
}

/** The head script's API in the browser; undefined on the server. */
export function themeApi(): ThemeApi | undefined {
  return typeof window === 'undefined' ? undefined : (window as unknown as { __substanceDocsTheme?: ThemeApi }).__substanceDocsTheme;
}
