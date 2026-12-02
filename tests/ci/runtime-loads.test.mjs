// scripts/ci/runtime-loads.mjs: the runtime backstop for the component map. What a spec requested at run time (recorded
// by tests/product/support/fixtures.mjs) is checked against what its components.json entry reaches; the canary must be
// caught. These run the real checker on the real tree with records written here; the browser side runs in CI.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CANARY, canaryCaught, checkLoads, readRecords } from '../../scripts/ci/runtime-loads.mjs';
import { closureOf, MAP_FILE, parseMap } from '../../scripts/ci/select-specs.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const map = parseMap(readFileSync(path.join(root, MAP_FILE), 'utf8'));
const SRC = 'packages/substance/src/';
// The modules a component's specs can request: every source module its entry reaches, as a path under /lib/substance/.
const reached = c => [...closureOf(root, map, c)].filter(f => f.startsWith(SRC) && f.endsWith('.ts')).map(f => `${f.slice(SRC.length, -3)}.js`);
const records = list => list.map(([spec, modules]) => ({ spec, modules }));

test('a spec requesting only what its entry reaches passes; a module outside it names the spec, the module and the entry', () => {
  assert.ok(reached('switch').includes('switch/switch.js') && reached('switch').includes('switch/internal/switch.js'));
  assert.deepEqual(checkLoads(root, records([['switch.api.spec.mjs', reached('switch')], ['list.visual.spec.mjs', reached('list')]])), []);
  assert.deepEqual(checkLoads(root, records([['switch.api.spec.mjs', [...reached('switch'), 'radio/radio.js']]])),
    ['switch.api.spec.mjs requested /lib/substance/radio/radio.js, which the components.json entry "switch" does not reach']);
  // Another component's module, a module of no source, and anything that is not a module.
  assert.equal(checkLoads(root, records([['switch.tokens.spec.mjs', ['chips/chip-set.js', 'switch/missing.js', 'switch/switch.css', 'switch/switch.ts']]])).length, 4);
  // A spec of no entry requesting anything; the always-run specs are exempt.
  assert.deepEqual(checkLoads(root, records([['nobody.api.spec.mjs', ['switch/switch.js']]])),
    ['nobody.api.spec.mjs requested /lib/substance/switch/switch.js, and the spec has no components.json entry']);
  assert.deepEqual(checkLoads(root, records([['token-budget.spec.mjs', ['radio/radio.js']], ['docs-site.spec.mjs', ['chips/chip-set.js']]])), []);
});

test('the canary is caught only when its own modules pass and its request outside the entry is named', () => {
  const canary = [...reached('switch'), CANARY.module, 'radio/internal/radio.js'];
  assert.ok(canaryCaught(root, records([[CANARY.spec, canary], [CANARY.spec, canary]]), 2));
  assert.ok(!canaryCaught(root, records([[CANARY.spec, canary]]), 2), 'a missing engine');
  assert.ok(!canaryCaught(root, records([[CANARY.spec, reached('switch')]]), 1), 'radio not requested: the page or the recording failed');
  assert.ok(!canaryCaught(root, records([[CANARY.spec, [CANARY.module]]]), 1), 'switch not requested');
  // A switch module flagged (its entry no longer reaching it) means the check is not the one the selection uses.
  assert.ok(canaryCaught(root, records([[CANARY.spec, [...canary, 'labs/behaviors/validators/radio-validator.js']]]), 1), 'radio\'s own imports');
  assert.ok(!canaryCaught(root, records([[CANARY.spec, [...canary, 'switch/internal/gone.js']]]), 1), 'a switch module flagged');
  assert.ok(!canaryCaught(root, records([['switch.api.spec.mjs', canary]]), 1), 'not the canary');
  assert.ok(!canaryCaught(root, [], 0));
});

test('the command line: exit 0 when every request is reached, 1 on a mismatch or a missing record, 2 when unreadable', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-loads-'));
  const cli = (...args) => spawnSync(process.execPath, [path.join(root, 'scripts/ci/runtime-loads.mjs'), ...args], { encoding: 'utf8' });
  const write = (name, record) => writeFileSync(path.join(dir, name), typeof record === 'string' ? record : JSON.stringify(record));
  try {
    write('a.json', { spec: 'switch.api.spec.mjs', modules: reached('switch') });
    let r = cli('check', dir, '1');
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.stdout, 'runtime-loads: every request of 1 tests is reached by its spec\'s entry\n');
    assert.equal(cli('check', dir, '2').status, 1, 'a test left no record');
    write('b.json', { spec: 'switch.visual.spec.mjs', modules: ['radio/radio.js'] });
    r = cli('check', dir, '2');
    assert.equal(r.status, 1);
    assert.equal(r.stdout, 'runtime-loads: switch.visual.spec.mjs requested /lib/substance/radio/radio.js, which the components.json entry "switch" does not reach\n');
    assert.equal(cli('canary', dir, '2').status, 1);
    rmSync(path.join(dir, 'a.json'));
    rmSync(path.join(dir, 'b.json'));
    write('c.json', { spec: CANARY.spec, modules: [...reached('switch'), CANARY.module] });
    assert.equal(cli('canary', dir, '1').status, 0);
    write('d.json', '{');
    assert.equal(cli('check', dir, '2').status, 2);
    assert.throws(() => readRecords(dir));
    assert.equal(cli('check', dir).status, 2, 'usage');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The recording and the canary are wired into the browser runs: the fixtures record every test, and the config runs the
// canary alone only under SUBSTANCE_PRODUCT_CANARY.
test('the fixtures record each test\'s requests, and the config runs the canary alone', async () => {
  const fixtures = readFileSync(path.join(root, 'tests/product/support/fixtures.mjs'), 'utf8');
  assert.match(fixtures, /recordLoads: \[async \(\{\}, use, testInfo\) => \{[\s\S]*\}, \{ auto: true \}\]/);
  assert.match(fixtures, /if \(requested && url\.pathname\.startsWith\(SUBSTANCE\)\) requested\.add/);
  const config = path.join(root, 'tests/product/playwright.config.mjs');
  const load = env => spawnSync(process.execPath, ['--input-type=module', '-e',
    `const { default: c } = await import(${JSON.stringify(`${config}`)}); process.stdout.write(String(c.testMatch));`],
  { cwd: root, encoding: 'utf8', env: { ...process.env, SUBSTANCE_PRODUCT_SPECS: '', SUBSTANCE_PRODUCT_CANARY: '', ...env } });
  assert.equal(load({}).stdout, '*.spec.mjs');
  const canary = load({ SUBSTANCE_PRODUCT_CANARY: '1' });
  assert.equal(canary.status, 0, canary.stderr);
  const match = new RegExp(canary.stdout.slice(1, canary.stdout.lastIndexOf('/')));
  assert.ok(match.test(path.join(root, 'tests/product/support', CANARY.spec)));
  assert.ok(!match.test(path.join(root, 'tests/product/switch.api.spec.mjs')));
  assert.notEqual(load({ SUBSTANCE_PRODUCT_CANARY: '1', SUBSTANCE_PRODUCT_SPECS: 'switch.api.spec.mjs' }).status, 0);
});

// Every test runs in a fresh browser context (Playwright's test-scoped `context`, which support/fixtures.mjs extends
// only to route it), so no module from another test's document or HTTP cache can hide a request from the recording:
// the only worker-scoped fixture is the request handler, the handler answers no-store, and no product module shares
// a page or context across tests or makes its own.
test('each test requests its modules in a fresh browser context', () => {
  const dir = path.join(root, 'tests/product');
  const files = [...readdirSync(dir).map(f => `tests/product/${f}`), ...readdirSync(path.join(dir, 'support')).map(f => `tests/product/support/${f}`)]
    .filter(f => f.endsWith('.mjs'));
  assert.ok(files.length > 40);
  for (const f of files) {
    const code = readFileSync(path.join(root, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const [label, pattern] of [['a shared hook', /\b(?:before|after)All\b/], ['a context of its own', /\bnewContext\b|\blaunch(?:PersistentContext)?\(/],
      ['the browser fixture', /\{[^}]*\bbrowser\b[^}]*\}\s*(?:,\s*\w+\s*)?\)\s*=>/], ['serial or shared mode', /describe\.configure|\.serial\b/],
      ['a storage state', /storageState/]]) {
      assert.doesNotMatch(code, pattern, `${f}: ${label}`);
    }
  }
  const fixtures = readFileSync(path.join(root, 'tests/product/support/fixtures.mjs'), 'utf8');
  assert.equal(fixtures.match(/scope: '\w+'/g).join(), "scope: 'worker'");
  assert.match(fixtures, /  harness: \[async \(\{\}, use\) => \{[^\]]*\}, \{ scope: 'worker' \}\],/);
  assert.match(fixtures, /  context: async \(\{ context, harness \}, use\) => \{/);
  assert.match(fixtures, /route\.fulfill\(\{ status, contentType, body, headers: \{ 'cache-control': 'no-store' \} \}\)/);
});
