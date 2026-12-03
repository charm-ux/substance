// Raw build/browser output stays private in a fresh ignored folder; only counts, status and (on browser failures) the bounded,
// redacted metadata lines of scripts/product-summary.mjs are printed. While no component has landed (packages/substance/
// src/all.ts registers nothing) and tests/product/ does not exist, the browser stages still run their digest and
// clean-source checks on the built site, then report "no product specs yet: 0 specs, 0 failures" instead of running
// Playwright. Once a component exists, a missing tests/product/ blocks instead.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDigest, collect as collectBuild, probe } from './ci/build-output.mjs';
import { idsOf } from './ci/shard-plan.mjs';
import { summarizeReport } from './product-summary.mjs';
import { clearTestedEvidence, sameSnapshot, snapshotTested, writeTestedEvidence } from './site/tested.mjs';

export const MIN_TESTS = 8;
export const ENGINES = ['chromium', 'firefox', 'webkit'];
export const PRODUCT_TESTS = 'tests/product';
export const ALL_COMPONENTS = 'packages/substance/src/all.ts';
// A product spec file name (`--specs`; tests/product/playwright.config.mjs reads the same list from SUBSTANCE_PRODUCT_SPECS).
export const SPEC_NAME = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*\.spec\.mjs$/;

// Whether any component has landed: packages/substance/src/all.ts (every component, the counterpart of
// @material/web/all.js) holds a statement other than an empty `export {}`. Comments are ignored. Throws when the file
// cannot be read, so the caller fails closed.
export function hasComponents(root) {
  const text = readFileSync(path.join(root, ALL_COMPONENTS), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  return text.split(';').map(s => s.trim()).some(s => s !== '' && !/^export\s*\{\s*\}$/.test(s));
}

function collect(suite, out, files = []) {
  for (const spec of suite?.specs ?? []) {
    for (const t of spec.tests ?? []) { out.push(t); files.push(spec.file); }
  }
  for (const child of suite?.suites ?? []) collect(child, out, files);
}

// Returns { ok, counts, reason }. Fails closed on anything unexpected or stale. `engines` is the set the run was asked for
// (one engine for a CI shard); a test of any other engine fails the report. `specs`, when given, is the selected spec file
// list (`--specs`): a test from any other file fails the report. `ids`, when given, is a CI shard's test list (one engine):
// the report must hold exactly those tests.
export function evaluateReport(report, { startedAt, minTests = MIN_TESTS, engines = ENGINES, specs, ids } = {}) {
  const fail = reason => ({ ok: false, reason, counts: null });
  if (report === null || typeof report !== 'object' || Array.isArray(report)) return fail('malformed report');
  const stats = report.stats;
  if (!stats || typeof stats !== 'object') return fail('malformed report');
  for (const k of ['expected', 'unexpected', 'flaky', 'skipped']) {
    if (!Number.isInteger(stats[k]) || stats[k] < 0) return fail('malformed report');
  }
  const started = Date.parse(stats.startTime);
  if (Number.isNaN(started) || typeof startedAt !== 'number' || started < startedAt) return fail('stale report');
  if (!Array.isArray(report.suites) || !Array.isArray(report.errors)) return fail('malformed report');
  if (report.errors.length > 0) return fail('report errors');
  const tests = [];
  const files = [];
  for (const s of report.suites) collect(s, tests, files);
  if (specs && !files.every(f => specs.includes(f))) return fail('tests outside the selected specs');
  if (ids) {
    let got;
    try { got = idsOf(report, engines[0]); } catch { return fail('malformed report'); }
    const want = new Set(ids);
    if (engines.length !== 1 || want.size !== ids.length || got.length !== want.size || !got.every(id => want.has(id))) return fail('tests other than the shard\'s list');
  }
  const perEngine = Object.fromEntries(engines.map(e => [e, tests.filter(t => t.projectName === e).length]));
  const bad = tests.filter(t => t.status !== 'expected' || !engines.includes(t.projectName)
    || !Array.isArray(t.results) || t.results.length !== 1 || t.results[0].status !== 'passed');
  const counts = { total: tests.length, passed: stats.expected, failed: stats.unexpected,
    flaky: stats.flaky, skipped: stats.skipped, perEngine };
  const even = engines.every(e => perEngine[e] === perEngine[engines[0]]);
  if (!even || engines.some(e => perEngine[e] < minTests) || stats.expected !== tests.length) return { ok: false, reason: 'too few or inconsistent tests', counts };
  if (stats.unexpected || stats.flaky || stats.skipped || bad.length) return { ok: false, reason: 'failures, flakes or skips', counts };
  return { ok: true, counts };
}

// Publication evidence needs a clean, unchanged source tree at every boundary. Ignored build output does not count; tracked
// changes and non-ignored untracked files do. Any git failure counts as dirty. Local development runs are unaffected apart
// from not leaving evidence.
function sourceState(root) {
  const head = spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  const status = spawnSync('git', ['-C', root, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const sha = head.status === 0 ? head.stdout.trim() : '';
  const clean = status.status === 0 && status.stdout === '' && /^[0-9a-f]{40}$/.test(sha);
  return { clean, sha };
}

// Stages. Without arguments the whole verification runs here, as it does locally. CI splits it across jobs that test the
// same bytes: `--stage build` builds once from a clean, unchanged source and prints the build digest (scripts/ci/
// build-output.mjs: every file of both dist trees, bound to the source commit); each `--stage browser --engine <e> --shard
// <i>/<n> --test-list <file>` job (the shard's tests, from scripts/ci/shard-plan.mjs) and the `--stage upstream` job checks that digest, and a clean source, on the build job's output (passed as a workflow
// artifact) before and after its checks, without rebuilding; `--stage evidence` checks it too and records the publication
// evidence for the prefixed site in it. Only a job that needs every browser shard and the upstream job to have succeeded may
// run the evidence stage.
export const STAGES = ['build', 'browser', 'upstream', 'evidence'];
export function parseArgs(argv) {
  const usage = () => { throw new Error('usage'); };
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [k, v] = [argv[i], argv[i + 1]];
    if (!['--stage', '--engine', '--shard', '--expect-digest', '--specs', '--test-list'].includes(k) || v === undefined || k.slice(2) in opts) usage();
    opts[k.slice(2)] = v;
  }
  if (!Object.keys(opts).length) return { stage: 'all' };
  const { stage, engine, shard, 'expect-digest': digest, specs, 'test-list': testList } = opts;
  if (!STAGES.includes(stage)) usage();
  if (stage === 'build') return (engine || shard || digest || specs !== undefined || testList !== undefined) ? usage() : { stage };
  if (!/^[0-9a-f]{64}$/.test(digest ?? '')) usage();
  if (stage !== 'browser') return (engine || shard || specs !== undefined || testList !== undefined) ? usage() : { stage, digest };
  const m = /^([1-9]\d?)\/([1-9]\d?)$/.exec(shard ?? '');
  if (!ENGINES.includes(engine) || !m || +m[1] > +m[2] || !testList) usage();
  if (specs === undefined) return { stage, digest, engine, shard: `${m[1]}/${m[2]}`, testList };
  // A pull request's selection (scripts/ci/select-specs.mjs): distinct spec file names, comma-separated.
  const list = specs.split(',');
  if (!list.every(n => SPEC_NAME.test(n)) || new Set(list).size !== list.length) usage();
  return { stage, digest, engine, shard: `${m[1]}/${m[2]}`, testList, specs: list };
}

// The build digest of the current output, or null when the source is not clean or the output cannot be read.
function currentBuild(root) {
  const state = sourceState(root);
  if (!state.clean) return null;
  try { return buildDigest(collectBuild(root), state.sha); } catch { return null; }
}

function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const fail = msg => { process.stderr.write(`verify:product: ${msg}\n`); process.exitCode = 1; };
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch { return fail('usage: [--stage build | --stage browser --engine <chromium|firefox|webkit> --shard <i>/<n> --test-list <file> --expect-digest <sha256> [--specs <a.spec.mjs,...>] | --stage upstream --expect-digest <sha256> | --stage evidence --expect-digest <sha256>]'); }
  const { stage } = args;
  const engines = stage === 'browser' ? [args.engine] : ENGINES;
  const ignored = spawnSync('git', ['-C', root, 'check-ignore', '-q', '--', '.airig/product/evidence'], { stdio: 'pipe' });
  if (ignored.status !== 0) return fail('scratch not ignored');
  mkdirSync(path.join(root, '.airig/product'), { recursive: true, mode: 0o700 });
  const scratch = mkdtempSync(path.join(root, '.airig/product/run-'));
  const startedAt = Date.now();
  const step = (label, args, env = {}, timeout = 900000) => {
    const r = spawnSync('pnpm', args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8',
      timeout, maxBuffer: 64 * 1024 * 1024, shell: false });
    writeFileSync(path.join(scratch, `${label}.log`), `${r.stdout ?? ''}${r.stderr ?? ''}`, { mode: 0o600 });
    const good = !r.error && !r.signal && r.status === 0;
    process.stdout.write(`verify:product: ${label} ${good ? 'passed' : 'failed; evidence retained in ignored scratch'}\n`);
    return good;
  };
  // Evidence from an earlier run must never survive into this one; it is written again only after every check passed.
  clearTestedEvidence(root);
  const sources = [sourceState(root)];
  const version = spawnSync('pnpm', ['--version'], { encoding: 'utf8' }).stdout?.trim();
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (`pnpm@${version}` !== pkg.packageManager) return fail('pinned pnpm required');

  let tested;
  if (stage === 'all' || stage === 'build') {
    if (!step('library-build', ['--filter', '@charm-ux/substance', 'run', 'build'])) return fail('blocked');
    // The SSG build generates the ignored route/manifest type inputs the typecheck needs.
    // The project-site build runs first: it leaves dist/static-prefixed and then the root build restores dist/static.
    // LITRO_BASE_PATH is pinned in every docs step (the browser tests mount the project build at /substance; the root steps
    // need it empty), so a value or an empty string inherited from the caller's shell cannot change what is tested.
    if (!step('docs-build-prefixed', ['--filter', '@substance/docs', 'run', 'build:prefixed'], { LITRO_BASE_PATH: '/substance' })) return fail('blocked');
    // Capture the exact bytes the browser checks will test (every file of the project-site output plus its closure record).
    sources.push(sourceState(root));
    try { tested = snapshotTested(root); } catch { return fail('blocked (tested site could not be captured)'); }
    if (!step('docs-build', ['--filter', '@substance/docs', 'run', 'build'], { LITRO_BASE_PATH: '' })) return fail('blocked');
    if (!step('docs-typecheck', ['--filter', '@substance/docs', 'run', 'typecheck'], { LITRO_BASE_PATH: '' })) return fail('blocked');
    if (stage === 'build') {
      let after;
      try { after = snapshotTested(root); } catch { return fail('blocked (tested site could not be re-read)'); }
      if (!sameSnapshot(tested, after)) return fail('blocked (tested site changed during the build)');
      // What the later jobs test must be what this commit builds: the build may not change or add a source file.
      sources.push(sourceState(root));
      if (!sources.every(x => x.clean && x.sha === sources[0].sha)) return fail('blocked (source not clean and unchanged across the build)');
      let digest;
      try { digest = buildDigest(collectBuild(root), sources[0].sha); } catch { return fail('blocked (build output could not be read)'); }
      process.stdout.write(`verify:product: build digest ${digest}\n`);
      return;
    }
  } else {
    // A later CI stage: the build job's whole output, unchanged, on a clean checkout of the same commit, or nothing runs.
    if (!sources[0].clean) return fail('blocked (source not clean)');
    if (currentBuild(root) !== args.digest) return fail('blocked (build output differs from the build stage output)');
    try { tested = snapshotTested(root); } catch { return fail('blocked (tested site could not be captured)'); }
  }

  // When a stage ends, the tested site must still be exactly the captured bytes and, in CI, the whole build output and the
  // source must still match the build digest.
  const unchanged = () => {
    let after;
    try { after = snapshotTested(root); } catch { return false; }
    return sameSnapshot(tested, after) && (stage === 'all' || currentBuild(root) === args.digest);
  };

  // Zero specs only because there are none yet: as soon as tests/product/ exists in any form, Playwright runs it and the
  // minimum test count applies. A path that cannot be inspected blocks, and so does a missing tests/product/ once a
  // component has landed (or when that cannot be read), so the zero-spec path cannot come back by deleting the specs.
  let productTests = true;
  if (stage === 'all' || stage === 'browser') {
    try { productTests = probe(path.join(root, PRODUCT_TESTS)) !== null; } catch { return fail('blocked (product tests could not be inspected)'); }
    if (!productTests) {
      let components;
      try { components = hasComponents(root); } catch { return fail('blocked (the component list could not be read)'); }
      if (components) return fail('blocked (components exist but there are no product specs)');
    }
  }
  if (!productTests) {
    if (!unchanged()) return fail('blocked (tested site changed during verification)');
    process.stdout.write(`verify:product: no product specs yet: 0 specs, 0 failures (${engines.join(', ')}${args.shard ? `, shard ${args.shard}` : ''})\n`);
    if (stage === 'browser') {
      process.stdout.write(`verify:product: passed (${args.engine}, shard ${args.shard})\n`);
      return;
    }
  }

  if (productTests && (stage === 'all' || stage === 'browser')) {
    for (const engine of engines) {
      const probe = spawnSync(process.execPath, ['--input-type=module', '-e',
        `import { ${engine} } from '@playwright/test'; process.stdout.write(${engine}.executablePath())`],
      { cwd: root, encoding: 'utf8' });
      if (probe.status !== 0 || !probe.stdout || !existsSync(probe.stdout.trim())) {
        return fail(`${engine} is not installed. Run \`pnpm exec playwright install ${engines.join(' ')}\` (add \`--with-deps\` on Linux) and retry; browsers are never installed automatically.`);
      }
    }

    // A selection names existing spec files only.
    if (args.specs && !args.specs.every(n => existsSync(path.join(root, PRODUCT_TESTS, n)))) return fail('blocked (a selected spec does not exist)');
    // A CI shard runs exactly the tests of its list (scripts/ci/shard-plan.mjs), and its report must hold exactly those.
    let listed = null;
    if (args.testList) {
      try { listed = readFileSync(path.resolve(root, args.testList), 'utf8').split('\n').filter(Boolean); } catch { return fail('blocked (the shard\'s test list could not be read)'); }
      if (listed.length === 0 || new Set(listed).size !== listed.length) return fail('blocked (the shard\'s test list is empty or repeats a test)');
    }
    const reportFile = path.join(scratch, 'report.json');
    const loadsDir = path.join(scratch, 'loads');
    const ok = step('browser-tests', ['exec', 'playwright', 'test', '-c', 'tests/product/playwright.config.mjs',
      ...engines.map(e => `--project=${e}`), ...(listed ? [`--test-list=${path.resolve(root, args.testList)}`] : []), '--reporter=json', '--output', path.join(scratch, 'artifacts')],
    { PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile, SUBSTANCE_PRODUCT_OUT: scratch, SUBSTANCE_PRODUCT_SPECS: args.specs?.join(',') ?? '',
      SUBSTANCE_PRODUCT_CANARY: '', SUBSTANCE_PRODUCT_LOADS: loadsDir }, 30 * 60 * 1000);
    // Public, bounded and redacted; the raw log stays in ignored scratch.
    const publish = () => {
      try {
        const { lines } = summarizeReport(JSON.parse(readFileSync(reportFile, 'utf8')), { root, engines });
        for (const line of lines) process.stdout.write(`verify:product: ${line}\n`);
      } catch { process.stdout.write('verify:product: no readable report to summarize\n'); }
    };
    if (!ok) { publish(); return fail('blocked'); }
    if (!existsSync(reportFile) || statSync(reportFile).mtimeMs < startedAt) return fail('missing or stale report');
    let result;
    try { result = evaluateReport(JSON.parse(readFileSync(reportFile, 'utf8')), { startedAt, engines, specs: args.specs, ids: listed }); } catch { return fail('malformed report'); }
    const c = result.counts;
    if (c) {
      process.stdout.write(`verify:product: tests ${c.total}, passed ${c.passed}, failed ${c.failed}, flaky ${c.flaky}, skipped ${c.skipped}\n`);
      process.stdout.write(`verify:product: per engine ${engines.map(e => `${e} ${c.perEngine[e]}`).join(', ')}\n`);
    }
    if (!result.ok) { publish(); return fail(`blocked (${result.reason})`); }
    // The runtime backstop for the component map (scripts/ci/runtime-loads.mjs): every Substance module a spec requested
    // must be reached by its components.json entry, in every run, or the run fails. Its canary, a switch page that also
    // requests radio/radio.js, must be caught: once per engine, in the first shard of a CI run and in a local run.
    const loads = (mode, dir, count) => {
      const r = spawnSync(process.execPath, [path.join(root, 'scripts/ci/runtime-loads.mjs'), mode, dir, String(count)],
        { cwd: root, encoding: 'utf8', timeout: 5 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 });
      for (const l of (r.stdout ?? '').split('\n').filter(x => /^runtime-loads: /.test(x)).slice(0, 45)) process.stdout.write(`verify:product: ${l.slice(0, 300)}\n`);
      return !r.error && !r.signal && r.status === 0;
    };
    if (!loads('check', loadsDir, c.total)) return fail('blocked (a spec requested a Substance module its components.json entry does not reach)');
    if (stage === 'all' || args.shard.startsWith('1/')) {
      const canaryDir = path.join(scratch, 'canary-loads');
      const canary = step('loads-canary', ['exec', 'playwright', 'test', '-c', 'tests/product/playwright.config.mjs',
        ...engines.map(e => `--project=${e}`), '--reporter=json', '--output', path.join(scratch, 'canary-artifacts')],
      { PLAYWRIGHT_JSON_OUTPUT_NAME: path.join(scratch, 'canary-report.json'), SUBSTANCE_PRODUCT_OUT: scratch, SUBSTANCE_PRODUCT_SPECS: '',
        SUBSTANCE_PRODUCT_CANARY: '1', SUBSTANCE_PRODUCT_LOADS: canaryDir }, 5 * 60 * 1000);
      if (!canary || !loads('canary', canaryDir, engines.length)) return fail('blocked (the runtime load check did not catch its canary)');
    }
    if (stage === 'browser') {
      if (!unchanged()) return fail('blocked (tested site changed during verification)');
      process.stdout.write(`verify:product: passed (${args.engine}, shard ${args.shard})\n`);
      return;
    }
  }
  if (stage === 'all' || stage === 'upstream') {
    // The upstream library's own test files against the built library (scripts/upstream-conformance.mjs).
    if (!step('upstream-conformance', ['run', 'test:upstream', '--no-build'])) return fail('blocked (upstream conformance)');
    if (stage === 'upstream') {
      if (!unchanged()) return fail('blocked (tested site changed during verification)');
      process.stdout.write('verify:product: passed (upstream conformance)\n');
      return;
    }
  }
  // Success evidence only if the tested bytes are still exactly the captured bytes.
  if (!unchanged()) return fail('blocked (tested site changed during verification)');
  sources.push(sourceState(root));
  const evidenceOk = sources.every(x => x.clean && x.sha === sources[0].sha);
  if (evidenceOk) writeTestedEvidence(root, tested, sources[0].sha);
  if (stage === 'evidence') {
    if (!evidenceOk) return fail('blocked (source not clean and unchanged; no evidence recorded)');
    process.stdout.write('verify:product: evidence recorded for the tested site\n');
    return;
  }
  process.stdout.write(productTests ? 'verify:product: passed (Chromium, Firefox and WebKit)\n' : 'verify:product: passed (no product specs yet)\n');
  if (!evidenceOk) process.stdout.write('verify:product: note: source was not clean and unchanged at every boundary; no publication evidence recorded\n');
}

if (import.meta.main) {
  try {
    main();
  } catch {
    process.stderr.write('verify:product: blocked; unexpected internal failure (details withheld)\n');
    process.exitCode = 1;
  }
}
