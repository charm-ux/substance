// Stages a failed CI job's test report for a workflow artifact, or withholds it. A signed-in user can download a public
// repository's workflow artifacts, so nothing of the runner leaves it: the report is rebuilt from an allowlist of fields
// (never Playwright's config, argv, stdout, stderr, stack, attachments or annotations, and so no trace, video,
// screenshot or environment), every string loses terminal escapes and has the checkout root replaced by <repo>, any
// other absolute filesystem path by <path> and a single-label or loopback origin (the job's own test server) by
// <local-server>, and the result must then pass three checks, or nothing is staged (fail
// closed): no trace of this runner's own directories (the checkout, the home, the temporary and tool directories), no
// value of an environment variable whose name marks a credential, nor a common credential prefix, the repository's
// privacy content rules (scripts/security/privacy.mjs), and the pinned Gitleaks (scripts/security/gitleaks.mjs, installed
// by the job), which must complete, exclude nothing and find nothing, over a private copy of the exact bytes named .txt
// (so no stock path allowlist applies) that must be unchanged afterwards. Error messages are kept: they are what the
// report is for.
//
// Long names are not redacted, unlike scripts/product-summary.mjs's public log lines: that summary prints no message at
// all and replaces any run of 32 or more letters, digits, '_' or '-' as a possible opaque secret, which also turns a long
// custom property name into --<token>. Here a message's token names are its point, and no secret reaches the job: the
// product workflow has read-only contents, no secrets and no persisted credentials (tests/bootstrap/ci.test.mjs).
//
// CLI: failure-report.mjs <product|upstream> <out-dir>. The out-dir must be under the ignored .airig/ci/. Exit 0 with
// `ready=true` in $GITHUB_OUTPUT when staged, 0 without it when the run left no report, 1 when withheld. Only fixed status
// lines are printed, never a path, value or finding text.
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanDir } from '../security/gitleaks.mjs';
import { scanText } from '../security/privacy.mjs';

export const KINDS = Object.freeze({
  product: { scratch: '.airig/product', file: 'report.json', name: 'product-report.json' },
  upstream: { scratch: '.airig/upstream', file: 'results.json', name: 'upstream-report.json' },
});
export const MAX_MESSAGE = 8000;
// The environment variables naming this runner's directories, checked for in the staged text with the checkout root, the
// home and temporary directories and Node's own.
export const RUNNER_DIRS = Object.freeze(['HOME', 'RUNNER_TEMP', 'RUNNER_TOOL_CACHE', 'RUNNER_WORKSPACE', 'GITHUB_WORKSPACE', 'PLAYWRIGHT_BROWSERS_PATH']);
export const MAX_BYTES = 4 * 1024 * 1024;
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
// Absolute filesystem paths (POSIX, also the CI container's /__w and /github, and Windows); web routes such as
// /lib/substance/... or /components/button are left alone.
// A drive letter starts a word and is followed by a path character, so escaped CSS text such as content:\"\" is left.
const ABS_PATH = /(?:(?<![A-Za-z0-9_])[A-Za-z]:\\(?=[A-Za-z0-9_.$ ~-])[^\s'"`)\]]*|\/(?:Users|home|root|var|tmp|private|opt|runner|workspace|mnt|etc|usr|proc|snap|Library|__w|__e|__t|github|ms-playwright)\/[^\s'"`)\]]*)/g;
// The job's own test servers (web-test-runner's): an origin whose host is a single label (no dot, so no public site) or
// an IPv4 loopback address names this runner, not a site. (Another loopback form is left to the privacy rules, which
// withhold it.)
const LOOPBACK = /\bhttps?:\/\/(?:[a-z0-9_-]+|127(?:\.\d{1,3}){3})(?::\d{1,5})?(?=[/?#:\s"'<>)\]]|$)/gi;
const SECRET_NAME = /TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|PRIVATE|_KEY$|^KEY$|AUTH/i;
const SECRET_PREFIX = /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|npm_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[abposr]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

export function cleanString(value, root, max = MAX_MESSAGE) {
  let s = String(value ?? '').replace(ANSI, '').replace(CONTROL, ' ');
  if (root) s = s.split(root.replace(/[\\/]+$/, '')).join('<repo>');
  s = s.replace(ABS_PATH, '<path>').replace(LOOPBACK, '<local-server>').replace(/[?&]wtr-session-id=[\w-]+/g, '');
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

const int = v => (Number.isInteger(v) ? v : null);
const location = (loc, root) => (loc && typeof loc === 'object'
  ? { file: cleanString(loc.file, root, 400), line: int(loc.line), column: int(loc.column) } : null);

// Playwright's JSON report, by allowlist: the run's counts, then per test its spec file (relative to the test directory),
// line, title path, engine, expected and final status, and per attempt its status, timing, worker and errors.
export function projectPlaywright(report, root) {
  const s = report?.stats ?? {};
  const tests = [];
  const walk = (suite, trail) => {
    for (const spec of Array.isArray(suite?.specs) ? suite.specs : []) {
      for (const t of Array.isArray(spec.tests) ? spec.tests : []) {
        tests.push({
          file: cleanString(spec.file, root, 400), line: int(spec.line), title: [...trail, spec.title].map(x => cleanString(x, root, 400)),
          engine: cleanString(t.projectName, root, 40), expectedStatus: cleanString(t.expectedStatus, root, 40), status: cleanString(t.status, root, 40),
          results: (Array.isArray(t.results) ? t.results : []).map(r => ({
            retry: int(r.retry), status: cleanString(r.status, root, 40), duration: int(r.duration), startTime: cleanString(r.startTime, root, 40),
            workerIndex: int(r.workerIndex), parallelIndex: int(r.parallelIndex),
            errors: (Array.isArray(r.errors) ? r.errors : []).map(e => ({ message: cleanString(e?.message, root), location: location(e?.location, root) })),
          })),
        });
      }
    }
    // A file's suite is titled by the file; the describe blocks under it add their titles.
    for (const child of Array.isArray(suite?.suites) ? suite.suites : []) walk(child, [...trail, child.title]);
  };
  for (const suite of Array.isArray(report?.suites) ? report.suites : []) walk(suite, []);
  return {
    format: 'substance-failure-report/1', kind: 'product',
    stats: { startTime: cleanString(s.startTime, root, 40), duration: typeof s.duration === 'number' ? Math.round(s.duration) : null,
      expected: int(s.expected), unexpected: int(s.unexpected), flaky: int(s.flaky), skipped: int(s.skipped) },
    errors: (Array.isArray(report?.errors) ? report.errors : []).map(e => ({ message: cleanString(e?.message, root), location: location(e?.location, root) })),
    tests,
  };
}

// The upstream runner's per-spec outcomes (tests/upstream/web-test-runner.config.mjs), field by field.
export function projectUpstream(results, root) {
  return {
    format: 'substance-failure-report/1', kind: 'upstream',
    results: (Array.isArray(results) ? results : []).map(r => ({
      file: cleanString(r?.file, root, 400), engine: cleanString(r?.engine, root, 40), title: cleanString(r?.title, root, 1000),
      status: cleanString(r?.status, root, 40), ...(r?.reason !== undefined ? { reason: cleanString(r.reason, root) } : {}),
    })),
  };
}

// Why a staged text must be withheld (rule names only), given this runner's directories and environment.
export function residue(text, { dirs = [], env = {} } = {}) {
  const why = [];
  for (const d of dirs.map(x => String(x ?? '').replace(/[\\/]+$/, '')).filter(x => x.length > 1)) {
    if (text.includes(d)) { why.push('runner directory'); break; }
  }
  for (const [k, v] of Object.entries(env)) {
    if (SECRET_NAME.test(k) && typeof v === 'string' && v.length >= 8 && text.includes(v)) { why.push('credential value'); break; }
  }
  if (SECRET_PREFIX.test(text)) why.push('credential shape');
  let findings;
  try { findings = scanText(text, 'failure-report.json'); } catch { findings = [{ rule: 'unscannable' }]; }
  for (const rule of new Set(findings.map(f => f.rule))) why.push(`privacy ${rule}`);
  return why;
}

// The pinned Gitleaks over a private copy of the text; the reason it fails, or null.
export async function secretFinding(root, text, scanner = scanDir) {
  mkdirSync(path.join(root, '.airig/ci'), { recursive: true });
  const dir = mkdtempSync(path.join(root, '.airig/ci/report-scan-'));
  try {
    const file = path.join(dir, 'report-1.txt');
    writeFileSync(file, text, { mode: 0o600 });
    let result;
    try { result = await scanner({ target: dir }); } catch { return 'secret scan unavailable'; }
    if (!result || !Array.isArray(result.findings) || typeof result.version !== 'string' || result.excluded !== 0) return 'secret scan incomplete';
    if (result.findings.length > 0) return 'secret finding';
    if (readdirSync(dir).join() !== 'report-1.txt' || readFileSync(file, 'utf8') !== text) return 'secret scan changed the bytes';
    return null;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export async function stage(root, kind, outDir, { env = process.env, dirs, scanner } = {}) {
  const k = KINDS[kind];
  if (!k) return { status: 'withheld', why: ['usage'] };
  // Nothing staged earlier survives: only a report that passes every check below is in the out-dir afterwards.
  rmSync(outDir, { recursive: true, force: true });
  const scratch = path.join(root, k.scratch);
  const runs = existsSync(scratch) ? readdirSync(scratch).filter(d => /^run-/.test(d) && existsSync(path.join(scratch, d, k.file))) : [];
  if (runs.length === 0) return { status: 'none' };
  if (runs.length > 1) return { status: 'withheld', why: ['more than one report'] };
  const file = path.join(scratch, runs[0], k.file);
  let data;
  try {
    if (statSync(file).size > 64 * 1024 * 1024) return { status: 'withheld', why: ['report too large'] };
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch { return { status: 'withheld', why: ['unreadable report'] }; }
  const out = kind === 'product' ? projectPlaywright(data, root) : projectUpstream(data, root);
  const text = `${JSON.stringify(out, null, 1)}\n`;
  if (Buffer.byteLength(text) > MAX_BYTES) return { status: 'withheld', why: ['staged report too large'] };
  const runnerDirs = dirs ?? [root, homedir(), tmpdir(), path.dirname(process.execPath), ...RUNNER_DIRS.map(name => env[name])];
  const why = residue(text, { dirs: runnerDirs, env });
  if (why.length) return { status: 'withheld', why };
  const secret = await secretFinding(root, text, scanner);
  if (secret) return { status: 'withheld', why: [secret] };
  mkdirSync(outDir, { recursive: true });
  const target = path.join(outDir, k.name);
  writeFileSync(target, text, { mode: 0o644 });
  if (readFileSync(target, 'utf8') !== text) { rmSync(outDir, { recursive: true, force: true }); return { status: 'withheld', why: ['read-back mismatch'] }; }
  const counts = kind === 'product'
    ? `${out.tests.length} tests, ${out.tests.filter(t => t.status !== 'expected' && t.status !== 'skipped').length} not passing`
    : `${out.results.length} results, ${out.results.filter(r => r.status !== 'passed' && r.status !== 'skipped').length} not passing`;
  return { status: 'staged', counts };
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const [kind, out, ...rest] = process.argv.slice(2);
  const outDir = out ? path.resolve(root, out) : '';
  const say = s => process.stdout.write(`failure-report: ${s}\n`);
  if (!KINDS[kind] || !out || rest.length || !outDir.startsWith(path.join(root, '.airig/ci') + path.sep)) {
    say('usage: failure-report.mjs <product|upstream> <out-dir under .airig/ci/>');
    process.exitCode = 1;
  } else {
    let r;
    try { r = await stage(root, kind, outDir); } catch { r = { status: 'withheld', why: ['internal failure'] }; }
    if (r.status === 'none') say('no report to share (the job stopped before its tests wrote one)');
    else if (r.status === 'staged') {
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'ready=true\n');
      say(`staged the sanitized ${kind} report (${r.counts})`);
    } else {
      say(`withheld (${[...new Set(r.why)].join(', ')}); nothing is uploaded`);
      process.exitCode = 1;
    }
  }
}
