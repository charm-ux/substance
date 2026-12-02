// The browser matrix of the product workflow (product.yml): which engine shards run, and which product specs they run.
//
//   node scripts/ci/product-matrix.mjs [<selection file>]
//
// prints `matrix=<json>` and `specs=<list>` for $GITHUB_OUTPUT, and status lines on stderr. Without a selection (the
// merge queue, or a selector that did not run) and for any selection it cannot use, every spec runs in the full matrix:
// Firefox in eight shards and Chromium and WebKit in six, twenty jobs, which fit under the organisation's limit of about
// twenty concurrent jobs, so a run's wall-clock time is one shard's (more, shorter shards queued and finished later; fewer,
// longer ones leave less room under the timeouts). Raise the counts well before a shard nears Playwright's 28-minute
// global timeout. A pull request's selection (scripts/ci/select-specs.mjs) runs fewer shards per engine, sized from the
// test counts of `playwright test --list`, so that no shard runs more tests than a shard of the full run, and none fewer
// than verify:product's minimum; at least one shard per engine, so the matrix is never empty. The specs list is empty
// for every spec, otherwise the selected spec file names, comma-separated (verify:product --specs).
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { ALWAYS } from './select-specs.mjs';
import { ENGINES, MIN_TESTS, PRODUCT_TESTS, SPEC_NAME } from '../verify-product.mjs';

export const FULL = Object.freeze({ chromium: 6, firefox: 8, webkit: 6 });

// The matrix legs: every engine, shards 1..n of its n.
export const legs = shards => ({ include: ENGINES.flatMap(engine => Array.from({ length: shards[engine] }, (_, i) => ({ engine, shard: i + 1, of: shards[engine] }))) });

// Shards for `selected` of `total` tests of one engine whose full run has `full` shards.
export function shardsFor(selected, total, full) {
  if (!(Number.isInteger(selected) && Number.isInteger(total) && selected > 0 && total >= selected)) return full;
  const perShard = Math.ceil(total / full);
  return Math.max(1, Math.min(full, Math.ceil(selected / perShard), Math.floor(selected / MIN_TESTS)));
}

// The selected spec names from a selection file's text, or null for every spec (no selection, `all`, or anything that
// is not a valid partial selection of existing specs that includes every existing spec of ALWAYS).
export function parseSelection(text, existing) {
  try {
    const s = JSON.parse(text);
    if (s === null || typeof s !== 'object' || s.all !== false || !Array.isArray(s.specs)) return null;
    const keys = Object.keys(s).sort().join(',');
    if (keys !== 'all,specs' || s.specs.length === 0 || new Set(s.specs).size !== s.specs.length) return null;
    if (!s.specs.every(n => typeof n === 'string' && SPEC_NAME.test(n) && existing.includes(n))) return null;
    if (!ALWAYS.filter(n => existing.includes(n)).every(n => s.specs.includes(n)) || s.specs.length === existing.length) return null;
    return [...s.specs].sort();
  } catch { return null; }
}

// Tests per engine and spec file from Playwright's JSON list report.
export function countTests(report) {
  const counts = Object.fromEntries(ENGINES.map(e => [e, {}]));
  const walk = suite => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        if (!Object.hasOwn(counts, t.projectName) || typeof spec.file !== 'string') throw new Error('report');
        counts[t.projectName][spec.file] = (counts[t.projectName][spec.file] ?? 0) + 1;
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const s of report.suites) walk(s);
  return counts;
}

// The matrix and specs for a selection (null: every spec) and the per-engine test counts.
export function plan(specs, counts) {
  if (!specs) return { matrix: legs(FULL), specs: '' };
  const shards = {};
  for (const e of ENGINES) {
    const total = Object.values(counts[e]).reduce((a, b) => a + b, 0);
    const selected = specs.reduce((a, f) => a + (counts[e][f] ?? 0), 0);
    if (selected < MIN_TESTS) return { matrix: legs(FULL), specs: '' };
    shards[e] = shardsFor(selected, total, FULL[e]);
  }
  return { matrix: legs(shards), specs: specs.join(',') };
}

function main(argv) {
  let result = { matrix: legs(FULL), specs: '' };
  try {
    const existing = readdirSync(PRODUCT_TESTS).filter(f => f.endsWith('.spec.mjs'));
    const specs = argv.length === 1 ? parseSelection(readFileSync(argv[0], 'utf8'), existing) : null;
    if (specs) {
      const r = spawnSync('pnpm', ['exec', 'playwright', 'test', '-c', `${PRODUCT_TESTS}/playwright.config.mjs`, '--list', '--reporter=json',
        ...ENGINES.map(e => `--project=${e}`)], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 300000,
        env: { ...process.env, SUBSTANCE_PRODUCT_SPECS: '' } });
      if (r.status === 0) result = plan(specs, countTests(JSON.parse(r.stdout)));
    }
  } catch { result = { matrix: legs(FULL), specs: '' }; }
  const per = ENGINES.map(e => `${e} ${result.matrix.include.filter(l => l.engine === e).length}`).join(', ');
  process.stderr.write(`product-matrix: ${result.specs ? `${result.specs.split(',').length} specs` : 'every spec'}; shards ${per}\n`);
  process.stdout.write(`matrix=${JSON.stringify(result.matrix)}\nspecs=${result.specs}\n`);
}

if (import.meta.main) main(process.argv.slice(2));
