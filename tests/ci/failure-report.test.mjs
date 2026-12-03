// scripts/ci/failure-report.mjs: a failed job's report is staged for upload only as an allowlisted, path-free copy that
// passes the residue and privacy checks; anything else withholds it. Every machine path, credential-like value and
// address here is built at run time from the scratch directory, never written into this file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cleanString, credentialSpellings, decodedForms, KINDS, LAYERS, MAX_DECODE, residue, secretFinding, stage } from '../../scripts/ci/failure-report.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const TOKEN = '--md-filled-text-field-disabled-leading-icon-color';

// A Playwright JSON report as a CI shard writes it, with the runner's paths in every place Playwright puts them.
function playwrightReport(root, { message = `Error: ${TOKEN}\n\u001b[2mexpect(\u001b[22mreceived).toBe(expected)\nExpected: "blue"\nReceived: "red"` } = {}) {
  const spec = path.join(root, 'tests/product/switch.tokens.spec.mjs');
  const at = { file: spec, line: 6, column: 67 };
  const result = status => ({
    workerIndex: 1, parallelIndex: 1, status, duration: 136, retry: 0, startTime: '2026-01-01T00:00:00.000Z',
    stdout: [{ text: `cwd ${root}` }], stderr: [{ text: `home ${path.join(root, 'home')}` }], annotations: [{ type: 'note', description: root }],
    attachments: [{ name: 'trace', contentType: 'application/zip', path: path.join(root, '.airig/product/run-1/artifacts/trace.zip') }],
    ...(status === 'failed' ? { error: { message, stack: `${message}\n    at ${spec}:6:67`, location: at, snippet: 'x' },
      errors: [{ message: `${message}\n    at ${spec}:6:67`, location: at }], errorLocation: at } : { errors: [] }),
  });
  return {
    config: { argv: [process.execPath, path.join(root, 'node_modules/@playwright/test/cli.js')], configFile: path.join(root, 'tests/product/playwright.config.mjs'),
      rootDir: path.join(root, 'tests/product'), metadata: { actualWorkers: 4 }, projects: [{ outputDir: path.join(root, '.airig'), testDir: root }] },
    suites: [{ title: 'switch.tokens.spec.mjs', file: 'switch.tokens.spec.mjs', line: 0, column: 0, specs: [
      { title: 'selected track', file: 'switch.tokens.spec.mjs', line: 6, column: 1, tests: [{ projectName: 'webkit', expectedStatus: 'passed', status: 'unexpected', results: [result('failed')] }] },
    ], suites: [{ title: 'disabled', file: 'switch.tokens.spec.mjs', line: 9, column: 1, specs: [
      { title: 'track', file: 'switch.tokens.spec.mjs', line: 10, column: 3, tests: [{ projectName: 'webkit', expectedStatus: 'passed', status: 'expected', results: [result('passed')] }] },
    ] }] }],
    errors: [{ message: `Error: worker at ${root}`, location: at }],
    stats: { startTime: '2026-01-01T00:00:00.000Z', duration: 1234.5, expected: 1, unexpected: 1, flaky: 0, skipped: 0 },
  };
}

function scratchRoot() {
  const root = mkdtempSync(path.join(tmpdir(), 'substance-report-'));
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}
const put = (root, kind, data, run = 'run-a') => {
  const dir = path.join(root, KINDS[kind].scratch, run);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, KINDS[kind].file), typeof data === 'string' ? data : JSON.stringify(data));
};
const env = root => ({ HOME: path.join(root, 'home'), RUNNER_TEMP: path.join(root, 'temp') });
// A credential of a shape only Gitleaks knows (not one of the script's own prefixes), built at run time.
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const gitleaksOnly = () => ['sk', 'live', [...randomBytes(24)].map(b => ALNUM[b % ALNUM.length]).join('')].join('_');

test('the staged product report keeps the tests, statuses, timings and messages, and nothing of the runner', async () => {
  const { root, done } = scratchRoot();
  try {
    put(root, 'product', playwrightReport(root));
    const out = path.join(root, '.airig/ci/failure-report');
    assert.deepEqual(await stage(root, 'product', out, { env: env(root) }), { status: 'staged', counts: '2 tests, 1 not passing' });
    const text = readFileSync(path.join(out, 'product-report.json'), 'utf8');
    for (const gone of [root, tmpdir(), process.execPath, 'cwd ', 'home ', 'trace.zip', 'argv', 'configFile', 'stdout', 'stderr', 'attachments', 'annotations', 'snippet', 'stack', '\u001b']) {
      assert.ok(!text.includes(gone), `no ${JSON.stringify(gone).slice(0, 40)}`);
    }
    const r = JSON.parse(text);
    assert.deepEqual(Object.keys(r), ['format', 'kind', 'stats', 'errors', 'tests']);
    assert.deepEqual(r.stats, { startTime: '2026-01-01T00:00:00.000Z', duration: 1235, expected: 1, unexpected: 1, flaky: 0, skipped: 0 });
    assert.deepEqual(r.errors, [{ message: 'Error: worker at <repo>', location: { file: '<repo>/tests/product/switch.tokens.spec.mjs', line: 6, column: 67 } }]);
    assert.deepEqual(r.tests.map(t => [t.file, t.line, t.title, t.engine, t.status]), [
      ['switch.tokens.spec.mjs', 6, ['selected track'], 'webkit', 'unexpected'], ['switch.tokens.spec.mjs', 10, ['disabled', 'track'], 'webkit', 'expected']]);
    assert.deepEqual(Object.keys(r.tests[0].results[0]), ['retry', 'status', 'duration', 'startTime', 'workerIndex', 'parallelIndex', 'errors']);
    // The message keeps the token name (no --<token>) and the received value; the location is repository-relative.
    assert.equal(r.tests[0].results[0].errors[0].message,
      `Error: ${TOKEN}\nexpect(received).toBe(expected)\nExpected: "blue"\nReceived: "red"\n    at <repo>/tests/product/switch.tokens.spec.mjs:6:67`);
    assert.deepEqual(r.tests[1].results[0].errors, []);
  } finally { done(); }
});

test('absolute paths outside the checkout become <path>; web routes stay', () => {
  const abs = (...parts) => ['', ...parts].join('/');
  for (const p of [abs('__w', '_temp', 'x.js'), abs('github', 'home', '.cache', 'x'), abs('home', 'runner', 'work', 'x'), abs('ms-playwright', 'webkit-1', 'x'), abs('tmp', 'a b')]) {
    assert.ok(cleanString(`at ${p}:1`, null).startsWith('at <path>'), p);
  }
  assert.equal(cleanString("import '/lib/substance/radio/radio.js' from /components/button", null), "import '/lib/substance/radio/radio.js' from /components/button");
  assert.equal(cleanString('x'.repeat(9000), null).length, 8000);
  // A Windows path is one; escaped CSS text in a stylesheet diff (seen in a CI report) is not.
  assert.equal(cleanString(`at ${['C:', 'Users', 'someone', 'x.js'].join('\\')}:1`, null), 'at <path>');
  assert.equal(cleanString(':host::before{background:currentColor;content:\\"\\";height:100%}', null), ':host::before{background:currentColor;content:\\"\\";height:100%}');
  // Not a drive: a letter inside a word (only the word-start rule tells), a letter followed by a quote (only the path
  // character rule tells).
  const inWord = ['url(image:', 'icon)'].join('\\');
  assert.equal(cleanString(inWord, null), inWord);
  const quoted = ['{a:', '"b', '"}'].join('\\');
  assert.equal(cleanString(quoted, null), quoted);
  // The upstream runner's per-session query is dropped.
  assert.equal(cleanString('<x>/fab/fab_test.ts?wtr-session-id=sptwfLJXjxJjk3J4m72Ap', null), '<x>/fab/fab_test.ts');
  // The job's own test server, on the loopback interface, by any port (built at run time).
  for (const host of [['local', 'host'].join(''), 'runner', [127, 0, 0, 1].join('.')]) {
    assert.equal(cleanString(`Failed to fetch ${['http', ''].join(':')}//${host}:4732/lib/x.js`, null), 'Failed to fetch <local-server>/lib/x.js', host);
  }
  for (const site of ['https://substance-harness.test/lib/substance/x.js', 'https://fonts.googleapis.com/css2', 'http://127.example/x']) {
    assert.equal(cleanString(site, null), site);
  }
});

test('the report is withheld when anything of the runner, a credential or a privacy finding is left, or it is not one readable report', async () => {
  const { root, done } = scratchRoot();
  const out = path.join(root, '.airig/ci/failure-report');
  const withheld = async (message, why, extraEnv = {}) => {
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root, { message }));
    const r = await stage(root, 'product', out, { env: { ...env(root), ...extraEnv } });
    assert.equal(r.status, 'withheld', message);
    assert.ok(r.why.includes(why), `${why}: ${r.why}`);
    assert.equal(existsSync(out), false, 'nothing staged');
  };
  try {
    // A runner directory the path rules do not know (here the temporary directory, set to one outside them).
    const odd = ['', 'srv', path.basename(root)].join('/');
    await withheld(`Error: open ${odd}/x`, 'runner directory', { RUNNER_TEMP: odd });
    const secret = `s3cr3t-${path.basename(root)}`;
    await withheld(`Error: ${secret}`, 'credential value', { NODE_AUTH_TOKEN: secret });
    await withheld(`Error: ${['gh', 'p_'].join('')}${'A1'.repeat(18)}`, 'credential shape');
    await withheld(`Error: mail ${['jane', 'doe'].join('.')}@${['gmail', 'com'].join('.')}`, 'privacy email');
    await withheld(`Error: ${[192, 168, 1, 20].join('.')}`, 'privacy private-endpoint');
    // The pinned Gitleaks runs on the staged bytes: a credential only it knows is withheld.
    const leak = `Error: key ${gitleaksOnly()}`;
    assert.deepEqual(residue(leak, {}), []);
    await withheld(leak, 'secret finding');
    // A short value under a credential name, or a long one under another name, is not a credential.
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root, { message: 'Error: webkit chromium' }));
    assert.equal((await stage(root, 'product', out, { env: { ...env(root), GITHUB_TOKEN_KIND: 'webkit', ENGINE: 'chromium' } })).status, 'staged');
    // Not one readable report.
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    assert.deepEqual(await stage(root, 'product', out, { env: env(root) }), { status: 'none' });
    put(root, 'product', '{');
    assert.deepEqual(await stage(root, 'product', out, { env: env(root) }), { status: 'withheld', why: ['unreadable report'] });
    put(root, 'product', playwrightReport(root), 'run-b');
    assert.deepEqual(await stage(root, 'product', out, { env: env(root) }), { status: 'withheld', why: ['more than one report'] });
    assert.deepEqual(await stage(root, 'other', out, { env: env(root) }), { status: 'withheld', why: ['usage'] });
    // A report staged earlier does not survive a withheld one.
    rmSync(path.join(root, '.airig/product'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root));
    assert.equal((await stage(root, 'product', out, { env: env(root) })).status, 'staged');
    put(root, 'product', '{');
    assert.equal((await stage(root, 'product', out, { env: env(root) })).status, 'withheld');
    assert.equal(existsSync(out), false);
  } finally { done(); }
  assert.deepEqual(residue('plain text', { dirs: ['/'], env: {} }), [], 'a one-character directory is ignored');
});

// A value the JSON serialization escapes, or one spelled in an encoding or split across titles, is checked as itself: the
// values and paths are generated at run time, and each case first stages a clean report that the withheld run removes.
test('an escaped, encoded or split runner path or credential is withheld and clears an earlier report', async () => {
  const { root, done } = scratchRoot();
  const out = path.join(root, '.airig/ci/failure-report');
  const rand = () => [...randomBytes(12)].map(b => ALNUM[b % ALNUM.length]).join('');
  const withheld = async (label, report, why, extraEnv = {}) => {
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root));
    assert.equal((await stage(root, 'product', out, { env: env(root) })).status, 'staged', `${label}: the clean report stages`);
    put(root, 'product', report);
    const r = await stage(root, 'product', out, { env: { ...env(root), ...extraEnv } });
    assert.equal(r.status, 'withheld', label);
    assert.ok(r.why.includes(why), `${label}: ${why}: ${r.why}`);
    assert.equal(existsSync(out), false, `${label}: the earlier report is gone`);
  };
  const message = m => playwrightReport(root, { message: m });
  // Split across the describe title and the test title.
  const titled = (describe, title) => {
    const r = playwrightReport(root);
    r.suites[0].suites[0].title = describe;
    r.suites[0].suites[0].specs[0].title = title;
    return r;
  };
  try {
    // B1: credential values that JSON escapes (quote, backslash, escaped whitespace).
    for (const [label, value] of [['quote', `p"w${rand()}`], ['backslash', `p\\w${rand()}`], ['newline', `p\nw${rand()}`], ['tab', `p\tw${rand()}`]]) {
      assert.notEqual(JSON.stringify(value), `"${value}"`, `${label}: serialization escapes the value`);
      await withheld(`credential with a ${label}`, message(`Error: got ${value} here`), 'credential value', { NPM_TOKEN: value });
    }
    const half = rand();
    const split = `${half}${rand()}`;
    await withheld('a credential value split across titles', titled(split.slice(0, 12), split.slice(12)), 'credential value', { NPM_TOKEN: split });
    // B2: a runner path spelled in an encoding, here the CI container's workspace namespace.
    const container = ['', ['_', '_w'].join(''), rand()].join('/');
    const spellings = [
      ['\\u escapes', container.split('/').join('\\u002f')],
      ['% escapes', container.split('/').join('%2F')],
      ['entity escapes', container.split('/').join('&#x2f;')],
      ['an invisible character', container.replace('_w', `_${String.fromCharCode(0x200b)}w`)],
      ['fullwidth solidi', container.split('/').join(String.fromCharCode(0xff0f))],
      ['division slashes (no compatibility form)', container.split('/').join(String.fromCharCode(0x2215))],
      ['a nested encoding within the bound', container.split('/').join('%25252F')],
    ];
    for (const [label, spelled] of spellings) {
      await withheld(`a runner path in ${label}`, message(`Error: open ${spelled}/x`), 'runner directory', { RUNNER_WORKSPACE: container });
      await withheld(`a container path in ${label}, no variable naming it`, message(`Error: open ${spelled}/x`), 'runner directory');
    }
    const odd = ['', 'srv', rand()].join('/');
    await withheld('a runner directory the path rules do not know, % encoded', message(`Error: open ${odd.split('/').join('%2f')}`), 'runner directory', { RUNNER_TEMP: odd });
    // B2: credential prefixes, encoded or split across titles.
    const ghp = ['gh', 'p_'].join('');
    const body = 'A1'.repeat(18);
    await withheld('a credential prefix with a \\u escape', message(`Error: ${ghp.replace('p', '\\u0070')}${body}`), 'credential shape');
    await withheld('a credential prefix with a % escape', message(`Error: ${ghp.replace('_', '%5F')}${body}`), 'credential shape');
    await withheld('a credential split across titles', titled(ghp, body), 'credential shape');
    const fullwidth = [...ghp].map(c => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).join('');
    await withheld('a credential prefix in fullwidth letters', message(`Error: ${fullwidth}${body}`), 'credential shape');
    // A prefix after an ordinary title, glued to a word, or decoded right after a letter.
    const token = `${ghp}${rand()}${rand()}${rand()}`;
    const nested = (...titles) => {
      const r = playwrightReport(root);
      const suite = r.suites[0].suites[0];
      suite.title = titles[0];
      suite.suites = [{ title: titles[1], file: suite.file, line: 10, column: 3, specs: suite.specs }];
      suite.specs = [];
      suite.suites[0].specs[0].title = titles[2];
      return r;
    };
    await withheld('a credential split across the second and third titles', nested('see', token.slice(0, 14), token.slice(14)), 'credential shape');
    await withheld('a credential split across titles, glued to a word', titled(`x${token.slice(0, 14)}`, token.slice(14)), 'credential shape');
    await withheld('a credential prefix glued to a letter', message(`Error: x${token}`), 'credential shape');
    await withheld('a decoded credential prefix glued to a letter', message(`Error: x${ghp.replace('p', '\\u0070')}${body}`), 'credential shape');
    // JSON's escapes, undone faithfully in one pass: an escaped backslash before u or x and hex digits, and escaped
    // whitespace inside a JSON string in a message, also nested.
    assert.ok(decodedForms('a\\\\u0041b').includes('a\\u0041b'), 'an escaped backslash is not read as the start of \\u');
    for (const [label, value] of [['a \\u and four hex digits', `pw\\u0041${rand()}`], ['a \\x and two hex digits', `pw\\x41${rand()}`]]) {
      await withheld(`a credential with ${label}, its backslash escaped`, message(`Error: Received string: ${JSON.stringify(value)}`), 'credential value', { NPM_TOKEN: value });
    }
    // A value that needs JSON escaping and also holds a % or entity run: checked between the escape and the next step.
    for (const [label, value] of [['a quote and %20', `pa"ss%20${rand()}`], ['a backslash and %41', `pa\\ss%41${rand()}`],
      ['a quote and &amp;', `pa"ss&amp;${rand()}`], ['a newline and %2B', `pa\nss%2B${rand()}`]]) {
      await withheld(`a credential with ${label} in a received string`, message(`Error: Received string: ${JSON.stringify(value)}`), 'credential value', { NPM_TOKEN: value });
    }
    // Only the escapes JavaScript and JSON spell, in lower case.
    assert.deepEqual(decodedForms('\\N \\B \\X41'), ['\\N \\B \\X41']);
    assert.ok(decodedForms('\\u00E9').includes('\u00e9'), 'hex digits in either case');
    assert.ok(decodedForms('pa&nbsp;ss').includes('pa\u00a0ss'), '&nbsp;, as the HTML serializer writes U+00A0');
    for (const [label, ws] of [['newline', '\n'], ['tab', '\t'], ['carriage return', '\r']]) {
      const value = `pw${ws}${rand()}`;
      await withheld(`a credential with a ${label} in a JSON string`, message(`Error: ${JSON.stringify(value)}`), 'credential value', { NPM_TOKEN: value });
      await withheld(`a credential with a ${label} in a nested JSON string`, message(`Error: ${JSON.stringify({ detail: JSON.stringify(value) })}`), 'credential value', { NPM_TOKEN: value });
    }
    // Ambiguous or excessive decoding fails closed.
    let deep = '%41';
    for (let i = 0; i < MAX_DECODE; i += 1) deep = deep.replace('%', '%25');
    assert.equal(decodedForms(deep), null, 'nested past the bound');
    assert.equal(decodedForms(deep.replace('%25', '%')).at(-1), 'A', 'nested to the bound');
    await withheld('an encoding nested past the bound', message(`Error: ${deep}`), 'ambiguous encoding');
    await withheld('%-encoded bytes that are not UTF-8', message('Error: got %ff%fe'), 'ambiguous encoding');
    // Ordinary text that merely decodes still stages.
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    put(root, 'product', message('Error: expected 50% of 100%; a &amp; b; "quoted" \\ fine; caf%C3%A9'));
    assert.deepEqual(await stage(root, 'product', out, { env: env(root) }), { status: 'staged', counts: '2 tests, 1 not passing' });
    // So does text with escapes or long word runs: hashes, an integrity value, token names, a received string with escaped
    // whitespace and a pattern.
    const hash = createHash('sha256').update('substance').digest();
    const ordinary = [`Error: ${TOKEN} digest ${hash.toString('hex')}`, `integrity sha256-${hash.toString('base64')}`,
      '--md-sys-color-on-surface-variant containerShapeStartStart', 'Received string: "line one\\nline two\\tend"',
      'Expected pattern: /^\\d+\\u00e9\\b/'].join('\n');
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    put(root, 'product', message(ordinary));
    assert.deepEqual(await stage(root, 'product', out, { env: env(root) }), { status: 'staged', counts: '2 tests, 1 not passing' });
  } finally { done(); }
});

// The bound for a credential value: each single accidental layer, applied to the value alone, for each class of value.
// Written here independently of LAYERS; two or more stacked layers, base64 and splitting are out of scope.
test('a credential value under any one accidental layer is withheld and clears an earlier report, for every class of value', async () => {
  assert.deepEqual(Object.keys(LAYERS), ['raw', 'json', 'pretty-format', 'html', 'percent', 'nfkc']);
  const html = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  // The HTML serializer's escaping (the HTML standard's "escaping a string"): text mode & < > and U+00A0, attribute mode
  // & " and U+00A0 (newer engines also < >); never '.
  const serialize = (v, chars) => [...v].map(c => (chars.includes(c) ? { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\u00a0': '&nbsp;' }[c] : c)).join('');
  const layers = [
    ['as it is', v => v],
    ['a JSON string escape', v => JSON.stringify(v).slice(1, -1)],
    ['a pretty-format string escape', v => v.split('\\').join('\\\\').split('"').join('\\"')],
    ['HTML entities', v => v.replace(/[&<>"']/g, c => html[c])],
    ['HTML entities, quotes left', v => v.replace(/[&<>]/g, c => html[c])],
    ['percent-encoding of a component', v => encodeURIComponent(v)],
    ['percent-encoding of a URL', v => encodeURI(v)],
    ['the HTML serializer, text', v => serialize(v, '&<>\u00a0')],
    ['the HTML serializer, an attribute', v => serialize(v, '&"\u00a0')],
    ['the HTML serializer, an attribute with < and >', v => serialize(v, '&"<>\u00a0')],
    ['form encoding', v => [...new TextEncoder().encode(v)].map(b => (/[A-Za-z0-9*._-]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : b === 0x20 ? '+' : `%${b.toString(16).toUpperCase().padStart(2, '0')}`)).join('')],
    ['NFKC', v => v.normalize('NFKC')],
  ];
  const rand = () => [...randomBytes(12)].map(b => ALNUM[b % ALNUM.length]).join('');
  const classes = [
    ['letters and digits', ''], ['a quote', '"'], ['a backslash', '\\'], ['an apostrophe', "'"], ['a newline', '\n'], ['a tab', '\t'],
    ['a control character', '\u0008'], ['a space', ' '], ['a no-break space', '\u00a0'], ['a micro sign', '\u00b5'], ['a superscript two', '\u00b2'],
    ['a vulgar half', '\u00bd'], ['a soft hyphen', '\u00ad'], ['a zero-width space', '\u200b'], ['a decomposed letter', 'e\u0301'],
    ['an emoji with a joiner', '\u{1f469}\u200d\u{1f4bb}'], ['a % run', '%20'], ['an entity', '&amp;'], ['a less-than sign', '<'],
    ['a quote and an ampersand', '"&'], ['a slash and a space', '/ '], ['a quote and a micro sign', '"\u00b5'], ['a quote and a zero-width space', '"\u200b'], ['a % run and a less-than sign', '%20<'],
    ['a quote, an apostrophe and a micro sign', '"\'\u00b5'], ['a quote, an apostrophe and a backslash escape', '"\'\\n'], ['a no-break space and an ampersand', '\u00a0&'],
    ['a space and a plus', ' +'], ['a quote, a less-than sign and a no-break space', '"<\u00a0'],
  ];
  const { root, done } = scratchRoot();
  const out = path.join(root, '.airig/ci/failure-report');
  const clean = async () => ({ findings: [], version: 'test', excluded: 0 });
  try {
    for (const [what, chars] of classes) {
      const value = `pa${chars}ss${rand()}`;
      for (const [layer, print] of layers) {
        const label = `${what}, ${layer}`;
        // Looked for as itself, not only through the report's decoding (projected as a staged message is).
        assert.ok(credentialSpellings(value).includes(print(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, ' ')), `${label}: a spelling`);
        rmSync(path.join(root, '.airig'), { recursive: true, force: true });
        put(root, 'product', playwrightReport(root, { message: `Error: expect(received).toBe(expected)\n\nReceived string: "${print(value)}"` }));
        assert.equal((await stage(root, 'product', out, { env: env(root), scanner: clean })).status, 'staged', `${label}: stages without the credential`);
        const r = await stage(root, 'product', out, { env: { ...env(root), NPM_TOKEN: value }, scanner: clean });
        assert.equal(r.status, 'withheld', label);
        assert.ok(r.why.includes('credential value'), `${label}: ${r.why}`);
        assert.equal(existsSync(out), false, `${label}: the earlier report is gone`);
      }
    }
    // Matched against the message's normalized form too, also where the decoding gives up (a byte run that is not
    // UTF-8): the value printed in full-width letters.
    const value = `password${rand()}`;
    const wide = [...value].map(c => String.fromCodePoint(c.codePointAt(0) + 0xfee0)).join('');
    rmSync(path.join(root, '.airig'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root, { message: `Error: Received string: "${wide}" %C3` }));
    const r = await stage(root, 'product', out, { env: { ...env(root), NPM_TOKEN: value }, scanner: clean });
    assert.ok(r.status === 'withheld' && r.why.includes('credential value'), `full-width letters: ${r.why}`);
  } finally { done(); }
  // Spellings are projected as a staged message is: a control character becomes a space.
  assert.ok(credentialSpellings('pw\u0008abcdefgh').includes('pw abcdefgh'));
});

// The scan must complete over exactly the staged bytes and find nothing; any other outcome withholds the report.
test('the secret scan fails closed: unavailable, incomplete, a finding, or changed bytes withhold the report', async () => {
  const { root, done } = scratchRoot();
  const ok = { version: '8.30.1', findings: [], excluded: 0 };
  try {
    assert.equal(await secretFinding(root, 'clean', async () => ok), null);
    assert.equal(await secretFinding(root, 'clean', async () => { throw new Error('no binary'); }), 'secret scan unavailable');
    assert.equal(await secretFinding(root, 'clean', async () => ({ ...ok, excluded: 1 })), 'secret scan incomplete');
    assert.equal(await secretFinding(root, 'clean', async () => ({ ...ok, version: undefined })), 'secret scan incomplete');
    assert.equal(await secretFinding(root, 'clean', async () => null), 'secret scan incomplete');
    assert.equal(await secretFinding(root, 'clean', async () => ({ ...ok, findings: [{ rule: 'x' }] })), 'secret finding');
    assert.equal(await secretFinding(root, 'clean', async ({ target }) => { writeFileSync(path.join(target, 'report-1.txt'), 'other'); return ok; }), 'secret scan changed the bytes');
    assert.equal(await secretFinding(root, 'clean', async ({ target }) => { writeFileSync(path.join(target, 'more.txt'), ''); return ok; }), 'secret scan changed the bytes');
    // The scanner sees one .txt file holding exactly the text; the private copy is removed afterwards.
    let seen;
    await secretFinding(root, 'the text', async ({ target }) => { seen = [readdirSync(target), readFileSync(path.join(target, 'report-1.txt'), 'utf8')]; return ok; });
    assert.deepEqual(seen, [['report-1.txt'], 'the text']);
    assert.deepEqual(readdirSync(path.join(root, '.airig/ci')), []);
    put(root, 'product', playwrightReport(root));
    const out = path.join(root, '.airig/ci/failure-report');
    assert.deepEqual(await stage(root, 'product', out, { env: env(root), scanner: async () => { throw new Error('x'); } }), { status: 'withheld', why: ['secret scan unavailable'] });
    assert.equal(existsSync(out), false);
  } finally { done(); }
});

test('the upstream outcomes are staged field by field', async () => {
  const { root, done } = scratchRoot();
  try {
    put(root, 'upstream', [
      { file: 'switch/switch_test.ts', engine: 'webkit', title: 'md-switch > toggles', status: 'failed', reason: `Error: at ${root}/node_modules/x.js`, extra: root },
      { file: 'radio/radio_test.ts', engine: 'chromium', title: '(session did not finish)', status: 'error', reason: 'TIMEOUT' },
      { file: 'radio/radio_test.ts', engine: 'firefox', title: 'md-radio > checks', status: 'passed' },
    ]);
    const out = path.join(root, '.airig/ci/failure-report');
    assert.deepEqual(await stage(root, 'upstream', out, { env: env(root) }), { status: 'staged', counts: '3 results, 2 not passing' });
    const r = JSON.parse(readFileSync(path.join(out, 'upstream-report.json'), 'utf8'));
    assert.deepEqual(r, { format: 'substance-failure-report/1', kind: 'upstream', results: [
      { file: 'switch/switch_test.ts', engine: 'webkit', title: 'md-switch > toggles', status: 'failed', reason: 'Error: at <repo>/node_modules/x.js' },
      { file: 'radio/radio_test.ts', engine: 'chromium', title: '(session did not finish)', status: 'error', reason: 'TIMEOUT' },
      { file: 'radio/radio_test.ts', engine: 'firefox', title: 'md-radio > checks', status: 'passed' }] });
  } finally { done(); }
});

// The command line, in a scratch checkout holding the script, the privacy rules and the pinned Gitleaks it uses (with the
// installed binary: run `node scripts/security/gitleaks.mjs install` once).
test('the command line: ready=true only when staged, exit 1 when withheld or misused, nothing printed but fixed lines', () => {
  const { root, done } = scratchRoot();
  try {
    for (const f of ['scripts/ci/failure-report.mjs', 'scripts/security/privacy.mjs', 'security/policy.json', 'scripts/security/gitleaks.mjs',
      'security/gitleaks-checksums.json', '.airig/tools/gitleaks']) cpSync(path.join(repo, f), path.join(root, f), { recursive: true });
    const output = path.join(root, 'github-output');
    const cli = (args, extra = {}) => {
      writeFileSync(output, '');
      const r = spawnSync(process.execPath, [path.join(root, 'scripts/ci/failure-report.mjs'), ...args],
        { cwd: root, encoding: 'utf8', env: { ...process.env, ...env(root), GITHUB_OUTPUT: output, ...extra } });
      return { ...r, ready: readFileSync(output, 'utf8') };
    };
    let r = cli(['product', '.airig/ci/failure-report']);
    assert.deepEqual([r.status, r.stdout, r.ready], [0, 'failure-report: no report to share (the job stopped before its tests wrote one)\n', '']);
    put(root, 'product', playwrightReport(root));
    r = cli(['product', '.airig/ci/failure-report']);
    assert.deepEqual([r.status, r.stdout, r.ready], [0, 'failure-report: staged the sanitized product report (2 tests, 1 not passing)\n', 'ready=true\n']);
    const secret = `s3cr3t-${path.basename(root)}`;
    rmSync(path.join(root, '.airig/product'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root, { message: `Error: ${secret}` }));
    r = cli(['product', '.airig/ci/failure-report'], { NPM_TOKEN: secret });
    assert.deepEqual([r.status, r.stdout, r.ready], [1, 'failure-report: withheld (credential value); nothing is uploaded\n', '']);
    assert.ok(!r.stdout.includes(secret) && !r.stdout.includes(root));
    const leak = gitleaksOnly();
    rmSync(path.join(root, '.airig/product'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root, { message: `Error: ${leak}` }));
    r = cli(['product', '.airig/ci/failure-report']);
    assert.deepEqual([r.status, r.stdout, r.ready], [1, 'failure-report: withheld (secret finding); nothing is uploaded\n', '']);
    assert.ok(!r.stdout.includes(leak) && !r.stderr.includes(leak));
    assert.equal(existsSync(path.join(root, '.airig/ci/failure-report')), false);
    // Without the scanner binary nothing is staged.
    rmSync(path.join(root, '.airig/tools'), { recursive: true, force: true });
    rmSync(path.join(root, '.airig/product'), { recursive: true, force: true });
    put(root, 'product', playwrightReport(root));
    r = cli(['product', '.airig/ci/failure-report']);
    assert.deepEqual([r.status, r.stdout, r.ready], [1, 'failure-report: withheld (secret scan unavailable); nothing is uploaded\n', '']);
    for (const args of [['product', 'out'], ['product', '.airig/ci'], ['product', '.airig/ci/../../x'], ['nope', '.airig/ci/x'], ['product'], ['product', '.airig/ci/x', 'more']]) {
      r = cli(args);
      assert.deepEqual([r.status, r.ready], [1, ''], args.join(' '));
      assert.match(r.stdout, /^failure-report: usage: /);
    }
  } finally { done(); }
});
