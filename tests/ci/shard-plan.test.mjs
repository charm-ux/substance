// scripts/ci/shard-plan.mjs (the browser shards, balanced by measured duration test by test), scripts/ci/durations.mjs
// (the durations file) and the matrix's projection warning: the assignment is deterministic and puts every test in exactly
// one shard, a test without a duration counts as the median, the split between the engines minimises the longest shard,
// every real product test can be named in a --test-list, and the browser job's half fails unless it recomputes the build
// job's assignment.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measured, merge } from '../../scripts/ci/durations.mjs';
import { plan, shardAnnotations } from '../../scripts/ci/product-matrix.mjs';
import { DURATIONS, FORMAT, FULL_ENGINE, FULL_JOBS, FULL_TARGET_MINUTES, JOBS, NOISE, STALE_SHARE, TARGET_MINUTES, WARN_MINUTES, WORKERS, assign, digestOf, formatDurations, idOf, idsOf,
  keyOf, median, minutes, parseDurations, runIds, sampleOf, sampledTokens, selectionShards, split, tokenOf, unitsOf } from '../../scripts/ci/shard-plan.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const ENGINES = ['chromium', 'firefox', 'webkit'];
const SEP = ' \u203a ';

// A deterministic pseudo-random sequence (mulberry32), so every run checks the same inputs.
const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (xs, r) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const units = (n, r, spread = 5000) => Array.from({ length: n }, (_, i) => ({ id: `f${i % 7}.spec.mjs${SEP}t${i}`, ms: 200 + Math.floor(r() * spread) }));
const listOf = suites => ({ suites });
const spec = (file, title, engines = ENGINES) => ({ file, title, tests: engines.map(projectName => ({ projectName })) });

test('a test id is its file and title path; one --test-list cannot name exactly fails', () => {
  assert.equal(idOf('a.spec.mjs', ['group', 'test']), `a.spec.mjs${SEP}group${SEP}test`);
  for (const [file, titles] of [['a.spec.mjs', []], ['a.spec.mjs', ['']], ['a.spec.mjs', [' x']], ['a.spec.mjs', ['x ']], ['a.spec.mjs', ['a \u203a b']],
    ['a.spec.mjs', ['a\u203ab']], ['a.spec.mjs', [1]], ['sub/a.spec.mjs', ['x']], ['#a.spec.mjs', ['x']], [undefined, ['x']], ['a.spec.mjs', 'x']]) {
    assert.throws(() => idOf(file, titles), undefined, JSON.stringify([file, titles]));
  }
  const report = listOf([{ title: 'a.spec.mjs', specs: [spec('a.spec.mjs', 'one'), spec('a.spec.mjs', 'two', ['webkit'])],
    suites: [{ title: 'group', specs: [spec('a.spec.mjs', 'one')], suites: [{ title: 'inner', specs: [spec('a.spec.mjs', 'x')] }] }] },
  { title: 'b.spec.mjs', specs: [spec('b.spec.mjs', 'one')] }]);
  assert.deepEqual(idsOf(report, 'chromium'), [`a.spec.mjs${SEP}one`, `a.spec.mjs${SEP}group${SEP}one`, `a.spec.mjs${SEP}group${SEP}inner${SEP}x`, `b.spec.mjs${SEP}one`]);
  assert.equal(idsOf(report, 'webkit').length, 5);
  assert.deepEqual(idsOf(report, 'opera'), []);
  // Playwright's --test-list matches a title path by prefix: a test named as another's describe, or a repeat, fails.
  const prefix = listOf([{ title: 'a.spec.mjs', specs: [spec('a.spec.mjs', 'group')], suites: [{ title: 'group', specs: [spec('a.spec.mjs', 'x')] }] }]);
  assert.throws(() => idsOf(prefix, 'webkit'), /prefix/);
  assert.throws(() => idsOf(listOf([{ title: 'a.spec.mjs', specs: [spec('a.spec.mjs', 'x'), spec('a.spec.mjs', 'x')] }]), 'webkit'), /repeats/);
  for (const bad of [null, {}, { suites: 'x' }]) assert.throws(() => idsOf(bad, 'webkit'));
  assert.match(keyOf('x'), /^[0-9a-f]{16}$/);
  assert.equal(keyOf('x'), '2d711642b726b044', 'the first 16 hex digits of the SHA-256 of the id');
});

test('the durations file has one exact form, written in key order, and parses back', () => {
  const ms = { ffffffffffffffff: [1, null, 3], '0000000000000000': [null, 2, null] };
  const text = formatDurations(ms);
  assert.equal(text, `{\n  "format": "${FORMAT}",\n  "engines": ["chromium","firefox","webkit"],\n  "ms": {\n    "0000000000000000": [null,2,null],\n    "ffffffffffffffff": [1,null,3]\n  }\n}\n`);
  assert.deepEqual(parseDurations(text), ms);
  assert.deepEqual(parseDurations(formatDurations({})), {});
  const good = { format: FORMAT, engines: ENGINES, ms: { '0123456789abcdef': [1, 2, 3] } };
  assert.deepEqual(parseDurations(JSON.stringify(good)), good.ms);
  for (const bad of [{ ...good, format: 'x' }, { ...good, engines: ['webkit', 'firefox', 'chromium'] }, { ...good, extra: 1 }, { format: FORMAT, engines: ENGINES },
    { ...good, ms: [] }, { ...good, ms: { '0123456789ABCDEF': [1, 2, 3] } }, { ...good, ms: { '0123456789abcde': [1, 2, 3] } }, { ...good, ms: { '0123456789abcdef': [1, 2] } },
    { ...good, ms: { '0123456789abcdef': [null, null, null] } }, { ...good, ms: { '0123456789abcdef': [1.5, 2, 3] } }, { ...good, ms: { '0123456789abcdef': [-1, 2, 3] } },
    { ...good, ms: { '0123456789abcdef': [28 * 60 * 1000 + 1, 2, 3] } }, { ...good, ms: { '0123456789abcdef': ['1', 2, 3] } }, null]) {
    assert.throws(() => parseDurations(JSON.stringify(bad)), undefined, JSON.stringify(bad));
  }
  // The checked-in file is durations.mjs's output, byte for byte: it parses and round-trips through formatDurations, so
  // it holds no hand edit to its form (order, spacing, keys).
  const checkedIn = readFileSync(path.join(root, DURATIONS), 'utf8');
  assert.equal(formatDurations(parseDurations(checkedIn)), checkedIn);
  assert.notEqual(formatDurations(parseDurations(checkedIn)), checkedIn.replace(/\n$/, ''), 'the final newline counts');
});

test('a test without a duration counts as its engine\'s median', () => {
  assert.equal(median([]), null);
  assert.equal(median([5]), 5);
  assert.equal(median([9, 1, 5, 3]), 3, 'the lower of the middle two');
  const table = { [keyOf('a')]: [100, null, 7], [keyOf('b')]: [300, null, 9], [keyOf('c')]: [200, null, null] };
  assert.deepEqual(unitsOf(['a', 'x', 'c'], table, 'chromium'), [{ id: 'a', ms: 100 }, { id: 'x', ms: 200 }, { id: 'c', ms: 200 }]);
  assert.deepEqual(unitsOf(['a', 'x', 'c'], table, 'webkit'), [{ id: 'a', ms: 7 }, { id: 'x', ms: 7 }, { id: 'c', ms: 7 }]);
  assert.deepEqual(unitsOf(['a', 'x'], table, 'firefox'), [{ id: 'a', ms: 1000 }, { id: 'x', ms: 1000 }], 'one second when the engine has none');
  assert.throws(() => unitsOf(['a'], table, 'opera'));
});

test('the assignment is deterministic for any input order and puts every test in exactly one shard', () => {
  const r = rng(7);
  for (const [count, n] of [[1, 1], [9, 1], [50, 7], [400, 6], [997, 8], [3000, 9]]) {
    const us = units(count, r);
    const a = assign(us, n);
    assert.equal(a.shards.length, n);
    const all = a.shards.flat();
    assert.equal(all.length, count, 'every test once');
    assert.deepEqual([...all].sort(), us.map(u => u.id).sort());
    for (const s of a.shards) assert.ok(s.length > 0, 'no empty shard');
    for (const s of a.shards) assert.deepEqual(s, [...s].sort(), 'ids sorted');
    const ms = Object.fromEntries(us.map(u => [u.id, u.ms]));
    assert.deepEqual(a.loads, a.shards.map(s => s.reduce((t, id) => t + ms[id], 0)));
    for (let k = 0; k < 5; k++) {
      const b = assign(shuffle(us, r), n);
      assert.deepEqual(b, a, `shuffle ${k}`);
      assert.equal(digestOf(b.shards), digestOf(a.shards));
    }
    // Longest first to the least-loaded shard: within the longest test of the mean, so slowest/mean <= 1.1 here.
    if (count >= 50 * n) {
      const mean = a.loads.reduce((x, y) => x + y) / n;
      assert.ok(Math.max(...a.loads) / mean <= 1.1, `${count} in ${n}: ${Math.max(...a.loads) / mean}`);
    }
  }
  // Equal durations: id order, each to the lowest-numbered of the least-loaded shards.
  assert.deepEqual(assign([{ id: 'c', ms: 1 }, { id: 'a', ms: 1 }, { id: 'b', ms: 1 }, { id: 'd', ms: 1 }], 3).shards, [['a', 'd'], ['b'], ['c']]);
  assert.deepEqual(assign([{ id: 'a', ms: 1 }, { id: 'b', ms: 5 }, { id: 'c', ms: 3 }, { id: 'd', ms: 3 }], 2), { shards: [['a', 'b'], ['c', 'd']], loads: [6, 6] });
  for (const n of [0, -1, 1.5, 5, NaN]) assert.throws(() => assign(units(4, rng(1)), n), /shard count/, String(n));
  // Tests of zero duration: of equal loads, the shard with fewer tests, so no shard is left empty, also with fewer tests of
  // any duration than shards.
  assert.deepEqual(assign([{ id: 'a', ms: 0 }, { id: 'b', ms: 0 }], 2), { shards: [['a'], ['b']], loads: [0, 0] });
  assert.deepEqual(assign([{ id: 'x', ms: 100 }, { id: 'a', ms: 0 }, { id: 'b', ms: 0 }, { id: 'c', ms: 0 }], 3).shards, [['x'], ['a', 'c'], ['b']]);
  const zr = rng(11);
  for (const [count, n] of [[5, 5], [12, 9], [40, 20]]) {
    const us = units(count, zr).map((u, i) => (i % 3 === 0 ? u : { ...u, ms: 0 }));
    const a = assign(us, n);
    assert.ok(a.shards.every(x => x.length > 0), `${count} in ${n}: no empty shard`);
    assert.equal(a.shards.flat().length, count);
    assert.deepEqual(assign(shuffle(us, zr), n), a);
  }
  // A different assignment has a different digest.
  assert.notEqual(digestOf([['a'], ['b']]), digestOf([['b'], ['a']]));
});

test('the split gives each next job to the engine with the longest shards, which minimises the longest shard', () => {
  assert.deepEqual(split({ chromium: 83700, firefox: 113000, webkit: 93000 }, 20), { chromium: 6, firefox: 8, webkit: 6 });
  assert.deepEqual(split({ chromium: 1, firefox: 1, webkit: 1 }, 20), { chromium: 7, firefox: 7, webkit: 6 }, 'equals: the earlier engine');
  assert.deepEqual(split({ chromium: 0, firefox: 0, webkit: 5 }, 5), { chromium: 1, firefox: 1, webkit: 3 });
  assert.deepEqual(split({ chromium: 9, firefox: 9, webkit: 9 }, 3), { chromium: 1, firefox: 1, webkit: 1 });
  assert.equal(FULL_JOBS, 24);
  for (const jobs of [2, 0, 3.5]) assert.throws(() => split({ chromium: 1, firefox: 1, webkit: 1 }, jobs), /jobs/);
  // Against every split of up to twenty jobs: none has a shorter longest shard.
  const r = rng(3);
  for (let k = 0; k < 40; k++) {
    const totals = Object.fromEntries(ENGINES.map(e => [e, 1 + Math.floor(r() * 100000)]));
    const jobs = 3 + Math.floor(r() * 18);
    const n = split(totals, jobs);
    assert.equal(n.chromium + n.firefox + n.webkit, jobs);
    const worst = m => Math.max(...ENGINES.map(e => totals[e] / m[e]));
    for (let c = 1; c <= jobs - 2; c++) for (let f = 1; f <= jobs - 1 - c; f++) {
      assert.ok(worst(n) <= worst({ chromium: c, firefox: f, webkit: jobs - c - f }) + 1e-9, JSON.stringify({ totals, jobs, c, f }));
    }
  }
});

test('a selection\'s shards: none longer than the full run\'s average, at most its count, at least one, eight tests each', () => {
  const full = { ms: 6000, n: 6 };
  assert.equal(selectionShards({ ms: 1000, tests: 100 }, full), 1);
  assert.equal(selectionShards({ ms: 1001, tests: 100 }, full), 2);
  assert.equal(selectionShards({ ms: 6000, tests: 100 }, full), 6);
  assert.equal(selectionShards({ ms: 5999, tests: 100 }, full), 6);
  assert.equal(selectionShards({ ms: 6000, tests: 16 }, full), 2, 'never below eight tests a shard');
  assert.equal(selectionShards({ ms: 0, tests: 8 }, full), 1);
  assert.equal(selectionShards({ ms: 100, tests: 7 }, full), null, 'fewer tests than one shard needs');
  assert.equal(selectionShards({ ms: 100, tests: 50 }, { ms: 0, n: 3 }), 3);
});

// The browser job's half, run as the job runs it: a fake pnpm answers Playwright's list.
test('a browser job writes its shard\'s test list only when it recomputes the build job\'s assignment', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-shard-plan-'));
  try {
    mkdirSync(path.join(dir, 'tests/product'), { recursive: true });
    mkdirSync(path.join(dir, 'bin'));
    const files = ['a.spec.mjs', 'b.spec.mjs'];
    const report = listOf(files.map(f => ({ title: f, specs: Array.from({ length: 30 }, (_, i) => spec(f, `t${i}`)) })));
    writeFileSync(path.join(dir, 'list.json'), JSON.stringify(report));
    writeFileSync(path.join(dir, 'bin/pnpm'), `#!/bin/sh\necho "$* specs=[$SUBSTANCE_PRODUCT_SPECS]" >> "${dir}/pnpm.log"\n[ -n "$LIST_FAILS" ] && exit 1\ncat "${dir}/list.json"\n`, { mode: 0o755 });
    const table = Object.fromEntries(files.flatMap(f => Array.from({ length: 30 }, (_, i) => [keyOf(`${f}${SEP}t${i}`), [100 * (i + 1), 50, null]])));
    writeFileSync(path.join(dir, DURATIONS), formatDurations(table));
    const ids = idsOf(report, 'chromium');
    const want = assign(unitsOf(ids, table, 'chromium'), 4);
    const run = (args, env = {}) => spawnSync(process.execPath, [path.join(root, 'scripts/ci/shard-plan.mjs'), ...args], { cwd: dir, encoding: 'utf8',
      env: { ...process.env, ...env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` } });
    const out = path.join(dir, 'shard.txt');
    const r = run(['--engine', 'chromium', '--shard', '2/4', '--plan', digestOf(want.shards), '--out', out]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(out, 'utf8'), `${want.shards[1].join('\n')}\n`);
    assert.match(r.stdout, new RegExp(`^shard-plan: chromium shard 2 of 4: ${want.shards[1].length} tests, \\d+\\.\\d min projected \\(slowest of the engine \\d+\\.\\d\\)\\n$`));
    assert.match(readFileSync(path.join(dir, 'pnpm.log'), 'utf8'), /^exec playwright test -c tests\/product\/playwright\.config\.mjs --list --reporter=json --project=chromium specs=\[\]\n$/);
    // --full-engines, in any position, lists the same here: no spec of this list is a tokens spec.
    for (const args of [['--full-engines', '--engine', 'chromium', '--shard', '2/4'], ['--engine', 'chromium', '--full-engines', '--shard', '2/4']]) {
      rmSync(out, { force: true });
      assert.equal(run([...args, '--plan', digestOf(want.shards), '--out', out]).status, 0, args.join(' '));
      assert.equal(readFileSync(out, 'utf8'), `${want.shards[1].join('\n')}\n`);
    }
    // Every shard of the engine together: every test once.
    const shards = [1, 2, 3, 4].map(k => {
      assert.equal(run(['--engine', 'chromium', '--shard', `${k}/4`, '--plan', digestOf(want.shards), '--out', out]).status, 0);
      return readFileSync(out, 'utf8').trim().split('\n');
    });
    assert.deepEqual(shards.flat().sort(), [...ids].sort());
    // A selection lists only its specs.
    rmSync(path.join(dir, 'pnpm.log'));
    run(['--engine', 'chromium', '--shard', '1/4', '--plan', digestOf(want.shards), '--specs', 'a.spec.mjs,b.spec.mjs', '--out', out]);
    assert.match(readFileSync(path.join(dir, 'pnpm.log'), 'utf8'), / specs=\[a\.spec\.mjs,b\.spec\.mjs\]\n$/);
    // Another digest (another count, durations or list than the build job's), a failed list or bad durations: nothing written.
    for (const [args, env, prep] of [
      [['--engine', 'chromium', '--shard', '2/4', '--plan', 'c'.repeat(64)], {}],
      [['--engine', 'chromium', '--shard', '2/3', '--plan', digestOf(want.shards)], {}],
      [['--engine', 'firefox', '--shard', '2/4', '--plan', digestOf(want.shards)], {}],
      [['--engine', 'chromium', '--shard', '2/4', '--plan', digestOf(want.shards)], { LIST_FAILS: '1' }],
      [['--engine', 'chromium', '--shard', '2/4', '--plan', digestOf(want.shards)], {}, () => writeFileSync(path.join(dir, DURATIONS), '{')],
    ]) {
      rmSync(out, { force: true });
      prep?.();
      const bad = run([...args, '--out', out], env);
      assert.equal(bad.status, 1, args.join(' '));
      assert.match(bad.stderr, /^shard-plan: blocked \(.+\)\n$/);
      assert.throws(() => readFileSync(out), /ENOENT/);
    }
    for (const args of [[], ['--engine', 'opera', '--shard', '1/2', '--plan', 'c'.repeat(64), '--out', out], ['--engine', 'webkit', '--shard', '3/2', '--plan', 'c'.repeat(64), '--out', out],
      ['--engine', 'webkit', '--shard', '1/2', '--plan', 'C'.repeat(64), '--out', out], ['--engine', 'webkit', '--shard', '1/2', '--plan', 'c'.repeat(64)],
      ['--engine', 'webkit', '--shard', '1/2', '--plan', 'c'.repeat(64), '--out', out, '--specs', '../a.spec.mjs'],
      ['--full-engines', '--full-engines', '--engine', 'webkit', '--shard', '1/2', '--plan', 'c'.repeat(64), '--out', out],
      ['--full-engines=1', '--engine', 'webkit', '--shard', '1/2', '--plan', 'c'.repeat(64), '--out', out]]) {
      assert.equal(run(args).status, 1, args.join(' '));
      assert.match(run(args).stderr, /^usage: /);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// A Firefox or WebKit job lists the token sample unless --full-engines; the digest binds the scope, so a job of the other
// scope than the build job's writes nothing. Chromium lists every test either way.
test('a browser job lists its engine\'s tests of the run\'s scope: the token sample, or every test with --full-engines', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-shard-scope-'));
  try {
    mkdirSync(path.join(dir, 'tests/product'), { recursive: true });
    mkdirSync(path.join(dir, 'bin'));
    const title = i => (i % 3 ? `md-b: --md-b-t${i} has the same effect as in @material/web, in states s${i}` : `md-b: the computed styles equal @material/web's with no token set, in states s${i}`);
    const report = listOf([{ title: 'a.spec.mjs', specs: Array.from({ length: 20 }, (_, i) => spec('a.spec.mjs', `t${i}`)) },
      { title: 'b.tokens.spec.mjs', specs: Array.from({ length: 30 }, (_, i) => spec('b.tokens.spec.mjs', title(i))) }]);
    writeFileSync(path.join(dir, 'list.json'), JSON.stringify(report));
    writeFileSync(path.join(dir, 'bin/pnpm'), `#!/bin/sh\ncat "${dir}/list.json"\n`, { mode: 0o755 });
    writeFileSync(path.join(dir, DURATIONS), formatDurations({}));
    const run = args => spawnSync(process.execPath, [path.join(root, 'scripts/ci/shard-plan.mjs'), ...args], { cwd: dir, encoding: 'utf8',
      env: { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` } });
    const out = path.join(dir, 'shard.txt');
    for (const e of ENGINES) {
      const all = idsOf(report, e);
      const sample = runIds(report, e);
      // Of b's 20 per-token tests, --md-b-t1's.
      assert.equal(sample.length, e === 'chromium' ? 50 : 31, e);
      for (const [ids, flags] of [[sample, []], [all, ['--full-engines']]]) {
        const { shards } = assign(unitsOf(ids, {}, e), 2);
        const listed = [1, 2].flatMap(k => {
          rmSync(out, { force: true });
          const r = run([...flags, '--engine', e, '--shard', `${k}/2`, '--plan', digestOf(shards), '--out', out]);
          assert.equal(r.status, 0, r.stderr);
          return readFileSync(out, 'utf8').trim().split('\n');
        });
        assert.deepEqual(listed.sort(), [...ids].sort(), `${e} ${flags}`);
        if (e === 'chromium') continue;
        // The other scope's job: a different assignment, so nothing is written.
        rmSync(out, { force: true });
        const other = run([...(flags.length ? [] : ['--full-engines']), '--engine', e, '--shard', '1/2', '--plan', digestOf(shards), '--out', out]);
        assert.equal(other.status, 1, `${e} ${flags}`);
        assert.match(other.stderr, /^shard-plan: blocked \(the assignment differs from the build job's\)\n$/);
        assert.throws(() => readFileSync(out), /ENOENT/);
      }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the durations come from passing results of either report form, as medians, and keep or drop the rest', () => {
  const sanitized = { format: 1, kind: 'product', tests: [
    { file: 'a.spec.mjs', title: ['x'], engine: 'webkit', results: [{ status: 'passed', duration: 10 }] },
    { file: 'a.spec.mjs', title: ['g', 'y'], engine: 'firefox', results: [{ status: 'failed', duration: 45000 }] },
  ] };
  const pw = listOf([{ title: 'a.spec.mjs', specs: [{ file: 'a.spec.mjs', title: 'x', tests: [{ projectName: 'webkit', results: [{ status: 'passed', duration: 30 }] },
    { projectName: 'chromium', results: [{ status: 'passed', duration: 5 }] }] }],
  suites: [{ title: 'g', specs: [{ file: 'a.spec.mjs', title: 'y', tests: [{ projectName: 'firefox', results: [{ status: 'skipped' }, { status: 'passed', duration: 7 }] }] }] }] }]);
  const m = measured(sanitized);
  assert.deepEqual([...m.webkit], [[`a.spec.mjs${SEP}x`, [10]]]);
  assert.equal(m.firefox.size, 0, 'a failed result says nothing about a test\'s time');
  assert.deepEqual([...measured(pw).firefox], [[`a.spec.mjs${SEP}g${SEP}y`, [7]]]);
  for (const bad of [{}, { kind: 'upstream', tests: [] }, { kind: 'product', tests: [{ file: 'a.spec.mjs', title: ['x'], engine: 'opera', results: [] }] },
    { kind: 'product', tests: [{ file: 'a.spec.mjs', title: ['x'], engine: 'webkit', results: [{ status: 'passed', duration: 1.5 }] }] },
    { kind: 'product', tests: [{ file: 'a.spec.mjs', title: ['a \u203a b'], engine: 'webkit', results: [] }] }]) {
    assert.throws(() => measured(bad), undefined, JSON.stringify(bad));
  }
  const list = listOf([{ title: 'a.spec.mjs', specs: [spec('a.spec.mjs', 'x'), spec('a.spec.mjs', 'z')], suites: [{ title: 'g', specs: [spec('a.spec.mjs', 'y')] }] }]);
  const x = keyOf(`a.spec.mjs${SEP}x`);
  const y = keyOf(`a.spec.mjs${SEP}g${SEP}y`);
  const z = keyOf(`a.spec.mjs${SEP}z`);
  const gone = keyOf(`a.spec.mjs${SEP}gone`);
  // webkit x: median of 10 and 30 (the lower); chromium x and firefox y measured; z kept from the current file; a test no
  // longer listed dropped.
  const current = { [x]: [1, 2, 3], [z]: [4, null, 6], [gone]: [1, 1, 1] };
  assert.deepEqual(merge(current, [sanitized, pw], list), { [x]: [5, 2, 10], [y]: [null, 7, null], [z]: [4, null, 6] });
  assert.deepEqual(merge({}, [sanitized, pw], list), { [x]: [5, null, 10], [y]: [null, 7, null] });
});

// The real script in a scratch root: a fake list, a durations file and spec names.
test('the matrix step prints each engine\'s projected slowest shard and unmeasured share, and warns past its run\'s limit or 15%', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-matrix-'));
  try {
    for (const d of ['scripts', 'node_modules']) symlinkSync(path.join(root, d), path.join(dir, d));
    mkdirSync(path.join(dir, 'tests/product'), { recursive: true });
    mkdirSync(path.join(dir, 'bin'));
    const files = ['a.spec.mjs'];
    for (const f of files) writeFileSync(path.join(dir, 'tests/product', f), '');
    writeFileSync(path.join(dir, 'list.json'), JSON.stringify(listOf([{ title: 'a.spec.mjs', specs: Array.from({ length: 200 }, (_, i) => spec('a.spec.mjs', `t${i}`)) }])));
    writeFileSync(path.join(dir, 'bin/pnpm'), `#!/bin/sh\ncat "${dir}/list.json"\n`, { mode: 0o755 });
    // `measured` of the 200 tests have durations (the rest count as the median).
    // The manual full run's twenty-four jobs (--full-engines), unless `args` says otherwise.
    const run = (perTest, measured = 200, args = ['--full-engines']) => {
      writeFileSync(path.join(dir, DURATIONS), formatDurations(Object.fromEntries(Array.from({ length: measured }, (_, i) => [keyOf(`a.spec.mjs${SEP}t${i}`), perTest]))));
      return spawnSync(process.execPath, [path.join(dir, 'scripts/ci/product-matrix.mjs'), ...args], { cwd: dir, encoding: 'utf8',
        env: { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` } });
    };
    // 200 tests of 18 s at three workers in 8 / 8 / 8 shards of 25 (2.5 min).
    const ok = run([18000, 18000, 18000]);
    assert.equal(ok.status, 0, ok.stderr);
    const head = `product-matrix: every test in every engine; every spec; shards chromium 8, firefox 8, webkit 8\nproduct-matrix: projected slowest shard at ${WORKERS} workers: chromium 2.5 min, firefox 2.5 min, webkit 2.5 min\n`;
    assert.equal(ok.stderr, `${head}product-matrix: tests without a measured duration (counted as the median): chromium 0.0%, firefox 0.0%, webkit 0.0%\n`);
    // An automated run: thirteen jobs, 5 / 4 / 4 shards of 40 and 50 tests (5.0 minutes at most; 6.9 expected at the
    // runner spread, within twelve).
    const auto = run([18000, 18000, 18000], 200, []);
    assert.equal(auto.status, 0, auto.stderr);
    assert.equal(auto.stderr, `product-matrix: every test in chromium, the token sample in the others; every spec; shards chromium 5, firefox 4, webkit 4\n`
      + `product-matrix: projected slowest shard at ${WORKERS} workers: chromium 4.0 min, firefox 5.0 min, webkit 5.0 min\n`
      + 'product-matrix: tests without a measured duration (counted as the median): chromium 0.0%, firefox 0.0%, webkit 0.0%\n');
    assert.equal(JSON.parse(auto.stdout.split('\n')[0].slice(7)).include.length, JOBS);
    // Anything but an optional leading --full-engines and one selection file is blocked, with no matrix.
    for (const args of [['a', 'b'], ['--full-engines', '--full-engines'], ['x', '--full-engines'], ['--full-engines', 'a', 'b']]) {
      const r = run([18000, 18000, 18000], 200, args);
      assert.equal(r.status, 1, args.join(' '));
      assert.equal(r.stdout, '');
      assert.match(r.stderr, /^product-matrix: blocked \(usage: \[--full-engines\] \[<selection file>\]\)\n$/);
    }
    // Stale durations: 30 of 200 unmeasured (15%) is no warning; 31 (15.5%) warns, per engine, for an engine with none
    // measured too. The matrix is the same twenty-four jobs.
    assert.equal(STALE_SHARE, 0.15);
    const at15 = run([18000, 18000, 18000], 170);
    assert.equal(at15.status, 0, at15.stderr);
    assert.equal(at15.stderr, `${head}product-matrix: tests without a measured duration (counted as the median): chromium 15.0%, firefox 15.0%, webkit 15.0%\n`);
    const stale = run([18000, null, 18000], 169);
    assert.equal(stale.status, 0, stale.stderr);
    assert.match(stale.stderr, /\nproduct-matrix: tests without a measured duration \(counted as the median\): chromium 15\.5%, firefox 100\.0%, webkit 15\.5%\n/);
    assert.deepEqual([...stale.stderr.matchAll(/^::warning title=Product durations::(.*)$/gm)].map(m => m[1]), ['chromium', 'firefox', 'webkit'].map(e =>
      `${e === 'firefox' ? '100.0' : '15.5'}% of ${e}'s tests have no measured duration, over 15.0%: regenerate tests/product/durations.json (scripts/ci/durations.mjs)`));
    assert.equal(JSON.parse(stale.stdout.split('\n')[0].slice(7)).include.length, FULL_JOBS);
    assert.match(ok.stdout, /^matrix=\{"include":\[.*\]\}\nspecs=\n$/);
    // Firefox's tests at 400 s against Chromium's and WebKit's one: 22 Firefox shards, the longest of 10 tests, 22.2 minutes
    // at three workers (30.7 expected), over the manual run's eighteen; a warning to add a job, the same twenty-four jobs.
    const slow = run([1000, 400000, 1000]);
    assert.equal(slow.status, 0, slow.stderr);
    assert.match(slow.stderr, /^product-matrix: every test in every engine; every spec; shards chromium 1, firefox 22, webkit 1\n/);
    assert.match(slow.stderr, new RegExp(`\\n::warning title=Product shards::firefox's slowest shard is projected at 22\\.2 minutes, 30\\.7 at the observed runner spread \\(x1\\.38\\), over ${FULL_TARGET_MINUTES} for the manual full run: add a job \\(FULL_JOBS in scripts/ci/shard-plan\\.mjs\\) or cut test time\\n$`));
    assert.equal(JSON.parse(slow.stdout.split('\n')[0].slice(7)).include.length, FULL_JOBS);
    assert.equal([...slow.stderr.matchAll(/::warning/g)].length, 1);
    assert.doesNotMatch(slow.stderr, /Product durations/);
    // A malformed durations file fails the step, with no matrix.
    writeFileSync(path.join(dir, DURATIONS), '{');
    const bad = spawnSync(process.execPath, [path.join(dir, 'scripts/ci/product-matrix.mjs')], { cwd: dir, encoding: 'utf8',
      env: { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` } });
    assert.equal(bad.status, 1);
    assert.equal(bad.stdout, '');
    assert.match(bad.stderr, /^product-matrix: blocked \(.+\)\n$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The annotations judge the slowest job to expect: the projection times the observed runner spread (NOISE). An automated
// run's over twelve minutes is a notice (regenerate the durations or add a job), over twenty a warning instead; the
// manual full run's over eighteen is a warning (add a job), relative to its own size, not to the 28-minute stop.
test('an automated run\'s shard expected over twelve minutes at the runner spread is a notice to regenerate or add a job', () => {
  assert.equal(NOISE, 1.38);
  assert.equal(TARGET_MINUTES, 12);
  const quiet = { chromium: 1, firefox: 1, webkit: 1 };
  // 12 / 1.38 = 8.6957: 8.69 is within, 8.7 over.
  assert.deepEqual(shardAnnotations({ ...quiet, firefox: 8.69 }), [], 'within twelve');
  assert.deepEqual(shardAnnotations({ ...quiet, firefox: 8.7 }), [
    `::notice title=Product shards::firefox's slowest shard is projected at 8.7 minutes, 12.0 at the observed runner spread (x1.38), over 12: regenerate ${DURATIONS} (scripts/ci/durations.mjs) or add a job (JOBS in scripts/ci/shard-plan.mjs)`]);
  assert.deepEqual(shardAnnotations({ ...quiet, webkit: 14.49 }).map(l => l.split(' ')[0]), ['::notice'], '19.996 expected: still the notice');
  // The manual full run has no notice: 12.0 expected is within its eighteen.
  assert.deepEqual(shardAnnotations({ ...quiet, firefox: 8.7 }, { fullEngines: true }), []);
});

test('an automated run\'s shard expected over twenty minutes at the runner spread is a warning to resize, instead of the notice', () => {
  assert.equal(WARN_MINUTES, 20);
  const quiet = { chromium: 1, firefox: 1, webkit: 1 };
  const warning = '::warning title=Product shards::chromium\'s slowest shard is projected at 14.5 minutes, 20.0 at the observed runner spread (x1.38), over 20: resize now (add jobs or cut test time)';
  assert.deepEqual(shardAnnotations({ ...quiet, chromium: 14.5 }), [warning]);
  assert.deepEqual(shardAnnotations({ chromium: 14.5, firefox: 9, webkit: 8 }).map(l => l.split(' ')[0]), ['::warning', '::notice'], 'per engine');
});

test('the manual full run\'s shard expected over eighteen minutes at the runner spread is a warning to add a job', () => {
  assert.equal(FULL_TARGET_MINUTES, 18);
  const quiet = { chromium: 1, firefox: 1, webkit: 1 };
  // 18 / 1.38 = 13.043: 13.04 is within, 13.05 over.
  assert.deepEqual(shardAnnotations({ ...quiet, webkit: 13.04 }, { fullEngines: true }), []);
  assert.deepEqual(shardAnnotations({ ...quiet, webkit: 13.05 }, { fullEngines: true }), [
    '::warning title=Product shards::webkit\'s slowest shard is projected at 13.1 minutes, 18.0 at the observed runner spread (x1.38), over 18 for the manual full run: add a job (FULL_JOBS in scripts/ci/shard-plan.mjs) or cut test time']);
  // The same warning however far over; never the automated run's notice or resize warning.
  assert.deepEqual(shardAnnotations({ chromium: 14.5, firefox: 9, webkit: 20 }, { fullEngines: true }).map(l => l.split('::')[2].split(',')[0]),
    ['chromium\'s slowest shard is projected at 14.5 minutes', 'webkit\'s slowest shard is projected at 20.0 minutes']);
  assert.ok(shardAnnotations({ ...quiet, webkit: 20 }, { fullEngines: true }).every(l => l.startsWith('::warning') && l.endsWith('for the manual full run: add a job (FULL_JOBS in scripts/ci/shard-plan.mjs) or cut test time')));
});

test('the projection assumes the CI worker count of the product configuration', () => {
  assert.match(readFileSync(path.join(root, 'tests/product/playwright.config.mjs'), 'utf8'), new RegExp(`\\n {2}workers: process\\.env\\.CI \\? ${WORKERS} : undefined,\\n`));
  assert.equal(minutes(WORKERS * 60000), 1);
});

// The real product tests, listed by the real Playwright (once, for the tests below).
const list = args => spawnSync('pnpm', ['exec', 'playwright', 'test', '-c', 'tests/product/playwright.config.mjs', '--list', '--reporter=json', ...args],
  { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, SUBSTANCE_PRODUCT_SPECS: '', SUBSTANCE_PRODUCT_CANARY: '' } });
let real;
const realList = () => {
  if (!real) {
    const r = list(ENGINES.map(e => `--project=${e}`));
    assert.equal(r.status, 0, r.stderr);
    real = JSON.parse(r.stdout);
  }
  return real;
};

// Every real product test can be named in a --test-list, and a list of one test, at the top of a file or inside a
// describe, selects exactly it; the real durations balance every engine's shards within 1.1, in both kinds of run.
test('every real product test can be named in a --test-list, which selects exactly it', () => {
  const report = realList();
  const ids = Object.fromEntries(ENGINES.map(e => [e, idsOf(report, e)]));
  assert.ok(ids.webkit.length > 1000);
  assert.deepEqual(ids.chromium, ids.webkit);
  assert.deepEqual(ids.firefox, ids.webkit);
  const nested = ids.webkit.find(id => id.split(SEP).length > 2);
  const top = ids.webkit.find(id => id.split(SEP).length === 2);
  assert.ok(nested && top, 'a test inside a describe and one at the top of a file');
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-test-list-'));
  try {
    writeFileSync(path.join(dir, 'list.txt'), `${top}\n${nested}\n`);
    const one = list(['--project=webkit', `--test-list=${path.join(dir, 'list.txt')}`]);
    assert.equal(one.status, 0, one.stderr);
    assert.deepEqual(idsOf(JSON.parse(one.stdout), 'webkit').sort(), [top, nested].sort());
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const table = parseDurations(readFileSync(path.join(root, DURATIONS), 'utf8'));
  for (const fullEngines of [false, true]) {
    const p = plan(null, report, table, { fullEngines });
    assert.equal(p.matrix.include.length, fullEngines ? FULL_JOBS : JOBS);
    for (const e of ENGINES) {
      const n = p.matrix.include.filter(l => l.engine === e).length;
      const { loads } = assign(unitsOf(runIds(report, e, fullEngines), table, e), n);
      assert.ok(Math.max(...loads) / (loads.reduce((a, b) => a + b) / n) <= 1.1, `${e} ${fullEngines}`);
    }
  }
});

// The token sample (owner decision, option D), chosen by title alone: Chromium runs every test; Firefox and WebKit run
// every test of every other spec and every test of a tokens spec but its per-token tests, except those of one token per
// spec in every chunk of states: its default comparisons ('with no token set', in each chunk of states), inventory checks,
// negative controls and one token's whole path.
test('the token sample: every test in Chromium, and in Firefox and WebKit a default comparison and one token in every chunk of every tokens spec', () => {
  const t = (file, title) => [file, 'd', title].join(SEP);
  assert.equal(tokenOf(t('a.api.spec.mjs', 'md-a: --md-a-color has the same effect as in @material/web, in states default, hover')), null, 'not a tokens spec');
  for (const title of ["md-a: the computed styles equal @material/web's with no token set, in states default, hover",
    "md-a: the computed styles equal @material/web's with no token set, in every state",
    "md-a: the computed styles equal @material/web's with no token set, at every moment, in animated states buffer, buffer rtl",
    'the md-a token list from the inventory is not empty and every token has a probe value',
    'negative control: a wrong focus elevation fails the token diff only in the keyboard-focus state',
    'negative control: a wrong --md-a-size default fails the token diff',
    'md-a: --md-a-focus-color colours the keyboard-focused remove button, as in @material/web']) assert.equal(tokenOf(t('a.tokens.spec.mjs', title)), null, title);
  for (const title of ['md-a: --md-a-color has the same effect as in @material/web, in states default, hover',
    'md-a: --md-a-color has the same effect as in @material/web, in every state',
    'md-a: --md-a-color has the same effect as in @material/web, at every moment, in every animated state',
    'md-a: --md-a-color has the same effect as in @material/web, at every moment, in animated states buffer, buffer rtl',
    'quirk: md-a: --md-a-gap changes nothing in states hover, focus, as in @material/web',
    'md-a: --md-a-gap changes nothing until the remove button has keyboard focus, in states default, hover',
    'md-a inset: --md-a-color has the same effect as in @material/web',
    'md-a inset-start rtl: --md-sys-color-outline-variant has the same effect as in @material/web']) assert.match(tokenOf(t('a.tokens.spec.mjs', title)), /^--md-(?:a|sys-color-outline)-[a-z-]+$/, title);
  // Per tokens spec, the first token in code-unit order with an effect test (not one that only changes nothing), with
  // every one of its tests; the result is independent of the list's order and keeps it.
  const ids = [t('b.tokens.spec.mjs', 'md-b: --md-b-z has the same effect as in @material/web, in states default'),
    t('b.tokens.spec.mjs', 'quirk: md-b: --md-b-a changes nothing in states hover, as in @material/web'),
    t('b.tokens.spec.mjs', 'md-b: --md-b-c has the same effect as in @material/web, in states hover'),
    t('b.tokens.spec.mjs', "md-b: the computed styles equal @material/web's with no token set, in states default"),
    t('b.tokens.spec.mjs', 'md-b: --md-b-c has the same effect as in @material/web, in states default'),
    t('b.tokens.spec.mjs', 'md-b: --md-b-c changes nothing until the remove button has keyboard focus, in states default'),
    t('b.tokens.spec.mjs', 'md-b inset: --md-b-c has the same effect as in @material/web'),
    t('b.tokens.spec.mjs', 'md-b: --md-b-ca has the same effect as in @material/web, in states default'),
    t('c.tokens.spec.mjs', 'md-c: --md-c-b has the same effect as in @material/web, in states default'),
    t('c.tokens.spec.mjs', 'md-c: --md-c-a changes nothing in states default'),
    t('c.spec.mjs', 'md-c: --md-c-a has the same effect as in @material/web, in states default')];
  assert.deepEqual([...sampledTokens(ids)], [['b.tokens.spec.mjs', '--md-b-c'], ['c.tokens.spec.mjs', '--md-c-b']]);
  const kept = [2, 3, 4, 5, 6, 8, 10].map(i => ids[i]);
  assert.deepEqual(sampleOf(ids), kept);
  assert.deepEqual(sampleOf([...ids].reverse()), [...kept].reverse());
  const report = realList();
  const all = idsOf(report, 'chromium');
  assert.equal(FULL_ENGINE, 'chromium');
  assert.deepEqual(runIds(report, 'chromium'), all, 'Chromium\'s set is complete');
  const files = [...new Set(all.map(id => id.split(SEP)[0]))];
  const tokens = files.filter(f => f.endsWith('.tokens.spec.mjs'));
  assert.ok(tokens.length >= 16);
  // The tokens specs' title grammar (tests/product/*.tokens.spec.mjs, stateChunks' labels): a subject (the tag, and for
  // the divider its state), an optional ', at every moment' and an optional chunk of states ('every state', or 'states …').
  const SUBJECT = 'md-[a-z-]+(?: [a-z0-9 -]+)?';
  const LABEL = '(?:every (?:animated )?state|(?:animated )?states .+)';
  const DEFAULT = new RegExp(`^(${SUBJECT}): the computed styles equal @material/web's with no token set((?:, at every moment)?)(?:, in (${LABEL}))?$`);
  const EFFECT = new RegExp(`^(${SUBJECT}): --[a-z0-9-]+ has the same effect as in @material/web((?:, at every moment)?)(?:, in (${LABEL}))?$`);
  const NOTHING = new RegExp(`^(?:quirk: ${SUBJECT}: --[a-z0-9-]+ changes nothing in states .+|${SUBJECT}: --[a-z0-9-]+ changes nothing until .+, in ${LABEL}), as in @material/web$`);
  // A tokens spec's default comparisons missing from its sample: any in the full list, and the one for each chunk an
  // effect test names (its subject, moment and label), whichever token is sampled. Written from the titles, not sampleOf.
  const missingDefaults = (of, picked) => {
    const title = id => id.split(SEP).at(-1);
    const key = m => `${m[1]}|${m[2]}|${m[3] ?? ''}`;
    const kept = new Set(picked);
    const chunks = new Set();
    const missing = [];
    for (const id of of.filter(i => title(i).includes('with no token set'))) {
      const m = DEFAULT.exec(title(id));
      assert.ok(m, `a default comparison's title: ${id}`);
      if (kept.has(id)) chunks.add(key(m));
      else missing.push(id);
    }
    for (const id of of.filter(i => tokenOf(i) !== null)) {
      const m = EFFECT.exec(title(id));
      assert.ok(m || NOTHING.test(title(id)), `a per-token title: ${id}`);
      if (m && !chunks.has(key(m))) missing.push(`a chunk without its default comparison: ${key(m)}`);
    }
    return [...new Set(missing)];
  };
  const firefox = idsOf(report, 'firefox');
  const icon = firefox.filter(id => id.startsWith(`icon.tokens.spec.mjs${SEP}`));
  const divider = firefox.filter(id => id.startsWith(`divider.tokens.spec.mjs${SEP}`));
  // The single-chunk and state-before-colon forms are covered: the icon's one default comparison ('in every state') and a
  // divider state's, each dropped from the sample, are reported.
  const iconDefault = icon.filter(id => id.endsWith("with no token set, in every state"));
  const insetDefault = divider.filter(id => id.endsWith(`${SEP}md-divider inset: the computed styles equal @material/web's with no token set`));
  assert.equal(iconDefault.length, 1);
  assert.equal(insetDefault.length, 1);
  for (const [of, dropped] of [[icon, iconDefault[0]], [divider, insetDefault[0]]]) {
    assert.deepEqual(missingDefaults(of, sampleOf(of)), []);
    const without = missingDefaults(of, sampleOf(of).filter(id => id !== dropped));
    assert.ok(without.includes(dropped) && without.some(m => m.startsWith('a chunk without')), dropped);
  }
  for (const e of ['firefox', 'webkit']) {
    const ids = idsOf(report, e);
    const sample = runIds(report, e);
    assert.deepEqual(runIds(report, e, true), ids, `${e}: the full run is complete`);
    assert.deepEqual(sample, sampleOf(ids), `${e}: in Playwright's order`);
    const chosen = sampledTokens(ids);
    // Every test of every other spec.
    assert.deepEqual(sample.filter(id => !id.split(SEP)[0].endsWith('.tokens.spec.mjs')), ids.filter(id => !id.split(SEP)[0].endsWith('.tokens.spec.mjs')), e);
    for (const f of tokens) {
      const of = ids.filter(id => id.split(SEP)[0] === f);
      const picked = sample.filter(id => id.split(SEP)[0] === f);
      assert.ok(picked.length >= 1, `${e}: ${f} contributes a sample test`);
      assert.ok(picked.length < of.length, `${e}: ${f} is sampled, not run in full`);
      // Every default comparison, so one for every chunk of states (and moment) of every subject the spec's tests name.
      assert.ok(of.some(id => id.includes('with no token set')), `${e}: ${f}: has default comparisons`);
      assert.deepEqual(missingDefaults(of, picked), [], `${e}: ${f}`);
      // One token's per-token tests, every one of them (each chunk of states it is tested in), and no other token's.
      const token = chosen.get(f);
      assert.ok(picked.some(id => tokenOf(id) === token && id.includes(' has the same effect as in @material/web')), `${e}: ${f}: a per-token test`);
      assert.deepEqual(picked.filter(id => tokenOf(id) !== null), of.filter(id => tokenOf(id) === token), `${e}: ${f}: ${token}`);
    }
  }
});

// JOBS and FULL_JOBS are the fewest for which every engine's slowest shard, at the runner spread, is expected within the
// run's limit on the committed durations: twelve minutes for an automated run, eighteen for the manual full run (the
// matrix step's notice or warning would fire for one job fewer).
test('each matrix is the fewest jobs that keep the slowest expected shard within its run\'s limit', () => {
  const report = realList();
  const table = parseDurations(readFileSync(path.join(root, DURATIONS), 'utf8'));
  for (const [fullEngines, jobs, limit] of [[false, JOBS, TARGET_MINUTES], [true, FULL_JOBS, FULL_TARGET_MINUTES]]) {
    const p = plan(null, report, table, { fullEngines });
    assert.equal(p.matrix.include.length, jobs);
    for (const e of ENGINES) assert.ok(p.slowest[e] * NOISE <= limit, `${fullEngines} ${e}: ${p.slowest[e]}`);
    assert.deepEqual(shardAnnotations(p.slowest, { fullEngines }), []);
    const fewer = plan(null, report, table, { fullEngines, jobs: jobs - 1 });
    assert.ok(ENGINES.some(e => fewer.slowest[e] * NOISE > limit), `${fullEngines}: one job fewer would not do`);
    assert.notDeepEqual(shardAnnotations(fewer.slowest, { fullEngines }), []);
  }
});
