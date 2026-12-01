// Upstream conformance: runs @material/web 2.5.0's own test files (vendored unmodified under
// tests/upstream/material-web-2.5.0/, hash-pinned by its lock) with Jasmine through web-test-runner
// (tests/upstream/web-test-runner.config.mjs), and gates the result. The vendored tree is verified against the lock first,
// and anything unexpected under tests/upstream/ (an unknown entry, a symlink, a known name of the wrong kind) blocks before
// anything runs. Test files are never edited, skipped, retried or engine-conditioned.
//
//   --target material   the upstream baseline: every vendored test file against @material/web 2.5.0 itself, in
//                       Chromium, Firefox and WebKit (or --engines). The per-spec outcomes must equal the committed
//                       tests/upstream/baseline-material-web.json byte for byte, and Chromium must pass every spec that
//                       upstream does not skip itself. --write-baseline rewrites that file from the run instead.
//   (default)           the Substance gate (scripts/verify-product.mjs passes --no-build): the vendored test files that
//                       tests/upstream/pending.json does not list run against Substance's built output in Chromium,
//                       Firefox and WebKit, as the baseline does (or --engines). Each must hold exactly the baseline's specs; every spec that passes or is skipped in
//                       the baseline must do the same, and one that fails there may fail or pass but must still run. The
//                       pending list only shrinks: a pending file that now passes in full blocks until it is removed, and
//                       so does a listed file that is not vendored. While every file is pending nothing runs (the lock is still verified).
//
// Only fixed `test:upstream:` lines are printed: totals, and on a mismatch the differing specs (upstream test titles and
// first failure lines, never paths). Raw runner output stays in the ignored .airig/upstream/ scratch folder.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe } from './ci/build-output.mjs';
import { readLock, verifyTree } from './vendor/material-web.mjs';

export const UPSTREAM = 'tests/upstream';
export const BASELINE = 'tests/upstream/baseline-material-web.json';
export const PENDING = 'tests/upstream/pending.json';
export const CONFIG = 'tests/upstream/web-test-runner.config.mjs';
export const ENGINES = Object.freeze(['chromium', 'firefox', 'webkit']);
// Everything tests/upstream/ may hold, and the kind each entry must be. Anything else blocks.
export const ENTRIES = Object.freeze({
  'material-web-2.5.0': 'directory',
  'material-web-2.5.0.lock.json': 'file',
  'baseline-material-web.json': 'file',
  'pending.json': 'file',
  'web-test-runner.config.mjs': 'file',
  'tsconfig.upstream.json': 'file',
  'vendor.test.mjs': 'file',
  'conformance.test.mjs': 'file',
});
const MAX_DIFF_LINES = 400;
// Own keys only, everywhere a name comes from the filesystem or a spec title: `constructor`, `toString` and `__proto__`
// are ordinary names here, never inherited members.
const own = (obj, key) => (obj && typeof obj === 'object' && Object.hasOwn(obj, key) ? obj[key] : undefined);
const put = (obj, key, value) => Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });

/** Problems with what tests/upstream/ holds: [] only when it is a real directory with exactly the known entries. Lookup failures throw. */
export function inputProblems(root) {
  const dir = path.join(root, UPSTREAM);
  const st = probe(dir);
  if (!st) return [`${UPSTREAM} is missing`];
  if (!st.isDirectory()) return [`${UPSTREAM} is not a directory`];
  const problems = [];
  const names = readdirSync(dir).sort();
  for (const name of names) {
    const kind = own(ENTRIES, name);
    const entry = lstatSync(path.join(dir, name));
    if (!kind) problems.push(`unexpected entry under ${UPSTREAM}/: ${name}`);
    else if (kind === 'directory' ? !entry.isDirectory() : !entry.isFile()) problems.push(`${UPSTREAM}/${name} is not a regular ${kind}`);
  }
  for (const name of Object.keys(ENTRIES)) if (!names.includes(name)) problems.push(`${UPSTREAM}/${name} is missing`);
  return problems;
}

export function parseArgs(argv) {
  const args = { target: 'substance', engines: null, write: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-build') continue;
    else if (a === '--write-baseline') args.write = true;
    else if (a === '--target' && ['material', 'substance'].includes(argv[i + 1])) args.target = argv[++i];
    else if (a === '--engines' && argv[i + 1]) {
      const list = argv[++i].split(',');
      if (!list.length || list.some(e => !ENGINES.includes(e)) || new Set(list).size !== list.length) throw new Error('usage');
      args.engines = ENGINES.filter(e => list.includes(e));
    } else throw new Error('usage');
  }
  if (args.write && args.target !== 'material') throw new Error('usage');
  // Both targets default to every engine: the Substance gate compares each engine with the same engine of the baseline.
  args.engines ??= [...ENGINES];
  return args;
}
export const USAGE = 'usage: [--no-build] [--engines <chromium,firefox,webkit>] | --target material [--engines <list>] [--write-baseline]';

/** A failure's first line, without colour codes, the test server's origin (any host with a port) or the runner's per-session id. */
export function sanitize(reason) {
  return String(reason ?? '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/https?:\/\/[^/\s:]+:\d+(?=\/)/g, '')
    .replace(/[?&]wtr-session-id=[\w-]+/g, '')
    .split('\n').map(l => l.trim()).find(Boolean)?.slice(0, 160) ?? '';
}

const outcomeOf = r => (r.status === 'passed' || r.status === 'skipped' ? r.status : `${r.status === 'error' ? 'error' : 'failed'}: ${sanitize(r.reason)}`);

/**
 * The runner's results as { table: { file: { engine: { title: outcome } } }, problems }. An outcome is `passed`,
 * `skipped`, `failed: <first line>` or `error: <first line>` (a file that did not load or finish). Specs that share a
 * title within a file are told apart by their sorted outcomes (`title`, `title [#2]`, ...), never by run order, which
 * Jasmine randomises. Every requested file must report in every requested engine; anything else reported is a problem.
 */
export function tabulate(results, files, engines) {
  const problems = [];
  if (!Array.isArray(results)) return { table: {}, problems: ['malformed results'] };
  const groups = new Map();
  for (const r of results) {
    if (!r || typeof r.file !== 'string' || typeof r.engine !== 'string' || typeof r.title !== 'string'
      || !['passed', 'skipped', 'failed', 'error'].includes(r.status)) { problems.push('malformed result'); continue; }
    if (!files.includes(r.file) || !engines.includes(r.engine)) { problems.push(`unrequested result: ${r.file} ${r.engine}`); continue; }
    const key = JSON.stringify([r.file, r.engine, r.title]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(outcomeOf(r));
  }
  const table = {};
  for (const file of [...files].sort()) {
    table[file] = {};
    for (const engine of engines) table[file][engine] = {};
  }
  for (const [key, outs] of groups) {
    const [file, engine, title] = JSON.parse(key);
    outs.sort().forEach((o, i) => { put(table[file][engine], i ? `${title} [#${i + 1}]` : title, o); });
  }
  for (const file of Object.keys(table)) {
    for (const engine of engines) if (!Object.keys(table[file][engine]).length) problems.push(`no results: ${file} ${engine}`);
  }
  return { table, problems: [...new Set(problems)] };
}

const sortKeys = value => (value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, sortKeys(value[k])])) : value);
/** Canonical bytes: keys sorted at every level, two-space indent, one trailing newline. */
export const serialize = doc => `${JSON.stringify(sortKeys(doc), null, 2)}\n`;

export function totals(table, engines) {
  const out = {};
  for (const engine of engines) {
    const t = { specs: 0, passed: 0, failed: 0, skipped: 0, errors: 0 };
    for (const file of Object.keys(table)) {
      for (const o of Object.values(table[file][engine] ?? {})) {
        t.specs++;
        if (o === 'passed') t.passed++;
        else if (o === 'skipped') t.skipped++;
        else if (o.startsWith('error:')) t.errors++;
        else t.failed++;
      }
    }
    out[engine] = t;
  }
  return out;
}

/** The baseline document for a material run: no timestamps, no paths, deterministic order. */
export function baselineDoc(table, engines, lock) {
  return {
    description: 'Outcomes of @material/web 2.5.0\'s own tests against @material/web 2.5.0 itself, per file, engine and spec. Generated by scripts/upstream-conformance.mjs --target material --write-baseline; do not edit.',
    upstream: { package: '@material/web', version: '2.5.0', commit: lock.commit },
    engines: [...engines],
    totals: totals(table, engines),
    files: table,
  };
}

/**
 * Differences between two baseline documents (empty when the canonical bytes are equal). A differing spec is one JSON
 * line, [file, engine, title, baseline outcome or null, run outcome or null], so a log of them can be read back exactly.
 */
export function compareBaseline(committed, run) {
  if (serialize(committed) === serialize(run)) return [];
  const lines = [];
  if (serialize(committed?.upstream ?? null) !== serialize(run.upstream)) lines.push('upstream pin differs');
  if (JSON.stringify(committed?.engines) !== JSON.stringify(run.engines)) lines.push(`engines differ: baseline ${JSON.stringify(committed?.engines)}, run ${JSON.stringify(run.engines)}`);
  const a = committed?.files ?? {};
  const b = run.files;
  for (const file of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    for (const engine of run.engines) {
      const x = own(own(a, file), engine) ?? {};
      const y = own(own(b, file), engine) ?? {};
      for (const title of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) {
        if (own(x, title) !== own(y, title)) lines.push(JSON.stringify([file, engine, title, own(x, title) ?? null, own(y, title) ?? null]));
      }
    }
  }
  if (!lines.length) lines.push('the baseline file is not in canonical form');
  return lines;
}

/** Problems with a material run itself: Chromium must pass every spec upstream does not skip. */
export function chromiumProblems(doc) {
  if (!doc.engines.includes('chromium')) return [];
  const problems = [];
  for (const [file, byEngine] of Object.entries(doc.files)) {
    for (const [title, o] of Object.entries(byEngine.chromium ?? {})) if (o !== 'passed' && o !== 'skipped') problems.push(`chromium: ${file} ${title}: ${o}`);
  }
  return problems;
}

/** Problems with the pending ledger: { files: [vendored test file] }, sorted, unique, every entry vendored. */
export function pendingProblems(pending, lock) {
  if (!pending || typeof pending !== 'object' || Array.isArray(pending) || !Array.isArray(pending.files)
    || !pending.files.every(f => typeof f === 'string')) return ['malformed pending ledger'];
  const problems = [];
  const sorted = [...new Set(pending.files)].sort();
  if (sorted.length !== pending.files.length || sorted.some((f, i) => f !== pending.files[i])) problems.push('pending ledger is not sorted and unique');
  for (const f of pending.files) if (!lock.tests.includes(f)) problems.push(`pending file is not a vendored test file: ${f}`);
  return problems;
}

/**
 * The Substance gate over a run of `files` in `engines`. For each file that is not pending, the run must hold exactly
 * the baseline's specs (none missing, none added) with no file error. A spec that passes or is skipped in the baseline
 * must do the same. A spec that fails in the baseline (an upstream environment limit) may fail or pass, but it must
 * still run: it may not vanish or become skipped. A pending file that now meets all of that ("passes in full") must
 * leave the ledger.
 */
export function gate(baseline, table, pending, engines) {
  const problems = [];
  for (const file of Object.keys(table).sort()) {
    const isPending = pending.includes(file);
    let full = true;
    for (const engine of engines) {
      const want = own(own(own(baseline, 'files'), file), engine);
      const got = own(own(table, file), engine) ?? {};
      if (!want) { problems.push(`no baseline for ${file} ${engine}`); full = false; continue; }
      const issues = [];
      for (const [title, o] of Object.entries(got)) {
        if (o.startsWith('error:')) issues.push(`${file} ${engine}: ${title}: ${o}`);
        else if (!Object.hasOwn(want, title)) issues.push(`${file} ${engine}: spec not in the baseline: ${title}`);
      }
      for (const [title, o] of Object.entries(want)) {
        const run = own(got, title);
        const ok = o === 'passed' || o === 'skipped' ? run === o : run === 'passed' || (typeof run === 'string' && run.startsWith('failed:'));
        if (!ok) issues.push(`${file} ${engine}: ${title}: baseline ${o}; run ${run ?? 'absent'}`);
      }
      if (issues.length) { full = false; if (!isPending) problems.push(...issues); }
    }
    if (isPending && full) problems.push(`pending file now passes in full; remove it from ${PENDING}: ${file}`);
  }
  return problems;
}

function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const say = m => process.stdout.write(`test:upstream: ${m}\n`);
  const fail = m => { process.stderr.write(`test:upstream: ${m}\n`); process.exitCode = 1; };
  const list = (lines, prefix) => {
    for (const l of lines.slice(0, MAX_DIFF_LINES)) say(`${prefix}: ${l}`);
    if (lines.length > MAX_DIFF_LINES) say(`${prefix}: ... and ${lines.length - MAX_DIFF_LINES} more`);
  };
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch { return fail(USAGE); }
  const input = inputProblems(root);
  if (input.length) { list(input, 'problem'); return fail('blocked (unexpected upstream test input)'); }
  const lock = readLock(root);
  const vendor = verifyTree(root, lock);
  if (vendor.length) { list(vendor, 'problem'); return fail('blocked (the vendored upstream files do not match their lock)'); }
  say(`lock verified: ${lock.tests.length} vendored test files at ${lock.commit}`);

  let files = lock.tests;
  let pending = [];
  if (args.target === 'substance') {
    const ledger = JSON.parse(readFileSync(path.join(root, PENDING), 'utf8'));
    const problems = pendingProblems(ledger, lock);
    if (problems.length) { list(problems, 'problem'); return fail(`blocked (${PENDING})`); }
    pending = ledger.files;
    const active = lock.tests.filter(f => !pending.includes(f));
    if (!active.length) {
      say(`0 files run against Substance (all ${lock.tests.length} vendored test files are pending); 0 specs, 0 failures`);
      return;
    }
  }

  const ignored = spawnSync('git', ['-C', root, 'check-ignore', '-q', '--', '.airig/upstream/evidence'], { stdio: 'pipe' });
  if (ignored.status !== 0) return fail('blocked (scratch not ignored)');
  mkdirSync(path.join(root, '.airig/upstream'), { recursive: true, mode: 0o700 });
  const scratch = mkdtempSync(path.join(root, '.airig/upstream/run-'));
  const json = path.join(scratch, 'results.json');
  const startedAt = Date.now();
  const r = spawnSync('pnpm', ['exec', 'web-test-runner', '--config', CONFIG], {
    cwd: root, encoding: 'utf8', timeout: 12 * 60 * 1000, maxBuffer: 64 * 1024 * 1024, shell: false,
    env: { ...process.env, UPSTREAM_TARGET: args.target, UPSTREAM_ENGINES: args.engines.join(','), UPSTREAM_FILES: files.join(','), UPSTREAM_JSON: json },
  });
  writeFileSync(path.join(scratch, 'web-test-runner.log'), `${r.stdout ?? ''}${r.stderr ?? ''}`, { mode: 0o600 });
  if (r.error || r.signal) return fail('blocked (the runner did not complete; evidence retained in ignored scratch)');
  if (!existsSync(json) || statSync(json).mtimeMs < startedAt) return fail('blocked (missing or stale results; evidence retained in ignored scratch)');
  const { table, problems } = tabulate(JSON.parse(readFileSync(json, 'utf8')), files, args.engines);
  if (problems.length) { list(problems, 'problem'); return fail('blocked (incomplete results)'); }
  const sums = totals(table, args.engines);
  for (const engine of args.engines) {
    const t = sums[engine];
    say(`${args.target} ${engine}: ${files.length} files, ${t.specs} specs, ${t.passed} passed, ${t.failed} failed, ${t.skipped} skipped, ${t.errors} file errors`);
  }

  if (args.target === 'material') {
    const doc = baselineDoc(table, args.engines, lock);
    const chromium = chromiumProblems(doc);
    if (chromium.length) { list(chromium, 'problem'); return fail('blocked (Chromium does not pass every upstream spec)'); }
    if (args.write) {
      if (args.engines.length !== ENGINES.length) return fail('blocked (the baseline covers every engine; run without --engines)');
      writeFileSync(path.join(root, BASELINE), serialize(doc));
      say(`wrote ${BASELINE}`);
      return;
    }
    let committed;
    try { committed = JSON.parse(readFileSync(path.join(root, BASELINE), 'utf8')); } catch { return fail(`blocked (${BASELINE} unreadable)`); }
    // A partial engine run is compared with the same engines of the baseline.
    const scoped = { ...committed, engines: args.engines, totals: totals(committed.files ?? {}, args.engines),
      files: Object.fromEntries(Object.entries(committed.files ?? {}).map(([f, e]) => [f, Object.fromEntries(args.engines.map(x => [x, e?.[x] ?? {}]))])) };
    const exact = args.engines.length === ENGINES.length ? compareBaseline(committed, doc) : compareBaseline(scoped, doc);
    if (exact.length) { list(exact, 'differs'); return fail(`blocked (the run differs from ${BASELINE})`); }
    say(`passed (identical to ${BASELINE})`);
    return;
  }

  let baseline;
  try { baseline = JSON.parse(readFileSync(path.join(root, BASELINE), 'utf8')); } catch { return fail(`blocked (${BASELINE} unreadable)`); }
  const verdict = gate(baseline, table, pending, args.engines);
  if (verdict.length) { list(verdict, 'problem'); return fail('blocked (Substance does not match the upstream baseline)'); }
  say(`passed (${files.length - pending.length} files match the baseline; ${pending.length} pending)`);
}

if (import.meta.main) {
  try {
    main();
  } catch {
    process.stderr.write('test:upstream: blocked; unexpected internal failure (details withheld)\n');
    process.exitCode = 1;
  }
}
