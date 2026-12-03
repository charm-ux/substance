// Balanced browser shards from measured per-test durations.
//
// The unit of a shard is one test: Playwright's `--test-list` file names it by its spec file and title path
// (`<file> › <describe…> › <title>`, no line and no project), so the whole full run can be balanced by duration rather
// than by count. tests/product/durations.json holds each test's measured duration per engine (scripts/ci/durations.mjs
// writes it from Playwright or sanitized failure reports); a test it does not hold counts as the engine's median.
//
//   node scripts/ci/shard-plan.mjs [--full-engines] --engine <e> --shard <i>/<n> --plan <sha256> [--specs <a.spec.mjs,...>] --out <file>
//
// is the browser job's half: it lists the engine's tests (the selection's, with --specs), assigns them to n shards as the
// build job did (scripts/ci/product-matrix.mjs), fails unless the whole assignment has the build job's digest, and
// writes shard i's test list for verify:product --test-list. With --full-engines (the manual full run) it lists every test
// of the engine; without, the engine's automated-run tests (runIds: the token sample in Firefox and WebKit).
//
// Engine scope (owner decision, option D): an automated run (a pull request or the merge queue) runs every product test in
// Chromium, and in Firefox and WebKit every test but the token tests (*.tokens.spec.mjs) outside a fixed sample chosen by
// title (sampleOf). The manual full run (.github/workflows/product-full.yml) runs every test in every engine.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { ENGINES, MIN_TESTS, PRODUCT_TESTS, SPEC_NAME } from '../verify-product.mjs';

// A literal, not built from PRODUCT_TESTS: verify-product.mjs imports this module, so nothing of it may be read here at load.
export const DURATIONS = 'tests/product/durations.json';
export const FORMAT = 'substance-durations/1';
// The browser jobs of an automated run (every spec, Firefox and WebKit sampled): the fewest for which every engine's
// slowest shard, at the observed runner spread (NOISE), is expected within TARGET_MINUTES on today's durations.
export const JOBS = 12;
// The browser jobs of the manual full run (every test in every engine): the fewest for which every engine's slowest
// shard, at NOISE, is expected within FULL_TARGET_MINUTES on today's durations. Past the organisation's limit of about
// twenty concurrent jobs, the rest wait for a runner (the run goes in waves).
export const FULL_JOBS = 24;
// Playwright workers per CI shard (tests/product/playwright.config.mjs); a shard's time is its tests' sum over these.
export const WORKERS = 3;
// A CI shard's time over its projection, at worst, as observed across merge queue runs: the spread is the runner's, not
// the tests' (the slowest shards differ from run to run).
export const NOISE = 1.38;
// An automated run's slowest shard expected (projection times NOISE) over TARGET_MINUTES, for any engine, is reported as
// a notice: regenerate the durations or add a job. Over WARN_MINUTES it is a warning instead: resize now, before
// Playwright's 28-minute global timeout. The manual full run's over FULL_TARGET_MINUTES is a warning: add a job.
export const TARGET_MINUTES = 12;
export const WARN_MINUTES = 20;
export const FULL_TARGET_MINUTES = 18;
// The engine whose automated runs hold every test.
export const FULL_ENGINE = 'chromium';
// A share of an engine's tests in a run above this without a measured duration (each counted as the median) is reported as
// a warning: time to regenerate the durations.
export const STALE_SHARE = 0.15;
// The longest duration a test can hold (Playwright's 28-minute global timeout).
const MAX_MS = 28 * 60 * 1000;
const SEP = ' › ';

const fail = msg => { throw new Error(msg); };

// A test's key in durations.json: the first 16 hex digits of the SHA-256 of its id.
export const keyOf = id => createHash('sha256').update(id).digest('hex').slice(0, 16);

// One test's id from its file and title path, or a throw when `--test-list` could not name it exactly: Playwright splits
// a line on '›' and trims each part, and a line starting with '#' is a comment.
export function idOf(file, titles) {
  if (typeof file !== 'string' || !SPEC_NAME.test(file)) fail('a test is not in a spec file');
  if (!Array.isArray(titles) || titles.length === 0) fail(`${file}: a test without a title`);
  for (const t of titles) {
    if (typeof t !== 'string' || t === '' || t !== t.trim() || t.includes('›')) fail(`${file}: a title --test-list cannot name`);
  }
  return [file, ...titles].join(SEP);
}

// Every test of `engine` in a Playwright JSON report (`--list` or a run): its id in Playwright's order. A suite below a
// file is a describe and adds its title; a test of another project is skipped; a test whose title path is a prefix of
// another's (`--test-list` matches by prefix) or repeats one throws.
export function idsOf(report, engine) {
  if (!report || !Array.isArray(report.suites)) fail('malformed report');
  const ids = [];
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) if (t.projectName === engine) ids.push(idOf(spec.file, [...titles, spec.title]));
    }
    for (const child of suite.suites ?? []) walk(child, [...titles, child.title]);
  };
  for (const s of report.suites) walk(s, []);
  const seen = new Set(ids);
  if (seen.size !== ids.length) fail('a test id repeats');
  for (const id of ids) {
    const parts = id.split(SEP);
    for (let i = 2; i < parts.length; i++) if (seen.has(parts.slice(0, i).join(SEP))) fail('a test id is a prefix of another');
  }
  return ids;
}

// durations.json: { format, engines, ms: { <key>: [<ms per engine, or null>] } }, keys sorted, one test a line.
export function parseDurations(text) {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || Object.keys(d).sort().join(',') !== 'engines,format,ms') fail('malformed durations');
  if (d.format !== FORMAT || JSON.stringify(d.engines) !== JSON.stringify(ENGINES)) fail('malformed durations');
  if (!d.ms || typeof d.ms !== 'object' || Array.isArray(d.ms)) fail('malformed durations');
  for (const [k, v] of Object.entries(d.ms)) {
    if (!/^[0-9a-f]{16}$/.test(k) || !Array.isArray(v) || v.length !== ENGINES.length || v.every(x => x === null)
      || !v.every(x => x === null || (Number.isInteger(x) && x >= 0 && x <= MAX_MS))) fail('malformed durations');
  }
  return d.ms;
}

export function formatDurations(ms) {
  const keys = Object.keys(ms).sort();
  const lines = keys.map(k => `    ${JSON.stringify(k)}: ${JSON.stringify(ms[k])}`);
  return `{\n  "format": ${JSON.stringify(FORMAT)},\n  "engines": ${JSON.stringify(ENGINES)},\n  "ms": {\n${lines.join(',\n')}${keys.length ? '\n' : ''}  }\n}\n`;
}

// The lower median of a list of integers; null for none.
export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[(s.length - 1) >> 1];
}

// Each id with its duration for `engine`: measured, or the engine's median over durations.json (one second when it
// holds none for the engine).
export function unitsOf(ids, table, engine) {
  const e = ENGINES.indexOf(engine);
  if (e < 0) fail('engine');
  const fallback = median(Object.values(table).map(v => v[e]).filter(x => x !== null)) ?? 1000;
  return ids.map(id => ({ id, ms: table[keyOf(id)]?.[e] ?? fallback }));
}

// Greedy longest-first: tests by duration (longest first, then id), each to the shard with the least load so far (of
// equal loads, the one with fewer tests, then the lowest-numbered). Deterministic for a set of units in any order; every
// unit in exactly one shard; no shard empty, even with tests of zero duration (an empty shard has the least load and the
// fewest tests); each shard's ids sorted. Throws for a shard count that is not 1..units.
export function assign(units, n) {
  if (!Number.isInteger(n) || n < 1 || n > units.length) fail('shard count');
  const order = [...units].sort((a, b) => b.ms - a.ms || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shards = Array.from({ length: n }, () => []);
  const loads = Array(n).fill(0);
  for (const u of order) {
    let k = 0;
    for (let i = 1; i < n; i++) if (loads[i] < loads[k] || (loads[i] === loads[k] && shards[i].length < shards[k].length)) k = i;
    shards[k].push(u.id);
    loads[k] += u.ms;
  }
  for (const s of shards) s.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { shards, loads };
}

// The digest of one engine's whole assignment, which the build job's matrix carries to every browser job of the engine.
export const digestOf = shards => createHash('sha256').update(JSON.stringify(shards)).digest('hex');

// Shards per engine for `jobs` jobs: one each, then each next one to the engine whose shards are longest (summed
// duration over shards; the earlier engine of equals). This minimises the longest shard for that many jobs.
export function split(totals, jobs = JOBS) {
  if (!Number.isInteger(jobs) || jobs < ENGINES.length) fail('jobs');
  const n = Object.fromEntries(ENGINES.map(e => [e, 1]));
  for (let j = ENGINES.length; j < jobs; j++) {
    let best = ENGINES[0];
    for (const e of ENGINES.slice(1)) if (totals[e] * n[best] > totals[best] * n[e]) best = e;
    n[best] += 1;
  }
  return n;
}

// Shards for a selection of one engine: no shard longer than the full run's average for the engine, at most the full
// run's count, at least one, and on average no fewer tests than verify:product's minimum (plan() then lowers the count
// until every shard of the assignment has that minimum). Null when the selection has fewer tests than one shard's
// minimum.
export function selectionShards({ ms, tests }, full) {
  if (tests < MIN_TESTS) return null;
  const n = full.ms > 0 ? Math.ceil((ms * full.n) / full.ms) : full.n;
  return Math.max(1, Math.min(full.n, n, Math.floor(tests / MIN_TESTS)));
}

// A per-token test's title states one token's effect: '<component>: <token> has the same effect as in @material/web …'
// or '<component>: <token> changes nothing …'.
const TOKENS_SPEC = /\.tokens\.spec\.mjs$/;
const PER_TOKEN = /: (--[a-z0-9-]+) (?:(has the same effect as in @material\/web)|changes nothing)/;

// The token a tokens spec's per-token test is about, or null for any other test.
export function tokenOf(id) {
  const [file, ...titles] = id.split(SEP);
  return TOKENS_SPEC.test(file) ? PER_TOKEN.exec(titles.at(-1) ?? '')?.[1] ?? null : null;
}

// Each tokens spec's sampled token: of the tokens it has a '… has the same effect …' test for, the first in code-unit
// order. It depends only on the set of titles, never on their order.
export function sampledTokens(ids) {
  const first = new Map();
  for (const id of ids) {
    const file = id.split(SEP)[0];
    const m = TOKENS_SPEC.test(file) && PER_TOKEN.exec(id.split(SEP).at(-1));
    if (m && m[2] && (!first.has(file) || m[1] < first.get(file))) first.set(file, m[1]);
  }
  return first;
}

// The token sample, by title only: every test of every spec but the per-token tests of the tokens specs
// (*.tokens.spec.mjs), except those of each spec's sampled token, kept in every chunk of states so the token path (set the
// property, settle, diff the effect) runs in every engine. It keeps each component's default comparisons ('… with no
// token set', in every chunk of states), its inventory checks and its negative controls. In `ids`' order.
export function sampleOf(ids) {
  const keep = sampledTokens(ids);
  return ids.filter(id => {
    const token = tokenOf(id);
    return token === null || token === keep.get(id.split(SEP)[0]);
  });
}

// The tests of `engine` a run holds, from Playwright's list: every test with `full` or in FULL_ENGINE, else the sample.
export function runIds(report, engine, full = false) {
  const ids = idsOf(report, engine);
  return full || engine === FULL_ENGINE ? ids : sampleOf(ids);
}

// Minutes for a shard load at WORKERS workers.
export const minutes = ms => ms / WORKERS / 60000;

// Playwright's JSON list of the product tests of `engines` (a selection's with `specs`), or a throw.
export function listTests(engines, specs) {
  const r = spawnSync('pnpm', ['exec', 'playwright', 'test', '-c', `${PRODUCT_TESTS}/playwright.config.mjs`, '--list', '--reporter=json',
    ...engines.map(e => `--project=${e}`)], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 300000,
    env: { ...process.env, SUBSTANCE_PRODUCT_SPECS: specs ? specs.join(',') : '', SUBSTANCE_PRODUCT_CANARY: '' } });
  if (r.error || r.status !== 0) fail('playwright --list failed');
  return JSON.parse(r.stdout);
}

export function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [k, v] = [argv[i], argv[i + 1]];
    if (k === '--full-engines' && !('full' in opts)) { opts.full = true; i -= 1; continue; }
    if (!['--engine', '--shard', '--plan', '--specs', '--out'].includes(k) || v === undefined || k.slice(2) in opts) fail('usage');
    opts[k.slice(2)] = v;
  }
  const m = /^([1-9]\d?)\/([1-9]\d?)$/.exec(opts.shard ?? '');
  if (!ENGINES.includes(opts.engine) || !m || +m[1] > +m[2] || !/^[0-9a-f]{64}$/.test(opts.plan ?? '') || !opts.out) fail('usage');
  let specs = null;
  if (opts.specs !== undefined) {
    specs = opts.specs.split(',');
    if (!specs.every(n => SPEC_NAME.test(n)) || new Set(specs).size !== specs.length) fail('usage');
  }
  return { engine: opts.engine, shard: +m[1], of: +m[2], plan: opts.plan, specs, out: opts.out, full: opts.full === true };
}

function main(argv) {
  let a;
  try { a = parseArgs(argv); } catch {
    process.stderr.write('usage: shard-plan.mjs [--full-engines] --engine <chromium|firefox|webkit> --shard <i>/<n> --plan <sha256> [--specs <a.spec.mjs,...>] --out <file>\n');
    process.exitCode = 1;
    return;
  }
  try {
    const ids = runIds(listTests([a.engine], a.specs), a.engine, a.full);
    const { shards, loads } = assign(unitsOf(ids, parseDurations(readFileSync(DURATIONS, 'utf8')), a.engine), a.of);
    if (digestOf(shards) !== a.plan) fail('the assignment differs from the build job\'s');
    if (shards[a.shard - 1].length === 0) fail('an empty shard');
    writeFileSync(a.out, `${shards[a.shard - 1].join('\n')}\n`);
    process.stdout.write(`shard-plan: ${a.engine} shard ${a.shard} of ${a.of}: ${shards[a.shard - 1].length} tests, ${minutes(loads[a.shard - 1]).toFixed(1)} min projected (slowest of the engine ${minutes(Math.max(...loads)).toFixed(1)})\n`);
  } catch (e) {
    process.stderr.write(`shard-plan: blocked (${String(e?.message ?? e).slice(0, 200)})\n`);
    process.exitCode = 1;
  }
}

if (import.meta.main) main(process.argv.slice(2));
