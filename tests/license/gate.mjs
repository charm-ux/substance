// The Apache-2.0 licence gate (spec section 5, items 1-3). Material Web 2.5.0 is Apache-2.0, so every file adapted from
// it carries a modification notice and keeps its upstream copyright and SPDX lines, and every file copied from it
// verbatim stays byte-identical to the hash its lock pins. The ledger, provenance.json, says which of the three every
// file is (keys sorted):
//
//   "<repo-relative path>": "own"
//   "<repo-relative path>": "vendored"
//   "<repo-relative path>": { "kind": "adapted", "upstream": "<path inside @material/web 2.5.0>" }
//   "<repo-relative path>": { "kind": "adapted-catalog", "upstream": "catalog/<path>", "commit": "<pinned commit>",
//                             "copyright": "Copyright <year> Google LLC", "sha256": "<upstream file's hex SHA-256>" }
//
// The adapted-catalog kind is for the documentation site only (files under packages/docs/): it adapts the material-web
// repository's catalog (the material-web.dev site), which the published package does not contain, so the upstream file
// cannot be read here. The entry records the upstream path at the pinned commit, the upstream file's exact copyright
// line and its SHA-256; this gate requires that copyright line, the SPDX line and the modification notice in the file's
// first lines, offline. scripts/inventory/material-web-catalog.mjs --check verifies the recorded path, hash and copyright
// line against the pinned commit's source archive (it needs the network on a cold cache, so it is not part of the tests).
//
// Every file under packages/substance/src that Git does not ignore needs an entry (generated files such as the derived
// src/index.ts are ignored and need none), and every entry must name an existing, non-ignored regular file, so the
// ledger cannot rot. Results are reason codes, never file contents.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export const SOURCE_DIR = 'packages/substance/src';
export const LEDGER = 'provenance.json';
export const LOCK_DIR = 'tests/upstream';
export const LICENCE_FILE = 'LICENSES/Apache-2.0.txt';
export const UPSTREAM_PACKAGE = '@material/web';
export const UPSTREAM_VERSION = '2.5.0';
export const UPSTREAM_DIR = `node_modules/${UPSTREAM_PACKAGE}`;
// The adapted-catalog kind: the one commit its upstream paths name (material-web v2.5.0), the only files that may use it,
// and the licence line every such file carries.
export const CATALOG_COMMIT = 'b4de401eb665ec63474f39319a4ba8f2145974cc';
export const CATALOG_SCOPE = 'packages/docs/';
export const CATALOG_SPDX = 'SPDX-License-Identifier: Apache-2.0';
const CATALOG_COPYRIGHT = /^Copyright \d{4} Google LLC$/;
const CATALOG_KEYS = 'commit,copyright,kind,sha256,upstream';
export const ADAPTED_HEADER =
  'Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.';
// "Near the top": the notices must sit in a file's first lines, where Material's own licence header is (lines 1-5 of
// every upstream file). The upstream notices are read from the same number of lines of the upstream file.
export const HEADER_LINES = 12;
// The Apache License 2.0 text exactly as @material/web 2.5.0 ships it (its LICENSE at tag v2.5.0, commit
// b4de401eb665ec63474f39319a4ba8f2145974cc), which is also this repository's LICENSE.
export const LICENCE_SHA256 = '295cdb4364b782931c914f5ca8c47fac87c732fa7e448b788a47aa5b25728212';

const UPSTREAM_NOTICE = /^(?:Copyright\b|SPDX-License-Identifier:)/;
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
// variables (a hook's GIT_DIR or alternate index) must not redirect the listing to another repository. Git exits 0
// when it cannot open an untracked directory and only warns, leaving that directory's files out, so any output on
// stderr means the listing is incomplete and the gate fails closed.
function listFiles(root, pathspecs) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const result = spawnSync('git', ['--literal-pathspecs', '-C', root, 'ls-files', '-z', '--cached', '--others',
    '--exclude-standard', '--', ...pathspecs], { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000,
    stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error || result.status !== 0 || result.stderr !== '') {
    throw new Error('licence gate: git could not list the files');
  }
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

// A line's text with its comment markers removed, so a notice may sit in any comment style.
export function commentText(line) {
  return line.trim().replace(/^(?:\/\*\*?|\*|\/\/|<!--|#)\s?/, '').replace(/\s*(?:\*\/|-->)$/, '').trim();
}
export const topLines = bytes => bytes.toString('utf8').split(/\r?\n/).slice(0, HEADER_LINES).map(commentText);

// A ledger value: { kind, upstream } (and, for adapted-catalog, { copyright }) or a reason it is malformed.
export function parseEntry(value) {
  if (value === 'own' || value === 'vendored') return { kind: value };
  if (value === 'adapted') return { reason: 'entry-bad-upstream' };
  if (value && typeof value === 'object' && !Array.isArray(value) && value.kind === 'adapted-catalog') {
    const keys = Object.keys(value).sort().join(',');
    if (keys !== CATALOG_KEYS || !validPath(value.upstream) || !value.upstream.startsWith('catalog/')
      || value.commit !== CATALOG_COMMIT || typeof value.copyright !== 'string' || !CATALOG_COPYRIGHT.test(value.copyright)
      || typeof value.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(value.sha256)) return { reason: 'entry-bad-catalog' };
    return { kind: 'adapted-catalog', upstream: value.upstream, copyright: value.copyright };
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && value.kind === 'adapted') {
    const keys = Object.keys(value).sort().join(',');
    if (keys !== 'kind,upstream' || !validPath(value.upstream)) return { reason: 'entry-bad-upstream' };
    return { kind: 'adapted', upstream: value.upstream };
  }
  return { reason: 'entry-bad-kind' };
}

// The vendored hashes, repo path -> sha256 hex, from every tests/upstream/*.lock.json. A lock is a path -> sha256 map,
// either the whole object or its "files" member (other members are metadata and ignored); a key starting with
// tests/upstream/ is repo-relative, any other key is relative to the lock's own directory, tests/upstream/<lock name>/.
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
      map = parsed && Object.hasOwn(parsed, 'files') ? parsed.files : parsed;
    } catch {
      map = undefined;
    }
    const entries = map && typeof map === 'object' && !Array.isArray(map) ? Object.entries(map) : [];
    if (entries.length === 0
      || !entries.every(([key, value]) => validPath(key) && typeof value === 'string' && LOCK_HASH.test(value))) {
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

// Whether adapted files can be compared with upstream: only once the root package.json lists @material/web as a
// devDependency, and then the installed package must be exactly 2.5.0. Returns { state, problem? }.
function upstreamState(root) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { state: 'unlisted' };
    throw error;
  }
  if (!Object.hasOwn(pkg?.devDependencies ?? {}, UPSTREAM_PACKAGE)) return { state: 'unlisted' };
  let installed;
  try {
    installed = JSON.parse(readFileSync(path.join(root, UPSTREAM_DIR, 'package.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      return { state: 'broken', problem: { path: UPSTREAM_DIR, reason: 'upstream-package-missing' } };
    }
    throw error;
  }
  if (installed?.name !== UPSTREAM_PACKAGE || installed?.version !== UPSTREAM_VERSION) {
    return { state: 'broken', problem: { path: UPSTREAM_DIR, reason: 'upstream-package-version' } };
  }
  return { state: 'installed' };
}

// The adapted file must carry, verbatim, every Copyright and SPDX-License-Identifier line of its upstream file's header.
function checkUpstreamNotices(root, rel, upstream, top, problems) {
  const file = path.join(root, UPSTREAM_DIR, upstream);
  let bytes;
  try {
    if (!statSync(file).isFile()) { problems.push({ path: rel, reason: 'upstream-missing' }); return; }
    bytes = readFileSync(file);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') { problems.push({ path: rel, reason: 'upstream-missing' }); return; }
    throw error;
  }
  const notices = topLines(bytes).filter(line => UPSTREAM_NOTICE.test(line));
  if (notices.length === 0) { problems.push({ path: rel, reason: 'upstream-without-notices' }); return; }
  const missing = notices.filter(line => !top.includes(line));
  if (missing.some(line => line.startsWith('Copyright'))) problems.push({ path: rel, reason: 'upstream-copyright-missing' });
  if (missing.some(line => line.startsWith('SPDX'))) problems.push({ path: rel, reason: 'upstream-spdx-missing' });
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

  const entries = new Map();
  for (const key of keys) {
    const entry = parseEntry(ledger[key]);
    if (!validPath(key)) problems.push({ path: key, reason: 'entry-bad-path' });
    else if (entry.reason) problems.push({ path: key, reason: entry.reason });
    else entries.set(key, entry);
  }
  const listed = listFiles(root, [SOURCE_DIR, ...entries.keys()]);
  const sources = [...listed].filter(rel => rel.startsWith(`${SOURCE_DIR}/`) && entryOf(root, rel) !== 'missing').sort();
  for (const rel of sources) {
    if (Object.hasOwn(ledger, rel)) continue; // checked with the entries below
    problems.push({ path: rel, reason: entryOf(root, rel) === 'file' ? 'missing-entry' : 'not-a-regular-file' });
  }

  const { hashes, locks } = readLocks(root, problems);
  const upstream = upstreamState(root);
  if (upstream.problem) problems.push(upstream.problem);
  const counts = { own: 0, adapted: 0, vendored: 0, 'adapted-catalog': 0 };
  for (const [rel, { kind, upstream: source, copyright }] of entries) {
    const state = entryOf(root, rel);
    if (state === 'missing') { problems.push({ path: rel, reason: 'stale-entry' }); continue; }
    if (state !== 'file') { problems.push({ path: rel, reason: 'not-a-regular-file' }); continue; }
    if (!listed.has(rel)) { problems.push({ path: rel, reason: 'entry-ignored' }); continue; }
    if (kind === 'adapted-catalog' && !rel.startsWith(CATALOG_SCOPE)) { problems.push({ path: rel, reason: 'catalog-outside-docs' }); continue; }
    counts[kind] += 1;
    const bytes = readFileSync(path.join(root, rel));
    if (kind === 'vendored') {
      if (!hashes.has(rel)) problems.push({ path: rel, reason: 'vendored-unlocked' });
      else if (sha256(bytes) !== hashes.get(rel)) problems.push({ path: rel, reason: 'vendored-hash-mismatch' });
      continue;
    }
    const top = topLines(bytes);
    const notice = top.includes(ADAPTED_HEADER);
    if (kind === 'own') {
      if (notice) problems.push({ path: rel, reason: 'own-file-claims-adaptation' });
      continue;
    }
    if (!notice) problems.push({ path: rel, reason: 'missing-header' });
    if (kind === 'adapted-catalog') {
      if (!top.includes(copyright)) problems.push({ path: rel, reason: 'upstream-copyright-missing' });
      if (!top.includes(CATALOG_SPDX)) problems.push({ path: rel, reason: 'upstream-spdx-missing' });
      continue;
    }
    if (upstream.state === 'unlisted') problems.push({ path: rel, reason: 'upstream-unverifiable' });
    else if (upstream.state === 'installed') checkUpstreamNotices(root, rel, source, top, problems);
  }

  const summary = sources.length === 0 && entries.size === 0 && problems.length === 0
    ? `licence: no files under ${SOURCE_DIR} yet and an empty ledger; nothing to check (${locks} lock file(s))`
    : `licence: ${sources.length} file(s) under ${SOURCE_DIR}; ledger own ${counts.own}, adapted ${counts.adapted}, `
      + `vendored ${counts.vendored}${counts['adapted-catalog'] ? `, adapted-catalog ${counts['adapted-catalog']}` : ''}; `
      + `${locks} lock file(s); upstream ${upstream.state}`;
  return { problems, summary };
}
