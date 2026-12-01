// The upstream runner (scripts/upstream-conformance.mjs): what tests/upstream/ may hold, the lock verified before anything
// runs, the material baseline (deterministic bytes, Chromium all-pass, exact comparison), the pending ledger that only
// shrinks, and the Substance gate (a spec passing in the baseline must pass). Negative cases are generated at run time.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BASELINE, ENGINES, ENTRIES, PENDING, UPSTREAM, baselineDoc, chromiumProblems, compareBaseline, gate, inputProblems, parseArgs,
  pendingProblems, sanitize, serialize, tabulate, totals,
} from '../../scripts/upstream-conformance.mjs';
import { readLock } from '../../scripts/vendor/material-web.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const lock = readLock(root);
const SCRIPT = 'scripts/upstream-conformance.mjs';
const LINES = `test:upstream: lock verified: 62 vendored test files at ${lock.commit}\n`
  + 'test:upstream: 0 files run against Substance (all 62 vendored test files are pending); 0 specs, 0 failures\n';

// A private copy of the scripts and tests/upstream/, so the fixtures never touch the checkout.
function copy() {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-upstream-'));
  cpSync(path.join(root, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  cpSync(path.join(root, UPSTREAM), path.join(dir, UPSTREAM), { recursive: true });
  return dir;
}
const cli = (dir, ...args) => spawnSync(process.execPath, [path.join(dir, SCRIPT), ...args], { cwd: dir, encoding: 'utf8' });

test('the Substance gate on this checkout: the lock is verified, every vendored file is pending, nothing runs', () => {
  const r = cli(root, '--no-build');
  assert.equal(r.stderr, '');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, LINES);
});

test('tests/upstream/ holds exactly the known entries; anything else, a symlink or a wrong kind blocks', () => {
  assert.deepEqual(inputProblems(root), []);
  const cases = [
    ['an unknown file', d => writeFileSync(path.join(d, UPSTREAM, 'checkbox_test.ts'), 'x'), ['unexpected entry under tests/upstream/: checkbox_test.ts']],
    ['an unknown directory', d => mkdirSync(path.join(d, UPSTREAM, 'shoelace-2.20.1')), ['unexpected entry under tests/upstream/: shoelace-2.20.1']],
    ['a symlinked suite', d => {
      rmSync(path.join(d, UPSTREAM, 'material-web-2.5.0'), { recursive: true });
      mkdirSync(path.join(d, 'suite'));
      symlinkSync(path.join(d, 'suite'), path.join(d, UPSTREAM, 'material-web-2.5.0'));
    }, ['tests/upstream/material-web-2.5.0 is not a regular directory']],
    ['a dangling symlink', d => symlinkSync(path.join(d, 'gone'), path.join(d, UPSTREAM, 'gone')), ['unexpected entry under tests/upstream/: gone']],
    ['a known name of the wrong kind', d => { rmSync(path.join(d, PENDING)); mkdirSync(path.join(d, PENDING)); }, ['tests/upstream/pending.json is not a regular file']],
    ['a missing entry', d => rmSync(path.join(d, BASELINE)), ['tests/upstream/baseline-material-web.json is missing']],
    ['tests/upstream missing', d => rmSync(path.join(d, UPSTREAM), { recursive: true }), ['tests/upstream is missing']],
    ['tests/upstream as a file', d => { rmSync(path.join(d, UPSTREAM), { recursive: true }); writeFileSync(path.join(d, UPSTREAM), 'x'); }, ['tests/upstream is not a directory']],
    ['tests/upstream as a dangling symlink', d => { rmSync(path.join(d, UPSTREAM), { recursive: true }); symlinkSync(path.join(d, 'gone'), path.join(d, UPSTREAM)); }, ['tests/upstream is not a directory']],
  ];
  for (const [name, make, expected] of cases) {
    const dir = copy();
    try {
      make(dir);
      assert.deepEqual(inputProblems(dir), expected, name);
      const r = cli(dir, '--no-build');
      assert.equal(r.status, 1, name);
      assert.match(r.stderr, /^test:upstream: blocked \(unexpected upstream test input\)\n$/, name);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  assert.throws(() => inputProblems(path.join(tmpdir(), 'x'.repeat(300))), /probe-failed/, 'a lookup failure is not absence');
  assert.deepEqual(Object.keys(ENTRIES).sort(), ['baseline-material-web.json', 'conformance.test.mjs', 'material-web-2.5.0',
    'material-web-2.5.0.lock.json', 'pending.json', 'tsconfig.upstream.json', 'vendor.test.mjs', 'web-test-runner.config.mjs']);
});

test('the lock is verified first: one changed byte in a vendored file blocks before anything runs', () => {
  const dir = copy();
  try {
    const file = path.join(dir, UPSTREAM, 'material-web-2.5.0/radio/radio_test.ts');
    const bytes = readFileSync(file);
    bytes[100] ^= 0x01;
    writeFileSync(file, bytes);
    for (const args of [['--no-build'], ['--target', 'material']]) {
      const r = cli(dir, ...args);
      assert.equal(r.status, 1);
      assert.equal(r.stdout, 'test:upstream: problem: tree: radio/radio_test.ts does not match its SHA-256\n');
      assert.equal(r.stderr, 'test:upstream: blocked (the vendored upstream files do not match their lock)\n');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('arguments: the Substance gate by default, the material baseline in every engine, nothing else', () => {
  assert.deepEqual(parseArgs([]), { target: 'substance', engines: ['chromium'], write: false });
  assert.deepEqual(parseArgs(['--no-build']), { target: 'substance', engines: ['chromium'], write: false });
  assert.deepEqual(parseArgs(['--target', 'material']), { target: 'material', engines: [...ENGINES], write: false });
  assert.deepEqual(parseArgs(['--target', 'material', '--engines', 'webkit,chromium']), { target: 'material', engines: ['chromium', 'webkit'], write: false });
  assert.deepEqual(parseArgs(['--target', 'material', '--write-baseline']), { target: 'material', engines: [...ENGINES], write: true });
  for (const bad of [['--other'], ['--target'], ['--target', 'shoelace'], ['--engines', 'edge'], ['--engines', 'chromium,chromium'],
    ['--engines', ''], ['--write-baseline'], ['--target', 'substance', '--write-baseline']]) {
    assert.throws(() => parseArgs(bad), /usage/, bad.join(' '));
  }
  const r = cli(root, '--other');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^test:upstream: usage: /);
});

test('failure lines are stable: no colour codes, no server origin or session id, first line only, bounded', () => {
  assert.equal(sanitize('\x1b[33m\n\nExpected 1 to be 2.\n\x1b[39m at stack'), 'Expected 1 to be 2.');
  // The test server's host is generated at run time, never committed.
  const origin = `http://${['local', 'host'].join('')}:4732`;
  assert.equal(sanitize(`TypeError: Failed to fetch ${origin}/tests/x_test.ts?wtr-session-id=Ab_3-x`), 'TypeError: Failed to fetch /tests/x_test.ts');
  assert.equal(sanitize('a'.repeat(500)).length, 160);
  assert.equal(sanitize(undefined), '');
});

const r = (file, engine, title, status, reason) => ({ file, engine, title, status, ...(reason ? { reason } : {}) });
test('results tabulate deterministically: repeated titles are told apart by sorted outcome, never by run order', () => {
  const results = [
    r('a_test.ts', 'chromium', 'x > same', 'failed', '\x1b[33mExpected true to be false.'), r('a_test.ts', 'chromium', 'x > same', 'passed'),
    r('a_test.ts', 'chromium', 'x > one', 'skipped'), r('b_test.ts', 'chromium', '(session error)', 'error', 'ReferenceError: Touch is not defined'),
  ];
  const expected = { 'a_test.ts': { chromium: { 'x > one': 'skipped', 'x > same': 'failed: Expected true to be false.', 'x > same [#2]': 'passed' } },
    'b_test.ts': { chromium: { '(session error)': 'error: ReferenceError: Touch is not defined' } } };
  for (const order of [results, [...results].reverse()]) {
    assert.deepEqual(tabulate(order, ['b_test.ts', 'a_test.ts'], ['chromium']), { table: expected, problems: [] });
  }
  assert.deepEqual(tabulate(results, ['a_test.ts', 'b_test.ts', 'c_test.ts'], ['chromium']).problems, ['no results: c_test.ts chromium']);
  assert.deepEqual(tabulate(results, ['a_test.ts', 'b_test.ts'], ['chromium', 'webkit']).problems, ['no results: a_test.ts webkit', 'no results: b_test.ts webkit']);
  assert.deepEqual(tabulate(results, ['a_test.ts'], ['chromium']).problems, ['unrequested result: b_test.ts chromium']);
  assert.deepEqual(tabulate([{ file: 'a_test.ts' }], ['a_test.ts'], ['chromium']).problems, ['malformed result', 'no results: a_test.ts chromium']);
  assert.deepEqual(tabulate(null, [], []).problems, ['malformed results']);
  assert.deepEqual(totals(expected, ['chromium']), { chromium: { specs: 4, passed: 1, failed: 1, skipped: 1, errors: 1 } });
});

test('the baseline is canonical bytes: the same outcomes always serialise identically, with no time or path in them', () => {
  const table = { 'b_test.ts': { chromium: { z: 'passed', a: 'passed' } }, 'a_test.ts': { chromium: { y: 'skipped' } } };
  const reordered = { 'a_test.ts': { chromium: { y: 'skipped' } }, 'b_test.ts': { chromium: { a: 'passed', z: 'passed' } } };
  const one = serialize(baselineDoc(table, ['chromium'], lock));
  assert.equal(one, serialize(baselineDoc(reordered, ['chromium'], lock)));
  assert.ok(one.endsWith('}\n') && !one.endsWith('\n\n'));
  assert.doesNotMatch(one, /\d{4}-\d{2}-\d{2}T/);
  assert.ok(!one.includes(root) && !one.includes(tmpdir()));
  assert.deepEqual(compareBaseline(JSON.parse(one), baselineDoc(reordered, ['chromium'], lock)), []);
  const changed = baselineDoc({ ...reordered, 'b_test.ts': { chromium: { a: 'failed: Expected 1 to be 2.', z: 'passed' }, } }, ['chromium'], lock);
  assert.deepEqual(compareBaseline(JSON.parse(one), changed), [JSON.stringify(['b_test.ts', 'chromium', 'a', 'passed', 'failed: Expected 1 to be 2.'])]);
  const dropped = baselineDoc({ 'a_test.ts': reordered['a_test.ts'] }, ['chromium'], lock);
  assert.deepEqual(compareBaseline(JSON.parse(one), dropped), [JSON.stringify(['b_test.ts', 'chromium', 'a', 'passed', null]), JSON.stringify(['b_test.ts', 'chromium', 'z', 'passed', null])]);
  assert.deepEqual(compareBaseline({ ...JSON.parse(one), extra: 1 }, baselineDoc(reordered, ['chromium'], lock)), ['the baseline file is not in canonical form']);
  assert.deepEqual(chromiumProblems(JSON.parse(one)), []);
  assert.deepEqual(chromiumProblems(changed), ['chromium: b_test.ts a: failed: Expected 1 to be 2.']);
});

test('the committed baseline: canonical, every vendored test file in every engine, Chromium passing every spec', () => {
  const text = readFileSync(path.join(root, BASELINE), 'utf8');
  const doc = JSON.parse(text);
  assert.equal(serialize(doc), text);
  assert.deepEqual(doc.upstream, { package: '@material/web', version: '2.5.0', commit: lock.commit });
  assert.deepEqual(doc.engines, ENGINES);
  assert.deepEqual(Object.keys(doc.files), [...lock.tests].sort());
  for (const file of lock.tests) {
    assert.deepEqual(Object.keys(doc.files[file]).sort(), [...ENGINES].sort(), file);
    for (const engine of ENGINES) assert.ok(Object.keys(doc.files[file][engine]).length > 0, `${file} ${engine}`);
  }
  assert.deepEqual(doc.totals, totals(doc.files, ENGINES));
  assert.deepEqual(chromiumProblems(doc), []);
  assert.ok(Object.values(doc.files).every(e => Object.values(e).every(specs => Object.values(specs).every(o =>
    o === 'passed' || o === 'skipped' || /^(failed|error): /.test(o)))));
});

test('the pending ledger: sorted, unique, only vendored test files; it lists all 62 today', () => {
  const pending = JSON.parse(readFileSync(path.join(root, PENDING), 'utf8'));
  assert.deepEqual(pendingProblems(pending, lock), []);
  assert.deepEqual(pending.files, lock.tests);
  assert.deepEqual(pendingProblems({ files: ['radio/radio_test.ts', 'button/filled-button_test.ts'] }, lock), ['pending ledger is not sorted and unique']);
  assert.deepEqual(pendingProblems({ files: ['radio/radio_test.ts', 'radio/radio_test.ts'] }, lock), ['pending ledger is not sorted and unique']);
  assert.deepEqual(pendingProblems({ files: ['labs/card/card_test.ts'] }, lock), ['pending file is not a vendored test file: labs/card/card_test.ts']);
  for (const bad of [null, [], {}, { files: 'x' }, { files: [1] }]) assert.deepEqual(pendingProblems(bad, lock), ['malformed pending ledger']);
  // A ledger naming a file that is not vendored blocks the gate.
  const dir = copy();
  try {
    writeFileSync(path.join(dir, PENDING), JSON.stringify({ files: [...lock.tests, 'shoelace/x_test.ts'].sort() }));
    const out = cli(dir, '--no-build');
    assert.equal(out.status, 1);
    assert.equal(out.stdout, `test:upstream: lock verified: 62 vendored test files at ${lock.commit}\ntest:upstream: problem: pending file is not a vendored test file: shoelace/x_test.ts\n`);
    assert.equal(out.stderr, 'test:upstream: blocked (tests/upstream/pending.json)\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the Substance gate: a spec passing in the baseline must pass; a pending file that now passes in full must leave the ledger', () => {
  const baseline = { files: {
    'a_test.ts': { chromium: { pass: 'passed', skip: 'skipped', limit: 'failed: Touch is not defined' } },
    'b_test.ts': { chromium: { pass: 'passed' } },
  } };
  const good = { 'a_test.ts': { chromium: { pass: 'passed', skip: 'skipped', limit: 'failed: other' } }, 'b_test.ts': { chromium: { pass: 'failed: no' } } };
  assert.deepEqual(gate(baseline, good, ['b_test.ts'], ['chromium']), []);
  const cases = [
    ['a baseline pass fails', { ...good, 'a_test.ts': { chromium: { ...good['a_test.ts'].chromium, pass: 'failed: Expected 1 to be 2.' } } }, ['b_test.ts'],
      ['a_test.ts chromium: pass: baseline passed; run failed: Expected 1 to be 2.']],
    ['an upstream skip runs', { ...good, 'a_test.ts': { chromium: { ...good['a_test.ts'].chromium, skip: 'passed' } } }, ['b_test.ts'],
      ['a_test.ts chromium: skip: baseline skipped; run passed']],
    ['a spec is missing', { ...good, 'a_test.ts': { chromium: { skip: 'skipped', limit: 'passed' } } }, ['b_test.ts'], ['a_test.ts chromium: pass: baseline passed; run absent']],
    ['a spec is added', { ...good, 'a_test.ts': { chromium: { ...good['a_test.ts'].chromium, extra: 'passed' } } }, ['b_test.ts'],
      ['a_test.ts chromium: spec not in the baseline: extra']],
    ['the file does not load', { ...good, 'a_test.ts': { chromium: { '(session error)': 'error: SyntaxError' } } }, ['b_test.ts'],
      ['a_test.ts chromium: (session error): error: SyntaxError', 'a_test.ts chromium: pass: baseline passed; run absent', 'a_test.ts chromium: skip: baseline skipped; run absent']],
    ['a pending file now passes in full', { ...good, 'b_test.ts': { chromium: { pass: 'passed' } } }, ['b_test.ts'],
      ['pending file now passes in full; remove it from tests/upstream/pending.json: b_test.ts']],
    ['no baseline for the engine', good, ['b_test.ts'], ['no baseline for a_test.ts webkit', 'no baseline for b_test.ts webkit'], ['chromium', 'webkit']],
  ];
  for (const [name, table, pending, expected, engines = ['chromium']] of cases) {
    const t = engines.length > 1 ? Object.fromEntries(Object.entries(table).map(([f, e]) => [f, { ...e, webkit: e.chromium }])) : table;
    assert.deepEqual(gate(baseline, t, pending, engines), expected, name);
  }
  // Pending files never gate on their own failures.
  assert.deepEqual(gate(baseline, { 'a_test.ts': { chromium: { '(session error)': 'error: x' } } }, ['a_test.ts'], ['chromium']), []);
});
