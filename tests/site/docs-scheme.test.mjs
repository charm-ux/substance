// The documentation site's default colour scheme (packages/docs/src/scheme.css) is material-web.dev's: generated from
// source colour #ECAA2E with SchemeContent by the pinned @material/material-color-utilities, light and dark. The committed
// stylesheet must equal a fresh generation byte for byte. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCHEME_FILE, schemeCss } from '../../packages/docs/scripts/scheme.mjs';
import { DEFAULT_SEED, themeFromSourceColor } from '../../packages/docs/src/color.ts';

test('the committed default scheme equals a fresh generation', () => {
  assert.equal(readFileSync(SCHEME_FILE, 'utf8'), schemeCss(), 'run node packages/docs/scripts/scheme.mjs');
});

test('the default scheme is material-web.dev\'s: #ECAA2E, SchemeContent, light and dark', () => {
  assert.equal(DEFAULT_SEED, '#ECAA2E');
  const light = themeFromSourceColor(DEFAULT_SEED, false);
  const dark = themeFromSourceColor(DEFAULT_SEED, true);
  // The 37 system colours the catalog applies, each a #rrggbb value.
  assert.equal(Object.keys(light).length, 37);
  assert.deepEqual(Object.keys(dark), Object.keys(light));
  for (const value of [...Object.values(light), ...Object.values(dark)]) assert.match(value, /^#[0-9a-f]{6}$/);
  // An independent anchor: material-web.dev's page declares its dark surface-container as the browser theme colour.
  assert.equal(dark['surface-container'], '#251f16');
  const css = schemeCss();
  assert.ok(css.includes(`:root{--md-sys-color-background:${light.background};`));
  assert.ok(css.includes(`@media (prefers-color-scheme: dark){:root{--md-sys-color-background:${dark.background};`));
});
