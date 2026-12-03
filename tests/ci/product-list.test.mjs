// The product tests list without a built site, as CI lists them: the build job runs `playwright --list` to select the specs
// and size the browser matrix before it builds the library and the docs, so a spec that reads a build output when it loads
// blocks every product run. The listing runs on a copy of the tests in a tree that has everything else but no
// packages/docs/dist, and must name exactly the tests the checkout names.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const ENGINES = ['chromium', 'firefox', 'webkit'];
const SKIP = new Set(['.git', '.airig', '.worktrees']);

// A tree whose tests are real copies (so the specs resolve the tree, not the checkout, as their root), with every other
// entry linked from the checkout except the excluded relative paths and their contents.
function treeWithout(excluded) {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-list-'));
  const link = (rel) => {
    for (const name of readdirSync(path.join(root, rel))) {
      const entry = path.join(rel, name);
      if ((SKIP.has(name) && rel === '') || excluded.includes(entry.split(path.sep).join('/'))) continue;
      if (entry === 'tests') cpSync(path.join(root, entry), path.join(dir, entry), { recursive: true });
      else if (excluded.some(e => e.startsWith(`${entry.split(path.sep).join('/')}/`))) {
        mkdirSync(path.join(dir, entry));
        link(entry);
      } else symlinkSync(path.join(root, entry), path.join(dir, entry));
    }
  };
  link('');
  return dir;
}

const list = cwd => {
  const r = spawnSync('pnpm', ['exec', 'playwright', 'test', '-c', 'tests/product/playwright.config.mjs', '--list', '--reporter=json',
    ...ENGINES.map(e => `--project=${e}`)], { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, SUBSTANCE_PRODUCT_SPECS: '', SUBSTANCE_PRODUCT_CANARY: '' } });
  const where = cwd === root ? 'the checkout' : 'a tree without the built docs';
  // The JSON reporter puts a load error in its report's errors, on stdout.
  const errors = r => { try { return (JSON.parse(r.stdout).errors ?? []).map(e => e.message).join('\n'); } catch { return r.stdout; } };
  assert.equal(r.status, 0, `playwright --list failed in ${where}:\n${r.stderr}${errors(r)}`);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.errors ?? [], [], `the listing in ${where} reports no load errors`);
  const ids = [];
  const walk = (suite, titles) => {
    for (const s of suite.suites ?? []) walk(s, [...titles, s.title]);
    for (const spec of suite.specs ?? []) for (const t of spec.tests) ids.push([t.projectName, ...titles, spec.title].join(' \u203a '));
  };
  for (const s of report.suites) walk(s, [s.title]);
  return ids.sort();
};

test('the product tests list without a built docs site, as CI lists them before its build', () => {
  const dir = treeWithout(['packages/docs/dist']);
  try {
    const bare = list(dir);
    assert.ok(bare.length > 1000, `${bare.length} tests listed`);
    assert.ok(bare.some(id => id.includes('docs-shell.spec.mjs')) && bare.some(id => id.includes('docs-site.spec.mjs')),
      'the docs specs are listed');
    assert.deepEqual(bare, list(root), 'the tree without the built docs lists the same tests as the checkout');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
