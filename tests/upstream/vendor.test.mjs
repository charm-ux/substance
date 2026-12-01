// The vendored upstream tests (tests/upstream/material-web-2.5.0/) are exactly the files the lock pins: every file the
// lock lists exists with its SHA-256, nothing else is there, and the test files are the commit's complete non-labs
// `*_test.ts` set. Negative fixtures, generated at run time in a temporary copy, prove that one changed byte, a missing,
// extra or non-regular file, a stripped header or a tampered lock all fail, and that the vendor script only ever
// addresses the upstream archive by the full commit SHA.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  COMMIT, LOCK, SUITE, TAG, archiveUrl, buildFromArchive, lockProblems, readLock, readTar, relativeImports, verifyTree,
} from '../../scripts/vendor/material-web.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = 'scripts/vendor/material-web.mjs';
const lock = readLock(root);

const SUPPORT = ['testing/environment.ts', 'testing/forms.ts', 'testing/harness.ts', 'testing/skip-animations.ts',
  'testing/table/internal/test-table.ts', 'testing/templates.ts', 'testing/tokens.ts', 'testing/transform-pseudo-classes.ts'];

test('the lock pins the 2.5.0 commit by SHA and lists the commit\'s 62 non-labs test files', () => {
  assert.deepEqual(lockProblems(lock), []);
  assert.equal(COMMIT, 'b4de401eb665ec63474f39319a4ba8f2145974cc');
  assert.equal(TAG, 'v2.5.0');
  assert.equal(lock.commit, COMMIT);
  assert.equal(lock.tag, TAG);
  assert.equal(lock.license, 'Apache-2.0');
  assert.equal(lock.archive, `https://codeload.github.com/material-components/material-web/tar.gz/${COMMIT}`);
  assert.equal(lock.suite, SUITE);
  assert.equal(lock.tests.length, 62);
  assert.ok(lock.tests.every(p => p.endsWith('_test.ts') && !p.startsWith('labs/')));
  for (const p of ['button/internal/button_test.ts', 'textfield/harness_test.ts', 'migrations/v2/query-selector-aria_test.ts',
    'testing/tokens_test.ts', 'testing/skip-animations_test.ts', 'testing/table/internal/test-table_test.ts']) {
    assert.ok(lock.tests.includes(p), p);
  }
  // Every top-level testing/ helper, plus the one helper outside it that a test imports (test-table_test.ts imports
  // ./test-table.js). The rest of testing/table/ (the public wrapper and its Sass) is imported by no vendored test.
  assert.deepEqual(lock.support, SUPPORT);
  // Upstream ships this one test without a licence header; it is vendored as is.
  assert.deepEqual(lock.headerless, ['internal/controller/is-rtl_test.ts']);
  assert.equal(Object.keys(lock.files).length, 70);
  assert.ok(Object.values(lock.files).every(h => /^sha256:[0-9a-f]{64}$/.test(h)));
});

test('the vendored tree matches the lock exactly: every file, its SHA-256, its header, and nothing else', () => {
  assert.deepEqual(verifyTree(root, lock), []);
  const r = spawnSync(process.execPath, [path.join(root, SCRIPT), 'verify'], { encoding: 'utf8' });
  assert.equal(r.stderr, '');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `vendor: 70 files match the lock (62 tests, 8 support) at ${COMMIT}\n`);
  // Git never converts the vendored bytes' line endings (.gitattributes), so every checkout hashes the same.
  const attr = spawnSync('git', ['-C', root, 'check-attr', 'text', '--', `${SUITE}/${lock.tests[0]}`, `${SUITE}/testing/table/internal/test-table.ts`],
    { encoding: 'utf8' });
  assert.equal(attr.status, 0);
  assert.equal(attr.stdout, `${SUITE}/${lock.tests[0]}: text: unset\n${SUITE}/testing/table/internal/test-table.ts: text: unset\n`);
});

// A private copy of the script, the lock and the vendored tree, so the fixtures never touch the checkout.
function copy() {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-vendor-'));
  for (const rel of [SCRIPT, LOCK, SUITE]) cpSync(path.join(root, rel), path.join(dir, rel), { recursive: true });
  return dir;
}
const cli = dir => spawnSync(process.execPath, [path.join(dir, SCRIPT), 'verify'], { encoding: 'utf8' });

test('negative fixture: one changed byte in a vendored file fails, and restoring it passes again', () => {
  const dir = copy();
  try {
    const rel = 'button/internal/button_test.ts';
    const file = path.join(dir, SUITE, rel);
    const original = readFileSync(file);
    const changed = Buffer.from(original);
    const at = Math.floor(changed.length / 2);
    changed[at] ^= 0x01;
    writeFileSync(file, changed);
    assert.equal(Buffer.compare(changed, original) !== 0 && changed.length === original.length, true);
    assert.deepEqual(verifyTree(dir, lock), [`tree: ${rel} does not match its SHA-256`]);
    const r = cli(dir);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.equal(r.stderr, `vendor: tree: ${rel} does not match its SHA-256\n`);
    writeFileSync(file, original);
    assert.equal(cli(dir).status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('negative fixtures: missing, extra and non-regular files, a stripped header and a tampered lock all fail', () => {
  const cases = [
    ['missing file', d => unlinkSync(path.join(d, SUITE, 'testing/harness.ts')), ['tree: testing/harness.ts is missing']],
    ['extra file', d => writeFileSync(path.join(d, SUITE, 'button/extra_test.ts'), 'x'), ['tree: button/extra_test.ts is not in the lock']],
    ['extra empty directory is fine, a file in it is not', d => { mkdirSync(path.join(d, SUITE, 'labs/x'), { recursive: true }); writeFileSync(path.join(d, SUITE, 'labs/x/a_test.ts'), ''); },
      ['tree: labs/x/a_test.ts is not in the lock']],
    // Names an object inherits are ordinary names, at the suite's top level and below it.
    ['inherited names', d => { for (const n of ['__proto__', 'constructor', 'toString', 'testing/hasOwnProperty']) writeFileSync(path.join(d, SUITE, n), 'x'); },
      ['tree: __proto__ is not in the lock', 'tree: constructor is not in the lock', 'tree: testing/hasOwnProperty is not in the lock', 'tree: toString is not in the lock']],
    ['symlink', d => symlinkSync('harness.ts', path.join(d, SUITE, 'testing/link.ts')), ['tree: testing/link.ts is not a regular file or directory']],
    ['replaced by a symlink', d => { unlinkSync(path.join(d, SUITE, 'testing/forms.ts')); symlinkSync('harness.ts', path.join(d, SUITE, 'testing/forms.ts')); },
      ['tree: testing/forms.ts is not a regular file or directory', 'tree: testing/forms.ts is missing']],
    ['suite removed', d => rmSync(path.join(d, SUITE), { recursive: true }), [`tree: ${SUITE} is missing`]],
    ['stripped header', d => {
      const f = path.join(d, SUITE, 'divider/divider_test.ts');
      writeFileSync(f, readFileSync(f, 'utf8').replace(/^\/\*\*\n[\s\S]*?\*\/\n/, ''));
    }, ['tree: divider/divider_test.ts does not match its SHA-256', 'tree: divider/divider_test.ts lacks the upstream licence header']],
  ];
  for (const [name, make, expected] of cases) {
    const dir = copy();
    try {
      make(dir);
      assert.deepEqual(verifyTree(dir, lock), expected, name);
      assert.equal(cli(dir).status, 1, name);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const tampered = [
    ['a test dropped from the list', l => { l.tests = l.tests.filter(p => p !== 'radio/radio_test.ts'); }, /files are not exactly/],
    ['a test dropped entirely', l => { l.tests = l.tests.filter(p => p !== 'radio/radio_test.ts'); delete l.files['radio/radio_test.ts']; }, /radio\/radio_test\.ts is not in the lock/],
    ['an imported helper dropped', l => { l.support = l.support.filter(p => p !== 'testing/forms.ts'); delete l.files['testing/forms.ts']; },
      /testing\/forms\.ts is imported by the tests but not vendored/],
    ['a labs test listed', l => { l.tests = [...l.tests, 'labs/card/card_test.ts'].sort(); l.files['labs/card/card_test.ts'] = `sha256:${'a'.repeat(64)}`; }, /not a non-labs test file/],
    ['a hash changed', l => { l.files['radio/radio_test.ts'] = `sha256:${'0'.repeat(64)}`; }, /radio_test\.ts does not match its SHA-256/],
    ['a weak hash', l => { l.files['radio/radio_test.ts'] = 'sha256:abc'; }, /has no SHA-256/],
    ['an unprefixed hash', l => { l.files['radio/radio_test.ts'] = l.files['radio/radio_test.ts'].slice(7); }, /has no SHA-256/],
    ['another commit', l => { l.commit = 'c'.repeat(40); }, /not the pinned commit/],
    ['the archive by tag', l => { l.archive = l.archive.replace(COMMIT, TAG); }, /not addressed by the commit SHA/],
    ['unsorted tests', l => { l.tests = [...l.tests].reverse(); }, /tests is not sorted/],
    ['an escaping path', l => { l.support = [...l.support, 'testing/../../x.ts'].sort(); }, /unsafe path/],
    ['an inherited name listed headerless', l => { l.headerless = ['constructor']; }, /headerless constructor is not vendored/],
    ['headerless cleared', l => { l.headerless = []; }, /is-rtl_test\.ts lacks the upstream licence header/],
    ['a headed file listed headerless', l => { l.headerless = [...l.headerless, 'radio/radio_test.ts'].sort(); }, /radio_test\.ts has a header/],
  ];
  for (const [name, change, pattern] of tampered) {
    const l = structuredClone(lock);
    change(l);
    const problems = verifyTree(root, l);
    assert.ok(problems.some(p => pattern.test(p)), `${name}: ${problems.join('; ')}`);
  }
});

test('the archive is addressed only by a full commit SHA, never by a branch or tag name', () => {
  assert.equal(archiveUrl(COMMIT), `https://codeload.github.com/material-components/material-web/tar.gz/${COMMIT}`);
  for (const ref of [TAG, 'main', '2.5.0', COMMIT.slice(0, 7), COMMIT.toUpperCase(), `${COMMIT}0`, '', undefined]) {
    assert.throws(() => archiveUrl(ref), /full 40-hex SHA/, String(ref));
  }
  const source = readFileSync(path.join(root, SCRIPT), 'utf8');
  assert.equal([...source.matchAll(/\bfetch\(/g)].length, 1, 'one network call');
  assert.deepEqual([...source.matchAll(/\bdownload\(([^)]*\)?)/g)].map(m => m[1]), ['url)', 'archiveUrl(COMMIT)'],
    'download is defined once and called once, with the archive of the pinned commit');
  assert.doesNotMatch(source, /raw\.githubusercontent|\/refs\/|tar\.gz\/v|tar\.gz\/main|api\.github/);
});

// A ustar archive in memory, laid out like GitHub's commit archives (pax global header naming the commit, one top
// directory, long paths split into the prefix field).
function block(name, size, type) {
  const h = Buffer.alloc(512);
  let prefix = '';
  if (name.length > 100) { const i = name.lastIndexOf('/', name.length - 2); prefix = name.slice(0, i); name = name.slice(i + 1); }
  h.write(name, 0, 'utf8');
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124); h.write('00000000000\0', 136);
  h.write('        ', 148); h.write(type, 156); h.write('ustar\0', 257); h.write('00', 263); h.write(prefix, 345, 'utf8');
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
function archive(files, { comment = COMMIT, top = `material-web-${COMMIT}`, types = {}, raw = false } = {}) {
  const parts = [];
  const g = Buffer.from(paxRecord('comment', comment));
  parts.push(block('pax_global_header', g.length, 'g'), pad(g));
  parts.push(block(`${top}/`, 0, '5'));
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const type = types[name] ?? '0';
    parts.push(block(`${top}/${name}`, type === '0' ? data.length : 0, type));
    if (type === '0') parts.push(pad(data));
  }
  parts.push(Buffer.alloc(1024));
  const tar = Buffer.concat(parts);
  return raw ? tar : gzipSync(tar);
}
const H = '/**\n * @license\n * Copyright 2023 Google LLC\n * SPDX-License-Identifier: Apache-2.0\n */\n';
const UPSTREAM = {
  'README.md': '# x\n',
  'button/button_test.ts': `${H}import {Environment} from '../testing/environment.js';\nimport './button.js';\n`,
  'button/button.ts': `${H}export {};\n`,
  'internal/x_test.ts': `import {
  thing,
} from '../testing/harness.js';\n`,
  'labs/card/card_test.ts': `${H}import '../../testing/labs-only.js';\n`,
  'testing/environment.ts': `${H}import {a} from './skip.js';\n`,
  'testing/skip.ts': `${H}export const a = 1;\n`,
  'testing/harness.ts': `${H}import {t} from './table/internal/deep/very-long-directory-name-to-force-the-ustar-prefix-field/table.js';\n`,
  'testing/table/internal/deep/very-long-directory-name-to-force-the-ustar-prefix-field/table.ts': `${H}export const t = 1;\n`,
  'testing/table/public.ts': `${H}export {};\n`,
  'testing/labs-only.ts': `${H}export {};\n`,
  'testing/tokens_test.ts': `${H}import {x} from './tokens.js';\n`,
  'testing/tokens.ts': `${H}export const x = 1;\n`,
};

test('the selection from a commit archive: non-labs tests, top-level testing helpers and the helpers the tests import', () => {
  const { lock: l, files } = buildFromArchive(archive(UPSTREAM));
  assert.deepEqual(l.tests, ['button/button_test.ts', 'internal/x_test.ts', 'testing/tokens_test.ts']);
  assert.deepEqual(l.support, ['testing/environment.ts', 'testing/harness.ts', 'testing/labs-only.ts', 'testing/skip.ts',
    'testing/table/internal/deep/very-long-directory-name-to-force-the-ustar-prefix-field/table.ts', 'testing/tokens.ts']);
  assert.deepEqual(l.headerless, ['internal/x_test.ts']);
  assert.equal(l.archive, archiveUrl(COMMIT));
  assert.deepEqual([...files.keys()], Object.keys(l.files));
  for (const [p, b] of files) assert.equal(b.toString(), UPSTREAM[p], p);
  assert.deepEqual(lockProblems(l), []);
  assert.deepEqual(relativeImports(UPSTREAM['internal/x_test.ts']), ['../testing/harness.js']);
  assert.deepEqual(relativeImports("// import 'jasmine';\nimport {html} from 'lit';\nimport './a.js';\nexport * from '../b.js';\n"), ['./a.js', '../b.js']);
});

test('a commit archive that is not exactly the pinned commit\'s is refused', () => {
  const without = name => Object.fromEntries(Object.entries(UPSTREAM).filter(([p]) => p !== name));
  const bad = [
    ['another commit', archive(UPSTREAM, { comment: 'c'.repeat(40) }), /does not name the pinned commit/],
    ['entries outside the commit directory', archive(UPSTREAM, { top: 'other' }), /outside the commit directory/],
    ['a test that is a symlink', archive(UPSTREAM, { types: { 'button/button_test.ts': '2' } }), /button_test\.ts is not a regular file/],
    ['a helper that is a symlink', archive(UPSTREAM, { types: { 'testing/skip.ts': '2' } }), /unresolved test imports: testing\/skip\.ts/],
    ['a helper that is missing', archive(without('testing/skip.ts')), /unresolved test imports: testing\/skip\.ts/],
    ['an import that leaves the repository', archive({ ...UPSTREAM, 'a_test.ts': "import '../../x.js';\n" }), /unresolved test imports: a_test\.ts -> \.\.\/\.\.\/x\.js/],
    ['an unsafe entry path', archive({ ...UPSTREAM, '../x.ts': '' }), /unsafe entry path/],
  ];
  for (const [name, gz, pattern] of bad) assert.throws(() => buildFromArchive(gz), pattern, name);
  const tar = archive(UPSTREAM, { raw: true });
  const corrupt = Buffer.from(tar);
  corrupt[1024 + 3] ^= 0x01;
  assert.throws(() => readTar(corrupt), /checksum mismatch/);
  assert.throws(() => readTar(tar.subarray(0, tar.length - 1024)), /end-of-archive/);
  assert.throws(() => buildFromArchive(gzipSync(tar), TAG), /full 40-hex SHA/);
});
