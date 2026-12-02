// Spec section 5, items 1-3: the Apache-2.0 licence copy, the modification notice and upstream copyright line in every
// adapted file, byte-identical vendored files, and a provenance entry for every file under packages/substance/src.
// The gate is tests/license/gate.mjs; the committed fixtures under tests/license/fixtures/ are small repository roots,
// one valid and one per named defect, and the remaining rules are checked on mutated copies of the valid one. Each runs
// in a scratch Git repository with a synthetic @material/web 2.5.0 stand-in written into its node_modules (which Git
// ignores, so it cannot be committed with the fixture).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ADAPTED_HEADER, CATALOG_COMMIT, HEADER_LINES, LICENCE_FILE, LICENCE_SHA256, UPSTREAM_DIR, checkLicenceText,
  checkProvenance } from './gate.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));
const ADAPTED = 'packages/substance/src/components/button/button.ts';
const OWN = 'packages/substance/src/utilities/own.ts';
const VENDORED = 'tests/upstream/material-web-2.5.0/button/button_test.ts';
const LOCK = 'tests/upstream/material-web-2.5.0.lock.json';
const UPSTREAM = 'button/internal/button.js';
const CATALOG = 'packages/docs/src/shell.ts';
const UPSTREAM_HEADER = '/**\n * @license\n * Copyright 2023 Google LLC\n * SPDX-License-Identifier: Apache-2.0\n */\n';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// A throwaway Git repository (the gate lists files through Git so ignored, generated files need no entry), seeded with a
// copy of a committed fixture. Inherited GIT_* variables must not point Git at this repository.
function scratch(seed = 'valid') {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-licence-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const init = spawnSync('git', ['init', '-q', dir], { env, stdio: 'ignore', timeout: 60000 });
  assert.equal(init.status, 0, 'git init');
  writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n');
  if (seed) {
    cpSync(path.join(fixtures, seed), dir, { recursive: true });
    installUpstream(dir);
  }
  return dir;
}
// A synthetic stand-in for the installed package: its manifest and one upstream file with Material's licence header.
function installUpstream(dir, { version = '2.5.0', header = UPSTREAM_HEADER } = {}) {
  const pkg = path.join(dir, UPSTREAM_DIR);
  mkdirSync(path.join(pkg, path.dirname(UPSTREAM)), { recursive: true });
  writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@material/web', version }));
  writeFileSync(path.join(pkg, UPSTREAM), `${header}export class Button {}\n`);
}
// Runs `check` on a scratch copy of a fixture after `change`, always removing the copy.
function withScratch(change, check, seed = 'valid') {
  const dir = scratch(seed);
  try {
    change(dir);
    return check(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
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
  const { problems, summary } = withScratch(() => {}, checkProvenance);
  assert.deepEqual(problems, []);
  assert.equal(summary, 'licence: 2 file(s) under packages/substance/src; ledger own 1, adapted 1, vendored 1, '
    + 'adapted-catalog 1; 1 lock file(s); upstream installed');
});

// The four committed negative fixtures, each with exactly one defect and the one reason it must fail for.
for (const [name, expected] of [
  ['missing-header', [{ path: ADAPTED, reason: 'missing-header' }]],
  ['missing-entry', [{ path: OWN, reason: 'missing-entry' }]],
  ['altered-vendored', [{ path: VENDORED, reason: 'vendored-hash-mismatch' }]],
  ['stale-entry', [{ path: ADAPTED, reason: 'stale-entry' }]],
  ['catalog-outside-docs', [{ path: ADAPTED, reason: 'catalog-outside-docs' }]],
]) {
  test(`negative fixture ${name} fails for ${expected[0].reason}`, () => {
    assert.deepEqual(withScratch(() => {}, reasons, name), expected);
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
    appendFileSync(path.join(dir, '.gitignore'), 'packages/substance/src/index.ts\n');
    writeFileSync(path.join(dir, 'packages/substance/src/index.ts'), 'export {};\n');
    assert.deepEqual(reasons(dir), []);
    ledger(dir, entries => ({ ...entries, 'packages/substance/src/index.ts': 'own' }));
    assert.deepEqual(reasons(dir), [{ path: 'packages/substance/src/index.ts', reason: 'entry-ignored' }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('adapted files: the exact notice near the top', () => {
  const cases = [
    ['notice with another version', text => text.replace('@material/web 2.5.0', '@material/web 2.4.0')],
    ['notice without its full stop', text => text.replace('for Substance.', 'for Substance')],
    ['notice moved below the top lines', text => text.replace(` * ${ADAPTED_HEADER}\n`, '')
      + `${'\n'.repeat(HEADER_LINES)}// ${ADAPTED_HEADER}\n`],
  ];
  for (const [label, change] of cases) {
    assert.deepEqual(withScratch(dir => edit(dir, ADAPTED, change), reasons), [{ path: ADAPTED, reason: 'missing-header' }], label);
  }
  // Any comment style carries the notices, for example line comments.
  assert.deepEqual(withScratch(dir => writeFileSync(path.join(dir, ADAPTED),
    `// Copyright 2023 Google LLC\n// SPDX-License-Identifier: Apache-2.0\n// ${ADAPTED_HEADER}\nexport {};\n`), reasons), []);
});

test('adapted files keep their upstream file\'s copyright and SPDX lines verbatim', () => {
  const cases = [
    ['copyright year replaced', dir => edit(dir, ADAPTED, text => text.replace('Copyright 2023 Google LLC', 'Copyright 2099 Google LLC')),
      [{ path: ADAPTED, reason: 'upstream-copyright-missing' }]],
    ['copyright line removed', dir => edit(dir, ADAPTED, text => text.replace(' * Copyright 2023 Google LLC\n', '')),
      [{ path: ADAPTED, reason: 'upstream-copyright-missing' }]],
    ['SPDX line removed', dir => edit(dir, ADAPTED, text => text.replace(' * SPDX-License-Identifier: Apache-2.0\n', '')),
      [{ path: ADAPTED, reason: 'upstream-spdx-missing' }]],
    ['upstream has a second copyright line the adapted file lacks', dir => installUpstream(dir,
      { header: UPSTREAM_HEADER.replace(' * Copyright 2023', ' * Copyright 2021 Google LLC\n * Copyright 2023') }),
    [{ path: ADAPTED, reason: 'upstream-copyright-missing' }]],
    ['upstream path not in the package', dir => ledger(dir, entries => ({ ...entries, [ADAPTED]: { kind: 'adapted', upstream: 'button/internal/nothing.js' } })),
      [{ path: ADAPTED, reason: 'upstream-missing' }]],
    ['upstream path is a directory', dir => ledger(dir, entries => ({ ...entries, [ADAPTED]: { kind: 'adapted', upstream: 'button/internal' } })),
      [{ path: ADAPTED, reason: 'upstream-missing' }]],
    ['upstream file without notices', dir => installUpstream(dir, { header: '' }), [{ path: ADAPTED, reason: 'upstream-without-notices' }]],
    ['package listed but not installed', dir => rmSync(path.join(dir, 'node_modules'), { recursive: true }),
      [{ path: UPSTREAM_DIR, reason: 'upstream-package-missing' }]],
    ['another version installed', dir => installUpstream(dir, { version: '2.4.1' }),
      [{ path: UPSTREAM_DIR, reason: 'upstream-package-version' }]],
    ['not listed in devDependencies', dir => writeFileSync(path.join(dir, 'package.json'), '{"private":true}\n'),
      [{ path: ADAPTED, reason: 'upstream-unverifiable' }]],
    ['adapted entry without its upstream', dir => ledger(dir, entries => ({ ...entries, [ADAPTED]: 'adapted' })),
      [{ path: ADAPTED, reason: 'entry-bad-upstream' }]],
    ['upstream path escaping the package', dir => ledger(dir, entries => ({ ...entries, [ADAPTED]: { kind: 'adapted', upstream: '../x.js' } })),
      [{ path: ADAPTED, reason: 'entry-bad-upstream' }]],
    ['adapted entry with an extra member', dir => ledger(dir, entries => ({ ...entries, [ADAPTED]: { ...entries[ADAPTED], note: 'x' } })),
      [{ path: ADAPTED, reason: 'entry-bad-upstream' }]],
  ];
  for (const [label, change, expected] of cases) assert.deepEqual(withScratch(change, reasons), expected, label);
  // The listed package is required even before any file is adapted.
  assert.deepEqual(withScratch(dir => {
    rmSync(path.join(dir, 'node_modules'), { recursive: true });
    ledger(dir, entries => ({ [OWN]: entries[OWN] }));
    rmSync(path.join(dir, ADAPTED));
    rmSync(path.join(dir, 'tests'), { recursive: true });
  }, reasons), [{ path: UPSTREAM_DIR, reason: 'upstream-package-missing' }]);
});

test('adapted-catalog files (the docs site only): the recorded copyright line, the SPDX line and the notice, offline', () => {
  const catalogEntry = entries => entries[CATALOG];
  const cases = [
    ['copyright year replaced', dir => edit(dir, CATALOG, text => text.replace('Copyright 2023 Google LLC', 'Copyright 2024 Google LLC')),
      [{ path: CATALOG, reason: 'upstream-copyright-missing' }]],
    ['copyright line removed', dir => edit(dir, CATALOG, text => text.replace(' * Copyright 2023 Google LLC\n', '')),
      [{ path: CATALOG, reason: 'upstream-copyright-missing' }]],
    ['entry records another copyright line than the file carries', dir => ledger(dir, entries => ({ ...entries,
      [CATALOG]: { ...catalogEntry(entries), copyright: 'Copyright 2022 Google LLC' } })), [{ path: CATALOG, reason: 'upstream-copyright-missing' }]],
    ['SPDX line removed', dir => edit(dir, CATALOG, text => text.replace(' * SPDX-License-Identifier: Apache-2.0\n', '')),
      [{ path: CATALOG, reason: 'upstream-spdx-missing' }]],
    ['another licence identifier', dir => edit(dir, CATALOG, text => text.replace('Apache-2.0\n', 'MIT\n')),
      [{ path: CATALOG, reason: 'upstream-spdx-missing' }]],
    ['notice removed', dir => edit(dir, CATALOG, text => text.replace(` * ${ADAPTED_HEADER}\n`, '')),
      [{ path: CATALOG, reason: 'missing-header' }]],
    ['notices moved below the top lines', dir => edit(dir, CATALOG, text => `${'\n'.repeat(HEADER_LINES)}${text}`),
      [{ path: CATALOG, reason: 'missing-header' }, { path: CATALOG, reason: 'upstream-copyright-missing' },
        { path: CATALOG, reason: 'upstream-spdx-missing' }]],
    ['another commit', dir => ledger(dir, entries => ({ ...entries, [CATALOG]: { ...catalogEntry(entries), commit: 'f'.repeat(40) } })),
      [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['upstream outside the catalog', dir => ledger(dir, entries => ({ ...entries,
      [CATALOG]: { ...catalogEntry(entries), upstream: 'button/internal/button.ts' } })), [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['upstream path escaping the repository', dir => ledger(dir, entries => ({ ...entries,
      [CATALOG]: { ...catalogEntry(entries), upstream: 'catalog/../x.ts' } })), [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['copyright that is not Google\'s line', dir => ledger(dir, entries => ({ ...entries,
      [CATALOG]: { ...catalogEntry(entries), copyright: 'Copyright 2023 Someone' } })), [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['malformed hash', dir => ledger(dir, entries => ({ ...entries, [CATALOG]: { ...catalogEntry(entries), sha256: 'abc' } })),
      [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['missing hash', dir => ledger(dir, entries => {
      const { sha256: _omit, ...rest } = catalogEntry(entries);
      return { ...entries, [CATALOG]: rest };
    }), [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['an extra member', dir => ledger(dir, entries => ({ ...entries, [CATALOG]: { ...catalogEntry(entries), note: 'x' } })),
      [{ path: CATALOG, reason: 'entry-bad-catalog' }]],
    ['a substance source file using the kind', dir => {
      mkdirSync(path.join(dir, 'packages/substance/src/x'), { recursive: true });
      writeFileSync(path.join(dir, 'packages/substance/src/x/x.ts'), readFileSync(path.join(dir, CATALOG)));
      ledger(dir, entries => ({ ...entries, 'packages/substance/src/x/x.ts': catalogEntry(entries) }));
    }, [{ path: 'packages/substance/src/x/x.ts', reason: 'catalog-outside-docs' }]],
    ['a test file using the kind', dir => {
      writeFileSync(path.join(dir, 'tests/x.ts'), readFileSync(path.join(dir, CATALOG)));
      ledger(dir, entries => ({ ...entries, 'tests/x.ts': catalogEntry(entries) }));
    }, [{ path: 'tests/x.ts', reason: 'catalog-outside-docs' }]],
    ['entry for a missing docs file', dir => rmSync(path.join(dir, CATALOG)), [{ path: CATALOG, reason: 'stale-entry' }]],
  ];
  for (const [label, change, expected] of cases) assert.deepEqual(withScratch(change, reasons), expected, label);
  assert.equal(CATALOG_COMMIT, 'b4de401eb665ec63474f39319a4ba8f2145974cc');
  // Files under packages/docs need no entry; one with an own entry is checked like any own file.
  assert.deepEqual(withScratch(dir => ledger(dir, entries => {
    const { [CATALOG]: _omit, ...rest } = entries;
    return rest;
  }), reasons), []);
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
    ['hash wrapped in an array', dir => edit(dir, LOCK, text => JSON.stringify({ files: Object.fromEntries(
      Object.entries(JSON.parse(text).files).map(([key, value]) => [key, [value]])) })),
    [{ path: LOCK, reason: 'lock-malformed' }, { path: VENDORED, reason: 'vendored-unlocked' }]],
  ];
  for (const [label, change, expected] of cases) {
    const dir = scratch();
    try {
      change(dir);
      assert.deepEqual(reasons(dir), expected, label);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  // Lock keys may be repo-relative (tests/upstream/...) and hashes may carry a sha256 prefix; a flat path -> hash object is a lock too, and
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

test('an unreadable untracked directory under src fails closed instead of looking empty', () => {
  const dir = scratch(null);
  const locked = path.join(dir, 'packages/substance/src/locked');
  try {
    writeFileSync(path.join(dir, 'provenance.json'), '{}\n');
    mkdirSync(locked, { recursive: true });
    writeFileSync(path.join(locked, 'first.ts'), 'export {};\n');
    chmodSync(locked, 0o000);
    assert.throws(() => checkProvenance(dir), /git could not list the files/);
  } finally {
    chmodSync(locked, 0o755);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('outside a Git work tree the gate fails closed instead of passing', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-licence-nogit-'));
  try {
    writeFileSync(path.join(dir, 'provenance.json'), '{}\n');
    assert.throws(() => checkProvenance(dir), /git could not list the files/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
