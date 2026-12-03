// The browser matrix of the product workflow (product.yml): which engine shards run, which product specs they run, and
// which tests each shard runs.
//
//   node scripts/ci/product-matrix.mjs [--full-engines] [<selection file>]
//
// prints `matrix=<json>` and `specs=<list>` for $GITHUB_OUTPUT, and status lines on stderr. Shards are balanced by the
// measured duration of each test (scripts/ci/shard-plan.mjs, tests/product/durations.json), from Playwright's list of
// every product test. An automated run holds every test in Chromium and the token sample in Firefox and WebKit
// (shard-plan.mjs, runIds); --full-engines (the manual full run) holds every test in every engine. Without a selection
// (the merge queue, the manual run, or a selector that did not run) and for any selection it cannot use, every spec runs
// in the full matrix: thirteen jobs for an automated run, the fewest for which every engine's slowest shard is expected
// within twelve minutes at the observed runner spread (NOISE), one wave under the organisation's limit of about twenty
// concurrent jobs, so its wall-clock time is one shard's; and twenty-four for the manual run, the fewest within eighteen,
// in waves. Each engine's share of the jobs follows its total duration, so that the longest shard is as short as that
// many jobs allow. An automated run's slowest shard expected (projection times NOISE) over twelve minutes is reported as a
// notice (regenerate the durations or add a job), and over twenty as a warning instead (resize now), before Playwright's
// 28-minute global timeout; the manual run's over eighteen as a warning (add a job). So is an engine whose run has more than 15% of its tests without a measured duration (each counted as the
// median): the durations are stale. A pull request's selection runs fewer
// shards per engine, none longer than the full run's average for the engine, and none with fewer tests than
// verify:product's minimum (the count is lowered until the assignment's smallest shard has it); at least one shard per
// engine, so the matrix is never empty. A plan with an empty shard, or one below the minimum, fails the step. Each leg carries the digest of
// its engine's whole assignment, which its browser job recomputes and must match. The specs list is empty for every spec,
// otherwise the selected spec file names, comma-separated (verify:product --specs). The list or durations failing, or a
// test --test-list cannot name, fails the step.
import { readdirSync, readFileSync } from 'node:fs';
import { ALWAYS } from './select-specs.mjs';
import { DURATIONS, FULL_JOBS, FULL_TARGET_MINUTES, JOBS, NOISE, STALE_SHARE, TARGET_MINUTES, WARN_MINUTES, WORKERS, assign, digestOf, keyOf, listTests, minutes, parseDurations,
  FULL_ENGINE, runIds, selectionShards, split, unitsOf } from './shard-plan.mjs';
import { ENGINES, MIN_TESTS, PRODUCT_TESTS, SPEC_NAME } from '../verify-product.mjs';

// The matrix legs: every engine, shards 1..n of its n, each with its engine's assignment digest.
export const legs = (shards, plans) => ({ include: ENGINES.flatMap(engine => Array.from({ length: shards[engine] },
  (_, i) => ({ engine, shard: i + 1, of: shards[engine], plan: plans[engine] }))) });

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

const fileOf = id => id.slice(0, id.indexOf(' › '));

// The matrix and specs for a selection (null: every spec), Playwright's list of every product test and the durations
// table, for an automated run or, with `fullEngines`, the manual full run; `slowest` is each engine's projected slowest
// shard in minutes, `unmeasured` the share of the engine's tests in the run that the table has no duration for.
export function plan(specs, report, table, { fullEngines = false, jobs = fullEngines ? FULL_JOBS : JOBS } = {}) {
  const full = Object.fromEntries(ENGINES.map(e => {
    const units = unitsOf(runIds(report, e, fullEngines), table, e);
    return [e, { units, ms: units.reduce((a, u) => a + u.ms, 0) }];
  }));
  const n = split(Object.fromEntries(ENGINES.map(e => [e, full[e].ms])), jobs);
  let use = Object.fromEntries(ENGINES.map(e => [e, { units: full[e].units, n: n[e] }]));
  let selected = '';
  if (specs) {
    const chosen = {};
    for (const e of ENGINES) {
      const units = full[e].units.filter(u => specs.includes(fileOf(u.id)));
      let k = selectionShards({ ms: units.reduce((a, u) => a + u.ms, 0), tests: units.length }, { ms: full[e].ms, n: n[e] });
      if (k === null) { use = null; break; }
      while (k > 1 && assign(units, k).shards.some(x => x.length < MIN_TESTS)) k -= 1;
      chosen[e] = { units, n: k };
    }
    if (use !== null) { use = chosen; selected = specs.join(','); } else use = Object.fromEntries(ENGINES.map(e => [e, { units: full[e].units, n: n[e] }]));
  }
  const plans = {};
  const slowest = {};
  const unmeasured = {};
  for (const e of ENGINES) {
    const { shards, loads } = assign(use[e].units, use[e].n);
    if (shards.some(x => x.length === 0)) throw new Error(`${e} has an empty shard`);
    if (shards.some(x => x.length < MIN_TESTS)) throw new Error(`${e} has a shard with fewer than ${MIN_TESTS} tests`);
    plans[e] = digestOf(shards);
    slowest[e] = minutes(Math.max(...loads));
    const i = ENGINES.indexOf(e);
    unmeasured[e] = use[e].units.filter(u => (table[keyOf(u.id)]?.[i] ?? null) === null).length / use[e].units.length;
  }
  return { matrix: legs(Object.fromEntries(ENGINES.map(e => [e, use[e].n])), plans), specs: selected, slowest, unmeasured };
}

// The slowest-shard annotations, on each engine's projected slowest shard times NOISE (the slowest job to expect): a
// manual full run's warning over FULL_TARGET_MINUTES (its size); an automated run's warning over WARN_MINUTES, else its
// notice over TARGET_MINUTES.
export function shardAnnotations(slowest, { fullEngines = false } = {}) {
  const out = [];
  for (const e of ENGINES) {
    const expected = slowest[e] * NOISE;
    const at = `${e}'s slowest shard is projected at ${slowest[e].toFixed(1)} minutes, ${expected.toFixed(1)} at the observed runner spread (x${NOISE})`;
    if (fullEngines) {
      if (expected > FULL_TARGET_MINUTES) out.push(`::warning title=Product shards::${at}, over ${FULL_TARGET_MINUTES} for the manual full run: add a job (FULL_JOBS in scripts/ci/shard-plan.mjs) or cut test time`);
    } else if (expected > WARN_MINUTES) out.push(`::warning title=Product shards::${at}, over ${WARN_MINUTES}: resize now (add jobs or cut test time)`);
    else if (expected > TARGET_MINUTES) out.push(`::notice title=Product shards::${at}, over ${TARGET_MINUTES}: regenerate ${DURATIONS} (scripts/ci/durations.mjs) or add a job (JOBS in scripts/ci/shard-plan.mjs)`);
  }
  return out;
}

function main(argv) {
  let result;
  const fullEngines = argv[0] === '--full-engines';
  const rest = fullEngines ? argv.slice(1) : argv;
  try {
    if (rest.length > 1 || rest.includes('--full-engines')) throw new Error('usage: [--full-engines] [<selection file>]');
    const existing = readdirSync(PRODUCT_TESTS).filter(f => f.endsWith('.spec.mjs'));
    const specs = rest.length === 1 ? parseSelection(readFileSync(rest[0], 'utf8'), existing) : null;
    result = plan(specs, listTests(ENGINES, null), parseDurations(readFileSync(DURATIONS, 'utf8')), { fullEngines });
  } catch (e) {
    process.stderr.write(`product-matrix: blocked (${String(e?.message ?? e).slice(0, 200)})\n`);
    process.exitCode = 1;
    return;
  }
  const per = ENGINES.map(e => `${e} ${result.matrix.include.filter(l => l.engine === e).length}`).join(', ');
  process.stderr.write(`product-matrix: ${fullEngines ? 'every test in every engine' : `every test in ${FULL_ENGINE}, the token sample in the others`}; ${result.specs ? `${result.specs.split(',').length} specs` : 'every spec'}; shards ${per}\n`);
  process.stderr.write(`product-matrix: projected slowest shard at ${WORKERS} workers: ${ENGINES.map(e => `${e} ${result.slowest[e].toFixed(1)} min`).join(', ')}\n`);
  const pct = x => `${(x * 100).toFixed(1)}%`;
  process.stderr.write(`product-matrix: tests without a measured duration (counted as the median): ${ENGINES.map(e => `${e} ${pct(result.unmeasured[e])}`).join(', ')}\n`);
  for (const e of ENGINES) {
    if (result.unmeasured[e] > STALE_SHARE) process.stderr.write(`::warning title=Product durations::${pct(result.unmeasured[e])} of ${e}'s tests have no measured duration, over ${pct(STALE_SHARE)}: regenerate ${DURATIONS} (scripts/ci/durations.mjs)\n`);
  }
  for (const line of shardAnnotations(result.slowest, { fullEngines })) process.stderr.write(`${line}\n`);
  process.stdout.write(`matrix=${JSON.stringify(result.matrix)}\nspecs=${result.specs}\n`);
}

if (import.meta.main) main(process.argv.slice(2));
