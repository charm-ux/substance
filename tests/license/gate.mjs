// The Apache-2.0 licence gate (spec section 5, items 1-3). Material Web 2.5.0 is Apache-2.0, so every file adapted from
// it carries a modification notice and keeps its upstream copyright line, and every file copied from it verbatim stays
// byte-identical to the hash its lock pins. The ledger, provenance.json, says which of the three every file is:
//
//   { "<repo-relative path>": "own" | "adapted" | "vendored", ... }   (keys in code-point order)
//
// Every file under packages/substance/src that Git does not ignore needs an entry (generated files such as the derived
// src/index.ts are ignored and need none), and every entry must name an existing, non-ignored regular file, so the
// ledger cannot rot. Results are reason codes, never file contents.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const SOURCE_DIR = 'packages/substance/src';
export const LEDGER = 'provenance.json';
export const LOCK_DIR = 'tests/upstream';
export const LICENCE_FILE = 'LICENSES/Apache-2.0.txt';
export const KINDS = ['own', 'adapted', 'vendored'];
export const ADAPTED_HEADER =
  'Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.';
// "Near the top": the notice and the upstream copyright line must both sit in a file's first lines, where Material's
// own licence header is (lines 1-5 of every upstream source file).
export const HEADER_LINES = 12;
// The Apache License 2.0 text exactly as @material/web 2.5.0 ships it (its LICENSE at tag v2.5.0, commit
// b4de401eb665ec63474f39319a4ba8f2145974cc), which is also this repository's LICENSE.
export const LICENCE_SHA256 = '295cdb4364b782931c914f5ca8c47fac87c732fa7e448b788a47aa5b25728212';

const UPSTREAM_COPYRIGHT = /^Copyright \d{4}(?:-\d{4})? Google LLC$/;
const LOCK_HASH = /^(?:sha256[:-])?([0-9a-f]{64})$/;

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Item 1: the licence copy exists and is the Apache-2.0 text, byte for byte.
export function checkLicenceText(root) {
  let bytes;
  try {
    if (!lstatSync(path.join(root, LICENCE_FILE)).isFile()) return [{ path: LICENCE_FILE, reason: 'licence-missing' }];
    bytes = readFileSync(path.join(root, LICENCE_FILE));
  } catch (error) {
    if (error.code === 'ENOENT') return [{ path: LICENCE_FILE, reason: 'licence-missing' }];
    throw error;
  }
  const text = bytes.toString('utf8');
  if (sha256(bytes) !== LICENCE_SHA256 || !/^\s+Apache License\n\s+Version 2\.0, January 2004\n/.test(text)) {
    return [{ path: LICENCE_FILE, reason: 'licence-not-apache-2.0' }];
  }
  return [];
}

// The non-ignored files Git sees under the given pathspecs (tracked and untracked), relative to root. Inherited GIT_*
// variables (a hook's GIT_DIR or alternate index) must not redirect the listing to another repository.
function listFiles(root, pathspecs) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const result = spawnSync('git', ['--literal-pathspecs', '-C', root, 'ls-files', '-z', '--cached', '--others',
    '--exclude-standard', '--', ...pathspecs], { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000,
    stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error || result.status !== 0) throw new Error('licence gate: git could not list the files');
  return new Set(result.stdout.split('\0').filter(Boolean));
}

function entryOf(root, rel) {
  try {
    const stat = lstatSync(path.join(root, rel));
    return stat.isFile() ? 'file' : 'other';
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return 'missing';
    throw error;
  }
}

const validPath = rel => typeof rel === 'string' && rel.length > 0 && !rel.includes('\\') && !rel.startsWith('/')
  && !/^[A-Za-z]:/.test(rel) && rel.split('/').every(part => part !== '' && part !== '.' && part !== '..');

// A line's text with its comment markers removed, so the notice may sit in any comment style.
function commentText(line) {
  return line.trim().replace(/^(?:\/\*\*?|\*|\/\/|<!--|#)\s?/, '').replace(/\s*(?:\*\/|-->)$/, '').trim();
}

// The vendored hashes, repo path -> sha256 hex, from every tests/upstream/*.lock.json. A lock is a path -> sha256 map,
// either the whole object or its "files" member; a key is repo-relative (tests/upstream/...) or relative to the
// lock's own directory, tests/upstream/<lock name>/.
function readLocks(root, problems) {
  const hashes = new Map();
  let names;
  try {
    names = readdirSync(path.join(root, LOCK_DIR)).filter(name => name.endsWith('.lock.json')).sort();
  } catch (error) {
    if (error.code === 'ENOENT') return { hashes, locks: 0 };
    throw error;
  }
  for (const name of names) {
    const rel = `${LOCK_DIR}/${name}`;
    let map;
    try {
      const parsed = JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
      map = parsed && typeof parsed.files === 'object' ? parsed.files : parsed;
    } catch {
      map = undefined;
    }
    const entries = map && typeof map === 'object' && !Array.isArray(map) ? Object.entries(map) : [];
    if (entries.length === 0 || !entries.every(([key, value]) => validPath(key) && LOCK_HASH.test(value))) {
      problems.push({ path: rel, reason: 'lock-malformed' });
      continue;
    }
    const base = `${LOCK_DIR}/${name.slice(0, -'.lock.json'.length)}/`;
    for (const [key, value] of entries) {
      hashes.set(key.startsWith(`${LOCK_DIR}/`) ? key : base + key, LOCK_HASH.exec(value)[1]);
    }
  }
  return { hashes, locks: names.length };
}

// Items 2-3 and the ledger's own integrity. Returns { problems: [{ path, reason }], summary }.
export function checkProvenance(root) {
  const problems = [];
  let ledger;
  try {
    ledger = JSON.parse(readFileSync(path.join(root, LEDGER), 'utf8'));
  } catch (error) {
    const reason = error.code === 'ENOENT' ? 'ledger-missing' : 'ledger-malformed';
    if (reason === 'ledger-malformed' && !(error instanceof SyntaxError)) throw error;
    return { problems: [{ path: LEDGER, reason }], summary: `licence: ${reason}` };
  }
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)) {
    return { problems: [{ path: LEDGER, reason: 'ledger-malformed' }], summary: 'licence: ledger-malformed' };
  }
  const keys = Object.keys(ledger);
  const sorted = [...keys].sort();
  if (keys.some((key, i) => key !== sorted[i])) problems.push({ path: LEDGER, reason: 'ledger-unsorted' });

  const valid = keys.filter(key => {
    if (!validPath(key)) problems.push({ path: key, reason: 'entry-bad-path' });
    else if (!KINDS.includes(ledger[key])) problems.push({ path: key, reason: 'entry-bad-kind' });
    else return true;
    return false;
  });
  const listed = listFiles(root, [SOURCE_DIR, ...valid]);
  const sources = [...listed].filter(rel => rel.startsWith(`${SOURCE_DIR}/`) && entryOf(root, rel) !== 'missing').sort();
  for (const rel of sources) {
    if (Object.hasOwn(ledger, rel)) continue; // checked with the entries below
    problems.push({ path: rel, reason: entryOf(root, rel) === 'file' ? 'missing-entry' : 'not-a-regular-file' });
  }

  const { hashes, locks } = readLocks(root, problems);
  const counts = { own: 0, adapted: 0, vendored: 0 };
  for (const rel of valid) {
    const kind = ledger[rel];
    const state = entryOf(root, rel);
    if (state === 'missing') { problems.push({ path: rel, reason: 'stale-entry' }); continue; }
    if (state !== 'file') { problems.push({ path: rel, reason: 'not-a-regular-file' }); continue; }
    if (!listed.has(rel)) { problems.push({ path: rel, reason: 'entry-ignored' }); continue; }
    counts[kind] += 1;
    const bytes = readFileSync(path.join(root, rel));
    if (kind === 'vendored') {
      if (!hashes.has(rel)) problems.push({ path: rel, reason: 'vendored-unlocked' });
      else if (sha256(bytes) !== hashes.get(rel)) problems.push({ path: rel, reason: 'vendored-hash-mismatch' });
      continue;
    }
    const top = bytes.toString('utf8').split(/\r?\n/).slice(0, HEADER_LINES).map(commentText);
    const notice = top.includes(ADAPTED_HEADER);
    if (kind === 'adapted') {
      if (!notice) problems.push({ path: rel, reason: 'missing-header' });
      if (!top.some(line => UPSTREAM_COPYRIGHT.test(line))) problems.push({ path: rel, reason: 'missing-upstream-copyright' });
    } else if (notice) {
      problems.push({ path: rel, reason: 'own-file-claims-adaptation' });
    }
  }

  const summary = sources.length === 0 && valid.length === 0
    ? `licence: no files under ${SOURCE_DIR} yet and an empty ledger; nothing to check (${locks} lock file(s))`
    : `licence: ${sources.length} file(s) under ${SOURCE_DIR}; ledger own ${counts.own}, adapted ${counts.adapted}, `
      + `vendored ${counts.vendored}; ${locks} lock file(s)`;
  return { problems, summary };
}
