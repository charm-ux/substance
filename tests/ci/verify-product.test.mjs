// scripts/verify-product.mjs and scripts/product-summary.mjs, run against a throwaway fixture root with a fake pnpm. The
// fixture creates tests/product/ first, so the browser path runs Playwright as it will once product specs exist; the stages
// with no product spec yet (the path CI runs until the first spec lands) have their own cases at the end.
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { evaluateReport, hasComponents, parseArgs } from '../../scripts/verify-product.mjs';
import { MAX_FAILURES, MAX_LINE, redactLine, summarizeReport } from '../../scripts/product-summary.mjs';
import { spawnAsync, TEST_CONCURRENCY } from '../support/spawn.mjs';

const ENGINES = ['chromium', 'firefox', 'webkit'];
const startedAt = Date.parse('2026-01-01T00:00:00Z');
const mk = (n = 8, over = {}) => ({
  stats: { startTime: '2026-01-01T00:00:01Z', expected: n * 3, unexpected: 0, flaky: 0, skipped: 0 },
  errors: [],
  suites: [{ specs: Array.from({ length: n }, () => ({ tests: ENGINES.map(projectName => ({ projectName, status: 'expected', results: [{ status: 'passed' }] })) })) }],
  ...over,
});
const ev = r => evaluateReport(r, { startedAt });

// Every test builds its own temporary fixture root and passes its environment explicitly, so the tests run concurrently.
describe('verify:product', { concurrency: TEST_CONCURRENCY }, () => {
  test('accepts a fresh all-passing run of at least eight tests in each of Chromium, Firefox and WebKit', async () => {
    assert.equal(ev(mk(8)).ok, true);
    assert.equal(ev(mk(9)).ok, true);
  });

  test('rejects empty, short, stale, malformed, failing, flaky and skipped reports', async () => {
    assert.equal(ev(mk(0)).ok, false);
    assert.equal(ev(mk(7)).ok, false);
    assert.equal(evaluateReport(mk(8), { startedAt: Date.parse('2026-01-02T00:00:00Z') }).ok, false);
    for (const bad of [null, [], {}, { stats: {} }, 'x', mk(8, { suites: 'no' })]) assert.equal(ev(bad).ok, false);
    assert.equal(ev(mk(8, { errors: [{}] })).ok, false);
    for (const k of ['unexpected', 'flaky', 'skipped']) {
      const r = mk(8); r.stats[k] = 1; assert.equal(ev(r).ok, false, k);
    }
    const r = mk(8); r.suites[0].specs[0].tests[0].status = 'skipped'; assert.equal(ev(r).ok, false);
    const f = mk(8); f.suites[0].specs[0].tests[0].projectName = 'opera'; assert.equal(ev(f).ok, false);
    for (const engine of ENGINES) {
      const m = mk(8); m.suites[0].specs.forEach(sp => { sp.tests = sp.tests.filter(x => x.projectName !== engine); });
      m.stats.expected = 16; assert.equal(ev(m).ok, false, `missing ${engine}`);
      const u = mk(8); u.suites[0].specs[0].tests = u.suites[0].specs[0].tests.filter(x => x.projectName !== engine);
      u.stats.expected = 23; assert.equal(ev(u).ok, false, `uneven ${engine}`);
    }
    const t = mk(8); t.suites[0].specs[0].tests[0].results.push({ status: 'passed' }); assert.equal(ev(t).ok, false);
    const s = mk(8); delete s.stats.startTime; assert.equal(ev(s).ok, false);
  });

  test('report must carry the expected errors array', async () => {
    const r = mk(8); delete r.errors; assert.equal(ev(r).ok, false);
    assert.equal(ev(mk(8, { errors: 'none' })).ok, false);
  });

  // Subprocess negative controls against a throwaway fixture root (copy of the CLI).
  const realRoot = path.resolve(new URL('../..', import.meta.url).pathname);
  const SENTINEL = 'sentinel-private-value';
  // The fake builds leave small output trees as the real ones do: the library dist and the files it derives outside it, the
  // project-site output, its closure record and the site's notice copy, and the root site output.
  const PREFIXED_BUILD = `case "$*" in
  *"@charm-ux/substance run build"*)
  mkdir -p packages/substance/dist/react packages/substance/src
  echo 'export {}' > packages/substance/dist/index.js
  echo 'export {}' > packages/substance/dist/react/index.js
  echo 'export {}' > packages/substance/src/index.ts
  echo '{}' > packages/substance/custom-elements.json
  echo '# Notices' > packages/substance/THIRD_PARTY_NOTICES.md ;;
  *"@substance/docs run build:prefixed"*)
  mkdir -p packages/docs/dist/static-prefixed/_litro packages/docs/dist/closure packages/docs/public
  echo '# Notices' > packages/docs/public/THIRD_PARTY_NOTICES.md
  echo '<p>page</p>' > packages/docs/dist/static-prefixed/index.html
  echo 'export {}' > packages/docs/dist/static-prefixed/_litro/app.js
  echo '{"schema":1}' > packages/docs/dist/closure/client-closure-substance.json ;;
  *"@substance/docs run build"*)
  mkdir -p packages/docs/dist/static
  echo '<p>root</p>' > packages/docs/dist/static/index.html ;;
esac
`;
  async function fixture(setup) {
    const dir = mkdtempSync(path.join(tmpdir(), 'substance-vp-'));
    mkdirSync(path.join(dir, 'scripts'));
    mkdirSync(path.join(dir, 'bin'));
    copyFileSync(path.join(realRoot, 'scripts/verify-product.mjs'), path.join(dir, 'scripts/verify-product.mjs'));
    mkdirSync(path.join(dir, 'scripts/site'));
    copyFileSync(path.join(realRoot, 'scripts/site/tested.mjs'), path.join(dir, 'scripts/site/tested.mjs'));
    copyFileSync(path.join(realRoot, 'scripts/site/pinned-asset.mjs'), path.join(dir, 'scripts/site/pinned-asset.mjs'));
    mkdirSync(path.join(dir, 'scripts/ci'));
    copyFileSync(path.join(realRoot, 'scripts/ci/build-output.mjs'), path.join(dir, 'scripts/ci/build-output.mjs'));
    copyFileSync(path.join(realRoot, 'scripts/ci/shard-plan.mjs'), path.join(dir, 'scripts/ci/shard-plan.mjs'));
    // Stand-in for the runtime load check (tests/ci/runtime-loads.test.mjs tests the real one): records its call and
    // passes, unless FAKE_LOADS names the mode that fails.
    writeFileSync(path.join(dir, 'scripts/ci/runtime-loads.mjs'), `import { appendFileSync } from 'node:fs';
const [mode, , count] = process.argv.slice(2);
appendFileSync('loads.log', mode + ' ' + count + '\\n');
process.stdout.write('runtime-loads: ' + mode + (process.env.FAKE_LOADS === mode ? ' failed' : ' passed') + '\\n');
process.exitCode = process.env.FAKE_LOADS === mode ? 1 : 0;
`);
    copyFileSync(path.join(realRoot, 'scripts/product-summary.mjs'), path.join(dir, 'scripts/product-summary.mjs'));
    copyFileSync(path.join(realRoot, 'scripts/upstream-conformance.mjs'), path.join(dir, 'scripts/upstream-conformance.mjs'));
    mkdirSync(path.join(dir, 'scripts/security'));
    copyFileSync(path.join(realRoot, 'scripts/security/privacy.mjs'), path.join(dir, 'scripts/security/privacy.mjs'));
    mkdirSync(path.join(dir, 'security'));
    copyFileSync(path.join(realRoot, 'security/policy.json'), path.join(dir, 'security/policy.json'));
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ packageManager: 'pnpm@9.15.9' }));
    writeFileSync(path.join(dir, '.gitignore'), '.airig/\nnode_modules/\ncalls.log\nloads.log\n*.marker\npackages/docs/dist/\npackages/substance/dist/\npackages/substance/src/index.ts\npackages/substance/custom-elements.json\npackages/substance/THIRD_PARTY_NOTICES.md\npackages/docs/public/THIRD_PARTY_NOTICES.md\n');
    await spawnAsync('git', ['init', '-q'], { cwd: dir });
    // The product-spec path: tests/product/ exists before the run (as it will once product specs exist).
    if (!setup?.noSpecs) {
      mkdirSync(path.join(dir, 'tests/product'), { recursive: true });
      writeFileSync(path.join(dir, 'tests/product/example.spec.mjs'), '// a product spec\n');
    }
    // Fake pnpm: reports the pinned version; other behavior is supplied per case.
    writeFileSync(path.join(dir, 'bin/pnpm'), '#!/bin/sh\nif [ "$1" = "--version" ]; then echo 9.15.9; fi\n' + PREFIXED_BUILD + (setup?.shim ?? ''), { mode: 0o755 });
    await setup?.prepare?.(dir);
    return dir;
  }
  // Hermetic stand-in: the report cases must not need an installed browser.
  function stubPlaywright(dir) {
    const pkg = path.join(dir, 'node_modules/@playwright/test');
    mkdirSync(pkg, { recursive: true });
    writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@playwright/test', type: 'module', exports: './index.js' }));
    writeFileSync(path.join(pkg, 'index.js'), 'export const chromium = { executablePath: () => process.execPath };\nexport const firefox = chromium;\nexport const webkit = chromium;\n');
  }
  async function runCli(dir, expectFail = true, extraEnv = {}, strict = true, argv = []) {
    const r = await spawnAsync(process.execPath, [path.join(dir, 'scripts/verify-product.mjs'), ...argv], {
      cwd: dir, encoding: 'utf8', timeout: 60000,
      env: { ...process.env, ...extraEnv, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` },
    });
    const out = `${r.stdout}${r.stderr}`;
    if (expectFail) assert.notEqual(r.status, 0, out); else assert.equal(r.status, 0, out);
    assert.doesNotMatch(out, new RegExp(dir.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'path leaked');
    if (strict) assert.doesNotMatch(out, /\n\s+at |Error:|ENOENT|EACCES|ENOTDIR|SyntaxError|JSON|\/(Users|home|var|tmp|private)\//, 'raw error leaked');
    assert.doesNotMatch(out, new RegExp(SENTINEL));
    return out;
  }
  const INTERNAL = /^verify:product: blocked; unexpected internal failure \(details withheld\)\n$/;
  const REPORT = /^(verify:product: (library-build|docs-build-prefixed|docs-typecheck|docs-build|browser-tests) passed\n){5}verify:product: malformed report\n$/;
  const cleanup = dir => { try { chmodSync(path.join(dir, '.airig'), 0o700); } catch {} rmSync(dir, { recursive: true, force: true }); };
  function negative(name, setup, expected) {
    test(`CLI fails safely: ${name}`, async () => {
      const dir = await fixture(setup);
      try {
        const out = await runCli(dir);
        if (expected) assert.match(out, expected);
      } finally { cleanup(dir); }
    });
  }

  negative('scratch parent is a file', { prepare: d => writeFileSync(path.join(d, '.airig'), SENTINEL) }, INTERNAL);
  negative('manifest is malformed', { prepare: d => writeFileSync(path.join(d, 'package.json'), `{ ${SENTINEL}`) }, INTERNAL);
  negative('manifest is missing', { prepare: d => rmSync(path.join(d, 'package.json')) }, INTERNAL);
  negative('manifest is unreadable', { prepare: d => chmodSync(path.join(d, 'package.json'), 0o000) }, INTERNAL);
  negative('private log cannot be written', {
    shim: `if [ "$1" = "--version" ]; then chmod 500 .airig/product/run-*; fi\necho ${SENTINEL} >&2\n`,
  }, INTERNAL);
  negative('browser report is unreadable', {
    prepare: d => stubPlaywright(d),
    shim: `if [ "$1" = exec ]; then echo ${SENTINEL} > "$PLAYWRIGHT_JSON_OUTPUT_NAME"; chmod 000 "$PLAYWRIGHT_JSON_OUTPUT_NAME"; fi\n`,
  }, REPORT);
  negative('browser report is malformed', {
    prepare: d => stubPlaywright(d),
    shim: `if [ "$1" = exec ]; then echo '{ ${SENTINEL}' > "$PLAYWRIGHT_JSON_OUTPUT_NAME"; fi\n`,
  }, REPORT);

  // Orchestration order: fake docs typecheck fails until a prior fake docs build left its marker.
  const orderShim = `case "$*" in
  *"@charm-ux/substance run build"*) echo library >> calls.log ;;
  *"@substance/docs run build:prefixed"*) echo "prefixed LITRO_BASE_PATH=[$LITRO_BASE_PATH]" >> calls.log; touch prefixed.marker ;;
  *"@substance/docs run build"*) echo "build LITRO_BASE_PATH=[$LITRO_BASE_PATH]" >> calls.log; [ -f prefixed.marker ] || exit 1; touch generated.marker ;;
  *"@substance/docs run typecheck"*) echo "typecheck LITRO_BASE_PATH=[$LITRO_BASE_PATH]" >> calls.log; [ -f generated.marker ] || exit 1 ;;
  *"run test:upstream --no-build"*) echo upstream >> calls.log; [ -z "$UPSTREAM_FAIL" ] || exit 1 ;;
  *"exec playwright"*) if [ -n "$SUBSTANCE_PRODUCT_CANARY" ]; then echo canary >> calls.log; else echo browser >> calls.log; fi
    node -e 'const t=[];for(let i=0;i<8;i++)for(const p of ["chromium","firefox","webkit"])t.push({projectName:p,status:"expected",results:[{status:"passed"}]});
      require("fs").writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_NAME,JSON.stringify({errors:[],suites:[{specs:t.map(x=>({tests:[x]}))}],
      stats:{startTime:new Date().toISOString(),expected:24,unexpected:0,flaky:0,skipped:0}}))' ;;
esac
`;

  // The prefixed build must be the project build (pinned /substance) and run before the root build and typecheck (both pinned
  // empty), whatever LITRO_BASE_PATH the caller's shell already has.
  for (const [label, inherited] of [['unset', {}], ['empty', { LITRO_BASE_PATH: '' }], ['another prefix', { LITRO_BASE_PATH: '/other' }]]) {
    test(`CLI runs library build, prefixed then root docs builds with pinned base paths, typecheck, then browser (inherited LITRO_BASE_PATH: ${label})`, async () => {
      const dir = await fixture({ prepare: stubPlaywright, shim: orderShim });
      try {
        const out = await runCli(dir, false, inherited);
        assert.deepEqual(readFileSync(path.join(dir, 'calls.log'), 'utf8').trim().split('\n'),
          ['library', 'prefixed LITRO_BASE_PATH=[/substance]', 'build LITRO_BASE_PATH=[]', 'typecheck LITRO_BASE_PATH=[]', 'browser', 'canary', 'upstream']);
        // The runtime load check on the run's 24 tests, then its canary on one test per engine.
        assert.deepEqual(readFileSync(path.join(dir, 'loads.log'), 'utf8').trim().split('\n'), ['check 24', 'canary 3']);
        assert.match(out, /tests 24, passed 24, failed 0, flaky 0, skipped 0\nverify:product: per engine chromium 8, firefox 8, webkit 8\nverify:product: runtime-loads: check passed\nverify:product: loads-canary passed\nverify:product: runtime-loads: canary passed\nverify:product: upstream-conformance passed\nverify:product: passed \(Chromium, Firefox and WebKit\)\n/);
      } finally { cleanup(dir); }
    });
  }

  // The runtime load check fails the run when a spec requested a module outside its entry, when its canary is not caught,
  // and when the canary run itself fails; nothing after it runs, and no evidence is left.
  for (const [label, env, shim, expected] of [
    ['a spec requested a module its entry does not reach', { FAKE_LOADS: 'check' }, orderShim, /runtime-loads: check failed\nverify:product: blocked \(a spec requested a Substance module its components\.json entry does not reach\)\n$/],
    ['the canary is not caught', { FAKE_LOADS: 'canary' }, orderShim, /runtime-loads: canary failed\nverify:product: blocked \(the runtime load check did not catch its canary\)\n$/],
    ['the canary run fails', {}, orderShim.replace('then echo canary >> calls.log;', 'then echo canary >> calls.log; exit 1;'), /loads-canary failed; evidence retained in ignored scratch\nverify:product: blocked \(the runtime load check did not catch its canary\)\n$/],
  ]) {
    test(`CLI fails without evidence when ${label}`, async () => {
      assert.ok(shim.includes('exec playwright'));
      const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim });
      try {
        assert.match(await runCli(dir, true, env), expected);
        assert.ok(!readFileSync(path.join(dir, 'calls.log'), 'utf8').includes('upstream'));
        assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);
      } finally { cleanup(dir); }
    });
  }

  test('CLI fails without evidence when the upstream conformance gate fails', async () => {
    const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: orderShim });
    try {
      const out = await runCli(dir, true, { UPSTREAM_FAIL: '1' });
      assert.match(out, /upstream-conformance failed/);
      assert.doesNotMatch(out, /verify:product: passed/);
      assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);
    } finally { cleanup(dir); }
  });

  test('CLI stops before typecheck when the docs build fails', async () => {
    const dir = await fixture({ prepare: stubPlaywright, shim: orderShim.replace('touch generated.marker', 'exit 1') });
    try {
      await runCli(dir);
      assert.deepEqual(readFileSync(path.join(dir, 'calls.log'), 'utf8').trim().split('\n'), ['library', 'prefixed LITRO_BASE_PATH=[/substance]', 'build LITRO_BASE_PATH=[]']);
    } finally { cleanup(dir); }
  });

  // --- tested-bytes evidence -----------------------------------------------------------------------------------------------
  const EVIDENCE = '.airig/product/tested-prefixed.json';
  const gitInit = async dir => {
    writeFileSync(path.join(dir, 'tracked.txt'), 'original\n');
    const g = (...a) => spawnAsync('git', ['-C', dir, '-c', 'user.name=t', '-c', `user.email=${['t', 'users.noreply.github.com'].join('@')}`, ...a]);
    await g('add', '-A'); await g('commit', '-qm', 'x');
  };
  test('a fully passing run leaves evidence of exactly the tested files and closure, bound to the commit', async () => {
    const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: orderShim });
    try {
      await runCli(dir, false);
      const ev = JSON.parse(readFileSync(path.join(dir, EVIDENCE), 'utf8'));
      assert.equal(ev.status, 'passed');
      assert.equal(ev.base, '/substance');
      assert.equal(ev.cleanSource, true);
      assert.match(ev.sourceSha, /^[0-9a-f]{40}$/);
      assert.deepEqual(ev.files.map(f => f.rel), ['_litro/app.js', 'index.html']);
      assert.match(ev.closureSha256, /^[0-9a-f]{64}$/);
    } finally { cleanup(dir); }
  });

  test('stale evidence is invalidated before a run and none exists after a failed run', async () => {
    for (const shim of [orderShim.replace('echo browser >> calls.log', 'echo browser >> calls.log; exit 1'), orderShim.replace('touch generated.marker', 'exit 1')]) {
      const dir = await fixture({ prepare: d => { stubPlaywright(d); mkdirSync(path.join(d, '.airig/product'), { recursive: true }); writeFileSync(path.join(d, EVIDENCE), '{"stale":true}'); }, shim });
      try {
        await runCli(dir);
        assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);
      } finally { cleanup(dir); }
    }
  });

  test('a tested asset or HTML file changed during the browser checks fails the run and leaves no evidence', async () => {
    for (const target of ['packages/docs/dist/static-prefixed/_litro/app.js', 'packages/docs/dist/static-prefixed/index.html']) {
      const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: orderShim.replace('echo browser >> calls.log', `echo browser >> calls.log; echo changed >> ${target}`) });
      try {
        const out = await runCli(dir);
        assert.match(out, /blocked \(tested site changed during verification\)/);
        assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);
      } finally { cleanup(dir); }
    }
  });

  test('a missing project-site output or closure record stops the run before the browser', async () => {
    const dir = await fixture({ prepare: stubPlaywright, shim: orderShim.replace('touch prefixed.marker', 'touch prefixed.marker; rm -rf packages/docs/dist') });
    try {
      const out = await runCli(dir);
      assert.match(out, /blocked \(tested site could not be captured\)/);
      assert.doesNotMatch(readFileSync(path.join(dir, 'calls.log'), 'utf8'), /browser/);
    } finally { cleanup(dir); }
  });

  test('source that was dirty at any boundary leaves no publication evidence, even if reverted before the end (the run itself still passes)', async () => {
    const cases = {
      'tracked file changed during the build, restored before the browser checks': {
        shim: orderShim.replace('touch prefixed.marker', 'touch prefixed.marker; echo dirty > tracked.txt').replace('echo browser >> calls.log', 'echo browser >> calls.log; echo original > tracked.txt'),
      },
      'tracked file changed before the run, restored during the browser checks': {
        shim: orderShim.replace('echo browser >> calls.log', 'echo browser >> calls.log; echo original > tracked.txt'),
        dirty: d => writeFileSync(path.join(d, 'tracked.txt'), 'dirty\n'),
      },
      'untracked non-ignored source present at the start': { shim: orderShim, dirty: d => writeFileSync(path.join(d, 'extra-source.ts'), 'x\n') },
      'untracked source added during the browser checks': { shim: orderShim.replace('echo browser >> calls.log', 'echo browser >> calls.log; echo x > late-source.ts') },
    };
    for (const [label, c] of Object.entries(cases)) {
      const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); c.dirty?.(d); }, shim: c.shim });
      try {
        const out = await runCli(dir, false);
        assert.match(out, /verify:product: passed \(Chromium, Firefox and WebKit\)\nverify:product: note: source was not clean and unchanged at every boundary; no publication evidence recorded\n$/, label);
        assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/, label);
      } finally { cleanup(dir); }
    }
  });

  test('ignored build output does not make the source dirty, and a run outside a git commit leaves no evidence', async () => {
    const clean = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: orderShim });
    try {
      await runCli(clean, false);
      assert.ok(readFileSync(path.join(clean, EVIDENCE), 'utf8').includes('"cleanSource":true'));
    } finally { cleanup(clean); }
    const none = await fixture({ prepare: stubPlaywright, shim: orderShim });
    try {
      await runCli(none, false);
      assert.throws(() => readFileSync(path.join(none, EVIDENCE)), /ENOENT/);
    } finally { cleanup(none); }
  });

  // --- public failure summary ----------------------------------------------------------------------------------------------
  const fake = (projectName, status, message, i = 1) => ({
    title: `title ${i}`, file: 'x.spec.mjs', line: i,
    tests: [{ projectName, status, results: [{ status: status === 'expected' ? 'passed' : 'failed', error: message ? { message } : undefined }] }],
  });
  const rep = specs => ({ suites: [{ specs }] });

  test('summary: per engine counts, then one line per failing test with the first error line only', async () => {
    const { lines, failingEngines } = summarizeReport(rep([
      fake('chromium', 'expected'), fake('firefox', 'unexpected', 'Error: boom\n\n  second line\n  <html>dump</html>', 7), fake('webkit', 'skipped'),
    ]));
    assert.deepEqual(lines, [
      'chromium passed 1, failed 0, flaky 0, skipped 0',
      'firefox passed 0, failed 1, flaky 0, skipped 0',
      'webkit passed 0, failed 0, flaky 0, skipped 1',
      'firefox x.spec.mjs:7 title 7 | error Error',
      'webkit x.spec.mjs:1 title 1 | skipped or interrupted',
    ]);
    assert.deepEqual(failingEngines, ['firefox']);
  });

  test('summary: lists skipped and interrupted tests by title only, after the failures', async () => {
    const { lines } = summarizeReport(rep([
      fake('webkit', 'skipped', 'Error: expect(received).toEqual(expected) // deep equality\n- Expected - 1', 5),
      fake('webkit', 'unexpected', 'Error: boom', 6),
    ]));
    assert.deepEqual(lines.slice(3), ['webkit x.spec.mjs:6 title 6 | error Error', 'webkit x.spec.mjs:5 title 5 | skipped or interrupted']);
  });

  test('summary: is bounded to 40 failures and 200 characters per line', async () => {
    const specs = Array.from({ length: 100 }, (_, i) => fake('firefox', 'unexpected', 'x'.repeat(5000), i + 1));
    const { lines } = summarizeReport(rep(specs));
    assert.equal(MAX_FAILURES, 40);
    assert.equal(lines.length, 3 + 40 + 1);
    assert.match(lines.at(-1), /60 more failing tests not listed/);
    for (const l of lines) assert.ok(l.length <= MAX_LINE, l.length);
  });

  test('summary: publishes only the matcher or error class, never Expected/Received/diff/Locator payloads or page content', async () => {
    const html = '<!DOCTYPE html><html><head><title>Docs page</title></head><body>page-dump-marker</body></html>';
    const secret = ['sk', 'live', Math.random().toString(36).slice(2, 10)].join('_');
    const message = (head, ...rest) => [head, '', ...rest, '', '  > 12 |   expect(x)', '    at foo.mjs:3:4'].join('\n');
    const cases = [
      [message('Error: expect(received).toContain(expected) // indexOf', `Expected substring: "${secret}"`, `Received string:    "${html}"`), 'matcher toContain'],
      [message('Error: expect(received).toEqual(expected) // deep equality', '- Expected  - 1', '+ Received  + 1', `-   "${secret}",`, '+   "x",'), 'matcher toEqual'],
      [message('Error: expect(locator).toHaveText(expected) failed', `Locator: locator('#a')`, `Expected: "${secret}"`, `Received: "${html}"`), 'matcher toHaveText'],
      [message('Error: expect(received).not.toBe(expected) // Object.is equality', `Received: "${secret}"`), 'matcher not.toBe'],
      ['Test timeout of 45000ms exceeded.', 'test timeout'],
      [`TypeError: cannot read ${secret}`, 'error TypeError'],
      [`Error: browserType.launch: Failed ${secret}`, 'error Error'],
      [`something odd ${secret}`, 'failure'],
    ];
    for (const [text, expected] of cases) {
      const { lines } = summarizeReport(rep([fake('firefox', 'unexpected', text, 4)]));
      assert.equal(lines.at(-1), `firefox x.spec.mjs:4 title 4 | ${expected}`, expected);
      assert.doesNotMatch(lines.join('\n'), new RegExp(`${secret}|page-dump-marker|Docs page|Received|Expected|Locator`));
    }
  });

  test('summary: redacts absolute paths, the repo root, escape codes and anything the privacy scanner flags', async () => {
    const root = ['', 'work', 'repo'].join('/');
    const home = ['', 'Users', 'someone', 'project', 'a.mjs'].join('/');
    const out = redactLine(`\u001b[31mfail\u001b[0m at ${root}/src/a.mjs and ${home}:3 on /components/button`, root);
    assert.equal(out, 'fail at <repo>/src/a.mjs and <path> on /components/button');
    const win = ['C:', 'Users', 'someone', 'a.mjs'].join('\\');
    assert.equal(redactLine(`open ${win} failed`, root), 'open <path> failed');
    const token = ['gh', 'p_'].join('') + 'a'.repeat(36);
    assert.equal(redactLine(`token ${token}`, root), 'token <token>');
    const mail = ['someone', 'example.com'].join('@');
    assert.equal(redactLine(`owner ${mail}`, root), '[redacted]');
    const { lines } = summarizeReport(rep([fake('firefox', 'unexpected', `bad ${home}`, 2)]), { root });
    assert.doesNotMatch(lines.join('\n'), new RegExp(['Us', 'ers'].join('') + '|someone'));
  });

  test('CLI prints the bounded summary when the browser tests fail, and nothing private', async () => {
    const failing = orderShim.replace(/node -e '[\s\S]*?stats:\{[^']*\}\}\)\)' ;;/, `node -e '
    const t=(p,s)=>({title:"t",file:"a.spec.mjs",line:3,tests:[{projectName:p,status:s,results:[{status:"failed",error:{message:"Error: no profile at "+"/"+"Us"+"ers/someone/x\\nsecond"}}]}]});
    require("fs").writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_NAME,JSON.stringify({errors:[],suites:[{specs:[t("chromium","expected"),t("firefox","unexpected")]}],
    stats:{startTime:new Date().toISOString(),expected:1,unexpected:1,flaky:0,skipped:0}})); process.exit(1)' ;;`);
    const dir = await fixture({ prepare: stubPlaywright, shim: failing });
    try {
      const out = await runCli(dir, true, {}, false);
      assert.doesNotMatch(out, new RegExp(['Us', 'ers'].join('') + '|someone'));
      assert.match(out, /verify:product: firefox passed 0, failed 1, flaky 0, skipped 0\n/);
      assert.match(out, /verify:product: firefox a\.spec\.mjs:3 t \| error Error\n/);
      assert.doesNotMatch(out, /second/);
    } finally { cleanup(dir); }
  });

  // --- CI stages -----------------------------------------------------------------------------------------------------------
  const DIGEST = /^verify:product: build digest ([0-9a-f]{64})$/m;

  test('stage arguments: only the documented forms are accepted', async () => {
    const d = 'a'.repeat(64);
    assert.deepEqual(parseArgs([]), { stage: 'all' });
    assert.deepEqual(parseArgs(['--stage', 'build']), { stage: 'build' });
    assert.deepEqual(parseArgs(['--stage', 'browser', '--engine', 'webkit', '--shard', '2/3', '--test-list', 'l.txt', '--expect-digest', d]), { stage: 'browser', digest: d, engine: 'webkit', shard: '2/3', testList: 'l.txt' });
    assert.deepEqual(parseArgs(['--stage', 'upstream', '--expect-digest', d]), { stage: 'upstream', digest: d });
    assert.deepEqual(parseArgs(['--stage', 'evidence', '--expect-digest', d]), { stage: 'evidence', digest: d });
    for (const bad of [
      ['--stage'], ['--stage', 'all'], ['--stage', 'build', '--expect-digest', d], ['--stage', 'build', '--engine', 'webkit'],
      ['--stage', 'upstream'], ['--stage', 'evidence', '--expect-digest', 'A'.repeat(64)], ['--stage', 'evidence', '--expect-digest', d.slice(1)],
      ['--stage', 'upstream', '--expect-digest', d, '--engine', 'webkit'], ['--stage', 'evidence', '--expect-digest', d, '--shard', '1/3'],
      ['--stage', 'browser', '--engine', 'webkit', '--test-list', 'l.txt', '--expect-digest', d], ['--stage', 'browser', '--shard', '1/3', '--test-list', 'l.txt', '--expect-digest', d],
      ['--stage', 'browser', '--engine', 'opera', '--shard', '1/3', '--test-list', 'l.txt', '--expect-digest', d],
      // A CI shard runs its test list (scripts/ci/shard-plan.mjs), never a count split.
      ['--stage', 'browser', '--engine', 'webkit', '--shard', '1/3', '--expect-digest', d], ['--stage', 'browser', '--engine', 'webkit', '--shard', '1/3', '--test-list', '', '--expect-digest', d],
      ['--stage', 'build', '--test-list', 'l.txt'], ['--stage', 'upstream', '--expect-digest', d, '--test-list', 'l.txt'], ['--stage', 'evidence', '--expect-digest', d, '--test-list', 'l.txt'],
      ...['0/3', '4/3', '1/0', '1', '1/3/3', 'a/3', '01/3', '1/100'].map(shard => ['--stage', 'browser', '--engine', 'webkit', '--shard', shard, '--test-list', 'l.txt', '--expect-digest', d]),
      ['--stage', 'build', '--stage', 'build'], ['--engine', 'webkit'], ['--grep', 'x'], ['build'],
    ]) assert.throws(() => parseArgs(bad), /usage/, bad.join(' '));
  });

  // A pull request's selection (scripts/ci/select-specs.mjs): browser stage only, distinct spec file names.
  test('stage arguments: --specs is a browser stage\'s list of distinct spec file names', async () => {
    const d = 'a'.repeat(64);
    const browser = ['--stage', 'browser', '--engine', 'webkit', '--shard', '2/3', '--test-list', 'l.txt', '--expect-digest', d];
    assert.deepEqual(parseArgs([...browser, '--specs', 'button.api.spec.mjs,docs-site.spec.mjs']),
      { stage: 'browser', digest: d, engine: 'webkit', shard: '2/3', testList: 'l.txt', specs: ['button.api.spec.mjs', 'docs-site.spec.mjs'] });
    assert.deepEqual(parseArgs([...browser, '--specs', 'x.spec.mjs']).specs, ['x.spec.mjs']);
    for (const specs of ['', ',', 'a.spec.mjs,', 'a.spec.mjs,a.spec.mjs', '../a.spec.mjs', 'support/a.spec.mjs', 'A.spec.mjs', 'a.spec.js',
      'a.test.mjs', '*.spec.mjs', 'a.spec.mjs b.spec.mjs', '.spec.mjs']) {
      assert.throws(() => parseArgs([...browser, '--specs', specs]), /usage/, specs);
    }
    for (const other of [['--stage', 'build'], ['--stage', 'upstream', '--expect-digest', d], ['--stage', 'evidence', '--expect-digest', d], []]) {
      assert.throws(() => parseArgs([...other, '--specs', 'a.spec.mjs']), /usage/, other.join(' '));
    }
    assert.throws(() => parseArgs([...browser, '--specs', 'a.spec.mjs', '--specs', 'b.spec.mjs']), /usage/);
  });

  test('a selection\'s report may hold only tests of the selected spec files', async () => {
    const of = (...files) => ({ ...mk(0), stats: { ...mk(0).stats, expected: files.length },
      suites: [{ specs: files.map(file => ({ file, tests: [{ projectName: 'webkit', status: 'expected', results: [{ status: 'passed' }] }] })) }] });
    const eight = f => Array.from({ length: 8 }, (_, i) => f(i));
    const specs = ['a.spec.mjs', 'b.spec.mjs'];
    assert.equal(evaluateReport(of(...eight(i => specs[i % 2])), { startedAt, engines: ['webkit'], specs }).ok, true);
    assert.equal(evaluateReport(of(...eight(() => 'a.spec.mjs')), { startedAt, engines: ['webkit'], specs }).ok, true);
    for (const outside of ['c.spec.mjs', 'sub/a.spec.mjs', undefined]) {
      const r = evaluateReport(of(...eight(i => (i === 3 ? outside : 'a.spec.mjs'))), { startedAt, engines: ['webkit'], specs });
      assert.deepEqual([r.ok, r.reason], [false, 'tests outside the selected specs'], String(outside));
    }
    // Without a selection the file names are not checked.
    assert.equal(evaluateReport(of(...eight(() => 'c.spec.mjs')), { startedAt, engines: ['webkit'] }).ok, true);
  });

  test('a shard report counts only its own engine; a test of another engine fails it', async () => {
    const one = (n, engine = 'webkit') => ({ ...mk(0), stats: { ...mk(0).stats, expected: n },
      suites: [{ specs: Array.from({ length: n }, () => ({ tests: [{ projectName: engine, status: 'expected', results: [{ status: 'passed' }] }] })) }] });
    assert.equal(evaluateReport(one(8), { startedAt, engines: ['webkit'] }).ok, true);
    assert.equal(evaluateReport(one(7), { startedAt, engines: ['webkit'] }).ok, false);
    assert.equal(evaluateReport(one(8), { startedAt }).ok, false, 'all three engines are required without a restriction');
    const mixed = one(8); mixed.suites[0].specs[0].tests[0].projectName = 'chromium';
    assert.equal(evaluateReport(mixed, { startedAt, engines: ['webkit'] }).ok, false);
    const skipped = one(8); skipped.stats.skipped = 1; skipped.suites[0].specs[0].tests[0].status = 'skipped';
    assert.equal(evaluateReport(skipped, { startedAt, engines: ['webkit'] }).ok, false);
  });

  test('a shard\'s report must hold exactly the tests of its list', async () => {
    const one = (...tests) => ({ ...mk(0), stats: { ...mk(0).stats, expected: tests.length },
      suites: [{ title: 'a.spec.mjs', specs: tests.map(title => ({ file: 'a.spec.mjs', title, tests: [{ projectName: 'webkit', status: 'expected', results: [{ status: 'passed' }] }] })),
        suites: [{ title: 'group', specs: [] }] }] });
    const names = Array.from({ length: 8 }, (_, i) => `t${i}`);
    const ids = names.map(n => `a.spec.mjs › ${n}`);
    const check = (r, list = ids) => evaluateReport(r, { startedAt, engines: ['webkit'], ids: list });
    assert.equal(check(one(...names)).ok, true);
    assert.equal(check(one(...[...names].reverse())).ok, true, 'in any order');
    for (const [name, r, list] of [['one missing', one(...names.slice(1)), ids], ['one extra', one(...names, 't8'), ids],
      ['one other', one(...names.slice(1), 'x'), ids], ['a list naming a test twice', one(...names), [...ids, ids[0]]]]) {
      assert.deepEqual([check(r, list).ok, check(r, list).reason], [false, 'tests other than the shard\'s list'], name);
    }
    const nested = one(...names.slice(1));
    nested.suites[0].suites[0].specs.push({ file: 'a.spec.mjs', title: 't0', tests: [{ projectName: 'webkit', status: 'expected', results: [{ status: 'passed' }] }] });
    nested.stats.expected = 8;
    assert.equal(check(nested).ok, false, 'a test under a describe has the describe in its id');
    assert.equal(check(nested, [...ids.slice(1), 'a.spec.mjs › group › t0']).ok, true);
    assert.equal(evaluateReport(one(...names), { startedAt, ids }).ok, false, 'a list is one engine\'s');
    const odd = one(...names); odd.suites[0].specs[0].title = 'a › b';
    assert.deepEqual([check(odd).ok, check(odd).reason], [false, 'malformed report']);
  });

  // Fake Playwright for the stages: records its arguments and reports eight passing tests of each requested project, or
  // one of each test of its --test-list.
  const stageShim = orderShim.replace(/ {2}\*"exec playwright"\*\)[\s\S]*?;;\n/, `  *"exec playwright"*) echo "browser\${SUBSTANCE_PRODUCT_CANARY:+ canary} $*" >> calls.log
    node -e 'const a=process.argv.slice(1);const ps=a.filter(x=>x.startsWith("--project=")).map(x=>x.slice(10));const tl=a.find(x=>x.startsWith("--test-list="));
      const names=tl?require("fs").readFileSync(tl.slice(12),"utf8").split("\\n").filter(Boolean).map(l=>l.split(" › ")):Array.from({length:8},(_,i)=>["example.spec.mjs","t"+i]);
      if(process.env.EXTRA_TEST)names.push(["example.spec.mjs","extra"]);
      const t=[];for(const n of names)for(const p of ps)t.push({n,x:{projectName:p,status:"expected",results:[{status:"passed"}]}});
      require("fs").writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_NAME,JSON.stringify({errors:[],suites:[{specs:t.map(({n,x})=>({file:n[0],title:n[1],tests:[x]}))}],
      stats:{startTime:new Date().toISOString(),expected:t.length,unexpected:0,flaky:0,skipped:0}}))' -- "$@" ;;
`);
  const calls = dir => readFileSync(path.join(dir, 'calls.log'), 'utf8').trim().split('\n');
  const LIST = Array.from({ length: 8 }, (_, i) => `example.spec.mjs › test ${i}`);

  test('CI stages: build only builds and prints the digest; a shard, upstream and evidence run on that output, nothing else', async () => {
    const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: stageShim });
    try {
      const built = await runCli(dir, false, {}, true, ['--stage', 'build']);
      assert.deepEqual(calls(dir), ['library', 'prefixed LITRO_BASE_PATH=[/substance]', 'build LITRO_BASE_PATH=[]', 'typecheck LITRO_BASE_PATH=[]']);
      const digest = DIGEST.exec(built)?.[1];
      assert.ok(digest, built);
      assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);

      rmSync(path.join(dir, 'calls.log'));
      writeFileSync(path.join(dir, '.airig/shard.txt'), `${LIST.join('\n')}\n`);
      const shard = await runCli(dir, false, {}, true, ['--stage', 'browser', '--engine', 'webkit', '--shard', '2/3', '--test-list', '.airig/shard.txt', '--expect-digest', digest]);
      assert.deepEqual(calls(dir).map(l => l.replace(/ --output \S+/, '').replace(/=\S+\/\.airig\/shard\.txt/, '=<list>')), ['browser exec playwright test -c tests/product/playwright.config.mjs --project=webkit --test-list=<list> --reporter=json']);
      assert.match(shard, /tests 8, passed 8, failed 0, flaky 0, skipped 0\nverify:product: per engine webkit 8\nverify:product: runtime-loads: check passed\nverify:product: passed \(webkit, shard 2\/3\)\n/);
      // Not the first shard: the runtime load check, but not its canary.
      assert.deepEqual(readFileSync(path.join(dir, 'loads.log'), 'utf8').trim().split('\n'), ['check 8']);
      // A report with a test beyond the list, an empty or repeating list, or no list file blocks the shard.
      const browser = ['--stage', 'browser', '--engine', 'webkit', '--shard', '2/3', '--test-list', '.airig/shard.txt', '--expect-digest', digest];
      assert.match(await runCli(dir, true, { EXTRA_TEST: '1' }, true, browser), /blocked \(tests other than the shard's list\)/);
      for (const [text, reason] of [['\n', /blocked \(the shard's test list is empty or repeats a test\)/], [`${LIST[0]}\n${LIST.join('\n')}\n`, /blocked \(the shard's test list is empty or repeats a test\)/]]) {
        writeFileSync(path.join(dir, '.airig/shard.txt'), text);
        assert.match(await runCli(dir, true, {}, true, browser), reason);
      }
      rmSync(path.join(dir, '.airig/shard.txt'));
      assert.match(await runCli(dir, true, {}, true, browser), /blocked \(the shard's test list could not be read\)/);
      assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);

      rmSync(path.join(dir, 'calls.log'));
      assert.match(await runCli(dir, false, {}, true, ['--stage', 'upstream', '--expect-digest', digest]), /passed \(upstream conformance\)/);
      assert.deepEqual(calls(dir), ['upstream']);
      assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);

      rmSync(path.join(dir, 'calls.log'));
      assert.match(await runCli(dir, false, {}, true, ['--stage', 'evidence', '--expect-digest', digest]), /evidence recorded for the tested site/);
      assert.throws(() => readFileSync(path.join(dir, 'calls.log')), /ENOENT/, 'the evidence stage runs nothing');
      const ev = JSON.parse(readFileSync(path.join(dir, EVIDENCE), 'utf8'));
      assert.deepEqual([ev.status, ev.files.map(f => f.rel)], ['passed', ['_litro/app.js', 'index.html']]);
    } finally { cleanup(dir); }
  });

  test('CI stages: a shard of a selection runs Playwright on exactly the selected spec files, which must exist', async () => {
    const specShim = stageShim.replace('echo "browser${SUBSTANCE_PRODUCT_CANARY:+ canary} $*" >> calls.log', 'echo "browser${SUBSTANCE_PRODUCT_CANARY:+ canary} $* specs=[$SUBSTANCE_PRODUCT_SPECS]" >> calls.log')
      .replace('file:n[0]', 'file:process.env.REPORT_FILE||n[0]');
    assert.notEqual(specShim, stageShim);
    const dir = await fixture({ prepare: async d => {
      stubPlaywright(d);
      writeFileSync(path.join(d, 'tests/product/other.spec.mjs'), '// another product spec\n');
      await gitInit(d);
    }, shim: specShim });
    try {
      const digest = DIGEST.exec(await runCli(dir, false, {}, true, ['--stage', 'build']))[1];
      writeFileSync(path.join(dir, '.airig/shard.txt'), `${LIST.join('\n')}\n`);
      const shard = ['--stage', 'browser', '--engine', 'webkit', '--shard', '1/2', '--test-list', '.airig/shard.txt', '--expect-digest', digest];
      rmSync(path.join(dir, 'calls.log'));
      assert.match(await runCli(dir, false, {}, true, [...shard, '--specs', 'example.spec.mjs']), /passed \(webkit, shard 1\/2\)/);
      // The first shard also runs the runtime load check's canary, alone (no selection), on its engine.
      assert.deepEqual(calls(dir).map(l => l.replace(/ --output \S+/, '').replace(/=\S+\/\.airig\/shard\.txt/, '=<list>')),
        ['browser exec playwright test -c tests/product/playwright.config.mjs --project=webkit --test-list=<list> --reporter=json specs=[example.spec.mjs]',
          'browser canary exec playwright test -c tests/product/playwright.config.mjs --project=webkit --reporter=json specs=[]']);
      // Without --specs the variable is empty, so the config runs every spec, whatever the caller's shell holds.
      rmSync(path.join(dir, 'calls.log'));
      await runCli(dir, false, { SUBSTANCE_PRODUCT_SPECS: 'other.spec.mjs', REPORT_FILE: 'example.spec.mjs' }, true, shard);
      assert.match(calls(dir)[0], / specs=\[\]$/);
      // A test from a file outside the selection fails the shard.
      rmSync(path.join(dir, 'calls.log'));
      assert.match(await runCli(dir, true, { REPORT_FILE: 'other.spec.mjs' }, true, [...shard, '--specs', 'example.spec.mjs']), /blocked \(tests outside the selected specs\)/);
      // A selected file that does not exist blocks before Playwright runs.
      rmSync(path.join(dir, 'calls.log'));
      assert.match(await runCli(dir, true, {}, true, [...shard, '--specs', 'example.spec.mjs,missing.spec.mjs']), /blocked \(a selected spec does not exist\)/);
      assert.throws(() => readFileSync(path.join(dir, 'calls.log')), /ENOENT/);
    } finally { cleanup(dir); }
  });

  // Every change to the shared build output after the build stage, in either dist tree or a derived file, and a different commit.
  const OUTPUT_CHANGES = {
    'prefixed site file changed': d => writeFileSync(path.join(d, 'packages/docs/dist/static-prefixed/index.html'), '<p>changed</p>\n'),
    'root site file changed': d => writeFileSync(path.join(d, 'packages/docs/dist/static/index.html'), '<p>changed</p>\n'),
    'root site file added': d => writeFileSync(path.join(d, 'packages/docs/dist/static/extra.js'), 'export {}\n'),
    'library file changed': d => writeFileSync(path.join(d, 'packages/substance/dist/react/index.js'), 'export const x = 1;\n'),
    'library file added': d => writeFileSync(path.join(d, 'packages/substance/dist/extra.js'), 'export {}\n'),
    'library file removed': d => rmSync(path.join(d, 'packages/substance/dist/index.js')),
    'library tree missing': d => rmSync(path.join(d, 'packages/substance/dist'), { recursive: true }),
    'derived manifest changed': d => writeFileSync(path.join(d, 'packages/substance/custom-elements.json'), '{"x":1}\n'),
    'derived barrel missing': d => rmSync(path.join(d, 'packages/substance/src/index.ts')),
    'another commit': async d => {
      writeFileSync(path.join(d, 'tracked.txt'), 'next\n');
      await spawnAsync('git', ['-C', d, '-c', 'user.name=t', '-c', `user.email=${['t', 'users.noreply.github.com'].join('@')}`, 'commit', '-qam', 'y']);
    },
  };
  const CONSUMERS = digest => [['--stage', 'browser', '--engine', 'chromium', '--shard', '1/3', '--test-list', '.airig/shard.txt', '--expect-digest', digest], ['--stage', 'upstream', '--expect-digest', digest], ['--stage', 'evidence', '--expect-digest', digest]];
  for (const [name, change] of Object.entries(OUTPUT_CHANGES)) {
    test(`CI stages: build output that differs from the build stage digest blocks before any check (${name})`, async () => {
      const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: stageShim });
      try {
        const digest = DIGEST.exec(await runCli(dir, false, {}, true, ['--stage', 'build']))[1];
        await change(dir);
        rmSync(path.join(dir, 'calls.log'));
        for (const argv of CONSUMERS(digest)) assert.match(await runCli(dir, true, {}, true, argv), /blocked \(build output differs from the build stage output\)/);
        assert.throws(() => readFileSync(path.join(dir, 'calls.log')), /ENOENT/);
        assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);
      } finally { cleanup(dir); }
    });
  }

  test('CI stages: build output changed while a shard or the upstream gate runs blocks it', async () => {
    const touch = `case "$*" in *"exec playwright"*|*"run test:upstream"*) echo 'export const late = 1;' > packages/substance/dist/react/index.js ;; esac\n`;
    const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: stageShim + touch });
    try {
      const digest = DIGEST.exec(await runCli(dir, false, {}, true, ['--stage', 'build']))[1];
      writeFileSync(path.join(dir, '.airig/shard.txt'), `${LIST.join('\n')}\n`);
      const restore = () => writeFileSync(path.join(dir, 'packages/substance/dist/react/index.js'), 'export {}\n');
      restore();
      assert.match(await runCli(dir, true, {}, true, CONSUMERS(digest)[0]), /blocked \(tested site changed during verification\)/);
      restore();
      assert.match(await runCli(dir, true, {}, true, CONSUMERS(digest)[1]), /blocked \(tested site changed during verification\)/);
    } finally { cleanup(dir); }
  });

  test('CI stages: a build that changes or adds a source file prints no digest', async () => {
    for (const [name, dirty] of [['tracked file changed', 'echo changed > tracked.txt'], ['untracked file added', 'echo new > new-source.txt']]) {
      const shim = stageShim.replace('*"@substance/docs run typecheck"*) ', `*"@substance/docs run typecheck"*) ${dirty}; `);
      assert.notEqual(shim, stageShim);
      const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim });
      try {
        const out = await runCli(dir, true, {}, true, ['--stage', 'build']);
        assert.match(out, /blocked \(source not clean and unchanged across the build\)/, name);
        assert.doesNotMatch(out, DIGEST, name);
      } finally { cleanup(dir); }
    }
  });

  test('CI stages: the evidence stage refuses a dirty source tree', async () => {
    const dir = await fixture({ prepare: async d => { stubPlaywright(d); await gitInit(d); }, shim: stageShim });
    try {
      const digest = DIGEST.exec(await runCli(dir, false, {}, true, ['--stage', 'build']))[1];
      writeFileSync(path.join(dir, 'tracked.txt'), 'changed\n');
      for (const argv of CONSUMERS(digest)) assert.match(await runCli(dir, true, {}, true, argv), /blocked \(source not clean\)/);
      assert.throws(() => readFileSync(path.join(dir, EVIDENCE)), /ENOENT/);
    } finally { cleanup(dir); }
  });

  test('CLI rejects unknown or malformed stage arguments without running anything', async () => {
    const dir = await fixture({ prepare: stubPlaywright, shim: stageShim });
    try {
      for (const argv of [['--stage', 'browser', '--engine', 'webkit', '--expect-digest', 'a'.repeat(64)], ['--grep', 'x'], ['--stage', 'build', '--expect-digest', 'a'.repeat(64)]]) {
        assert.match(await runCli(dir, true, {}, true, argv), /^verify:product: usage: /);
      }
      assert.throws(() => readFileSync(path.join(dir, 'calls.log')), /ENOENT/);
    } finally { cleanup(dir); }
  });

  test('summary: the failing assertion line is added only when it is in the test\'s own spec file', async () => {
    const at = (file, line) => ({ title: 'title 4', file: 'slider.spec.mjs', line: 4,
      tests: [{ projectName: 'firefox', status: 'unexpected', results: [{ status: 'failed', error: { message: 'Error: expect(received).toBe(expected)', location: { file, line, column: 3 } } }] }] });
    const summary = spec => summarizeReport(rep([spec])).lines.at(-1);
    // Locations are absolute on the runner; only the base name is compared and nothing of the path is printed.
    const runnerFile = ['', 'runner', 'work', 'substance', 'tests', 'product', 'slider.spec.mjs'].join('/');
    assert.equal(summary(at(runnerFile, 645)), 'firefox slider.spec.mjs:4 title 4 | matcher toBe, line 645');
    assert.equal(summary(at(['', 'runner', 'work', 'support', 'fixtures.mjs'].join('/'), 12)), 'firefox slider.spec.mjs:4 title 4 | matcher toBe');
    for (const line of [0, -1, 1.5, '645', undefined]) assert.equal(summary(at(runnerFile, line)), 'firefox slider.spec.mjs:4 title 4 | matcher toBe');
    assert.equal(summary(fake('firefox', 'unexpected', 'Error: boom', 4)), 'firefox x.spec.mjs:4 title 4 | error Error');
  });

  test('summary: a test timeout names the line of the call that was still pending, from a later error', async () => {
    const runnerFile = ['', 'runner', 'work', 'substance', 'tests', 'product', 'button.spec.mjs'].join('/');
    const timedOut = errors => ({ title: 'renders', file: 'button.spec.mjs', line: 37,
      tests: [{ projectName: 'webkit', status: 'unexpected', results: [{ status: 'timedOut', error: errors[0], errors }] }] });
    const first = { message: 'Test timeout of 45000ms exceeded.' };
    const pending = file => ({ message: 'Error: locator.boundingBox: Test timeout of 45000ms exceeded.\nCall log:\n  - waiting', location: { file, line: 40, column: 3 } });
    const summary = errors => summarizeReport(rep([timedOut(errors)])).lines.at(-1);
    assert.equal(summary([first, pending(runnerFile)]), 'webkit button.spec.mjs:37 renders | test timeout, line 40');
    assert.equal(summary([first, pending(['', 'runner', 'work', 'support', 'helper.mjs'].join('/'))]), 'webkit button.spec.mjs:37 renders | test timeout');
    assert.equal(summary([first]), 'webkit button.spec.mjs:37 renders | test timeout');
  });

  test('summary: a test timeout pending in a spec helper adds a line with only its path under tests/product/support and its line', async () => {
    const root = ['', 'runner', 'work', 'substance'].join('/');
    const inRoot = (...parts) => [root, ...parts].join('/');
    const timedOut = (errors, message = 'Test timeout of 45000ms exceeded.') => ({ title: 'renders', file: 'tabs.spec.mjs', line: 203,
      tests: [{ projectName: 'chromium', status: 'unexpected', results: [{ status: 'timedOut', error: { message }, errors: [{ message }, ...errors] }] }] });
    const pending = (file, line = 183) => ({ message: 'Error: expect.poll: Test timeout of 45000ms exceeded.\nCall log:\n  - secret value', location: { file, line, column: 5 } });
    const lines = (spec, options = { root }) => summarizeReport(rep([spec]), options).lines.slice(3);
    const head = 'chromium tabs.spec.mjs:203 renders | test timeout';
    assert.deepEqual(lines(timedOut([pending(inRoot('tests', 'product', 'support', 'loaded.mjs'))])),
      [head, 'chromium tests/product/support/loaded.mjs:183 | pending call of the test timeout above']);
    // Never a path outside tests/product/support (or nested below it, or outside the checkout), never without the root,
    // never a bad line, and never for another kind of failure.
    for (const file of [
      inRoot('scripts', 'verify-product.mjs'), inRoot('node_modules', 'playwright', 'lib', 'x.mjs'), inRoot('tests', 'product', 'loaded.mjs'),
      inRoot('tests', 'product', 'support', 'nested', 'x.mjs'), inRoot('tests', 'product', 'support', 'Loaded.mjs'), inRoot('tests', 'product', 'support', 'x.js'),
      ['', 'runner', 'work', 'other', 'tests', 'product', 'support', 'loaded.mjs'].join('/'), inRoot('tests', 'product', 'support', '..', '..', '..', 'secret.mjs'),
      'tests/product/support/loaded.mjs',
    ]) assert.deepEqual(lines(timedOut([pending(file)])), [head], file);
    for (const line of [0, -1, 1.5, '183', null]) assert.deepEqual(lines(timedOut([pending(inRoot('tests', 'product', 'support', 'loaded.mjs'), line)])), [head]);
    assert.deepEqual(lines(timedOut([pending(inRoot('tests', 'product', 'support', 'loaded.mjs'))]), {}), [head]);
    assert.deepEqual(lines(timedOut([pending(inRoot('tests', 'product', 'support', 'loaded.mjs'))], 'Error: boom')), ['chromium tabs.spec.mjs:203 renders | error Error']);
    // A pending call in the spec itself keeps its line on the test's own line and adds nothing.
    const spec = timedOut([pending(inRoot('tests', 'product', 'tabs.spec.mjs'), 210)]);
    assert.deepEqual(lines(spec), ['chromium tabs.spec.mjs:203 renders | test timeout, line 210']);
  });
  // --- no product specs yet (the path CI runs until tests/product/ exists, while no component has landed) ---------------------
  // The packages are built and the built site is checked as on the product-spec path; only Playwright is not launched.
  // The fixture's all.ts registers no component (as packages/substance/src/all.ts did before the first one landed).
  const EMPTY_ALL = '/**\n * Every component. None has landed yet; `import` and `export` here are words in a comment.\n */\nexport {};\n';
  const writeAll = (d, text) => { mkdirSync(path.join(d, 'packages/substance/src'), { recursive: true }); writeFileSync(path.join(d, 'packages/substance/src/all.ts'), text); };
  const noSpecs = (prepare, shim = orderShim) => fixture({ noSpecs: true, shim, prepare: async d => { writeAll(d, EMPTY_ALL); await prepare?.(d); await gitInit(d); } });

  test('hasComponents: an all.ts with only an empty export (and comments) has none; any import or export is one', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'substance-all-'));
    try {
      assert.throws(() => hasComponents(dir), 'a missing all.ts fails closed');
      for (const text of [EMPTY_ALL, 'export {}', 'export { };\n// export * from "./x.js";\n', '/* import "./x.js"; */ export {};', '']) {
        writeAll(dir, text);
        assert.equal(hasComponents(dir), false, text);
      }
      for (const text of ["import './divider/divider.js';\n\nexport * from './divider/divider.js';\n", "export {};\nexport * from './a.js';",
        "export { MdDivider } from './divider/divider.js';", "import './a.js'"]) {
        writeAll(dir, text);
        assert.equal(hasComponents(dir), true, text);
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('no product specs: once a component has landed (or all.ts cannot be read), a missing tests/product/ blocks', async () => {
    for (const [name, prepare, expected] of [
      ['a component in all.ts', d => writeAll(d, "import './divider/divider.js';\nexport * from './divider/divider.js';\n"), /blocked \(components exist but there are no product specs\)/],
      ['all.ts missing', d => rmSync(path.join(d, 'packages/substance/src/all.ts')), /blocked \(the component list could not be read\)/],
    ]) {
      const dir = await noSpecs(prepare);
      try {
        const digest = await builtDigest(dir);
        for (const argv of [browser(digest), []]) {
          const out = await runCli(dir, true, {}, true, argv);
          assert.match(out, expected, name);
          assert.doesNotMatch(out, /0 specs|passed \(/, name);
        }
      } finally { cleanup(dir); }
    }
  });
  const BUILT = ['library', 'prefixed LITRO_BASE_PATH=[/substance]', 'build LITRO_BASE_PATH=[]', 'typecheck LITRO_BASE_PATH=[]'];
  const browser = digest => ['--stage', 'browser', '--engine', 'webkit', '--shard', '2/5', '--test-list', '.airig/shard.txt', '--expect-digest', digest];
  const upstream = digest => ['--stage', 'upstream', '--expect-digest', digest];
  const evidence = digest => ['--stage', 'evidence', '--expect-digest', digest];
  const builtDigest = async dir => DIGEST.exec(await runCli(dir, false, {}, true, ['--stage', 'build']))[1];

  test('no product specs: build runs every build step and prints the digest of the real output', async () => {
    const dir = await noSpecs();
    try {
      const out = await runCli(dir, false, {}, true, ['--stage', 'build']);
      assert.match(out, /^(verify:product: (library-build|docs-build-prefixed|docs-build|docs-typecheck) passed\n){4}verify:product: build digest [0-9a-f]{64}\n$/);
      assert.deepEqual(calls(dir), BUILT);
    } finally { cleanup(dir); }
  });

  test('no product specs: browser and upstream pass on the build digest and launch no browser', async () => {
    const dir = await noSpecs();
    try {
      const digest = await builtDigest(dir);
      assert.equal(await runCli(dir, false, {}, true, browser(digest)),
        'verify:product: no product specs yet: 0 specs, 0 failures (webkit, shard 2/5)\nverify:product: passed (webkit, shard 2/5)\n');
      assert.deepEqual(calls(dir), BUILT, 'nothing launched');
      assert.equal(await runCli(dir, false, {}, true, upstream(digest)),
        'verify:product: upstream-conformance passed\nverify:product: passed (upstream conformance)\n');
      assert.deepEqual(calls(dir), [...BUILT, 'upstream']);
    } finally { cleanup(dir); }
  });

  test('no product specs: the browser stage still blocks on a wrong digest, a dirty source or changed build output', async () => {
    const cases = {
      'wrong digest': { digest: () => 'b'.repeat(64), expected: /blocked \(build output differs from the build stage output\)/ },
      'tracked file changed': { change: d => writeFileSync(path.join(d, 'tracked.txt'), 'changed\n'), expected: /blocked \(source not clean\)/ },
      'untracked source present': { change: d => writeFileSync(path.join(d, 'extra-source.ts'), 'x\n'), expected: /blocked \(source not clean\)/ },
      'tested site changed': {
        change: d => writeFileSync(path.join(d, 'packages/docs/dist/static-prefixed/index.html'), 'changed\n'),
        expected: /blocked \(build output differs from the build stage output\)/,
      },
      'build output missing': {
        change: d => rmSync(path.join(d, 'packages/substance/dist'), { recursive: true }),
        expected: /blocked \(build output differs from the build stage output\)/,
      },
    };
    for (const [name, c] of Object.entries(cases)) {
      const dir = await noSpecs();
      try {
        const built = await builtDigest(dir);
        await c.change?.(dir);
        const out = await runCli(dir, true, {}, true, browser(c.digest?.() ?? built));
        assert.match(out, c.expected, name);
        assert.doesNotMatch(out, /passed \(|0 specs/, name);
        assert.deepEqual(calls(dir), BUILT, name);
      } finally { cleanup(dir); }
    }
  });

  test('no product specs: tests/product/ in any form runs Playwright, and an uninspectable path blocks', async () => {
    for (const [name, make] of [
      ['an empty directory with a placeholder', d => { mkdirSync(path.join(d, 'tests/product'), { recursive: true }); writeFileSync(path.join(d, 'tests/product/.keep'), ''); }],
      ['tests/product as a file', d => { mkdirSync(path.join(d, 'tests')); writeFileSync(path.join(d, 'tests/product'), 'x\n'); }],
      ['tests/product as a dangling symlink', d => { mkdirSync(path.join(d, 'tests')); symlinkSync(path.join(d, 'gone'), path.join(d, 'tests/product')); }],
    ]) {
      // Committed, so the source is clean and only the product test input decides. No browser is installed here, so the
      // run blocks at the browser check, which proves Playwright was going to run.
      const dir = await noSpecs(make);
      try {
        const out = await runCli(dir, true, {}, true, browser(await builtDigest(dir)));
        assert.match(out, /webkit is not installed/, name);
        assert.doesNotMatch(out, /0 specs|passed \(/, name);
      } finally { cleanup(dir); }
    }
    const dir = await noSpecs(d => writeFileSync(path.join(d, 'tests'), 'x\n'));
    try {
      const out = await runCli(dir, true, {}, true, browser(await builtDigest(dir)));
      assert.match(out, /blocked \(product tests could not be inspected\)/);
      assert.doesNotMatch(out, /0 specs|passed \(/);
    } finally { cleanup(dir); }
  });

  test('no product specs: the evidence stage records evidence for the tested site', async () => {
    const dir = await noSpecs();
    try {
      const digest = await builtDigest(dir);
      assert.equal(await runCli(dir, false, {}, true, evidence(digest)), 'verify:product: evidence recorded for the tested site\n');
      const ev = JSON.parse(readFileSync(path.join(dir, EVIDENCE), 'utf8'));
      assert.equal(ev.status, 'passed');
      assert.equal(ev.base, '/substance');
      assert.deepEqual(ev.files.map(f => f.rel), ['_litro/app.js', 'index.html']);
    } finally { cleanup(dir); }
  });

  test('no product specs: a whole local run builds, reports 0 specs, runs the upstream gate and records evidence', async () => {
    const dir = await noSpecs();
    try {
      assert.equal(await runCli(dir, false), [
        'verify:product: library-build passed',
        'verify:product: docs-build-prefixed passed',
        'verify:product: docs-build passed',
        'verify:product: docs-typecheck passed',
        'verify:product: no product specs yet: 0 specs, 0 failures (chromium, firefox, webkit)',
        'verify:product: upstream-conformance passed',
        'verify:product: passed (no product specs yet)',
        '',
      ].join('\n'));
      assert.deepEqual(calls(dir), [...BUILT, 'upstream']);
      assert.equal(JSON.parse(readFileSync(path.join(dir, EVIDENCE), 'utf8')).status, 'passed');
    } finally { cleanup(dir); }
  });
});
