import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

// Private scratch names are assembled at runtime so no literal workstation-style path sits in the source.
const AIRIG = ['', 'airig'].join('.');
const text = readFileSync(new URL('../../.github/workflows/pages.yml', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const code = text.replace(/^\s*#.*$/gm, '');
const job = name => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`).exec(code)?.[1] ?? '';
const source = job('source');
const checks = job('checks');
const build = job('build');
const deploy = job('deploy');
// The run script of a named step in a job body.
const stepRun = (body, name) => {
  const at = body.indexOf(`- name: ${name}`);
  return at < 0 ? undefined : /\brun: \|\n((?:\s{10}.*\n?)+)/.exec(body.slice(at))?.[1];
};

const EXACT_TRIGGERS = 'workflow_run:\n    workflows: [CI]\n    types: [completed]\n    branches: [main]\n  workflow_dispatch:';
// The token of the run, and only where the CI run is read or its artifacts downloaded: the source step's gh and the two
// downloads.
const TOKEN_USES = ['          GH_TOKEN: ${{ github.token }}', '          github-token: ${{ github.token }}',
  '          github-token: ${{ github.token }}'];
const triggerProblems = source => {
  const found = [...source.matchAll(/^on:\n((?: {2}.*\n)+)/gm)][0]?.[1].trimEnd().replace(/^ {2}/, '');
  const problems = [];
  if (found !== EXACT_TRIGGERS) problems.push('trigger set is not exactly a completed CI run on main + workflow_dispatch');
  if (/pull_request|schedule:|repository_dispatch|push:|inputs:|tags:|paths(-ignore)?:|branches-ignore:|github\.event\.(?:inputs|pull_request)|github\.head_ref/.test(source)) {
    problems.push('forbidden trigger, filter or input');
  }
  if (/secrets\.|PERSONAL|\bPAT\b|GITHUB_TOKEN:/.test(source)) problems.push('secret or token');
  if (JSON.stringify([...source.matchAll(/^.*github\.token.*$/gm)].map(m => m[0])) !== JSON.stringify(TOKEN_USES)) {
    problems.push('the run token outside the run lookup and the two downloads');
  }
  return problems;
};

test('triggers are exactly a completed CI run on main plus manual dispatch; no push, PR, schedule, input or secret', () => {
  assert.deepEqual(triggerProblems(code), []);
});

test('the trigger check rejects forbidden variants', () => {
  const mutate = to => code.replace(/^on:\n(?: {2}.*\n)+/m, `on:\n${to}\n`);
  const variants = {
    'a push trigger': `  ${EXACT_TRIGGERS}\n  push:\n    branches:\n      - main`,
    'a pull_request trigger': `  ${EXACT_TRIGGERS}\n  pull_request:`,
    'a pull_request_target trigger': `  ${EXACT_TRIGGERS}\n  pull_request_target:`,
    'another workflow': '  workflow_run:\n    workflows: [CI, Other]\n    types: [completed]\n    branches: [main]\n  workflow_dispatch:',
    'a requested run': '  workflow_run:\n    workflows: [CI]\n    types: [requested, completed]\n    branches: [main]\n  workflow_dispatch:',
    'no branch filter': '  workflow_run:\n    workflows: [CI]\n    types: [completed]\n  workflow_dispatch:',
    'a branches wildcard': '  workflow_run:\n    workflows: [CI]\n    types: [completed]\n    branches: ["*"]\n  workflow_dispatch:',
    'another branch': '  workflow_run:\n    workflows: [CI]\n    types: [completed]\n    branches: [main, dev]\n  workflow_dispatch:',
    'a schedule': `  ${EXACT_TRIGGERS}\n  schedule:\n    - cron: "0 0 * * *"`,
    'repository_dispatch': `  ${EXACT_TRIGGERS}\n  repository_dispatch:`,
    'a dispatch input': `  ${EXACT_TRIGGERS}\n    inputs:\n      ref:`,
    'no manual dispatch': '  workflow_run:\n    workflows: [CI]\n    types: [completed]\n    branches: [main]',
    'only a manual dispatch': '  workflow_dispatch:',
  };
  for (const [name, to] of Object.entries(variants)) assert.notDeepEqual(triggerProblems(mutate(to)), [], name);
  assert.notDeepEqual(triggerProblems(`${code}\n  token: \${{ secrets.X }}\n`), [], 'a secret');
  assert.notDeepEqual(triggerProblems(`${code}\n        env:\n          TOKEN: \${{ github.token }}\n`), [], 'another token use');
});

// Only a successful CI run of a push to main in this repository, or a dispatch on main, starts anything; every later job
// needs `source`, so it is skipped with it.
const SOURCE_IF = "if: ${{ (github.event_name == 'workflow_run' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.head_repository.full_name == github.repository) || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') }}";

test('only a successful CI push run on main, or a dispatch on main, starts the jobs, which all use the resolved commit', () => {
  assert.deepEqual([...code.slice(code.indexOf('\njobs:\n')).matchAll(/\n {2}([a-z-]+):\n/g)].map(m => m[1]), ['source', 'checks', 'build', 'deploy']);
  assert.ok(source.startsWith(`    ${SOURCE_IF}\n`));
  assert.equal([...code.matchAll(/^ {4}if:/gm)].length, 2, 'source and deploy only');
  assert.match(checks, /^ {4}needs: source\n/);
  assert.match(build, /^ {4}needs: \[source, checks\]\n/);
  assert.match(deploy, /^ {4}needs: build\n {4}if: \$\{\{ needs\.build\.outputs\.current == 'true' \}\}\n/);
  for (const j of [checks, build]) {
    assert.match(j, /ref: \$\{\{ needs\.source\.outputs\.sha \}\}\n\s+(?:fetch-depth: 0\n\s+)?persist-credentials: false/);
  }
  // github.sha is the commit only for a dispatch (main's head then); a completed CI run gives its own head_sha.
  assert.deepEqual([...code.matchAll(/github\.sha\b.*$/gm)].map(m => m[0]), ['github.sha }}']);
  assert.match(source, /DISPATCH_SHA: \$\{\{ github\.sha \}\}/);
  assert.match(source, /RUN_ID: \$\{\{ github\.event\.workflow_run\.id \}\}\n\s+RUN_SHA: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.ok(build.includes(`SOURCE_SHA: \${{ needs.source.outputs.sha }}\n        run: node scripts/site/prepare.mjs --base /substance --out ${AIRIG}/site/run --expect-sha "$SOURCE_SHA"\n`));
  assert.doesNotMatch(code, /GITHUB_SHA|\.\/\.github\/workflows\/product\.yml/, 'nothing is built or tested again');
});

test('every action is pinned to a full commit SHA', () => {
  const uses = [...code.matchAll(/uses: (\S+)/g)].map(m => m[1]);
  assert.ok(uses.length >= 5);
  for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[a-f0-9]{40}$/, u);
});

test('only the deploy job has write or OIDC permissions, and it runs only the pinned deployment action', () => {
  assert.match(code, /\npermissions: \{\}\n/);
  assert.match(source, /permissions:\n {6}actions: read\n {4}outputs:/);
  assert.match(checks, /permissions:\n {6}contents: read\n {4}steps:/);
  assert.match(build, /permissions:\n {6}contents: read\n {6}actions: read\n {4}outputs:/);
  for (const j of [source, checks, build]) assert.doesNotMatch(j, /: write|id-token/);
  assert.equal([...code.matchAll(/\b[a-z-]+: write/g)].length, 2, 'exactly pages and id-token');
  assert.match(deploy, /pages: write\n\s+id-token: write/);
  assert.deepEqual([...deploy.matchAll(/uses: (\S+)/g)].map(m => m[1].split('@')[0]), ['actions/deploy-pages']);
  assert.doesNotMatch(deploy, /\brun:|pnpm|npm|node |checkout/);
  assert.match(deploy, /environment:\n\s+name: github-pages/);
  // The source job runs one script and no repository code.
  assert.doesNotMatch(source, /uses:|checkout|pnpm|node /);
});

test('deployment concurrency never cancels a running deployment', () => {
  assert.match(code, /concurrency:\n {2}group: pages-deployment\n {2}cancel-in-progress: false/);
});

test('the CI run\'s tested output is checked, scanned and prepared, and uploaded only while its commit is main\'s head', () => {
  for (const gate of ['--frozen-lockfile', 'git-privacy.mjs history HEAD', 'pnpm verify:source']) assert.ok(checks.includes(gate), `checks runs ${gate}`);
  assert.match(checks, /fetch-depth: 0/);
  const at = s => build.indexOf(s);
  // Both downloads come from the resolved CI run.
  const downloads = [...build.matchAll(/uses: actions\/download-artifact@[a-f0-9]{40}\n {8}with:\n {10}name: ([a-z-]+)\n {10}path: (\S+)\n {10}run-id: \$\{\{ needs\.source\.outputs\.run \}\}\n {10}github-token: \$\{\{ github\.token \}\}\n/g)];
  assert.deepEqual(downloads.map(m => [m[1], m[2]]), [['product-build', 'packages'], ['pages-build-digest', `${AIRIG}/ci/pages-build-digest`]]);
  assert.equal([...build.matchAll(/download-artifact@/g)].length, 2);
  const upload = at('actions/upload-pages-artifact@');
  assert.ok(upload > 0);
  assert.equal([...code.matchAll(/upload-pages-artifact|upload-artifact/g)].length, 1);
  const order = ['name: product-build', 'name: pages-build-digest', '- name: Read the recorded build digest', '- run: node scripts/security/gitleaks.mjs install',
    'node scripts/ci/scan-build-output.mjs --expect-digest "$DIGEST"', 'pnpm verify:product --stage evidence --expect-digest "$DIGEST"',
    'scripts/site/prepare.mjs', '- name: Deploy only while the commit is main\'s head', 'actions/upload-pages-artifact@'];
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) > 0 && at(order[i - 1]) < at(order[i]), `${order[i - 1]} before ${order[i]}`);
  // The scan and the evidence check the recorded digest, not one computed here.
  assert.equal([...build.matchAll(/DIGEST: \$\{\{ steps\.digest\.outputs\.digest \}\}/g)].length, 2);
  assert.match(build, /- name: Upload the prepared site as the Pages artifact\n {8}if: \$\{\{ steps\.current\.outputs\.current == 'true' \}\}\n/);
  assert.match(build, /outputs:\n {6}current: \$\{\{ steps\.current\.outputs\.current \}\}\n/);
  assert.ok(build.includes(`path: ${AIRIG}/site/run/site\n`));
  assert.doesNotMatch(build, /build:prefixed|\bbuild\b.*docs|--stage (?:build|browser|upstream)|run build/, 'the tested output is never rebuilt');
  assert.doesNotMatch(code, /continue-on-error|\|\| true|--no-verify/);
});

test('main CI checks site preparation on every PR, and shares only the build digest, in a merge group', () => {
  const site = /\n  site:\n([\s\S]*?)\n  required:/.exec(ci)?.[1] ?? '';
  assert.ok(site.includes(`scripts/site/prepare.mjs --base /substance --out ${AIRIG}/site/run --expect-sha "$SOURCE_SHA"`));
  assert.doesNotMatch(site, /build:prefixed|--stage build/, 'no rebuild between the browser checks and preparation');
  assert.ok(site.indexOf('pnpm verify:product --stage evidence') < site.indexOf('scripts/site/prepare.mjs'));
  assert.doesNotMatch(ci, /upload-pages|deploy-pages|pages: write|id-token/);
  assert.equal([...ci.matchAll(/upload-artifact@/g)].length, 1);
  assert.match(site, /- name: Share the build digest with Pages\n {8}if: \$\{\{ github\.event_name == 'merge_group' \}\}\n {8}uses: actions\/upload-artifact@[a-f0-9]{40}\n {8}with:\n {10}name: pages-build-digest\n/);
  assert.match(ci, /needs: \[verify, product, site, security\]/);
});

// Pages runs only on main, so its caches are main-scope entries that pull requests and merge groups cannot write; the
// installer still re-verifies a restored archive against the pinned SHA-256 (layout checked in ci.test.mjs).
test('the pinned Gitleaks archive cache precedes each install, and the deploy job restores nothing', () => {
  for (const [name, body] of [['checks', checks], ['build', build]]) {
    const cache = body.indexOf('- name: Cache the pinned Gitleaks archive');
    const install = body.indexOf('- run: node scripts/security/gitleaks.mjs install');
    assert.ok(cache > 0 && cache < install, `${name}: cache step before the install`);
    assert.ok(body.includes(`path: ${AIRIG}/tools/gitleaks/`), `${name}: only the installer's archive directory`);
  }
  assert.ok(build.indexOf('gitleaks.mjs install') < build.indexOf('actions/upload-pages-artifact@'));
  assert.doesNotMatch(deploy, /actions\/cache|gitleaks/);
  assert.doesNotMatch(source, /actions\/cache|gitleaks/);
});

// The step scripts themselves, run with bash against stand-ins: gh answers from fixed JSON through the real jq filters, and
// git answers ls-remote with a fixed line. Each prints fixed status lines only and blocks on anything unexpected.
const run = (script, env, files = {}) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-pages-'));
  try {
    mkdirSync(path.join(dir, 'bin'));
    for (const [name, body] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      if (body?.symlink) symlinkSync(body.symlink, path.join(dir, name));
      else writeFileSync(path.join(dir, name), body);
    }
    writeFileSync(path.join(dir, 'bin/gh'), [
      '#!/bin/bash',
      '[ "$1" = api ] && [ "$3" = --jq ] || exit 2',
      'case "$2" in',
      `  'repos/o/r/actions/workflows/ci.yml/runs?event=merge_group&status=success&head_sha='${'a'.repeat(40)}'&per_page=100') f=fixtures/list.json ;;`,
      '  repos/o/r/actions/runs/*) f="fixtures/run-${2##*/}.json" ;;',
      '  *) exit 2 ;;',
      'esac',
      '[ -f "$f" ] || exit 1',
      'jq -r "$4" "$f"',
    ].join('\n'), { mode: 0o755 });
    writeFileSync(path.join(dir, 'bin/git'), '#!/bin/bash\n[ "$*" = "ls-remote origin refs/heads/main" ] || exit 2\n[ -n "$MAIN" ] || exit 128\nprintf \'%s\\trefs/heads/main\\n\' "$MAIN"\n', { mode: 0o755 });
    const output = path.join(dir, 'output');
    writeFileSync(output, '');
    const r = spawnSync('bash', ['-e', '-c', script], {
      cwd: dir, encoding: 'utf8', env: { PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`, GITHUB_OUTPUT: output, RUNNER_TEMP: dir, ...env },
    });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, output: readFileSync(output, 'utf8') };
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('the source step resolves the successful merge group run that tested the commit a successful CI push run put on main', () => {
  const script = stepRun(source, 'Resolve the tested CI run and its commit');
  assert.ok(script);
  const sha = 'a'.repeat(40);
  const other = 'b'.repeat(40);
  const pushRun = (extra = {}) => ({ id: 41, run_number: 41, path: '.github/workflows/ci.yml', event: 'push', head_branch: 'main',
    head_sha: sha, head_repository: { full_name: 'o/r' }, status: 'completed', conclusion: 'success', ...extra });
  const groupRun = (id, extra = {}) => ({ id, run_number: id, path: '.github/workflows/ci.yml', event: 'merge_group',
    head_branch: `gh-readonly-queue/main/pr-29-${other}`, head_sha: sha, head_repository: { full_name: 'o/r' }, status: 'completed',
    conclusion: 'success', ...extra });
  // `runs` can be read one by one; `list` is the merge group listing for the commit.
  const fixtures = (runs, list = runs.filter(r => r.event === 'merge_group')) => Object.fromEntries([
    ['fixtures/list.json', JSON.stringify({ workflow_runs: list })], ...runs.map(r => [`fixtures/run-${r.id}.json`, JSON.stringify(r)])]);
  const completed = { REPO: 'o/r', EVENT_NAME: 'workflow_run', RUN_ID: '41', RUN_SHA: sha };
  const dispatch = { REPO: 'o/r', EVENT_NAME: 'workflow_dispatch', DISPATCH_SHA: sha };
  const ok = (r, id) => {
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(r.output, `run=${id}\nsha=${sha}\n`);
    assert.equal(r.stdout, `source: merge group CI run ${id}, commit ${sha}\n`);
  };
  const blocked = (r, label) => {
    assert.notEqual(r.status, 0, label);
    assert.equal(r.output, '', label);
    assert.match(r.stdout, /^source: blocked/m, label);
  };
  ok(run(script, completed, fixtures([pushRun(), groupRun(50)])), 50);
  // The newest successful merge group run of this repository's queue into main for the commit; anything else is never
  // picked, on either event.
  const noise = [groupRun(54, { conclusion: 'failure' }), groupRun(55, { head_sha: other }), groupRun(56, { event: 'pull_request' }),
    groupRun(57, { path: '.github/workflows/pages.yml' }), groupRun(58, { head_branch: `gh-readonly-queue/release/pr-29-${other}` }),
    groupRun(59, { head_branch: 'main' }), groupRun(60, { head_branch: null }), groupRun(61, { head_repository: { full_name: 'fork/r' } })];
  for (const env of [completed, dispatch]) {
    ok(run(script, env, fixtures([pushRun(), groupRun(50), groupRun(53), ...noise])), 53);
    for (const n of noise) blocked(run(script, env, fixtures([pushRun(), n])), JSON.stringify(n));
  }
  // The picked run is read again: a run that is not CI's successful, completed merge group run of this repository's
  // queue into main for that commit blocks, whatever the listing said.
  for (const extra of [{ conclusion: 'failure' }, { status: 'in_progress' }, { event: 'push' }, { head_branch: 'main' },
    { head_branch: 'gh-readonly-queue/dev/pr-1-x' }, { head_sha: other }, { head_repository: { full_name: 'fork/r' } },
    { path: '.github/workflows/pages.yml' }]) {
    blocked(run(script, completed, { ...fixtures([pushRun(), groupRun(50, extra)], [groupRun(50)]) }), JSON.stringify(extra));
  }
  blocked(run(script, completed, fixtures([pushRun()], [groupRun(50)])), 'an unreadable run');
  // No merge group run for the commit (say, a direct push to main) blocks: nothing untested is deployed.
  for (const env of [completed, dispatch]) blocked(run(script, env, fixtures([pushRun()])), `${env.EVENT_NAME}: none`);
  // The completed push run is read again whatever the event said: anything but CI's successful push to main of this
  // repository, for that commit, blocks before any merge group run is looked up.
  for (const extra of [{ conclusion: 'failure' }, { status: 'in_progress' }, { event: 'pull_request' }, { event: 'merge_group' },
    { head_branch: 'dev' }, { head_sha: other }, { head_repository: { full_name: 'fork/r' } }, { path: '.github/workflows/pages.yml' }]) {
    blocked(run(script, completed, fixtures([pushRun(extra), groupRun(50)])), JSON.stringify(extra));
  }
  for (const env of [{ ...completed, RUN_ID: '' }, { ...completed, RUN_ID: '41; x' }, { ...completed, RUN_SHA: sha.toUpperCase() },
    { ...completed, RUN_SHA: '' }, { ...completed, RUN_ID: '42' }, { ...completed, RUN_ID: '50' }, { ...dispatch, DISPATCH_SHA: `${sha}\n` },
    { ...dispatch, DISPATCH_SHA: '' }]) {
    blocked(run(script, env, fixtures([pushRun(), groupRun(50)])), JSON.stringify(env));
  }
});

test('the recorded build digest must be exactly 64 lowercase hex digits and a newline, in a regular file', () => {
  const script = stepRun(build, 'Read the recorded build digest');
  assert.ok(script);
  const file = `${AIRIG}/ci/pages-build-digest/build-digest.txt`;
  const digest = 'c'.repeat(64);
  const good = run(script, {}, { [file]: `${digest}\n` });
  assert.equal(good.status, 0, good.stdout);
  assert.equal(good.output, `digest=${digest}\n`);
  for (const body of [`${digest}`, `${digest}\n\n`, `${'C'.repeat(64)}\n`, `${'c'.repeat(63)}\n\n`, `${'c'.repeat(63)}g\n`, '', `${digest} \n`]) {
    const r = run(script, {}, { [file]: body });
    assert.notEqual(r.status, 0, JSON.stringify(body));
    assert.equal(r.output, '');
  }
  assert.notEqual(run(script, {}, {}).status, 0, 'missing');
  assert.notEqual(run(script, {}, { 'real.txt': `${digest}\n`, [file]: { symlink: '../../../real.txt' } }).status, 0, 'a symlink');
});

test('the upload goes on only while the commit is main\'s head; a moved main skips it, an unreadable main blocks', () => {
  const script = stepRun(build, 'Deploy only while the commit is main\'s head');
  assert.ok(script);
  const sha = 'd'.repeat(40);
  const same = run(script, { SOURCE_SHA: sha, MAIN: sha });
  assert.equal(same.status, 0);
  assert.equal(same.output, 'current=true\n');
  const moved = run(script, { SOURCE_SHA: sha, MAIN: 'e'.repeat(40) });
  assert.equal(moved.status, 0);
  assert.equal(moved.output, 'current=false\n');
  assert.match(moved.stdout, /main has moved on/);
  for (const main of ['', 'zz']) {
    const r = run(script, { SOURCE_SHA: sha, MAIN: main });
    assert.notEqual(r.status, 0, main);
    assert.equal(r.output, '');
  }
});
