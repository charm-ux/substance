// The docs site's GitHub mark is GitHub's published file, unmodified: the constant in packages/docs/src/github-mark.ts
// is byte for byte SVG/GitHub_Invertocat_Black.svg from GitHub's logo package, whose SHA-256 the file records.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = readFileSync(path.join(ROOT, 'packages/docs/src/github-mark.ts'), 'utf8');
const PUBLISHED_SHA256 = '693d7abe6f899646cc2e96856723b45e95f71885a54910b2749f6decdf7e1ee1';

test('the GitHub mark is GitHub_Invertocat_Black.svg, byte for byte', () => {
  const match = /export const GITHUB_INVERTOCAT_BLACK_SVG = `([^`$\\]*)`;/.exec(SOURCE);
  assert.ok(match, 'the mark is one plain template literal');
  const bytes = Buffer.from(match[1], 'utf8');
  assert.equal(bytes.length, 1559);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), PUBLISHED_SHA256);
  assert.ok(SOURCE.includes(PUBLISHED_SHA256), 'the file records the published hash');
});

test('the mark is not recorded as Apache-licensed or adapted from material-web', () => {
  assert.doesNotMatch(SOURCE, /SPDX-License-Identifier|Copyright \d{4} Google LLC|Adapted from @material\/web/);
  const ledger = JSON.parse(readFileSync(path.join(ROOT, 'provenance.json'), 'utf8'));
  assert.equal(Object.hasOwn(ledger, 'packages/docs/src/github-mark.ts'), false);
});
