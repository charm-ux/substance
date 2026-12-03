// scripts/inventory/material-web-catalog.mjs: the pure parts of the adapted-catalog --check (which reads the pinned
// commit's archive over the network, so it is not run here). Synthetic archives and entries only; no network.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { catalogEntries, checkEntries, filesFromArchive } from '../../scripts/inventory/material-web-catalog.mjs';
import { COMMIT } from '../../scripts/vendor/material-web.mjs';

const sha256 = text => createHash('sha256').update(text).digest('hex');
const UPSTREAM = 'catalog/src/components/nav-drawer.ts';
const SOURCE = '/**\n * @license\n * Copyright 2023 Google LLC\n * SPDX-License-Identifier: Apache-2.0\n */\nexport class NavDrawer {}\n';
const entry = (over = {}) => ({ kind: 'adapted-catalog', upstream: UPSTREAM, commit: COMMIT, copyright: 'Copyright 2023 Google LLC',
  sha256: sha256(SOURCE), ...over });

function block(name, size, type) {
  const h = Buffer.alloc(512);
  h.write(name, 0, 'utf8');
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124); h.write('00000000000\0', 136);
  h.write('        ', 148); h.write(type, 156); h.write('ustar\0', 257); h.write('00', 263);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
}
const pad = b => Buffer.concat([b, Buffer.alloc((512 - (b.length % 512)) % 512)]);
function paxRecord(key, value) {
  const body = ` ${key}=${value}\n`;
  let n = body.length + 1;
  while (`${n}${body}`.length !== n) n = `${n}${body}`.length;
  return `${n}${body}`;
}
function archive(files, { comment = COMMIT, dirs = [] } = {}) {
  const top = `material-web-${COMMIT}`;
  const g = Buffer.from(paxRecord('comment', comment));
  const parts = [block('pax_global_header', g.length, 'g'), pad(g), block(`${top}/`, 0, '5')];
  for (const dir of dirs) parts.push(block(`${top}/${dir}/`, 0, '5'));
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    parts.push(block(`${top}/${name}`, data.length, '0'), pad(data));
  }
  parts.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(parts));
}

test('entries: only adapted-catalog entries, each well formed', () => {
  const ledger = { 'packages/docs/src/shell.ts': entry(), 'packages/substance/src/a.ts': 'own',
    'packages/substance/src/b.ts': { kind: 'adapted', upstream: 'b.js' } };
  assert.deepEqual(catalogEntries(ledger), [{ path: 'packages/docs/src/shell.ts', upstream: UPSTREAM,
    copyright: 'Copyright 2023 Google LLC', sha256: sha256(SOURCE) }]);
  assert.throws(() => catalogEntries({ 'packages/docs/src/shell.ts': entry({ commit: 'f'.repeat(40) }) }), /entry-bad-catalog/);
  assert.throws(() => catalogEntries({ 'packages/docs/src/shell.ts': entry({ sha256: 'x' }) }), /entry-bad-catalog/);
});

test('archive: the named regular files of the pinned commit only', () => {
  const files = filesFromArchive(archive({ [UPSTREAM]: SOURCE, 'catalog/other.ts': 'x' }, { dirs: ['catalog/src/utils'] }),
    [UPSTREAM, 'catalog/src/utils', 'catalog/missing.ts']);
  assert.deepEqual([...files.keys()], [UPSTREAM]);
  assert.equal(files.get(UPSTREAM).toString('utf8'), SOURCE);
  assert.throws(() => filesFromArchive(archive({ [UPSTREAM]: SOURCE }, { comment: 'f'.repeat(40) }), [UPSTREAM]),
    /does not name the pinned commit/);
});

test('check: the path exists at the commit, the hash matches and the copyright line is upstream\'s', () => {
  const files = new Map([[UPSTREAM, Buffer.from(SOURCE)]]);
  const one = over => checkEntries(catalogEntries({ 'packages/docs/src/shell.ts': entry(over) }), files)[0].problem;
  assert.equal(one(), undefined);
  assert.equal(one({ upstream: 'catalog/src/components/top-app-bar.ts' }), 'upstream-missing-at-commit');
  assert.equal(one({ sha256: sha256(`${SOURCE} `) }), 'upstream-hash-mismatch');
  // The hash matches but the recorded copyright line is not the file's own.
  assert.equal(one({ copyright: 'Copyright 2024 Google LLC' }), 'upstream-copyright-not-upstream');
  const later = `${'\n'.repeat(12)}${SOURCE}`;
  assert.equal(checkEntries([{ path: 'p', upstream: UPSTREAM, copyright: 'Copyright 2023 Google LLC', sha256: sha256(later) }],
    new Map([[UPSTREAM, Buffer.from(later)]]))[0].problem, 'upstream-copyright-not-upstream', 'only the first lines count');
});
