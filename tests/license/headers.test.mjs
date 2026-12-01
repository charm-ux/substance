// Spec section 5, items 1-3: the Apache-2.0 licence copy, the modification notice and upstream copyright line in every
// adapted file, byte-identical vendored files, and a provenance entry for every file under packages/substance/src.
// The gate is tests/license/gate.mjs; the committed fixtures under tests/license/fixtures/ are small repository roots,
// one valid and one per named defect, and the remaining rules are checked on mutated copies of the valid one.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ADAPTED_HEADER, HEADER_LINES, LICENCE_FILE, LICENCE_SHA256, checkLicenceText, checkProvenance } from './gate.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));
const ADAPTED = 'packages/substance/src/components/button/button.ts';
const OWN = 'packages/substance/src/utilities/own.ts';
const VENDORED = 'tests/upstream/material-web-2.5.0/button/button_test.ts';
const LOCK = 'tests/upstream/material-web-2.5.0.lock.json';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// A throwaway Git repository (the gate lists files through Git so ignored, generated files need no entry), seeded with a
// copy of a committed fixture. Inherited GIT_* variables must not point Git at this repository.
function scratch(seed = 'valid') {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-licence-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const init = spawnSync('git', ['init', '-q', dir], { env, stdio: 'ignore', timeout: 60000 });
  assert.equal(init.status, 0, 'git init');
  if (seed) cpSync(path.join(fixtures, seed), dir, { recursive: true });
  return dir;
}
const edit = (dir, rel, change) => writeFileSync(path.join(dir, rel), change(readFileSync(path.join(dir, rel), 'utf8')));
// Rewrites the ledger through `change`, keeping it in the sorted order the gate requires unless told otherwise.
const ledger = (dir, change, sort = true) => edit(dir, 'provenance.json', text => {
  const entries = Object.entries(change(JSON.parse(text)));
  if (sort) entries.sort(([a], [b]) => (a < b ? -1 : 1));
  return `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`;
});
const reasons = dir => checkProvenance(dir).problems;

test('LICENSES/Apache-2.0.txt is the Apache License 2.0 text, byte for byte', () => {
  assert.deepEqual(checkLicenceText(root), []);
  const text = readFileSync(path.join(root, LICENCE_FILE), 'utf8');
  assert.match(text, /^\s+Apache License\n\s+Version 2\.0, January 2004\n/);
  assert.match(text, /END OF TERMS AND CONDITIONS/);
  assert.equal(sha256(readFileSync(path.join(root, LICENCE_FILE))), LICENCE_SHA256);
});

test('a missing or altered licence copy fails for that reason', () => {
  const dir = scratch(null);
  try {
    assert.deepEqual(checkLicenceText(dir), [{ path: LICENCE_FILE, reason: 'licence-missing' }]);
    mkdirSync(path.join(dir, 'LICENSES'));
    writeFileSync(path.join(dir, LICENCE_FILE), readFileSync(path.join(root, LICENCE_FILE)));
    assert.deepEqual(checkLicenceText(dir), []);
    appendFileSync(path.join(dir, LICENCE_FILE), '\n');
    assert.deepEqual(checkLicenceText(dir), [{ path: LICENCE_FILE, reason: 'licence-not-apache-2.0' }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('this repository passes the provenance gate and says what it checked', (t) => {
  const { problems, summary } = checkProvenance(root);
  t.diagnostic(summary);
  assert.deepEqual(problems, []);
  assert.match(summary, /^licence: /);
});

test('the valid fixture (own, adapted and vendored entries) passes', () => {
  const { problems, summary } = checkProvenance(path.join(fixtures, 'valid'));
  assert.deepEqual(problems, []);
  assert.equal(summary, 'licence: 2 file(s) under packages/substance/src; ledger own 1, adapted 1, vendored 1; 1 lock file(s)');
});

// The four committed negative fixtures, each with exactly one defect and the one reason it must fail for.
for (const [name, expected] of [
  ['missing-header', [{ path: ADAPTED, reason: 'missing-header' }]],
  ['missing-entry', [{ path: OWN, reason: 'missing-entry' }]],
  ['altered-vendored', [{ path: VENDORED, reason: 'vendored-hash-mismatch' }]],
  ['stale-entry', [{ path: ADAPTED, reason: 'stale-entry' }]],
]) {
  test(`negative fixture ${name} fails for ${expected[0].reason}`, () => {
    assert.deepEqual(checkProvenance(path.join(fixtures, name)).problems, expected);
  });
}

test('an empty tree passes and says so; the first file under src needs an entry', () => {
  const dir = scratch(null);
  try {
    writeFileSync(path.join(dir, 'provenance.json'), '{}\n');
    const empty = checkProvenance(dir);
    assert.deepEqual(empty.problems, []);
    assert.match(empty.summary, /no files under packages\/substance\/src yet and an empty ledger; nothing to check/);
    mkdirSync(path.join(dir, 'packages/substance/src'), { recursive: true });
    assert.deepEqual(reasons(dir), [], 'an empty directory is still an empty tree');
    writeFileSync(path.join(dir, 'packages/substance/src/first.ts'), 'export {};\n');
    assert.deepEqual(reasons(dir), [{ path: 'packages/substance/src/first.ts', reason: 'missing-entry' }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Git-ignored generated files need no entry, and an entry may not name one', () => {
  const dir = scratch();
  try {
    writeFileSync(path.join(dir, '.gitignore'), 'packages/substance/src/index.ts\n');
    writeFileSync(path.join(dir, 'packages/substance/src/index.ts'), 'export {};\n');
    assert.deepEqual(reasons(dir), []);
    ledger(dir, entries => ({ ...entries, 'packages/substance/src/index.ts': 'own' }));
    assert.deepEqual(reasons(dir), [{ path: 'packages/substance/src/index.ts', reason: 'entry-ignored' }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('adapted files: the exact notice and the upstream copyright line, both near the top', () => {
  const cases = [
    ['notice with another version', text => text.replace('@material/web 2.5.0', '@material/web 2.4.0'), 'missing-header'],
    ['notice without its full stop', text => text.replace('for Substance.', 'for Substance'), 'missing-header'],
    ['notice moved below the top lines', text => text.replace(` * ${ADAPTED_HEADER}\n`, '')
      + `${'\n'.repeat(HEADER_LINES)}// ${ADAPTED_HEADER}\n`, 'missing-header'],
    ['upstream copyright line removed', text => text.replace(' * Copyright 2023 Google LLC\n', ''), 'missing-upstream-copyright'],
    ['upstream copyright line reworded', text => text.replace('Copyright 2023 Google LLC', 'Copyright Google'),
      'missing-upstream-copyright'],
  ];
  for (const [label, change, reason] of cases) {
    const dir = scratch();
    try {
      edit(dir, ADAPTED, change);
      assert.deepEqual(reasons(dir), [{ path: ADAPTED, reason }], label);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  // Any comment style carries the notice, for example in a stylesheet or a line comment.
  const dir = scratch();
  try {
    writeFileSync(path.join(dir, ADAPTED), `// Copyright 2024 Google LLC\n// ${ADAPTED_HEADER}\nexport {};\n`);
    assert.deepEqual(reasons(dir), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an own file that carries the modification notice must be marked adapted', () => {
  const dir = scratch();
  try {
    edit(dir, OWN, text => `/* ${ADAPTED_HEADER} */\n${text}`);
    assert.deepEqual(reasons(dir), [{ path: OWN, reason: 'own-file-claims-adaptation' }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('vendored files: one changed byte fails, an unlocked file fails, a malformed lock fails closed', () => {
  const lockText = readFileSync(path.join(fixtures, 'valid', LOCK), 'utf8');
  const cases = [
    ['one byte appended', dir => appendFileSync(path.join(dir, VENDORED), ' '), [{ path: VENDORED, reason: 'vendored-hash-mismatch' }]],
    ['no lock entry', dir => writeFileSync(path.join(dir, LOCK), JSON.stringify({ files: { 'other_test.ts': 'a'.repeat(64) } })),
      [{ path: VENDORED, reason: 'vendored-unlocked' }]],
    ['no lock at all', dir => unlinkSync(path.join(dir, LOCK)), [{ path: VENDORED, reason: 'vendored-unlocked' }]],
    ['hash that is not sha256', dir => edit(dir, LOCK, text => text.replace(/"[0-9a-f]{64}"/, '"abc"')),
      [{ path: LOCK, reason: 'lock-malformed' }, { path: VENDORED, reason: 'vendored-unlocked' }]],
    ['lock that is not JSON', dir => writeFileSync(path.join(dir, LOCK), '{'),
      [{ path: LOCK, reason: 'lock-malformed' }, { path: VENDORED, reason: 'vendored-unlocked' }]],
  ];
  for (const [label, change, expected] of cases) {
    const dir = scratch();
    try {
      change(dir);
      assert.deepEqual(reasons(dir), expected, label);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  // Lock keys may be repo-relative and hashes may carry a sha256 prefix; a flat path -> hash object is a lock too, and
  // metadata beside a lock's "files" member (commit, tag, test list) is ignored.
  const hash = JSON.parse(lockText).files['button/button_test.ts'];
  for (const lock of [{ [VENDORED]: `sha256:${hash}` }, { files: { [VENDORED]: `sha256-${hash}` } },
    { commit: 'b'.repeat(40), tag: 'v2.5.0', tests: ['button/button_test.ts'], files: { 'button/button_test.ts': hash } }]) {
    const dir = scratch();
    try {
      writeFileSync(path.join(dir, LOCK), JSON.stringify(lock));
      assert.deepEqual(reasons(dir), [], JSON.stringify(lock));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test('the ledger itself: present, an object, sorted, valid paths and kinds, regular files only', () => {
  const cases = [
    ['missing', dir => unlinkSync(path.join(dir, 'provenance.json')), [{ path: 'provenance.json', reason: 'ledger-missing' }]],
    ['not JSON', dir => writeFileSync(path.join(dir, 'provenance.json'), '{'), [{ path: 'provenance.json', reason: 'ledger-malformed' }]],
    ['an array', dir => writeFileSync(path.join(dir, 'provenance.json'), '[]'), [{ path: 'provenance.json', reason: 'ledger-malformed' }]],
    ['unsorted', dir => ledger(dir, entries => Object.fromEntries(Object.entries(entries).reverse()), false),
      [{ path: 'provenance.json', reason: 'ledger-unsorted' }]],
    ['unknown kind', dir => ledger(dir, entries => ({ ...entries, [OWN]: 'borrowed' })), [{ path: OWN, reason: 'entry-bad-kind' }]],
    ['path escaping the repository', dir => ledger(dir, entries => ({ '../outside.ts': 'own', ...entries })),
      [{ path: '../outside.ts', reason: 'entry-bad-path' }]],
    ['absolute path', dir => ledger(dir, entries => ({ '/abs.ts': 'own', ...entries })), [{ path: '/abs.ts', reason: 'entry-bad-path' }]],
    ['entry naming a directory', dir => ledger(dir, entries => ({ ...entries, 'packages/substance/src/utilities': 'own' })),
      [{ path: 'packages/substance/src/utilities', reason: 'not-a-regular-file' }]],
    ['glob characters are literal', dir => ledger(dir, entries => ({ ...entries, 'packages/substance/src/utilities/*.ts': 'own' })),
      [{ path: 'packages/substance/src/utilities/*.ts', reason: 'stale-entry' }]],
    ['symlink under src', dir => symlinkSync('own.ts', path.join(dir, 'packages/substance/src/utilities/link.ts')),
      [{ path: 'packages/substance/src/utilities/link.ts', reason: 'not-a-regular-file' }]],
  ];
  for (const [label, change, expected] of cases) {
    const dir = scratch();
    try {
      change(dir);
      assert.deepEqual(reasons(dir), expected, label);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test('outside a Git work tree the gate fails closed instead of passing', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-licence-nogit-'));
  try {
    writeFileSync(path.join(dir, 'provenance.json'), '{}\n');
    assert.throws(() => checkProvenance(dir), /git could not list the files/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
