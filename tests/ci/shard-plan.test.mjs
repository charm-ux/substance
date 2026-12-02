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
import { DURATIONS, FORMAT, JOBS, NOTICE_MINUTES, STALE_SHARE, WARN_MINUTES, WORKERS, assign, digestOf, formatDurations, idOf, idsOf, keyOf, median, minutes, parseDurations,
  selectionShards, split, unitsOf } from '../../scripts/ci/shard-plan.mjs';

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
  assert.equal(JOBS, 20);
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
      ['--engine', 'webkit', '--shard', '1/2', '--plan', 'c'.repeat(64), '--out', out, '--specs', '../a.spec.mjs']]) {
      assert.equal(run(args).status, 1, args.join(' '));
      assert.match(run(args).stderr, /^usage: /);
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
test('the matrix step prints each engine\'s projected slowest shard and unmeasured share, and warns past twenty minutes or 15%', () => {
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
    const run = (perTest, measured = 200) => {
      writeFileSync(path.join(dir, DURATIONS), formatDurations(Object.fromEntries(Array.from({ length: measured }, (_, i) => [keyOf(`a.spec.mjs${SEP}t${i}`), perTest]))));
      return spawnSync(process.execPath, [path.join(dir, 'scripts/ci/product-matrix.mjs')], { cwd: dir, encoding: 'utf8',
        env: { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` } });
    };
    // 200 tests of 18 s at three workers in 7 / 7 / 6 shards: chromium and firefox hold 29 (2.9 min), webkit 34 (3.4 min).
    const ok = run([18000, 18000, 18000]);
    assert.equal(ok.status, 0, ok.stderr);
    const head = `product-matrix: every spec; shards chromium 7, firefox 7, webkit 6\nproduct-matrix: projected slowest shard at ${WORKERS} workers: chromium 2.9 min, firefox 2.9 min, webkit 3.4 min\n`;
    assert.equal(ok.stderr, `${head}product-matrix: tests without a measured duration (counted as the median): chromium 0.0%, firefox 0.0%, webkit 0.0%\n`);
    // Stale durations: 30 of 200 unmeasured (15%) is no warning; 31 (15.5%) warns, per engine, for an engine with none
    // measured too. The matrix is the same twenty jobs.
    assert.equal(STALE_SHARE, 0.15);
    const at15 = run([18000, 18000, 18000], 170);
    assert.equal(at15.status, 0, at15.stderr);
    assert.equal(at15.stderr, `${head}product-matrix: tests without a measured duration (counted as the median): chromium 15.0%, firefox 15.0%, webkit 15.0%\n`);
    const stale = run([18000, null, 18000], 169);
    assert.equal(stale.status, 0, stale.stderr);
    assert.match(stale.stderr, /\nproduct-matrix: tests without a measured duration \(counted as the median\): chromium 15\.5%, firefox 100\.0%, webkit 15\.5%\n/);
    assert.deepEqual([...stale.stderr.matchAll(/^::warning title=Product durations::(.*)$/gm)].map(m => m[1]), ['chromium', 'firefox', 'webkit'].map(e =>
      `${e === 'firefox' ? '100.0' : '15.5'}% of ${e}'s tests have no measured duration, over 15.0%: regenerate tests/product/durations.json (scripts/ci/durations.mjs)`));
    assert.equal(JSON.parse(stale.stdout.split('\n')[0].slice(7)).include.length, 20);
    assert.match(ok.stdout, /^matrix=\{"include":\[.*\]\}\nspecs=\n$/);
    // Firefox's tests at 400 s against Chromium's and WebKit's one: 18 Firefox shards, the longest of 12 tests, 26.7 minutes
    // at three workers, over twenty; a warning, the same twenty jobs.
    const slow = run([1000, 400000, 1000]);
    assert.equal(slow.status, 0, slow.stderr);
    assert.match(slow.stderr, /^product-matrix: every spec; shards chromium 1, firefox 18, webkit 1\n/);
    assert.match(slow.stderr, new RegExp(`\\n::warning title=Product shards::firefox's slowest shard is projected at 26\\.7 minutes, over ${WARN_MINUTES}: resize next \\(add jobs or cut test time\\)\\n$`));
    assert.equal(JSON.parse(slow.stdout.split('\n')[0].slice(7)).include.length, 20);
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

// Two distinct annotations: a notice past eighteen minutes (regenerate the durations), a warning past twenty instead (resize).
test('a shard projected over eighteen minutes is a notice to regenerate the durations', () => {
  assert.equal(NOTICE_MINUTES, 18);
  const quiet = { chromium: 1, firefox: 1, webkit: 1 };
  assert.deepEqual(shardAnnotations({ ...quiet, firefox: 18 }), [], 'eighteen is not over');
  assert.deepEqual(shardAnnotations({ ...quiet, firefox: 18.05 }), [
    `::notice title=Product shards::firefox's slowest shard is projected at 18.1 minutes, over 18: regenerate ${DURATIONS} (scripts/ci/durations.mjs)`]);
  assert.deepEqual(shardAnnotations({ ...quiet, webkit: 20 }), [
    `::notice title=Product shards::webkit's slowest shard is projected at 20.0 minutes, over 18: regenerate ${DURATIONS} (scripts/ci/durations.mjs)`], 'twenty: still the notice');
});

test('a shard projected over twenty minutes is a warning to resize, instead of the notice', () => {
  assert.equal(WARN_MINUTES, 20);
  const quiet = { chromium: 1, firefox: 1, webkit: 1 };
  assert.deepEqual(shardAnnotations({ ...quiet, chromium: 20.05 }), [
    '::warning title=Product shards::chromium\'s slowest shard is projected at 20.1 minutes, over 20: resize next (add jobs or cut test time)']);
  assert.deepEqual(shardAnnotations({ chromium: 20.05, firefox: 19, webkit: 12 }).map(l => l.split(' ')[0]), ['::warning', '::notice'], 'per engine');
});

test('the projection assumes the CI worker count of the product configuration', () => {
  assert.match(readFileSync(path.join(root, 'tests/product/playwright.config.mjs'), 'utf8'), new RegExp(`\\n {2}workers: process\\.env\\.CI \\? ${WORKERS} : undefined,\\n`));
  assert.equal(minutes(WORKERS * 60000), 1);
});

// The real product tests, listed by the real Playwright: every one can be named in a --test-list, and a list of one test,
// at the top of a file or inside a describe, selects exactly it; the real durations balance every engine within 1.1.
test('every real product test can be named in a --test-list, which selects exactly it', () => {
  const list = args => spawnSync('pnpm', ['exec', 'playwright', 'test', '-c', 'tests/product/playwright.config.mjs', '--list', '--reporter=json', ...args],
    { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, SUBSTANCE_PRODUCT_SPECS: '', SUBSTANCE_PRODUCT_CANARY: '' } });
  const r = list(ENGINES.map(e => `--project=${e}`));
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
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
  const p = plan(null, report, table);
  for (const e of ENGINES) {
    const n = p.matrix.include.filter(l => l.engine === e).length;
    const { loads } = assign(unitsOf(ids[e], table, e), n);
    assert.ok(Math.max(...loads) / (loads.reduce((a, b) => a + b) / n) <= 1.1, e);
  }
});
