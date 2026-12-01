// scripts/upstream-conformance.mjs: the stub that stands in for the upstream runner. Nothing vendored passes with 0 specs;
// any upstream test input blocks until a runner that executes it replaces the stub.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { conformance } from '../../scripts/upstream-conformance.mjs';

const realRoot = fileURLToPath(new URL('../..', import.meta.url));

const fixture = () => mkdtempSync(path.join(tmpdir(), 'substance-upstream-'));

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
