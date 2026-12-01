// Vendors the upstream library's own test files: @material/web 2.5.0's non-labs `*_test.ts` files and the `testing/`
// helpers they run with, copied byte for byte from the upstream repository at one pinned commit, under
// tests/upstream/material-web-2.5.0/ (same layout as upstream), hash-pinned by tests/upstream/material-web-2.5.0.lock.json.
//
//   node scripts/vendor/material-web.mjs verify          offline: the vendored tree matches the lock exactly (default)
//   node scripts/vendor/material-web.mjs fetch --check   download the commit and compare it with the lock and the tree
//   node scripts/vendor/material-web.mjs fetch           download the commit and rewrite the tree and the lock from it
//
// The source is always the commit's archive, addressed by its full SHA (codeload), never by a branch or tag name; the
// archive must also name that commit (its pax global header). What is vendored:
//   - tests: every `*_test.ts` at the commit outside `labs/` (the list is committed in the lock);
//   - support: every top-level `testing/*.ts` helper, plus any other file under `testing/` that the tests reach through
//     relative imports (followed transitively). Imports outside `testing/` are the library under test and are not vendored.
// Files are never edited: the lock pins each file's SHA-256 (`sha256:<hex>`, keyed by its path inside the suite) and records
// which files have no upstream licence header.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

export const REPOSITORY = 'material-components/material-web';
export const TAG = 'v2.5.0'; // a label for readers only; never used to fetch
export const COMMIT = 'b4de401eb665ec63474f39319a4ba8f2145974cc';
export const SUITE = 'tests/upstream/material-web-2.5.0';
export const LOCK = 'tests/upstream/material-web-2.5.0.lock.json';
// Every vendored file that carries a licence header carries exactly this one (any year).
export const HEADER = /^\/\*\*\n \* @license\n \* Copyright \d{4} Google LLC\n \* SPDX-License-Identifier: Apache-2\.0\n \*\/\n/;
const SHA1 = /^[0-9a-f]{40}$/;
const SHA256 = /^sha256:[0-9a-f]{64}$/; // the lock's digest form: algorithm-prefixed lowercase hex
const MAX_ARCHIVE = 64 * 1024 * 1024;
const MAX_TAR = 256 * 1024 * 1024;
const MAX_FILE = 1024 * 1024;

/** The commit's source archive. Only a full 40-hex commit SHA is accepted, so a branch or tag can never be fetched. */
export function archiveUrl(commit) {
  if (typeof commit !== 'string' || !SHA1.test(commit)) throw new Error('commit must be a full 40-hex SHA');
  return `https://codeload.github.com/${REPOSITORY}/tar.gz/${commit}`;
}

export const sha256 = bytes => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const isTest = p => p.endsWith('_test.ts');
const isLabs = p => p === 'labs' || p.startsWith('labs/');
const sorted = list => [...list].sort();
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function octal(block, start, length) {
  const text = block.subarray(start, start + length).toString('latin1').replace(/[\0 ]+$/, '').replace(/^ +/, '');
  if (!/^[0-7]+$/.test(text)) throw new Error('archive: bad numeric field');
  return Number.parseInt(text, 8);
}
const field = (block, start, length) => {
  const raw = block.subarray(start, start + length);
  const end = raw.indexOf(0);
  return raw.subarray(0, end === -1 ? raw.length : end).toString('utf8');
};
function pax(data) {
  const records = {};
  let i = 0;
  while (i < data.length) {
    const space = data.indexOf(0x20, i);
    if (space === -1) throw new Error('archive: bad pax record');
    const length = Number(data.subarray(i, space).toString('latin1'));
    if (!Number.isSafeInteger(length) || length <= space - i || i + length > data.length || data[i + length - 1] !== 0x0a) {
      throw new Error('archive: bad pax record');
    }
    const record = data.subarray(space + 1, i + length - 1).toString('utf8');
    const eq = record.indexOf('=');
    if (eq <= 0) throw new Error('archive: bad pax record');
    records[record.slice(0, eq)] = record.slice(eq + 1);
    i += length;
  }
  return records;
}

/** Reads a ustar/pax archive: { global (pax global records), entries: Map(path -> { type, data }) }. */
export function readTar(tar) {
  const global = {};
  const entries = new Map();
  let next = {};
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const block = tar.subarray(offset, offset + 512);
    if (block.every(b => b === 0)) return { global, entries };
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 0x20 : block[i];
    if (octal(block, 148, 8) !== sum) throw new Error('archive: header checksum mismatch');
    if (block.subarray(257, 262).toString('latin1') !== 'ustar') throw new Error('archive: not a ustar archive');
    const size = octal(block, 124, 12);
    const type = String.fromCharCode(block[156] || 0x30);
    const start = offset + 512;
    if (start + size > tar.length) throw new Error('archive: truncated');
    const data = tar.subarray(start, start + size);
    offset = start + Math.ceil(size / 512) * 512;
    if (type === 'g') { Object.assign(global, pax(data)); continue; }
    if (type === 'x') { next = pax(data); continue; }
    const prefix = field(block, 345, 155);
    const name = next.path ?? (prefix ? `${prefix}/${field(block, 0, 100)}` : field(block, 0, 100));
    next = {};
    if (!name || name.startsWith('/') || name.split('/').some(s => s === '..' || s === '.')) throw new Error('archive: unsafe entry path');
    const key = name.replace(/\/$/, '');
    if (entries.has(key)) throw new Error('archive: duplicate entry');
    entries.set(key, { type, data });
  }
  throw new Error('archive: missing end-of-archive marker');
}

/** The relative module specifiers a TypeScript source imports or re-exports (static forms only). */
export function relativeImports(source) {
  const found = [];
  for (const m of source.matchAll(/(?:^|[\s;])(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/g)) found.push(m[1]);
  return found;
}
/** A relative `.js` specifier from `from` resolved to the repository-relative `.ts` source path, or null if outside. */
export function resolveSource(from, specifier) {
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
  if (target.startsWith('../') || target.startsWith('/')) return null;
  return target.replace(/\.js$/, '.ts');
}
/**
 * The files under testing/ reached from `tests` through relative imports, transitively: { closure, unresolved }.
 * `read(path)` returns the source text, or null when the file is not available; an unavailable file or a specifier that
 * leaves the repository is listed in `unresolved`.
 */
export function testingClosure(tests, read) {
  const seen = new Set();
  const unresolved = new Set();
  const queue = [...tests];
  while (queue.length) {
    const file = queue.shift();
    const text = read(file);
    if (text === null) { unresolved.add(file); continue; }
    for (const spec of relativeImports(text)) {
      const target = resolveSource(file, spec);
      if (target === null) { unresolved.add(`${file} -> ${spec}`); continue; }
      if (!target.startsWith('testing/') || seen.has(target) || tests.includes(target)) continue;
      seen.add(target);
      queue.push(target);
    }
  }
  return { closure: sorted(seen), unresolved: sorted(unresolved) };
}

/** Selects the vendored files from a gzipped commit archive: { lock, files: Map(path -> bytes) }. */
export function buildFromArchive(gz, commit = COMMIT) {
  const url = archiveUrl(commit);
  const tar = gunzipSync(gz, { maxOutputLength: MAX_TAR });
  const { global, entries } = readTar(tar);
  if (global.comment !== commit) throw new Error('archive: does not name the pinned commit');
  const top = `${REPOSITORY.split('/')[1]}-${commit}`;
  const regular = new Map();
  for (const [name, entry] of entries) {
    if (name === top) continue;
    if (!name.startsWith(`${top}/`)) throw new Error('archive: entry outside the commit directory');
    if (entry.type === '0') regular.set(name.slice(top.length + 1), entry.data);
  }
  const all = sorted([...entries.keys()].filter(n => n.startsWith(`${top}/`)).map(n => n.slice(top.length + 1)));
  const tests = all.filter(p => isTest(p) && !isLabs(p));
  for (const p of tests) if (!regular.has(p)) throw new Error(`archive: ${p} is not a regular file`);
  const read = p => (regular.has(p) ? regular.get(p).toString('utf8') : null);
  const { closure, unresolved } = testingClosure(tests, read);
  if (unresolved.length) throw new Error(`archive: unresolved test imports: ${unresolved.join(', ')}`);
  const helpers = all.filter(p => /^testing\/[^/]+\.ts$/.test(p) && !isTest(p));
  const support = sorted(new Set([...helpers, ...closure]));
  for (const p of support) if (!regular.has(p)) throw new Error(`archive: ${p} is not a regular file`);
  const files = new Map();
  for (const p of sorted([...tests, ...support])) {
    if (regular.get(p).length > MAX_FILE) throw new Error(`archive: ${p} is too large`);
    files.set(p, Buffer.from(regular.get(p)));
  }
  const lock = {
    description: 'The upstream library\'s own tests, vendored unmodified. Generated by scripts/vendor/material-web.mjs; do not edit.',
    repository: `https://github.com/${REPOSITORY}`,
    tag: TAG,
    commit,
    archive: url,
    license: 'Apache-2.0',
    suite: SUITE,
    tests,
    support,
    headerless: [...files].filter(([, b]) => !HEADER.test(b.toString('utf8'))).map(([p]) => p),
    files: Object.fromEntries([...files].map(([p, b]) => [p, sha256(b)])),
  };
  return { lock, files };
}

export const lockText = lock => `${JSON.stringify(lock, null, 2)}\n`;

/** Problems with the lock itself (shape and internal consistency). */
export function lockProblems(lock) {
  const problems = [];
  if (!lock || typeof lock !== 'object') return ['lock: not an object'];
  if (lock.commit !== COMMIT) problems.push('lock: commit is not the pinned commit');
  try { if (lock.archive !== archiveUrl(lock.commit)) problems.push('lock: archive is not addressed by the commit SHA'); } catch {
    problems.push('lock: commit is not a full SHA');
  }
  if (lock.suite !== SUITE) problems.push('lock: suite is not the vendored directory');
  for (const key of ['tests', 'support', 'headerless']) {
    const list = lock[key];
    if (!Array.isArray(list) || !list.every(p => typeof p === 'string')) { problems.push(`lock: ${key} is not a list of paths`); continue; }
    if (!sameList(list, [...new Set(sorted(list))])) problems.push(`lock: ${key} is not sorted and unique`);
    for (const p of list) {
      if (p.startsWith('/') || p.split('/').some(s => s === '..' || s === '.' || s === '')) problems.push(`lock: unsafe path ${p}`);
    }
  }
  if (problems.length) return problems;
  if (!lock.files || typeof lock.files !== 'object' || Array.isArray(lock.files)) return [...problems, 'lock: files is not a map'];
  for (const p of lock.tests) if (!isTest(p) || isLabs(p)) problems.push(`lock: ${p} is not a non-labs test file`);
  for (const p of lock.support) if (isTest(p) || !p.startsWith('testing/') || !p.endsWith('.ts')) problems.push(`lock: ${p} is not a testing helper`);
  for (const p of lock.tests) if (lock.support.includes(p)) problems.push(`lock: ${p} is listed twice`);
  const listed = sorted([...lock.tests, ...lock.support]);
  if (!sameList(sorted(Object.keys(lock.files)), listed)) problems.push('lock: files are not exactly the tests and the support files');
  for (const [p, h] of Object.entries(lock.files)) if (typeof h !== 'string' || !SHA256.test(h)) problems.push(`lock: ${p} has no SHA-256`);
  // Own keys only: an inherited name such as `constructor` or `__proto__` is never a vendored file.
  for (const p of lock.headerless) if (!Object.hasOwn(lock.files, p)) problems.push(`lock: headerless ${p} is not vendored`);
  return problems;
}

function walk(dir, rel, out, problems) {
  for (const name of readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    const r = rel ? `${rel}/${name}` : name;
    const st = lstatSync(abs);
    if (st.isDirectory()) walk(abs, r, out, problems);
    else if (st.isFile()) out.push(r);
    else problems.push(`tree: ${r} is not a regular file or directory`);
  }
}

/** Every problem with the vendored tree under `root` against `lock`; [] when it matches exactly. Never touches the network. */
export function verifyTree(root, lock) {
  const problems = lockProblems(lock);
  if (problems.length) return problems;
  const dir = path.join(root, SUITE);
  let st;
  try { st = lstatSync(dir); } catch { return [`tree: ${SUITE} is missing`]; }
  if (!st.isDirectory()) return [`tree: ${SUITE} is not a directory`];
  const present = [];
  walk(dir, '', present, problems);
  const expected = Object.keys(lock.files);
  for (const p of present) if (!Object.hasOwn(lock.files, p)) problems.push(`tree: ${p} is not in the lock`);
  const bytes = new Map();
  for (const p of sorted(expected)) {
    if (!present.includes(p)) { problems.push(`tree: ${p} is missing`); continue; }
    const b = readFileSync(path.join(dir, p));
    bytes.set(p, b);
    if (sha256(b) !== lock.files[p]) problems.push(`tree: ${p} does not match its SHA-256`);
  }
  for (const [p, b] of bytes) {
    const headed = HEADER.test(b.toString('utf8'));
    if (headed && lock.headerless.includes(p)) problems.push(`tree: ${p} has a header but the lock says it has none`);
    if (!headed && !lock.headerless.includes(p)) problems.push(`tree: ${p} lacks the upstream licence header`);
  }
  const read = p => (bytes.has(p) ? bytes.get(p).toString('utf8') : null);
  // The support set must be closed under the tests' imports into testing/ (a missing helper is reported once, here).
  const { closure, unresolved } = testingClosure(lock.tests.filter(p => bytes.has(p)), read);
  for (const p of closure) if (!lock.support.includes(p)) problems.push(`tree: ${p} is imported by the tests but not vendored`);
  for (const u of unresolved) if (u.includes(' -> ')) problems.push(`tree: unresolved import ${u}`);
  return problems;
}

export const readLock = root => JSON.parse(readFileSync(path.join(root, LOCK), 'utf8'));

async function download(url) {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(180_000) });
  if (res.status !== 200) throw new Error(`download: HTTP ${res.status}`);
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    total += chunk.length;
    if (total > MAX_ARCHIVE) throw new Error('download: archive too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Writes the vendored tree and the lock from a build, replacing the previous tree. */
export function writeVendored(root, { lock, files }) {
  const dir = path.join(root, SUITE);
  rmSync(dir, { recursive: true, force: true });
  for (const [p, b] of files) {
    mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    writeFileSync(path.join(dir, p), b);
  }
  writeFileSync(path.join(root, LOCK), lockText(lock));
}

async function main(argv) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const [mode = 'verify', ...rest] = argv;
  if (mode === 'verify' && rest.length === 0) {
    const problems = verifyTree(root, readLock(root));
    for (const p of problems) process.stderr.write(`vendor: ${p}\n`);
    if (problems.length) return 1;
    const lock = readLock(root);
    process.stdout.write(`vendor: ${Object.keys(lock.files).length} files match the lock (${lock.tests.length} tests, ${lock.support.length} support) at ${lock.commit}\n`);
    return 0;
  }
  if (mode === 'fetch' && (rest.length === 0 || (rest.length === 1 && rest[0] === '--check'))) {
    const built = buildFromArchive(await download(archiveUrl(COMMIT)), COMMIT);
    if (rest[0] === '--check') {
      const problems = [];
      let committed;
      try { committed = readLock(root); } catch { committed = null; }
      if (committed === null || lockText(committed) !== lockText(built.lock)) problems.push('the committed lock differs from the commit');
      problems.push(...verifyTree(root, built.lock));
      for (const p of problems) process.stderr.write(`vendor: ${p}\n`);
      if (problems.length) return 1;
      process.stdout.write(`vendor: the tree and the lock reproduce from ${archiveUrl(COMMIT)}\n`);
      return 0;
    }
    writeVendored(root, built);
    process.stdout.write(`vendor: wrote ${built.files.size} files (${built.lock.tests.length} tests, ${built.lock.support.length} support) and ${LOCK}\n`);
    return 0;
  }
  process.stderr.write('usage: node scripts/vendor/material-web.mjs [verify | fetch [--check]]\n');
  return 2;
}

if (import.meta.main) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => {
    process.stderr.write(`vendor: failed: ${e instanceof Error ? e.message : 'unexpected error'}\n`);
    process.exitCode = 1;
  });
}
