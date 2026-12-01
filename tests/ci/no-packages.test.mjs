// The empty-set handling while no package exists yet (packages/substance and packages/docs arrive later): every stage that
// builds, scans, tests or prepares the packages passes with nothing to do and says so, and stops doing so as soon as a
// package directory exists.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PACKAGE_DIRS, buildDigest, collect, noPackages, probe } from '../../scripts/ci/build-output.mjs';
import { NO_PACKAGES_MARKER, NO_PACKAGES_TEXT, STAGING, scanBuildOutput } from '../../scripts/ci/scan-build-output.mjs';
import { prepareSite } from '../../scripts/site/prepare.mjs';
import { conformance } from '../../scripts/upstream-conformance.mjs';

const realRoot = fileURLToPath(new URL('../..', import.meta.url));
const SHA = 'a'.repeat(40);

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'substance-empty-'));
  mkdirSync(path.join(root, 'security'));
  copyFileSync(path.join(realRoot, 'security/policy.json'), path.join(root, 'security/policy.json'));
  mkdirSync(path.join(root, '.airig/ci'), { recursive: true });
  return root;
}

test('this repository has no packages yet, so the empty-set paths are the ones CI runs', () => {
  assert.deepEqual(PACKAGE_DIRS, ['packages/substance', 'packages/docs']);
  assert.equal(noPackages(realRoot), true);
});

test('no package directory: the build output is empty and its digest is still bound to the commit', () => {
  const root = fixture();
  try {
    assert.deepEqual(collect(root), []);
    // The downloaded artifact's marker alone does not make a package.
    mkdirSync(path.join(root, 'packages'));
    writeFileSync(path.join(root, 'packages', NO_PACKAGES_MARKER), NO_PACKAGES_TEXT);
    assert.equal(noPackages(root), true);
    assert.deepEqual(collect(root), []);
    assert.notEqual(buildDigest([], SHA), buildDigest([], 'c'.repeat(40)));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('either package directory existing requires the whole shared output again', () => {
  for (const dir of PACKAGE_DIRS) {
    const root = fixture();
    try {
      mkdirSync(path.join(root, dir), { recursive: true });
      assert.equal(noPackages(root), false);
      assert.throws(() => collect(root), /missing-tree/, dir);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
});

test('absence is checked: only a missing entry is absent, a lookup failure blocks', () => {
  const root = fixture();
  try {
    assert.equal(probe(path.join(root, 'nothing-here')), null);
    assert.equal(probe(root).isDirectory(), true);
    // A lookup that fails for another reason than a missing entry (here ENAMETOOLONG) is not absence.
    const tooLong = path.join(root, 'x'.repeat(300));
    assert.throws(() => probe(tooLong), /probe-failed/);
    assert.throws(() => noPackages(tooLong), /probe-failed/);
    assert.throws(() => collect(tooLong), /probe-failed/);
    // packages/ as a file: the package lookups fail (ENOTDIR) instead of reading as absent.
    writeFileSync(path.join(root, 'packages'), 'x');
    assert.throws(() => noPackages(root), /malformed-packages/);
    assert.throws(() => probe(path.join(root, 'packages/substance')), /probe-failed/);
    assert.throws(() => collect(root), /malformed-packages/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('malformed package entries are not absence: a dangling symlink, a file, or packages/ as a symlink', () => {
  for (const [name, make] of [
    ['dangling symlink', root => symlinkSync(path.join(root, 'missing-target'), path.join(root, 'packages/substance'))],
    ['regular file', root => writeFileSync(path.join(root, 'packages/docs'), 'x')],
  ]) {
    const root = fixture();
    try {
      mkdirSync(path.join(root, 'packages'));
      make(root);
      assert.equal(noPackages(root), false, name);
      assert.throws(() => collect(root), /missing-tree|not-regular/, name);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
  const root = fixture();
  try {
    mkdirSync(path.join(root, 'elsewhere'));
    symlinkSync(path.join(root, 'elsewhere'), path.join(root, 'packages'));
    assert.throws(() => noPackages(root), /malformed-packages/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the empty output is scanned and staged as the marker alone; a wrong digest or an existing staging tree still blocks', async () => {
  const root = fixture();
  try {
    const expectDigest = buildDigest([], SHA);
    let labels;
    let mirrored;
    const n = await scanBuildOutput(root, { expectDigest, sourceSha: SHA, privacy: async files => { labels = files.map(f => f.rel); },
      secrets: async dir => { mirrored = readdirSync(dir); } });
    assert.equal(n, 0);
    assert.deepEqual(labels, [NO_PACKAGES_MARKER]);
    assert.deepEqual(mirrored, [NO_PACKAGES_MARKER]);
    assert.deepEqual(readdirSync(path.join(root, STAGING)), [NO_PACKAGES_MARKER]);
    assert.equal(readFileSync(path.join(root, STAGING, NO_PACKAGES_MARKER), 'utf8'), NO_PACKAGES_TEXT);
    assert.deepEqual(readdirSync(path.join(root, '.airig/ci')), ['product-build'], 'the mirror is removed');
    await assert.rejects(scanBuildOutput(root, { expectDigest, sourceSha: SHA, privacy: async () => {}, secrets: async () => {} }), /staging-exists/);
    rmSync(path.join(root, STAGING), { recursive: true });
    await assert.rejects(scanBuildOutput(root, { expectDigest: 'b'.repeat(64), sourceSha: SHA, privacy: async () => {}, secrets: async () => {} }),
      /digest-mismatch/);
    await assert.rejects(scanBuildOutput(root, { expectDigest, sourceSha: 'c'.repeat(40), privacy: async () => {}, secrets: async () => {} }),
      /digest-mismatch/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the real privacy rules scan the marker', async () => {
  const root = fixture();
  try {
    const n = await scanBuildOutput(root, { expectDigest: buildDigest([], SHA), sourceSha: SHA, secrets: async () => {} });
    assert.equal(n, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the marker is ignored by git where the artifact is downloaded', () => {
  const r = spawnSync('git', ['-C', realRoot, 'check-ignore', '--no-index', '-q', `packages/${NO_PACKAGES_MARKER}`]);
  assert.equal(r.status, 0);
});

test('upstream conformance: nothing vendored passes with 0 specs; any upstream input, a lookup failure or a stray flag blocks', () => {
  const pass = { ok: true, lines: ['0 specs, 0 failures (no vendored upstream tests yet)'] };
  const run = make => {
    const root = fixture();
    try { make?.(root); return conformance(root, ['--no-build']); } finally { rmSync(root, { recursive: true, force: true }); }
  };
  assert.deepEqual(run(), pass);
  assert.deepEqual(run(root => mkdirSync(path.join(root, 'tests/upstream'), { recursive: true })), pass, 'an empty directory holds no input');
  for (const [name, make] of [
    ['suite directory', root => mkdirSync(path.join(root, 'tests/upstream/material-web-2.5.0'), { recursive: true })],
    ['test file', root => { mkdirSync(path.join(root, 'tests/upstream'), { recursive: true }); writeFileSync(path.join(root, 'tests/upstream/checkbox_test.ts'), 'x'); }],
    ['symlinked suite', root => { mkdirSync(path.join(root, 'tests/upstream'), { recursive: true }); mkdirSync(path.join(root, 'suite')); symlinkSync(path.join(root, 'suite'), path.join(root, 'tests/upstream/suite')); }],
    ['dangling symlink', root => { mkdirSync(path.join(root, 'tests/upstream'), { recursive: true }); symlinkSync(path.join(root, 'gone'), path.join(root, 'tests/upstream/gone')); }],
    ['tests/upstream as a file', root => { mkdirSync(path.join(root, 'tests')); writeFileSync(path.join(root, 'tests/upstream'), 'x'); }],
    ['tests/upstream as a dangling symlink', root => { mkdirSync(path.join(root, 'tests')); symlinkSync(path.join(root, 'gone'), path.join(root, 'tests/upstream')); }],
  ]) {
    const r = run(make);
    assert.equal(r.ok, false, name);
    assert.match(r.lines[0], /^blocked \(upstream test input exists under tests\/upstream\//, name);
  }
  assert.throws(() => conformance(path.join(tmpdir(), 'x'.repeat(300)), ['--no-build']), /probe-failed/, 'a lookup failure is not absence');
  const root = fixture();
  try { assert.equal(conformance(root, ['--other']).ok, false); } finally { rmSync(root, { recursive: true, force: true }); }
  const r = spawnSync(process.execPath, [path.join(realRoot, 'scripts/upstream-conformance.mjs'), '--no-build'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, 'test:upstream: 0 specs, 0 failures (no vendored upstream tests yet)\n');
});

test('site preparation with no packages passes with nothing staged, after its source checks', async () => {
  const root = fixture();
  // A synthetic identity, generated at runtime.
  const email = ['fixture', 'example.invalid'].join('@');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'fixture', GIT_AUTHOR_EMAIL: email,
    GIT_COMMITTER_NAME: 'fixture', GIT_COMMITTER_EMAIL: email };
  const git = (...args) => assert.equal(spawnSync('git', ['-C', root, ...args], { env }).status, 0, args.join(' '));
  try {
    git('init', '-q');
    writeFileSync(path.join(root, 'README.md'), 'x\n');
    git('add', 'README.md');
    git('commit', '-q', '-m', 'x');
    const sha = spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', env }).stdout.trim();
    const runDir = path.join(root, '.airig/site/run');
    const args = { repoRoot: root, sourceDir: path.join(root, 'none'), closurePath: path.join(root, 'none.json'), runDir, base: '/substance' };
    const manifest = await prepareSite({ ...args, expectSha: sha });
    assert.deepEqual(manifest, { schema: 1, status: 'no-packages', sourceSha: sha, base: '/substance', files: [] });
    assert.equal(existsSync(runDir), false, 'nothing is staged');
    // The source checks still run first.
    await assert.rejects(prepareSite({ ...args, expectSha: 'c'.repeat(40) }), /source-sha-mismatch/);
    writeFileSync(path.join(root, 'README.md'), 'changed\n');
    await assert.rejects(prepareSite({ ...args, expectSha: sha }), /source-tree-dirty/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
