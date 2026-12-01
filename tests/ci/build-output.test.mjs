// The packages exist, so every stage that builds, scans or prepares them needs their whole output: a missing tree, an
// empty output or a missing tested-bytes record blocks instead of passing with nothing to do.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SHARED, buildDigest, collect, probe } from '../../scripts/ci/build-output.mjs';
import { scanBuildOutput } from '../../scripts/ci/scan-build-output.mjs';
import { prepareSite } from '../../scripts/site/prepare.mjs';

const realRoot = fileURLToPath(new URL('../..', import.meta.url));
const SHA = 'a'.repeat(40);

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'substance-output-'));
  mkdirSync(path.join(root, 'security'));
  copyFileSync(path.join(realRoot, 'security/policy.json'), path.join(root, 'security/policy.json'));
  mkdirSync(path.join(root, '.airig/ci'), { recursive: true });
  return root;
}
// Every shared tree and file, each with one small file, as a build leaves them.
function build(root) {
  for (const [rel] of SHARED) {
    const full = path.join(root, rel);
    if (path.extname(rel)) {
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, 'x\n');
    } else {
      mkdirSync(full, { recursive: true });
      writeFileSync(path.join(full, 'index.js'), 'export {};\n');
    }
  }
}

test('both packages are in the repository, with their sources', () => {
  for (const dir of ['packages/substance', 'packages/docs']) assert.equal(probe(path.join(realRoot, dir)).isDirectory(), true, dir);
  for (const file of ['packages/substance/package.json', 'packages/substance/src/all.ts', 'packages/substance/src/common.ts',
    'packages/docs/package.json', 'packages/docs/pages/index.ts']) {
    assert.equal(existsSync(path.join(realRoot, file)), true, file);
  }
});

test('the build output is every shared tree and file; a missing one blocks, as does an output with no packages at all', () => {
  const root = fixture();
  try {
    assert.throws(() => collect(root), /missing-tree/, 'no packages');
    build(root);
    assert.deepEqual(collect(root).map(f => f.rel), [
      'substance/index.js', 'docs/index.js', 'substance-derived/custom-elements.json', 'substance-derived/src/index.ts',
      'substance-derived/THIRD_PARTY_NOTICES.md', 'docs-derived/public/THIRD_PARTY_NOTICES.md',
    ]);
    for (const [rel] of SHARED) {
      const other = fixture();
      try {
        build(other);
        rmSync(path.join(other, rel), { recursive: true });
        assert.throws(() => collect(other), /missing-tree/, rel);
      } finally { rmSync(other, { recursive: true, force: true }); }
    }
    assert.notEqual(buildDigest(collect(root), SHA), buildDigest(collect(root), 'c'.repeat(40)));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('absence is checked: only a missing entry is absent, a lookup failure blocks', () => {
  const root = fixture();
  try {
    assert.equal(probe(path.join(root, 'nothing-here')), null);
    assert.equal(probe(root).isDirectory(), true);
    // A lookup that fails for another reason than a missing entry (here ENAMETOOLONG) is not absence.
    assert.throws(() => probe(path.join(root, 'x'.repeat(300))), /probe-failed/);
    // packages/ as a file: the package lookups fail (ENOTDIR) instead of reading as absent.
    writeFileSync(path.join(root, 'packages'), 'x');
    assert.throws(() => probe(path.join(root, 'packages/substance')), /probe-failed/);
    assert.throws(() => collect(root), /missing-tree/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the build output scan blocks on a missing output and stages nothing', async () => {
  const root = fixture();
  try {
    await assert.rejects(scanBuildOutput(root, { expectDigest: buildDigest([], SHA), sourceSha: SHA, privacy: async () => {}, secrets: async () => {} }),
      /missing-tree/);
    assert.equal(existsSync(path.join(root, '.airig/ci/product-build')), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the empty-output marker of the bootstrap phase is gone and not ignored', () => {
  const r = spawnSync('git', ['-C', realRoot, 'check-ignore', '--no-index', '-q', 'packages/.no-packages-yet']);
  assert.equal(r.status, 1);
});

test('site preparation needs the tested-bytes evidence, after its source checks', async () => {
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
    await assert.rejects(prepareSite({ ...args, expectSha: sha }), /tested-evidence-missing/);
    await assert.rejects(prepareSite({ ...args, expectSha: sha, testedEvidencePath: path.join(root, 'none-evidence.json') }), /tested-evidence/);
    assert.equal(existsSync(runDir), false, 'nothing is staged');
    // The source checks run first.
    await assert.rejects(prepareSite({ ...args, expectSha: 'c'.repeat(40) }), /source-sha-mismatch/);
    writeFileSync(path.join(root, 'README.md'), 'changed\n');
    await assert.rejects(prepareSite({ ...args, expectSha: sha }), /source-tree-dirty/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
